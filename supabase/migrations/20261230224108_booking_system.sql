-- Angela Travels Part 2: booking and order system.
-- 1. TABLES
create table public.profiles (
  id         uuid primary key references auth.users (id) on delete cascade,
  full_name  text not null check (char_length(full_name) between 1 and 100),
  email      text not null,
  role       text not null default 'customer' check (role in ('customer', 'admin')),
  created_at timestamptz not null default now()
);

create table public.destinations (
  id              integer generated always as identity primary key,
  name            text not null unique,
  price_per_night integer not null check (price_per_night between 1 and 100000),  -- whole USD
  max_travellers  integer not null check (max_travellers between 1 and 50),
  active          boolean not null default true
);

create sequence public.order_number_seq start 1001;

create table public.orders (
  id              uuid primary key default gen_random_uuid(),
  order_number    text not null unique default ('AT-' || nextval('public.order_number_seq')),
  customer_id     uuid not null references public.profiles (id) on delete cascade,
  destination_id  integer not null references public.destinations (id),
  start_date      date not null,
  end_date        date not null,
  travellers      integer not null check (travellers >= 1),
  price_per_night integer not null check (price_per_night >= 1),   -- copied when the order is placed
  total           integer not null,
  status          text not null default 'Pending'
                  check (status in ('Pending', 'Confirmed', 'Completed', 'Cancelled')),
  notes           text not null default '' check (char_length(notes) <= 500),
  created_at      timestamptz not null default now(),
  version         integer not null default 1,     -- detects two people editing at once
  request_id      uuid not null,                  -- a double click cannot create two orders
  check (end_date > start_date),
  check (total = (end_date - start_date) * travellers * price_per_night),
  unique (customer_id, request_id)
);
alter sequence public.order_number_seq owned by public.orders.order_number;

create table public.order_history (
  id         bigint generated always as identity primary key,
  order_id   uuid not null references public.orders (id) on delete cascade,
  status     text not null check (status in ('Pending', 'Confirmed', 'Completed', 'Cancelled')),
  note       text not null default '',
  changed_by uuid references public.profiles (id) on delete set null,
  changed_at timestamptz not null default clock_timestamp()
);

create index orders_customer_created_idx on public.orders (customer_id, created_at desc);
create index orders_created_idx          on public.orders (created_at desc);
create index orders_start_idx            on public.orders (start_date);
create index orders_destination_idx      on public.orders (destination_id);
create index history_order_idx           on public.order_history (order_id, changed_at);
create index history_changed_by_idx      on public.order_history (changed_by);
create index profiles_created_idx        on public.profiles (created_at);

-- 2. WHO IS AN ADMIN (security definer, so the policy on profiles does not loop)
create function public.is_admin() returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

-- 3. A PROFILE FOR EVERY NEW ACCOUNT, ALWAYS A CUSTOMER
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  -- Only the name is taken from the sign-up form. A role sent by the browser is ignored.
  insert into public.profiles (id, full_name, email, role)
  values (
    new.id,
    coalesce(nullif(left(trim(new.raw_user_meta_data ->> 'full_name'), 100), ''), 'Customer'),
    coalesce(new.email, ''),
    'customer'
  );
  return new;
end;
$$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- 4. ROW LEVEL SECURITY
alter table public.profiles      enable row level security;
alter table public.destinations  enable row level security;
alter table public.orders        enable row level security;
alter table public.order_history enable row level security;

revoke all on public.profiles, public.destinations, public.orders, public.order_history from anon, authenticated;
revoke all on sequence public.order_number_seq from anon, authenticated;

grant select on public.destinations to anon, authenticated;
grant select on public.profiles, public.orders, public.order_history to authenticated;
-- The only direct write any page can make, and the policy below limits it to admins.
grant update (price_per_night, max_travellers, active) on public.destinations to authenticated;

create policy "own profile or admin" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select public.is_admin()));

create policy "own orders or admin" on public.orders for select to authenticated
  using (customer_id = (select auth.uid()) or (select public.is_admin()));

create policy "history of visible orders" on public.order_history for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id));

create policy "visitors see active destinations" on public.destinations for select to anon
  using (active);
