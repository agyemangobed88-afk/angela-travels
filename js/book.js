/* Book a trip. The price shown here is a preview: the database works out the real total. */
(function () {
  "use strict";
  var A = window.AT, $ = A.$, el = A.el, KEY = "at-booking";
  var PLACES = { hongkong: "Hong Kong", macau: "Macau", newzealand: "New Zealand", rome: "Rome, Italy", madrid: "Madrid, Spain", moscow: "Moscow, Russia" };
  var dests = [], who = null, requestId = crypto.randomUUID(), start, end;

  function dest() { return dests.find(function (d) { return String(d.id) === $("destination").value; }); }
  function range() { return [start.get(), end.get()]; }
  function firstDay() { return A.addDays(A.today(), 1); }
  function changed() { requestId = crypto.randomUUID(); A.show($("formError"), ""); summary(); }

  start = A.datePicker("startDate", { min: firstDay, open: firstDay, range: range, pick: function (iso) {
    if (end.get() && end.get() <= iso) end.set("");
    A.fieldError("startDate", ""); changed();
  } });
  end = A.datePicker("endDate", { min: function () { return A.addDays(start.get() || firstDay(), 1); }, max: function () { return start.get() ? A.addDays(start.get(), 365) : ""; },
    range: range, pick: function () { A.fieldError("endDate", ""); changed(); } });

  function travellers(keep) {
    var d = dest(), s = $("travellers"); s.replaceChildren(); s.disabled = !d;
    if (!d) { s.append(el("option", { value: "" }, "Choose a destination first")); return; }
    for (var i = 1; i <= d.max_travellers; i++) s.append(el("option", { value: i }, String(i)));
    s.value = String(Math.min(Math.max(1, +keep || 1), d.max_travellers));
  }
  function summary() {
    var d = dest(), a = start.get(), b = end.get(), n = +$("travellers").value, box = $("summary");
    box.replaceChildren(el("p", {}, el("strong", {}, d ? d.name : "Choose a destination")));
    box.append(el("p", {}, a && b ? A.range(a, b) : a ? "From " + A.date(a) + ". Choose a return date" : "Choose your dates"));
    if (a && b && n) box.append(el("p", {}, A.plural(A.nights(a, b), "night") + " x " + A.plural(n, "traveller")));
    if (d) box.append(el("p", {}, A.money(d.price_per_night) + " per night, each"));
    box.append(el("p", { class: "total" }, d && a && b && n ? A.money(A.nights(a, b) * n * d.price_per_night) : "– USD"));
  }
  $("destination").addEventListener("change", function () { travellers($("travellers").value); A.fieldError("destination", ""); changed(); });
  $("travellers").addEventListener("change", changed);
  $("notes").addEventListener("input", function () { requestId = crypto.randomUUID(); });

  function valid() {
    var a = start.get(), b = end.get(), d = dest(), n = +$("travellers").value;
    A.fieldError("destination", d ? "" : "Please choose a destination.");
    A.fieldError("startDate", !a ? "Please choose a departure date." : a <= A.today() ? "The departure date must be after today." : "");
    A.fieldError("endDate", !b ? "Please choose a return date." : a && b <= a ? "The return date must be after the departure date." : "");
    A.fieldError("travellers", !d || (n >= 1 && n <= d.max_travellers) ? "" : "Choose between 1 and " + d.max_travellers + ".");
    var bad = ["destination", "startDate", "endDate", "travellers"].find(function (i) { return $(i).classList.contains("invalid"); });
    if (bad) $(bad).focus();
    return !bad;
  }

  $("bookForm").addEventListener("submit", async function (e) {
    e.preventDefault(); if (!valid()) return;
    var btn = $("placeBtn"); btn.disabled = true; A.show($("formError"), "");
    try { who = await A.me(); } catch (err) { btn.disabled = false; A.show($("formError"), A.message(err)); return; }
    if (!who) {
      try { sessionStorage.setItem(KEY, JSON.stringify({ d: $("destination").value, a: start.get(), b: end.get(), t: $("travellers").value, n: $("notes").value })); } catch (err) {}
      location.href = "login.html?next=book.html"; return;
    }
    var r = await A.db.rpc("place_order", { p_destination_id: dest().id, p_start: start.get(), p_end: end.get(),
      p_travellers: +$("travellers").value, p_notes: $("notes").value, p_request_id: requestId });
    btn.disabled = false;
    if (r.error) { A.show($("formError"), A.message(r.error)); return; }
    var o = r.data;
    $("done").replaceChildren(el("h2", {}, "Order " + o.order_number + " is saved"),
      el("p", {}, dest().name + ", " + A.range(o.start_date, o.end_date) + ", " + A.plural(o.travellers, "traveller") + ". Total: " + A.money(o.total) + "."),
      el("p", {}, "It is Pending until Angela's team confirms it."),
      el("div", { class: "cta" }, el("a", { class: "btn", href: "my-orders.html#" + o.order_number }, "See my order"), el("a", { class: "btn btn-outline", href: "book.html" }, "Book another trip")));
    $("bookForm").hidden = true; $("bookNote").hidden = true; $("done").hidden = false; $("done").focus();
  });

  (async function () {
    var r = await A.db.from("destinations").select("id, name, price_per_night, max_travellers").eq("active", true).order("name");
    var s = $("destination");
    if (r.error) { s.replaceChildren(el("option", { value: "" }, "Not available")); A.show($("formError"), "We could not load the destinations. Check your connection and reload the page."); $("placeBtn").disabled = true; return; }
    dests = r.data; s.replaceChildren(el("option", { value: "" }, dests.length ? "Choose a destination" : "No destinations can be booked now")); s.disabled = false;
    dests.forEach(function (d) { s.append(el("option", { value: d.id }, d.name)); });

    var draft = null;
    try { draft = JSON.parse(sessionStorage.getItem(KEY)); } catch (e) {}
    var place = PLACES[new URLSearchParams(location.search).get("place")];
    var iso = /^\d{4}-\d\d-\d\d$/;
    if (place) {
      var hit = dests.find(function (d) { return d.name === place; });
      if (hit) s.value = String(hit.id); else A.show($("bookNote"), place + " cannot be booked at the moment. Please choose another place.");
      travellers(1);
    } else if (draft) {
      if (dests.some(function (d) { return String(d.id) === String(draft.d); })) s.value = String(draft.d);
      travellers(draft.t);
      if (iso.test(draft.a) && draft.a > A.today()) { start.set(draft.a); if (iso.test(draft.b) && draft.b > draft.a) end.set(draft.b); }
      $("notes").value = String(draft.n || "").slice(0, 500);
    }
    try { who = await A.me(); } catch (e) {}
    if (who) { try { sessionStorage.removeItem(KEY); } catch (e) {} }
    if (who && who.role === "admin") { A.show($("bookNote"), "You are logged in as an admin. Only customers can place orders."); $("placeBtn").disabled = true; }
    summary();
  })();
  summary();
})();
