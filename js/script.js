/* Angela Travels: menu, slideshow, filters, gallery and demo forms */
(function () {
  "use strict";
  var root = document.documentElement;
  var store = {
    get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  };
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------- accessibility bar ---------- */
  var sizes = { small: "Small", normal: "Normal", large: "Large", xl: "Extra large" };
  var sizeOrder = ["small", "normal", "large", "xl"];
  function applySize(s) {
    root.classList.remove("text-small", "text-large", "text-xl");
    if (s !== "normal") root.classList.add("text-" + s);
    var label = document.getElementById("sizeLabel");
    if (label) label.textContent = sizes[s];
    document.querySelectorAll("[data-size]").forEach(function (b) {
      b.setAttribute("aria-pressed", String(b.dataset.size === s));
    });
  }
  function applyToggle(cls, on, btnId) {
    root.classList.toggle(cls, on);
    var b = document.getElementById(btnId);
    if (b) b.setAttribute("aria-pressed", String(on));
  }
  var size = store.get("at-size") || "normal";
  var dark = store.get("at-dark");
  dark = dark === null ? window.matchMedia("(prefers-color-scheme: dark)").matches : dark === "1";
  var contrast = store.get("at-contrast") === "1";
  applySize(size);
  applyToggle("dark", dark, "darkBtn");
  applyToggle("contrast", contrast, "contrastBtn");

  document.querySelectorAll("[data-size]").forEach(function (b) {
    b.addEventListener("click", function () {
      var s = b.dataset.size;
      if (s === "down") s = sizeOrder[Math.max(0, sizeOrder.indexOf(size) - 1)];
      if (s === "up") s = sizeOrder[Math.min(3, sizeOrder.indexOf(size) + 1)];
      size = s; store.set("at-size", s); applySize(s);
    });
  });
  var darkBtn = document.getElementById("darkBtn");
  if (darkBtn) darkBtn.addEventListener("click", function () {
    dark = !dark; store.set("at-dark", dark ? "1" : "0"); applyToggle("dark", dark, "darkBtn");
  });
  var contrastBtn = document.getElementById("contrastBtn");
  if (contrastBtn) contrastBtn.addEventListener("click", function () {
    contrast = !contrast; store.set("at-contrast", contrast ? "1" : "0"); applyToggle("contrast", contrast, "contrastBtn");
  });

  /* ---------- menu + dropdown ---------- */
  var toggle = document.querySelector(".menu-toggle");
  var nav = document.getElementById("site-nav");
  if (toggle && nav) toggle.addEventListener("click", function () {
    var open = nav.classList.toggle("open");
    toggle.setAttribute("aria-expanded", String(open));
  });
  document.querySelectorAll(".dd").forEach(function (dd) {
    var btn = dd.querySelector(".dd-btn");
    function set(open) { dd.classList.toggle("open", open); btn.setAttribute("aria-expanded", String(open)); }
    btn.addEventListener("click", function (e) { e.stopPropagation(); set(!dd.classList.contains("open")); });
    dd.addEventListener("keydown", function (e) { if (e.key === "Escape") { set(false); btn.focus(); } });
    dd.addEventListener("focusout", function (e) { if (!dd.contains(e.relatedTarget)) set(false); });
    document.addEventListener("click", function () { set(false); });
  });

  /* ---------- slideshow ---------- */
  var show = document.querySelector("[data-slideshow]");
  if (show) {
    var slides = show.querySelectorAll(".slide");
    var dots = show.querySelectorAll(".dots button");
    var counter = show.querySelector(".counter");
    var pauseBtn = show.querySelector(".pause");
    var i = 0, timer = null, playing = !reduceMotion;
    function go(n) {
      i = (n + slides.length) % slides.length;
      slides.forEach(function (s, k) { s.classList.toggle("active", k === i); s.setAttribute("aria-hidden", String(k !== i)); });
      dots.forEach(function (d, k) { d.setAttribute("aria-current", String(k === i)); });
      counter.textContent = "0" + (i + 1) + " / 0" + slides.length;
    }
    function start() { stop(); timer = setInterval(function () { go(i + 1); }, 5000); }
    function stop() { if (timer) clearInterval(timer); timer = null; }
    function setPlaying(p) {
      playing = p; pauseBtn.textContent = p ? "Pause" : "Play";
      pauseBtn.setAttribute("aria-label", p ? "Pause slideshow" : "Play slideshow");
      p ? start() : stop();
    }
    dots.forEach(function (d, k) { d.addEventListener("click", function () { go(k); if (playing) start(); }); });
    pauseBtn.addEventListener("click", function () { setPlaying(!playing); });
    go(0); setPlaying(playing);
  }

  /* ---------- card filter (destinations, gallery) ---------- */
  document.querySelectorAll("[data-filter-group]").forEach(function (group) {
    var target = document.getElementById(group.dataset.filterGroup);
    var status = document.getElementById(group.dataset.status);
    group.querySelectorAll("button").forEach(function (b) {
      b.addEventListener("click", function () {
        group.querySelectorAll("button").forEach(function (x) { x.setAttribute("aria-pressed", String(x === b)); });
        var f = b.dataset.filter, n = 0;
        target.querySelectorAll("[data-tags]").forEach(function (item) {
          var ok = f === "all" || item.dataset.tags.split(" ").indexOf(f) > -1;
          item.hidden = !ok; if (ok) n++;
        });
        if (status) status.textContent = n + (n === 1 ? " item shown" : " items shown");
      });
    });
  });

  /* ---------- blog: search, tags, count, pages ---------- */
  var list = document.getElementById("postList");
  if (list) {
    var posts = Array.prototype.slice.call(list.querySelectorAll(".post"));
    var search = document.getElementById("search");
    var tagBtns = document.querySelectorAll("#tagFilter button");
    var count = document.getElementById("postCount");
    var pager = document.getElementById("pager");
    var tag = "all", page = 1, perPage = 2;
    function render() {
      var q = search.value.trim().toLowerCase();
      var matches = posts.filter(function (p) {
        return (tag === "all" || p.dataset.tags === tag) && p.textContent.toLowerCase().indexOf(q) > -1;
      });
      var pages = Math.max(1, Math.ceil(matches.length / perPage));
      if (page > pages) page = pages;
      posts.forEach(function (p) { p.hidden = true; });
      matches.slice((page - 1) * perPage, page * perPage).forEach(function (p) { p.hidden = false; });
      count.textContent = matches.length === 0 ? "No posts match your search. Try another word."
        : matches.length + (matches.length === 1 ? " post found" : " posts found");
      pager.innerHTML = "";
      if (matches.length > perPage) {
        for (var n = 1; n <= pages; n++) {
          var b = document.createElement("button");
          b.type = "button"; b.textContent = n; b.setAttribute("aria-label", "Page " + n);
          if (n === page) b.setAttribute("aria-current", "page");
          (function (n) { b.addEventListener("click", function () { page = n; render(); list.querySelector(".post:not([hidden]) a").focus(); }); })(n);
          pager.appendChild(b);
        }
      }
    }
    search.addEventListener("input", function () { page = 1; render(); });
    document.getElementById("searchForm").addEventListener("submit", function (e) { e.preventDefault(); });
    tagBtns.forEach(function (b) {
      b.addEventListener("click", function () {
        tag = b.dataset.filter; page = 1;
        tagBtns.forEach(function (x) { x.setAttribute("aria-pressed", String(x === b)); });
        render();
      });
    });
    render();
  }

  /* ---------- gallery lightbox ---------- */
  var gal = document.getElementById("gallery");
  var lb = document.getElementById("lightbox");
  if (gal && lb) {
    var lbImg = lb.querySelector("img"), lbCap = lb.querySelector("figcaption");
    var current = 0, opener = null;
    function visible() { return Array.prototype.slice.call(gal.querySelectorAll("figure:not([hidden]) button")); }
    function openAt(n) {
      var items = visible(); current = (n + items.length) % items.length;
      var b = items[current];
      lbImg.src = b.dataset.full; lbImg.alt = b.querySelector("img").alt;
      lbCap.textContent = b.closest("figure").querySelector("figcaption").textContent + " (" + (current + 1) + " of " + items.length + ")";
    }
    gal.addEventListener("click", function (e) {
      var b = e.target.closest("button"); if (!b) return;
      opener = b; openAt(visible().indexOf(b)); lb.hidden = false; lb.querySelector(".lb-close").focus();
      document.body.style.overflow = "hidden";
    });
    function close() { lb.hidden = true; document.body.style.overflow = ""; if (opener) opener.focus(); }
    lb.querySelector(".lb-close").addEventListener("click", close);
    lb.querySelector(".lb-prev").addEventListener("click", function () { openAt(current - 1); });
    lb.querySelector(".lb-next").addEventListener("click", function () { openAt(current + 1); });
    lb.addEventListener("click", function (e) { if (e.target === lb) close(); });
    document.addEventListener("keydown", function (e) {
      if (lb.hidden) return;
      if (e.key === "Escape") close();
      if (e.key === "ArrowLeft") openAt(current - 1);
      if (e.key === "ArrowRight") openAt(current + 1);
      if (e.key === "Tab") { /* keep focus inside */
        var f = lb.querySelectorAll("button"), first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    });
  }

  /* ---------- FAQ ---------- */
  document.querySelectorAll(".faq button").forEach(function (b) {
    b.addEventListener("click", function () {
      var open = b.getAttribute("aria-expanded") === "true";
      b.setAttribute("aria-expanded", String(!open));
      document.getElementById(b.getAttribute("aria-controls")).hidden = open;
    });
  });

  /* ---------- forms ---------- */
  var emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  function setError(field, msg) {
    var err = document.getElementById(field.id + "-error");
    err.textContent = msg; err.hidden = !msg;
    field.classList.toggle("invalid", !!msg);
    field.setAttribute("aria-invalid", msg ? "true" : "false");
  }
  function checkEmail(el) {
    var v = el.value.trim();
    if (!v) return "Please enter your email address.";
    if (!emailRe.test(v)) return "Please enter a valid email address, for example name@example.com.";
    return "";
  }
  function handle(form, rules) {
    var ok = form.querySelector(".success");
    form.addEventListener("submit", function (e) {
      e.preventDefault(); ok.hidden = true;
      var first = null;
      rules.forEach(function (r) {
        var el = form.querySelector("#" + r[0]); var msg = r[1](el);
        setError(el, msg); if (msg && !first) first = el;
      });
      if (first) { first.focus(); return; }
      form.reset();
      form.querySelectorAll(".invalid").forEach(function (x) { x.classList.remove("invalid"); });
      ok.hidden = false;
    });
  }
  var contact = document.getElementById("contactForm");
  if (contact) handle(contact, [
    ["name", function (el) { return el.value.trim() ? "" : "Please enter your name."; }],
    ["email", checkEmail],
    ["subject", function (el) { return el.value ? "" : "Please choose a subject."; }],
    ["message", function (el) {
      var v = el.value.trim();
      if (!v) return "Please write a message.";
      return v.length < 10 ? "Please write at least 10 characters." : "";
    }],
    ["confirm", function (el) { return el.checked ? "" : "Please tick to confirm."; }]
  ]);
  var sub = document.getElementById("subForm");
  if (sub) handle(sub, [["subEmail", checkEmail]]);

  /* ---------- reveal on scroll ---------- */
  if (!reduceMotion && "IntersectionObserver" in window) {
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (en) { if (en.isIntersecting) { en.target.style.opacity = 1; en.target.style.transform = ""; io.unobserve(en.target); } });
    }, { threshold: 0.1 });
    document.querySelectorAll(".card, .panel, .post, .gallery figure").forEach(function (el) {
      el.style.opacity = 0; el.style.transform = "translateY(16px)";
      el.style.transition = "opacity .6s ease, transform .6s ease"; io.observe(el);
    });
  }
})();