create policy "customers and admins see destinations" on public.destinations for select to authenticated
  using (active or (select public.is_admin())
         or exists (select 1 from public.orders o where o.destination_id = destinations.id));
create policy "admin changes destinations" on public.destinations for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- 5. ORDER FUNCTIONS. "Today" is the UTC date.
create function public.check_trip(p_start date, p_end date, p_travellers integer, p_max integer)
returns void language plpgsql stable set search_path = ''
as $$
begin
  if p_start is null or p_start <= (now() at time zone 'utc')::date then
    raise exception 'The departure date must be after today.' using errcode = 'P0001';
  end if;
  if p_end is null or p_end <= p_start then
    raise exception 'The return date must be after the departure date.' using errcode = 'P0001';
  end if;
  if p_end - p_start > 365 then
    raise exception 'A trip can be at most 365 nights.' using errcode = 'P0001';
  end if;
  if p_travellers is null or p_travellers < 1 or p_travellers > p_max then
    raise exception 'Travellers must be between 1 and %.', p_max using errcode = 'P0001';
  end if;
end;
$$;

create function public.place_order(
  p_destination_id integer, p_start date, p_end date, p_travellers integer,
  p_notes text, p_request_id uuid
) returns public.orders
language plpgsql security definer set search_path = ''
as $$
declare
  v_user  uuid := auth.uid();
  v_role  text;
  v_dest  public.destinations;
  v_order public.orders;
begin
  -- Locking the profile makes two clicks from one person wait for each other.
  select role into v_role from public.profiles where id = v_user for update;
  if v_role is null then raise exception 'Please log in first.' using errcode = '42501'; end if;
  if v_role <> 'customer' then raise exception 'Only customers can place orders.' using errcode = '42501'; end if;
  if p_request_id is null then raise exception 'The request is incomplete. Reload the page.' using errcode = 'P0001'; end if;

  -- The same request sent twice returns the first order.
  select * into v_order from public.orders where customer_id = v_user and request_id = p_request_id;
  if found then return v_order; end if;

  if (select count(*) from public.orders
      where customer_id = v_user and created_at > now() - interval '1 hour') >= 20 then
    raise exception 'Too many orders in one hour. Please try again later.' using errcode = 'P0001';
  end if;

  select * into v_dest from public.destinations where id = p_destination_id and active for share;
  if not found then raise exception 'This destination is not available.' using errcode = 'P0001'; end if;
  perform public.check_trip(p_start, p_end, p_travellers, v_dest.max_travellers);
  if char_length(coalesce(p_notes, '')) > 500 then
    raise exception 'Notes can be at most 500 characters.' using errcode = 'P0001';
  end if;

  insert into public.orders (customer_id, destination_id, start_date, end_date, travellers,
                             price_per_night, total, notes, request_id)
  values (v_user, v_dest.id, p_start, p_end, p_travellers, v_dest.price_per_night,
          (p_end - p_start) * p_travellers * v_dest.price_per_night,
          trim(coalesce(p_notes, '')), p_request_id)
  returning * into v_order;

  insert into public.order_history (order_id, status, note, changed_by)
  values (v_order.id, 'Pending', 'Order placed', v_user);
  return v_order;
end;
$$;

-- Customer: own order, only while Pending. Admin: Pending or Confirmed.
create function public.cancel_order(p_order_id uuid) returns public.orders
language plpgsql security definer set search_path = ''
as $$
declare
  v_admin boolean := public.is_admin();
  v_order public.orders;
begin
  select * into v_order from public.orders
    where id = p_order_id and (v_admin or customer_id = auth.uid()) for update;
  if not found then raise exception 'Order not found.' using errcode = 'P0001'; end if;
  if v_order.status in ('Completed', 'Cancelled') then
    raise exception 'A % order cannot be changed.', lower(v_order.status) using errcode = 'P0001';
  end if;
  if not v_admin and v_order.status <> 'Pending' then
    raise exception 'Only a pending order can be cancelled. Please contact Angela.' using errcode = 'P0001';
  end if;
  update public.orders set status = 'Cancelled', version = version + 1
    where id = p_order_id returning * into v_order;
  insert into public.order_history (order_id, status, note, changed_by)
  values (p_order_id, 'Cancelled', case when v_admin then 'Cancelled by admin' else 'Cancelled by customer' end, auth.uid());
  return v_order;
