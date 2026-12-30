// Attacks the database directly, the way someone skipping the pages would.
import pg from "pg";
const B = "http://localhost:4000", pool = new pg.Pool({ database: "at" }); let bad = 0, n = 0;
const ok = (c, t, x = "") => { n++; if (!c) bad++; console.log((c ? "ok   " : "FAIL ") + t, c ? "" : JSON.stringify(x)); };
const day = (k) => new Date(Date.now() + k * 864e5).toISOString().slice(0, 10);
const call = async (tok, m, p, b, extra = {}) => { const r = await fetch(B + "/rest/v1/" + p, { method: m, headers: { "content-type": "application/json", prefer: "return=representation", ...(tok ? { authorization: "Bearer " + tok } : {}), ...extra }, body: b && JSON.stringify(b) }); const t = await r.text(); let d; try { d = JSON.parse(t); } catch { d = t; } return { s: r.status, d }; };
const join = async (e, name, x = {}) => (await (await fetch(B + "/auth/v1/signup", { method: "POST", body: JSON.stringify({ email: e, password: "password-1", data: { full_name: name, ...x } }) })).json());
const a = await join("a@rules.test", "Ana Rule", { role: "admin" }), b = await join("b@rules.test", "Ben Rule"), adm = await join("admin@rules.test", "Admin Rule");
await pool.query("update profiles set role='admin' where id=$1", [adm.user.id]);
const A = a.access_token, C = b.access_token, D = adm.access_token;
const book = (t, o = {}) => call(t, "POST", "rpc/place_order", { p_destination_id: 4, p_start: day(10), p_end: day(15), p_travellers: 2, p_notes: "", p_request_id: crypto.randomUUID(), ...o });
let r;
r = await call(A, "GET", "profiles?select=*"); ok(r.d.length === 1 && r.d[0].role === "customer", "a role sent at sign up is ignored, and a customer sees only their own profile", r);
for (const t of ["profiles", "orders", "order_history"]) { r = await call(null, "GET", t); ok(r.s === 401, "a visitor cannot read " + t, r); }
r = await book(null); ok(r.s === 401, "a visitor cannot order", r);
r = await book(D); ok(r.s === 403, "an admin cannot order", r);
r = await book(A); ok(r.d.total === 1200 && r.d.status === "Pending" && r.d.price_per_night === 120, "5 nights x 2 travellers x 120 = 1,200 USD", r); const o = r.d;
for (const [t, x] of [["today", { p_start: day(0) }], ["a past date", { p_start: day(-3) }], ["return before departure", { p_end: day(9) }], ["return on departure day", { p_end: day(10) }], ["0 travellers", { p_travellers: 0 }], ["9 travellers in Rome", { p_travellers: 9 }], ["an unknown destination", { p_destination_id: 99 }], ["notes that are too long", { p_notes: "x".repeat(501) }]]) { r = await book(A, x); ok(r.s === 400, "refuses " + t, r); }
const rid = crypto.randomUUID(), one = await book(A, { p_request_id: rid }), two = await book(A, { p_request_id: rid }); ok(one.d.id === two.d.id, "the same request twice makes one order");
r = await call(C, "GET", "orders?select=*"); ok(r.d.length === 0, "customer B sees none of customer A's orders", r);
r = await call(C, "GET", "order_history?select=*"); ok(r.d.length === 0, "customer B sees none of A's history", r);
r = await call(C, "POST", "rpc/cancel_order", { p_order_id: o.id }); ok(r.s === 400, "customer B cannot cancel A's order", r);
r = await call(A, "PATCH", "profiles?id=eq." + a.user.id, { role: "admin" }); ok(r.s === 403, "a customer cannot change their role", r);
r = await call(A, "PATCH", "orders?id=eq." + o.id, { total: 1 }); ok(r.s === 403, "a customer cannot change a total", r);
r = await call(A, "POST", "orders", { customer_id: a.user.id }); ok(r.s === 403, "a customer cannot insert an order directly", r);
r = await call(A, "DELETE", "orders?id=eq." + o.id); ok(r.s === 403, "a customer cannot delete an order", r);
r = await call(D, "PATCH", "orders?id=eq." + o.id, { total: 1 }); ok(r.s === 403, "even an admin cannot write to orders directly", r);
r = await call(A, "PATCH", "destinations?id=eq.4", { price_per_night: 1 }); ok(r.s === 200 && r.d.length === 0, "a customer cannot change a price", r);
for (const [f, x] of [["admin_orders", {}], ["admin_customers", {}], ["admin_dashboard", { p_from: day(0), p_to: day(1) }], ["set_order_status", { p_order_id: o.id, p_status: "Confirmed" }], ["update_order", { p_order_id: o.id, p_start: day(10), p_end: day(12), p_travellers: 1, p_version: 1 }]]) { r = await call(A, "POST", "rpc/" + f, x); ok(r.s === 403, "a customer cannot call " + f, r); }
r = await call(D, "PATCH", "destinations?id=eq.4", { price_per_night: 200 }); ok(r.d.length === 1, "an admin can change a price", r);
r = await call(A, "GET", "orders?select=total,price_per_night&id=eq." + o.id); ok(r.d[0].total === 1200, "a new price does not change an old order", r);
r = await call(D, "POST", "rpc/update_order", { p_order_id: o.id, p_start: day(10), p_end: day(14), p_travellers: 3, p_version: 1 }); ok(r.d.total === 4 * 3 * 120, "an admin edit uses the saved price", r);
r = await call(D, "POST", "rpc/update_order", { p_order_id: o.id, p_start: day(10), p_end: day(13), p_travellers: 3, p_version: 1 }); ok(r.s === 400, "an edit based on an old version is refused", r);
const st = (s) => call(D, "POST", "rpc/set_order_status", { p_order_id: o.id, p_status: s });
r = await st("Completed"); ok(r.s === 400, "Pending cannot jump to Completed", r);
r = await st("Confirmed"); ok(r.d.status === "Confirmed", "Pending to Confirmed", r);
r = await call(A, "POST", "rpc/cancel_order", { p_order_id: o.id }); ok(r.s === 400, "a customer cannot cancel a confirmed order", r);
r = await st("Pending"); ok(r.s === 400, "Confirmed cannot go back", r);
r = await st("Completed"); ok(r.d.status === "Completed", "Confirmed to Completed", r);
r = await call(D, "POST", "rpc/cancel_order", { p_order_id: o.id }); ok(r.s === 400, "a completed order is final", r);
r = await call(D, "POST", "rpc/cancel_order", { p_order_id: one.d.id }); ok(r.d.status === "Cancelled", "an admin can cancel", r);
r = await call(D, "POST", "rpc/update_order", { p_order_id: one.d.id, p_start: day(10), p_end: day(14), p_travellers: 1, p_version: r.d.version }); ok(r.s === 400, "a cancelled order is final", r);
r = await call(A, "GET", "order_history?select=status&order_id=eq." + o.id); ok(r.d.length === 4, "every change is in the history", r);
await call(D, "PATCH", "destinations?id=eq.6", { active: false }); r = await call(null, "GET", "destinations"); ok(r.d.length === 5, "visitors do not see a destination that is off", r); r = await book(A, { p_destination_id: 6 }); ok(r.s === 400, "a destination that is off cannot be booked", r);
await pool.query("update destinations set active=true; "); await pool.query("update destinations set price_per_night=120 where id=4"); await pool.query("delete from auth.users"); await pool.end();
console.log(`${n - bad} of ${n} database checks passed`); process.exit(bad ? 1 : 0);
