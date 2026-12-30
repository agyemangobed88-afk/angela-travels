/* My orders: the customer's own bookings. The database only ever returns their own rows. */
(function () {
  "use strict";
  var A = window.AT, $ = A.$, el = A.el, who, filter = "all", page = 1, openNo = "", turn = 0;
  var COLS = "id, order_number, start_date, end_date, travellers, price_per_night, total, status, notes, created_at, destinations(name)";

  async function list() {
    var mine = ++turn, t = A.today();
    var q = A.db.from("orders").select(COLS, { count: "exact" }).eq("customer_id", who.id);
    if (filter === "upcoming") q = q.gte("end_date", t).neq("status", "Cancelled");
    if (filter === "past") q = q.lt("end_date", t).neq("status", "Cancelled");
    if (filter === "cancelled") q = q.eq("status", "Cancelled");
    var r = await q.order("created_at", { ascending: false }).order("id").range((page - 1) * 10, page * 10 - 1);
    if (mine !== turn) return;
    if (r.error) { $("orderCount").textContent = A.message(r.error); $("orderList").replaceChildren(); return; }
    $("orderCount").textContent = A.plural(r.count, "order");
    if (!r.data.length) {
      $("orderList").replaceChildren(el("div", { class: "panel empty" },
        el("p", {}, filter === "all" ? "You have no orders yet." : "You have no " + filter + " orders."), el("a", { class: "btn", href: "book.html" }, "Book a trip")));
    } else {
      $("orderList").replaceChildren(A.table("Your orders", ["Order", "Destination", "Dates", "Travellers", "Total", "Status", el("th", { scope: "col" }, el("span", { class: "sr-only" }, "Details"))],
        r.data.map(function (o) {
          return el("tr", { class: o.order_number === openNo ? "current" : null }, el("td", { class: "nowrap" }, o.order_number), el("td", {}, o.destinations.name), el("td", { class: "nowrap" }, A.range(o.start_date, o.end_date)),
            el("td", {}, String(o.travellers)), el("td", { class: "nowrap" }, A.money(o.total)), el("td", {}, A.status(o.status)),
            el("td", {}, el("button", { type: "button", class: "link-btn", "aria-label": "View order " + o.order_number, on: { click: function () { detail(o.order_number, true); } } }, "View")));
        })));
    }
    A.pager($("orderPages"), page, r.count, function (n) { page = n; list(); });
  }

  function progress(o, hist) {
    var last = "", items = hist.map(function (h) {
      var moved = h.status !== last; last = h.status;
      return el("li", {}, el("strong", {}, moved ? h.status : "Trip changed"), el("time", { datetime: h.changed_at }, A.when(h.changed_at)), moved ? null : el("span", {}, h.note));
    });
    var todo = { Pending: ["Confirmed", "Completed"], Confirmed: ["Completed"] }[o.status] || [];
    return el("ol", { class: "steps" }, items, todo.map(function (s) { return el("li", { class: "todo" }, s, el("span", { class: "sr-only" }, " (not yet)")); }));
  }

  async function detail(no, focus) {
    var box = $("orderDetail"), r = await A.db.from("orders").select(COLS).eq("customer_id", who.id).eq("order_number", no).maybeSingle();
    var h = r.data ? await A.db.from("order_history").select("status, note, changed_at").eq("order_id", r.data.id).order("changed_at").order("id") : null;
    box.hidden = false;
    if (r.error || !r.data || h.error) { box.replaceChildren(el("div", { class: "panel" }, r.error || (h && h.error) ? A.message(r.error || h.error) : "We could not find order " + no + " in your account.")); return; }
    var o = r.data, err = el("p", { class: "form-error", role: "alert", hidden: true });
    openNo = no; history.replaceState(null, "", "#" + no);
    document.querySelectorAll("#orderList tbody tr").forEach(function (tr) { tr.classList.toggle("current", tr.cells[0].textContent === no); });
    var cancel = o.status !== "Pending" ? null : el("button", { type: "button", class: "btn btn-danger", on: { click: async function (e) {
      var b = e.currentTarget;
      if (!await A.ask("Cancel order " + no + "?", "Your trip to " + o.destinations.name + " will be cancelled. This cannot be undone.", "Yes, cancel order", "Keep order")) return;
      b.disabled = true;
      var c = await A.db.rpc("cancel_order", { p_order_id: o.id });
      if (c.error) { b.disabled = false; A.show(err, A.message(c.error)); return; }
      list(); detail(no, true);
    } } }, "Cancel order");
    box.replaceChildren(
      el("section", { class: "panel" }, el("h2", {}, "Order " + no), el("p", {}, A.status(o.status)),
        el("dl", { class: "facts" }, [["Destination", o.destinations.name], ["Dates", A.range(o.start_date, o.end_date)], ["Travellers", String(o.travellers)],
          ["Price", A.money(o.price_per_night) + " per night, each"], ["Total", A.money(o.total)], ["Notes", o.notes || "None"]].map(function (f) { return [el("dt", {}, f[0]), el("dd", {}, f[1])]; }).flat()),
        cancel, err),
      el("section", { class: "panel" }, el("h2", {}, "Progress"), progress(o, h.data)));
    if (focus) { box.focus(); box.scrollIntoView({ block: "nearest" }); }
  }

  $("orderFilters").addEventListener("click", function (e) {
    var b = e.target.closest("button"); if (!b) return;
    filter = b.dataset.f; page = 1;
    this.querySelectorAll("button").forEach(function (x) { x.setAttribute("aria-pressed", String(x === b)); });
    list();
  });
  (async function () {
    who = await A.need("customer");
    await list(); $("gate").hidden = true; $("ordersView").hidden = false;
    function fromLink() { var no = location.hash.slice(1); if (/^AT-\d+$/.test(no)) detail(no, true); }
    fromLink(); window.addEventListener("hashchange", fromLink);
  })();
})();