end;
$$;

-- Admin: Pending to Confirmed, or Confirmed to Completed. Cancelling uses cancel_order.
create function public.set_order_status(p_order_id uuid, p_status text) returns public.orders
language plpgsql security definer set search_path = ''
as $$
declare v_order public.orders;
begin
  if not public.is_admin() then raise exception 'Only an admin can do this.' using errcode = '42501'; end if;
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then raise exception 'Order not found.' using errcode = 'P0001'; end if;
  if (v_order.status, p_status) not in (('Pending', 'Confirmed'), ('Confirmed', 'Completed'))
     or p_status is null then
    raise exception 'An order cannot move from % to %.', v_order.status, coalesce(p_status, 'nothing') using errcode = 'P0001';
  end if;
  update public.orders set status = p_status, version = version + 1
    where id = p_order_id returning * into v_order;
  insert into public.order_history (order_id, status, note, changed_by)
  values (p_order_id, p_status, 'Order ' || lower(p_status), auth.uid());
  return v_order;
end;
$$;

-- Admin: new dates or travellers. The price saved with the order is kept.
create function public.update_order(
  p_order_id uuid, p_start date, p_end date, p_travellers integer, p_version integer
) returns public.orders
language plpgsql security definer set search_path = ''
as $$
declare
  v_old public.orders;
  v_new public.orders;
  v_max integer;
begin
  if not public.is_admin() then raise exception 'Only an admin can do this.' using errcode = '42501'; end if;
  select * into v_old from public.orders where id = p_order_id for update;
  if not found then raise exception 'Order not found.' using errcode = 'P0001'; end if;
  if v_old.status in ('Completed', 'Cancelled') then
    raise exception 'A % order cannot be changed.', lower(v_old.status) using errcode = 'P0001';
  end if;
  if v_old.version is distinct from p_version then
    raise exception 'This order was changed by someone else. Reload the page and try again.' using errcode = 'P0001';
  end if;
  if (v_old.start_date, v_old.end_date, v_old.travellers) is not distinct from (p_start, p_end, p_travellers) then
    return v_old;
  end if;
  select max_travellers into v_max from public.destinations where id = v_old.destination_id;
  perform public.check_trip(p_start, p_end, p_travellers, v_max);
  update public.orders
    set start_date = p_start, end_date = p_end, travellers = p_travellers,
        total = (p_end - p_start) * p_travellers * price_per_night, version = version + 1
    where id = p_order_id returning * into v_new;
  insert into public.order_history (order_id, status, note, changed_by)
  values (p_order_id, v_new.status, format(
    'Changed from %s to %s, %s traveller(s), %s USD. Now %s to %s, %s traveller(s), %s USD',
    v_old.start_date, v_old.end_date, v_old.travellers, v_old.total,
    v_new.start_date, v_new.end_date, v_new.travellers, v_new.total), auth.uid());
  return v_new;
end;
$$;

-- 6. ADMIN LISTS AND TOTALS
create function public.admin_orders(
  p_search text default '', p_status text default '', p_from date default null, p_to date default null,
  p_customer uuid default null, p_sort text default 'date', p_desc boolean default false, p_page integer default 1
) returns table (
  id uuid, order_number text, customer_name text, destination text, start_date date, end_date date,
  travellers integer, total integer, status text, result_count bigint
)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'Only an admin can do this.' using errcode = '42501'; end if;
  return query
  select o.id, o.order_number, p.full_name, d.name, o.start_date, o.end_date,
         o.travellers, o.total, o.status, count(*) over ()
  from public.orders o
  join public.profiles p on p.id = o.customer_id
  join public.destinations d on d.id = o.destination_id
  where (coalesce(trim(p_search), '') = ''
         or strpos(lower(o.order_number), lower(trim(p_search))) > 0
         or strpos(lower(p.full_name), lower(trim(p_search))) > 0)
    and (coalesce(p_status, '') = '' or o.status = p_status)
    and (p_from is null or o.start_date >= p_from)
    and (p_to is null or o.start_date <= p_to)
    and (p_customer is null or o.customer_id = p_customer)
  order by
    case when p_sort = 'total' and p_desc then o.total end desc,
    case when p_sort = 'total' and not p_desc then o.total end asc,
    case when p_sort <> 'total' and p_desc then o.start_date end desc,
    case when p_sort <> 'total' and not p_desc then o.start_date end asc,
    o.created_at desc, o.id
  limit 10 offset (greatest(coalesce(p_page, 1), 1) - 1) * 10;
