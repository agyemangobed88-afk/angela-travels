# Support playbook and runbook

## Known problems

| What people see | Cause | Fix |
|---|---|---|
| "Email or password is incorrect" | Wrong details, or no account | Reset it in Supabase: Authentication, Users, the person, then set or send a new password. The site has no reset page |
| "Check your email and open the link we sent" after signing up | Confirm email is on | Authentication, Sign In / Providers, Email: turn off Confirm email |
| "Too many tries" | Supabase rate limit | Wait, then try again |
| "Your session has ended" | The log in expired | Log in again |
| Destinations do not load | Free project paused after a week without use | Open the project in Supabase and restore it |
| "This order was changed by someone else" | Two admins edited one order | Reload, check the order, make the change again |
| A destination is missing from Book a trip | It is off | Admin, Destinations, tick On, Save |
| An admin lands on My orders | Their role is still customer | Change `role` in `profiles`, then log in again |

Anything else: write down the page, time, order number and message, then check Logs in Supabase. Add the answer to this table.

## Show or delete one person's data

Everything is in four places: Authentication users, `profiles`, `orders` and `order_history`. To delete it all, delete the user in Authentication. Their profile, orders and history go too. First confirm the request really comes from that person.

## Runbook

- **Site down.** Check Vercel, then status.supabase.com, then whether the Supabase project is paused.
- **Bad release.** In Vercel open Deployments, pick the last good one and choose Promote or Instant Rollback.
- **Secret key or database password exposed.** Replace it in Supabase at once. Deleting it from the code is not enough.
- **Data leak.** Pause the Supabase project, save the logs and tell the project owner. For real data, get advice on reporting deadlines the same day.
- **Backup.** Before marking, export each table as CSV from the Table Editor and keep the files off GitHub. The structure is in `supabase/migrations/`.
