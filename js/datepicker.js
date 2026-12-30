/* A small calendar that opens under its field. Works with mouse, touch and keyboard:
   arrows move a day or week, Page Up/Down a month, Home/End the week, Enter picks, Escape closes. */
(function () {
  "use strict";
  var A = window.AT, el = A.el;
  var FULL = "January February March April May June July August September October November December".split(" ");
  var DAYS = "Monday Tuesday Wednesday Thursday Friday Saturday Sunday".split(" ");
  function dow(iso) { return (new Date(iso + "T00:00:00Z").getUTCDay() + 6) % 7; }
  function addMonths(iso, n) {
    var y = +iso.slice(0, 4), m = +iso.slice(5, 7) - 1 + n, d = +iso.slice(8);
    var last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    return new Date(Date.UTC(y, m, Math.min(d, last))).toISOString().slice(0, 10);
  }

  /* opts: min(), max(), range() -> [start, end], open() -> first date shown, pick(iso) */
  window.AT.datePicker = function (id, opts) {
    var btn = A.$(id), box = btn.closest(".date-field"), value = "", cal = null, cursor = "";
    function limit(k) { return opts[k] ? opts[k]() : ""; }
    function off(iso) { var a = limit("min"), b = limit("max"); return !!((a && iso < a) || (b && iso > b)); }
    function clamp(iso) { var a = limit("min"), b = limit("max"); return a && iso < a ? a : b && iso > b ? b : iso; }
    function set(iso) { value = iso || ""; btn.textContent = value ? A.date(value) : "Choose a date"; btn.classList.toggle("blank", !value); }
    function close(focus) {
      if (!cal) return;
      cal.remove(); cal = null; btn.setAttribute("aria-expanded", "false"); if (focus) btn.focus();
    }
    function move(iso) { cursor = clamp(iso); draw(); cal.querySelector("[tabindex='0']").focus(); }
    function draw() {
      var first = cursor.slice(0, 8) + "01", r = opts.range ? opts.range() : ["", ""], rows = [], d = A.addDays(first, -dow(first));
      var next = addMonths(first, 1);
      while (d < next) {
        var tr = el("tr");
        for (var i = 0; i < 7; i++) {
          var td = el("td");
          if (d >= first && d < next) {
            var sel = d === value || d === r[0] || d === r[1];
            if (sel) td.className = "sel"; else if (r[0] && r[1] && d > r[0] && d < r[1]) td.className = "in";
            (function (iso) {
              td.append(el("button", { type: "button", disabled: off(iso), tabindex: iso === cursor ? "0" : "-1", "aria-pressed": String(iso === value),
                "aria-label": DAYS[dow(iso)] + " " + (+iso.slice(8)) + " " + FULL[iso.slice(5, 7) - 1] + " " + iso.slice(0, 4),
                on: { click: function () { set(iso); close(true); opts.pick(iso); } } }, String(+iso.slice(8))));
            })(d);
          }
          tr.append(td); d = A.addDays(d, 1);
        }
        rows.push(tr);
      }
      var min = limit("min"), max = limit("max"), before = A.addDays(first, -1);
      function arrow(label, sign, n, dis) {
        return el("button", { type: "button", "aria-label": label, disabled: dis, on: { click: function () {
          cursor = clamp(addMonths(cursor, n)); draw();
          var b = cal.querySelectorAll(".cal-top button")[n < 0 ? 0 : 1]; (b.disabled ? cal.querySelector("[tabindex='0']") : b).focus();
        } } }, sign);
      }
      cal.replaceChildren(
        el("div", { class: "cal-top" }, arrow("Previous month", "‹", -1, !!min && before < min),
          el("span", { "aria-live": "polite" }, FULL[first.slice(5, 7) - 1] + " " + first.slice(0, 4)),
          arrow("Next month", "›", 1, !!max && next > max)),
        el("table", {}, el("thead", {}, el("tr", {}, DAYS.map(function (n) { return el("th", { scope: "col", abbr: n }, n.slice(0, 2)); }))), el("tbody", {}, rows)));
    }
    function open() {
      cursor = clamp(value || (opts.open && opts.open()) || A.today());
      cal = el("div", { class: "cal", role: "dialog", "aria-label": A.$(id + "-label").textContent.replace("*", "").trim() });
      cal.addEventListener("keydown", function (e) {
        var k = e.key, day = e.target.closest("td"), to = null;
        if (k === "Escape") { e.preventDefault(); e.stopPropagation(); close(true); return; }
        if (!day) return;
        if (k === "ArrowLeft") to = A.addDays(cursor, -1); if (k === "ArrowRight") to = A.addDays(cursor, 1);
        if (k === "ArrowUp") to = A.addDays(cursor, -7); if (k === "ArrowDown") to = A.addDays(cursor, 7);
        if (k === "PageUp") to = addMonths(cursor, -1); if (k === "PageDown") to = addMonths(cursor, 1);
        if (k === "Home") to = A.addDays(cursor, -dow(cursor)); if (k === "End") to = A.addDays(cursor, 6 - dow(cursor));
        if (to) { e.preventDefault(); move(to); }
      });
      btn.after(cal); btn.setAttribute("aria-expanded", "true"); draw();
      if (cal.getBoundingClientRect().right > document.documentElement.clientWidth - 8) cal.classList.add("right");
      cal.querySelector("[tabindex='0']").focus();
    }
    btn.addEventListener("click", function () { cal ? close(true) : open(); });
    document.addEventListener("pointerdown", function (e) { if (cal && !box.contains(e.target)) close(false); });
    box.addEventListener("focusout", function (e) { if (cal && e.relatedTarget && !box.contains(e.relatedTarget)) close(false); });
    set("");
    return { get: function () { return value; }, set: set };
  };
})();