end;
$$;

create function public.admin_customers(p_search text default '', p_page integer default 1)
returns table (id uuid, full_name text, email text, created_at timestamptz, order_count bigint, result_count bigint)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'Only an admin can do this.' using errcode = '42501'; end if;
  return query
  select p.id, p.full_name, p.email, p.created_at,
         (select count(*) from public.orders o where o.customer_id = p.id), count(*) over ()
  from public.profiles p
  where p.role = 'customer'
    and (coalesce(trim(p_search), '') = ''
         or strpos(lower(p.full_name), lower(trim(p_search))) > 0
         or strpos(lower(p.email), lower(trim(p_search))) > 0)
  order by p.created_at desc, p.id
  limit 10 offset (greatest(coalesce(p_page, 1), 1) - 1) * 10;
end;
$$;

-- The dashboard covers orders placed, and accounts created, between the two dates.
create function public.admin_dashboard(p_from date, p_to date) returns json
language plpgsql stable security definer set search_path = ''
as $$
declare v_result json;
begin
  if not public.is_admin() then raise exception 'Only an admin can do this.' using errcode = '42501'; end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 366 then
    raise exception 'Choose a date range of up to one year.' using errcode = 'P0001';
  end if;
  with picked as (
    select o.*, d.name as destination from public.orders o
    join public.destinations d on d.id = o.destination_id
    where o.created_at >= p_from::timestamp at time zone 'utc'
      and o.created_at < (p_to + 1)::timestamp at time zone 'utc'
  ), weeks as (
    select w::date as week from generate_series(
      date_trunc('week', p_from::timestamp), date_trunc('week', p_to::timestamp), interval '1 week') w
  )
  select json_build_object(
    'new_orders',  (select count(*) from picked),
    'pending',     (select count(*) from picked where status = 'Pending'),
    'order_value', (select coalesce(sum(total), 0) from picked where status <> 'Cancelled'),
    'customers',   (select count(*) from public.profiles where role = 'customer'
                      and created_at >= p_from::timestamp at time zone 'utc'
                      and created_at < (p_to + 1)::timestamp at time zone 'utc'),
    'weeks',       (select json_agg(json_build_object('week', week, 'orders', (
                      select count(*) from picked
                      where date_trunc('week', created_at at time zone 'utc')::date = week)) order by week) from weeks),
    'latest',      (select coalesce(json_agg(l), '[]') from (
                      select id, order_number, destination, status from picked
                      order by created_at desc, id limit 5) l)
  ) into v_result;
  return v_result;
end;
$$;

-- 7. WHO MAY CALL EACH FUNCTION
revoke execute on function
  public.is_admin(), public.handle_new_user(), public.check_trip(date, date, integer, integer),
  public.place_order(integer, date, date, integer, text, uuid), public.cancel_order(uuid),
  public.set_order_status(uuid, text), public.update_order(uuid, date, date, integer, integer),
  public.admin_orders(text, text, date, date, uuid, text, boolean, integer),
  public.admin_customers(text, integer), public.admin_dashboard(date, date)
from public, anon, authenticated;
grant execute on function
  public.is_admin(),
  public.place_order(integer, date, date, integer, text, uuid), public.cancel_order(uuid),
  public.set_order_status(uuid, text), public.update_order(uuid, date, date, integer, integer),
  public.admin_orders(text, text, date, date, uuid, text, boolean, integer),
  public.admin_customers(text, integer), public.admin_dashboard(date, date)
to authenticated;

-- 8. THE SIX DESTINATIONS (made-up prices; the admin can change them)
insert into public.destinations (name, price_per_night, max_travellers) values
  ('Hong Kong', 150, 6), ('Macau', 160, 6), ('New Zealand', 140, 8),
  ('Rome, Italy', 120, 8), ('Madrid, Spain', 110, 8), ('Moscow, Russia', 100, 6);
