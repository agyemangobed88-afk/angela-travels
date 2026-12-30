/* Shared by every page: the database connection, who is logged in, and small helpers. */
(function () {
  "use strict";
  var root = document.body.classList.contains("admin") ? "../" : "";

  /* Every request stops after 15 seconds instead of hanging. */
  function timedFetch(url, opts) {
    opts = opts || {};
    var c = new AbortController();
    var t = setTimeout(function () { c.abort(); }, 15000);
    if (opts.signal) opts.signal.addEventListener("abort", function () { c.abort(); });
    return fetch(url, Object.assign({}, opts, { signal: c.signal })).finally(function () { clearTimeout(t); });
  }
  var db = window.supabase.createClient(window.AT_CONFIG.url, window.AT_CONFIG.key, { global: { fetch: timedFetch } });

  /* ---------- helpers ---------- */
  function $(id) { return document.getElementById(id); }
  /* Builds elements with textContent, so names and notes can never run as code. */
  function el(tag, attrs) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      var v = attrs[k];
      if (v === false || v === null || v === undefined) return;
      if (k === "on") Object.keys(v).forEach(function (e) { n.addEventListener(e, v[e]); });
      else n.setAttribute(k, v === true ? "" : v);
    });
    for (var i = 2; i < arguments.length; i++) {
      [].concat(arguments[i]).forEach(function (c) { if (c !== null && c !== undefined) n.append(c); });
    }
    return n;
  }
  var MONTHS = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");
  function today() { return new Date().toISOString().slice(0, 10); } /* UTC, the same as the database */
  function addDays(iso, n) { var d = new Date(iso + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
  function nights(a, b) { return Math.round((Date.parse(b) - Date.parse(a)) / 864e5); }
  function parts(iso) { var p = iso.split("-"); return { y: p[0], m: MONTHS[p[1] - 1], d: String(+p[2]) }; }
  function date(iso) { var p = parts(iso); return p.d + " " + p.m + " " + p.y; }
  function range(a, b) {
    var x = parts(a), y = parts(b);
    if (x.y !== y.y) return date(a) + " to " + date(b);
    return (x.m === y.m ? x.d : x.d + " " + x.m) + " to " + date(b);
  }
  function when(ts) { return new Date(ts).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }); }
  function money(n) { return Number(n).toLocaleString("en-US") + " USD"; }
  function plural(n, w) { return n + " " + w + (n === 1 ? "" : "s"); }
  function status(s) { return el("span", { class: "status " + s }, s); }

  /* Messages written in our own database functions are safe to show. Anything else is not. */
  function message(err) {
    if (err && err.code === "P0001") return err.message;
    if (err && err.code === "42501" && !/permission denied|row-level/i.test(err.message)) return err.message;
    if (err && (err.code === "PGRST301" || err.code === "PGRST303" || err.status === 401)) return "Your session has ended. Please log in again.";
    if (err && err.status === 429) return "Too many tries. Please wait a few minutes and try again.";
    return "Something went wrong. Check your connection and try again.";
  }
  function show(node, text) { node.textContent = text || ""; node.hidden = !text; }
  function fieldError(id, msg) {
    var f = $(id); show($(id + "-error"), msg);
    f.classList.toggle("invalid", !!msg); f.setAttribute("aria-invalid", msg ? "true" : "false");
    return !msg;
  }
  async function ask(title, text, yes, no) {
    return new Promise(function (done) {
      var d = el("dialog", { "aria-labelledby": "askT" }, el("h2", { id: "askT" }, title), el("p", {}, text),
        el("div", { class: "cta" },
          el("button", { type: "button", class: "btn btn-outline", autofocus: true, on: { click: function () { d.close("no"); } } }, no),
          el("button", { type: "button", class: "btn btn-danger", on: { click: function () { d.close("yes"); } } }, yes)));
      d.addEventListener("close", function () { d.remove(); done(d.returnValue === "yes"); });
      document.body.append(d); d.showModal();
    });
  }
  function pager(box, page, total, go) {
    var pages = Math.ceil(total / 10); box.replaceChildren();
    if (pages < 2) return;
    function b(label, n, off, cur) {
      box.append(el("button", { type: "button", disabled: off, "aria-current": cur ? "page" : null, "aria-label": /^\d+$/.test(label) ? "Page " + label : null, on: { click: function () { go(n); } } }, label));
    }
    b("Previous", page - 1, page <= 1);
    for (var i = 1; i <= pages; i++) {
      if (i === 1 || i === pages || Math.abs(i - page) < 3) b(String(i), i, false, i === page);
      else if (Math.abs(i - page) === 3) box.append(el("span", { "aria-hidden": "true" }, "…"));
    }
    b("Next", page + 1, page >= pages);
  }
  function table(label, heads, rows) {
    return el("div", { class: "table-wrap", tabindex: "0", role: "region", "aria-label": label },
      el("table", {}, el("thead", {}, el("tr", {}, heads.map(function (h) { return h.tagName === "TH" ? h : el("th", { scope: "col" }, h); }))), el("tbody", {}, rows)));
  }

  /* ---------- who is logged in ---------- */
  var mePromise = null;
  async function loadMe() {
    var s = await db.auth.getSession();
    if (!s.data.session) return null;
    var r = await db.from("profiles").select("id, full_name, email, role").eq("id", s.data.session.user.id).maybeSingle();
    if (r.error) {
      if (r.status !== 401) throw r.error;
      await db.auth.signOut({ scope: "local" }); return null;
    }
    if (!r.data) { await db.auth.signOut({ scope: "local" }); return null; } /* the account was deleted */
    return r.data;
  }
  function me() { return mePromise || (mePromise = loadMe()); }

  function paint(role) {
    document.querySelectorAll("[data-show-for]").forEach(function (n) { n.hidden = n.dataset.showFor.split(" ").indexOf(role) < 0; });
    document.querySelectorAll("[data-hide-for]").forEach(function (n) { n.hidden = n.dataset.hideFor.split(" ").indexOf(role) > -1; });
  }

  /* Only addresses on this list can follow a log in, so a link cannot send people to another site. */
  function safeNext(v) {
    return /^((book|my-orders)\.html|admin\/(index|orders|order|destinations|customers)\.html)(\?[\w=&%.-]*)?(#[\w-]*)?$/.test(v || "") ? v : "";
  }
  function here() { return (root ? "admin/" : "") + (location.pathname.split("/").pop() || "index.html") + location.search + location.hash; }

  /* Sends the wrong person away. Returns their profile, or never returns. The database checks again. */
  async function need(role) {
    var gate = $("gate"), who;
    try { who = await me(); } catch (e) {
      gate.textContent = "We could not check your account. Check your connection and reload the page.";
      return new Promise(function () {});
    }
    if (who && who.role === role) return who;
    location.replace(!who ? root + "login.html?next=" + encodeURIComponent(here()) : who.role === "admin" ? root + "admin/index.html" : root + "my-orders.html");
    return new Promise(function () {});
  }

  document.querySelectorAll("[data-logout]").forEach(function (b) {
    b.addEventListener("click", async function () {
      b.disabled = true;
      try { sessionStorage.clear(); } catch (e) {}
      await db.auth.signOut({ scope: "local" });
      location.href = root + "index.html";
    });
  });
  me().then(function (w) { paint(w ? w.role : "visitor"); }).catch(function () { paint("visitor"); });
  /* A page restored by the Back button after log out must not show old data. */
  window.addEventListener("pageshow", function (e) { if (e.persisted) location.reload(); });

  window.AT = { db: db, $: $, el: el, today: today, addDays: addDays, nights: nights, date: date, range: range, when: when, money: money, plural: plural,
    status: status, message: message, show: show, fieldError: fieldError, ask: ask, pager: pager, table: table, me: me, need: need, safeNext: safeNext };
})();
