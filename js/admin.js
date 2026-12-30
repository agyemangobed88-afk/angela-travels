/* Admin pages. Nothing is loaded until the account is checked, and the database checks every request again. */
(function () {
  "use strict";
  var A = window.AT, $ = A.$, el = A.el, params = new URLSearchParams(location.search);
  function fail(err) { A.show($("pageError"), err ? A.message(err) : ""); }
  function month() { var f = A.today().slice(0, 8) + "01", d = new Date(f + "T00:00:00Z"); d.setUTCMonth(d.getUTCMonth() + 1); return [f, A.addDays(d.toISOString().slice(0, 10), -1)]; }
  function wait(fn) { var t; return function () { clearTimeout(t); t = setTimeout(fn, 300); }; }
  function th(label) { return el("th", { scope: "col" }, el("span", { class: "sr-only" }, label)); }
  function openLink(id, no) { return el("a", { class: "open", href: "order.html?id=" + id, "aria-label": "Open order " + no }, "Open"); }
  var uuid = /^[0-9a-f-]{36}$/i, pages = {};

  /* ---------- dashboard ---------- */
  pages.index = function () {
    var turn = 0, m = month(), from, to;
    from = A.datePicker("from", { max: function () { return to.get(); }, range: r, pick: load });
    to = A.datePicker("to", { min: function () { return from.get(); }, max: function () { return A.addDays(from.get(), 366); }, range: r, pick: load });
    function r() { return [from.get(), to.get()]; }
    from.set(m[0]); to.set(m[1]);
    async function load() {
      var mine = ++turn;
      if (A.nights(from.get(), to.get()) > 366) to.set(A.addDays(from.get(), 366));
      var x = await A.db.rpc("admin_dashboard", { p_from: from.get(), p_to: to.get() });
      if (mine !== turn) return;
      fail(x.error); $("dash").hidden = !!x.error; if (x.error) return;
      var d = x.data;
      $("tiles").replaceChildren.apply($("tiles"), [["New orders", d.new_orders], ["Pending", d.pending], ["Order value", A.money(d.order_value)], ["New customers", d.customers]]
        .map(function (t) { return el("div", { class: "tile" }, t[0], el("b", {}, String(t[1]))); }));
      var most = Math.max.apply(null, d.weeks.map(function (w) { return w.orders; }).concat(1)), few = d.weeks.length <= 10, step = Math.ceil(d.weeks.length / 6);
      function short(iso) { return A.date(iso).replace(/ \d{4}$/, ""); }
      $("chart").replaceChildren(
        el("ul", { class: "bars", "aria-hidden": "true" }, d.weeks.map(function (w) {
          var bar = el("i"); bar.style.height = w.orders ? Math.max(2, w.orders / most * 82) + "%" : "0";
          return el("li", {}, el("span", { class: "tip" }, "Week of " + short(w.week) + ": " + A.plural(w.orders, "order")), few && w.orders ? el("b", {}, String(w.orders)) : null, bar);
        })),
        el("div", { class: "axis", "aria-hidden": "true" }, d.weeks.map(function (w, i) { return el("span", {}, i % step === 0 ? short(w.week) : ""); })),
        el("p", { class: "hint" }, "Weeks start on Monday."),
        el("details", {}, el("summary", {}, "Show as a table"), A.table("Orders per week", ["Week starting", "Orders"], d.weeks.map(function (w) { return el("tr", {}, el("td", {}, A.date(w.week)), el("td", {}, String(w.orders))); }))));
      $("latest").replaceChildren(d.latest.length ? A.table("Latest orders", ["Order", "Trip", "Status"], d.latest.map(function (o) {
        return el("tr", {}, el("td", { class: "nowrap" }, el("a", { class: "open", href: "order.html?id=" + o.id }, o.order_number)), el("td", {}, o.destination), el("td", {}, A.status(o.status)));
      })) : el("p", { class: "panel" }, "No orders between these dates."));
    }
    return load();
  };

  /* ---------- order list ---------- */
  pages.orders = function () {
    var from, to, page = Math.max(1, parseInt(params.get("page"), 10) || 1), sort = params.get("sort") === "total" ? "total" : "date", desc = params.get("desc") === "1", turn = 0;
    var cust = uuid.test(params.get("customer") || "") ? params.get("customer") : null, iso = /^\d{4}-\d\d-\d\d$/;
    function r() { return [from.get(), to.get()]; }
    from = A.datePicker("from", { max: function () { return to.get(); }, range: r, pick: fresh });
    to = A.datePicker("to", { min: function () { return from.get(); }, range: r, pick: fresh });
    $("q").value = (params.get("q") || "").slice(0, 100); $("status").value = params.get("status") || ""; if ($("status").selectedIndex < 0) $("status").value = "";
    if (iso.test(params.get("from"))) from.set(params.get("from")); if (iso.test(params.get("to"))) to.set(params.get("to"));
    function quick(k) { var t = A.today(); return k === "today" ? [t, t] : k === "week" ? [t, A.addDays(t, 6)] : month(); }
    function fresh() { page = 1; load(); }
    $("orderFilter").addEventListener("submit", function (e) { e.preventDefault(); fresh(); });
    $("q").addEventListener("input", wait(fresh)); $("status").addEventListener("change", fresh);
    document.querySelectorAll("[data-q]").forEach(function (b) { b.addEventListener("click", function () { var d = quick(b.dataset.q); from.set(d[0]); to.set(d[1]); fresh(); }); });
    $("clear").addEventListener("click", function () { $("q").value = ""; $("status").value = ""; from.set(""); to.set(""); cust = null; $("custNote").hidden = true; fresh(); });
    if (cust) A.db.from("profiles").select("full_name").eq("id", cust).maybeSingle().then(function (x) { if (cust) A.show($("custNote"), "Showing orders from " + (x.data ? x.data.full_name : "one customer") + ". Use Clear to see everyone."); });

    async function load() {
      var mine = ++turn, u = new URLSearchParams();
      [["q", $("q").value.trim()], ["status", $("status").value], ["from", from.get()], ["to", to.get()], ["customer", cust], ["sort", sort === "total" ? sort : ""], ["desc", desc ? "1" : ""], ["page", page > 1 ? page : ""]].forEach(function (p) { if (p[1]) u.set(p[0], p[1]); });
      history.replaceState(null, "", location.pathname + (String(u) ? "?" + u : ""));
      document.querySelectorAll("[data-q]").forEach(function (b) { b.setAttribute("aria-pressed", String(quick(b.dataset.q).join() === r().join())); });
      var x = await A.db.rpc("admin_orders", { p_search: $("q").value, p_status: $("status").value, p_from: from.get() || null, p_to: to.get() || null, p_customer: cust, p_sort: sort, p_desc: desc, p_page: page });
      if (mine !== turn) return;
      fail(x.error); if (x.error) return;
      if (!x.data.length && page > 1) { page = 1; return load(); }
      var total = x.data.length ? x.data[0].result_count : 0;
      $("count").textContent = A.plural(total, "order") + " found";
      function sorter(key, label) {
        var on = sort === key;
        return el("th", { scope: "col", "aria-sort": on ? (desc ? "descending" : "ascending") : "none" }, el("button", { type: "button", "data-sort": key, on: { click: async function () {
          desc = on ? !desc : false; sort = key; page = 1; await load(); var b = document.querySelector("[data-sort=" + key + "]"); if (b) b.focus();
        } } }, label + " ", el("span", { "aria-hidden": "true" }, on ? (desc ? "↓" : "↑") : "↕")));
      }
      $("list").replaceChildren(total ? A.table("Orders", ["Order", "Customer", "Trip", sorter("date", "Dates"), sorter("total", "Total"), "Status", th("Open")], x.data.map(function (o) {
        return el("tr", {}, el("td", { class: "nowrap" }, o.order_number), el("td", {}, o.customer_name), el("td", {}, o.destination), el("td", { class: "nowrap" }, A.range(o.start_date, o.end_date)),
          el("td", { class: "nowrap" }, A.money(o.total)), el("td", {}, A.status(o.status)), el("td", {}, openLink(o.id, o.order_number)));
      })) : el("p", { class: "panel empty" }, "No orders match. Change the filters or use Clear."));
      A.pager($("pages"), page, total, function (n) { page = n; load(); });
    }
    return load();
  };

  /* ---------- one order ---------- */
  pages.order = function () {
    var id = params.get("id"), o, start, end;
    function r() { return [start.get(), end.get()]; }
    function firstDay() { return A.addDays(A.today(), 1); }
    start = A.datePicker("start", { min: firstDay, range: r, pick: function (iso) { if (end.get() <= iso) end.set(""); total(); } });
    end = A.datePicker("end", { min: function () { return A.addDays(start.get() > A.today() ? start.get() : firstDay(), 1); }, max: function () { return start.get() ? A.addDays(start.get(), 365) : ""; }, range: r, pick: total });
    function total() {
      A.fieldError("end", "");
      var ok = start.get() && end.get();
      $("newTotal").replaceChildren(final() ? "Total: " : "New total: ", el("strong", {}, ok ? A.money(A.nights(start.get(), end.get()) * +$("travellers").value * o.price_per_night) : "choose a return date"));
    }
    function final() { return o.status === "Completed" || o.status === "Cancelled"; }
    $("travellers").addEventListener("change", total);

    async function load() {
      if (!uuid.test(id || "")) { A.show($("pageError"), "This order was not found."); return; }
      var x = await Promise.all([
        A.db.from("orders").select("*, destinations(name, max_travellers), profiles(id, full_name, email)").eq("id", id).maybeSingle(),
        A.db.from("order_history").select("status, note, changed_at, profiles(full_name, role)").eq("order_id", id).order("changed_at", { ascending: false }).order("id", { ascending: false })]);
      var err = x[0].error || x[1].error;
      if (err) return fail(err);
      if (!x[0].data) { A.show($("pageError"), "This order was not found."); return; }
      o = x[0].data; document.title = "Order " + o.order_number + " | Angela Travels";
      $("title").textContent = "Order " + o.order_number; $("badge").replaceChildren(A.status(o.status));
      $("tripName").textContent = o.destinations.name + ", " + A.money(o.price_per_night) + " per night, each";
      start.set(o.start_date); end.set(o.end_date);
      $("travellers").replaceChildren(); for (var i = 1; i <= Math.max(o.destinations.max_travellers, o.travellers); i++) $("travellers").append(el("option", { value: i }, String(i)));
      $("travellers").value = o.travellers; total();
      ["start", "end", "travellers", "save"].forEach(function (k) { $(k).disabled = final(); });
      $("save").hidden = final(); A.show($("lockNote"), final() ? "This order is " + o.status.toLowerCase() + ", so it cannot be changed." : "");
      $("actions").replaceChildren.apply($("actions"), final() ? [] : [
        el("button", { type: "button", class: "btn", on: { click: move } }, o.status === "Pending" ? "Confirm" : "Mark as completed"),
        el("button", { type: "button", class: "btn btn-danger", on: { click: cancel } }, "Cancel order")]);
      $("history").replaceChildren(el("ol", { class: "steps" }, x[1].data.map(function (h) {
        return el("li", {}, el("strong", {}, h.status), ", by " + (h.profiles ? h.profiles.full_name + (h.profiles.role === "admin" ? " (admin)" : "") : "a deleted account"), el("time", { datetime: h.changed_at }, A.when(h.changed_at)), el("span", {}, h.note));
      })));
      var n = await A.db.from("orders").select("id", { count: "exact", head: true }).eq("customer_id", o.customer_id);
      $("customer").replaceChildren(el("p", {}, el("strong", {}, o.profiles.full_name)), el("p", {}, o.profiles.email),
        el("p", {}, el("a", { href: "orders.html?customer=" + o.customer_id }, n.error ? "See their orders" : A.plural(n.count, "order") + " in total")), el("p", {}, "Notes: " + (o.notes || "None")));
      $("orderGrid").hidden = false;
    }
    async function run(name, args, done) {
      var bs = document.querySelectorAll("#actions button, #save"); bs.forEach(function (b) { b.disabled = true; }); A.show($("ok"), ""); fail(null);
      var x = await A.db.rpc(name, args);
      if (x.error) { bs.forEach(function (b) { b.disabled = false; }); fail(x.error); return; }
      await load(); A.show($("ok"), done);
    }
    function move() { var s = o.status === "Pending" ? "Confirmed" : "Completed"; run("set_order_status", { p_order_id: o.id, p_status: s }, "The order is now " + s.toLowerCase() + "."); }
    async function cancel() { if (await A.ask("Cancel order " + o.order_number + "?", "The customer will see it as cancelled. This cannot be undone.", "Yes, cancel order", "Keep order")) run("cancel_order", { p_order_id: o.id }, "The order is cancelled."); }
    $("tripForm").addEventListener("submit", function (e) {
      e.preventDefault();
      if (!end.get()) { A.fieldError("end", "Please choose a return date."); $("end").focus(); return; }
      if (start.get() === o.start_date && end.get() === o.end_date && +$("travellers").value === o.travellers) { A.show($("ok"), "Nothing has changed."); return; }
      run("update_order", { p_order_id: o.id, p_start: start.get(), p_end: end.get(), p_travellers: +$("travellers").value, p_version: o.version }, "The changes are saved.");
    });
    return load();
  };

  /* ---------- destinations ---------- */
  pages.destinations = async function () {
    var x = await A.db.from("destinations").select("id, name, price_per_night, max_travellers, active").order("name");
    fail(x.error); if (x.error) return;
    $("list").replaceChildren.apply($("list"), x.data.map(function (d) {
      var p = "price" + d.id, m = "max" + d.id, a = "active" + d.id;
      function num(id, label, v, max) { return el("div", { class: "field" }, el("label", { for: id }, label, el("span", { class: "sr-only" }, " for " + d.name)), el("input", { id: id, type: "number", min: 1, max: max, step: 1, value: v, inputmode: "numeric", "aria-describedby": id + "-error" }), el("p", { class: "error", id: id + "-error", hidden: true })); }
      var box = el("input", { type: "checkbox", id: a }); box.checked = d.active;
      var save = el("button", { type: "submit", class: "btn btn-sm" }, "Save", el("span", { class: "sr-only" }, " " + d.name));
      return el("form", { class: "panel dest-row", novalidate: true, on: { submit: async function (e) {
        e.preventDefault(); A.show($("ok"), ""); fail(null);
        var price = Number($(p).value), max = Number($(m).value);
        var ok1 = A.fieldError(p, Number.isInteger(price) && price >= 1 && price <= 100000 ? "" : "Use a whole number from 1 to 100,000.");
        var ok2 = A.fieldError(m, Number.isInteger(max) && max >= 1 && max <= 50 ? "" : "Use a whole number from 1 to 50.");
        if (!ok1 || !ok2) { $(ok1 ? m : p).focus(); return; }
        save.disabled = true;
        /* Matching the old values means another admin's change is never overwritten silently. */
        var r = await A.db.from("destinations").update({ price_per_night: price, max_travellers: max, active: box.checked })
          .eq("id", d.id).eq("price_per_night", d.price_per_night).eq("max_travellers", d.max_travellers).eq("active", d.active).select("price_per_night, max_travellers, active");
        save.disabled = false;
        if (r.error) return fail(r.error);
        if (!r.data.length) { A.show($("pageError"), d.name + " was changed by someone else. Reload the page and try again."); return; }
        Object.assign(d, r.data[0]); A.show($("ok"), d.name + " is saved.");
      } } }, el("h2", {}, d.name), num(p, "USD per night", d.price_per_night, 100000), num(m, "Max travellers", d.max_travellers, 50),
        el("div", { class: "check" }, box, el("label", { for: a }, "On", el("span", { class: "sr-only" }, ": " + d.name + " can be booked"))), save);
    }));
  };

  /* ---------- customers ---------- */
  pages.customers = function () {
    var page = 1, turn = 0;
    function fresh() { page = 1; load(); }
    $("custFilter").addEventListener("submit", function (e) { e.preventDefault(); fresh(); }); $("q").addEventListener("input", wait(fresh));
    async function load() {
      var mine = ++turn, x = await A.db.rpc("admin_customers", { p_search: $("q").value, p_page: page });
      if (mine !== turn) return;
      fail(x.error); if (x.error) return;
      var total = x.data.length ? x.data[0].result_count : 0;
      $("count").textContent = A.plural(total, "customer") + " found";
      $("list").replaceChildren(total ? A.table("Customers", ["Name", "Email", "Joined", "Orders", th("Open")], x.data.map(function (c) {
        return el("tr", {}, el("td", {}, c.full_name), el("td", {}, c.email), el("td", { class: "nowrap" }, A.when(c.created_at)), el("td", {}, String(c.order_count)),
          el("td", {}, el("a", { class: "open", href: "orders.html?customer=" + c.id, "aria-label": "See orders from " + c.full_name }, "See orders")));
      })) : el("p", { class: "panel empty" }, "No customers match."));
      A.pager($("pages"), page, total, function (n) { page = n; load(); });
    }
    return load();
  };

  (async function () {
    await A.need("admin");
    await pages[document.body.dataset.page]();
    $("gate").hidden = true; $("app").hidden = false;
  })();
})();
