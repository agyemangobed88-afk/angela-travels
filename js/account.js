/* Create account and log in. */
(function () {
  "use strict";
  var A = window.AT, $ = A.$;
  var next = A.safeNext(new URLSearchParams(location.search).get("next"));
  var emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  if (next) document.querySelectorAll("[data-keep-next]").forEach(function (a) { a.href += "?next=" + encodeURIComponent(next); });

  function leave(who) {
    var home = who.role === "admin" ? "admin/index.html" : "my-orders.html";
    var fits = next && (who.role === "admin") === (next.indexOf("admin/") === 0);
    location.replace(fits ? next : home);
  }
  function checkEmail() {
    var v = $("email").value.trim();
    return A.fieldError("email", !v ? "Please enter your email address." : !emailRe.test(v) ? "Please enter a valid email address, for example name@example.com." : "");
  }
  function firstBad(ids) { var b = ids.find(function (i) { return $(i).classList.contains("invalid"); }); if (b) $(b).focus(); return !!b; }
  A.me().then(function (w) { if (w) leave(w); }).catch(function () {});

  var login = $("loginForm"), reg = $("registerForm");

  if (login) {
    if (next) A.show($("loginNote"), next.indexOf("book") === 0 ? "Log in to place your order. Your trip details are kept." : "Please log in to see that page.");
    login.addEventListener("submit", async function (e) {
      e.preventDefault(); A.show($("formError"), "");
      checkEmail(); A.fieldError("password", $("password").value ? "" : "Please enter your password.");
      if (firstBad(["email", "password"])) return;
      var b = login.querySelector("[type=submit]"); b.disabled = true;
      var r = await A.db.auth.signInWithPassword({ email: $("email").value.trim(), password: $("password").value });
      if (r.error) {
        b.disabled = false; $("password").value = "";
        A.show($("formError"), r.error.code === "invalid_credentials" ? "Email or password is incorrect."
          : r.error.code === "email_not_confirmed" ? "Please open the link in the email we sent you, then log in." : A.message(r.error));
        $("password").focus(); return;
      }
      var p = await A.db.from("profiles").select("role").eq("id", r.data.user.id).maybeSingle();
      if (p.error || !p.data) { b.disabled = false; await A.db.auth.signOut({ scope: "local" }); A.show($("formError"), A.message(p.error)); return; }
      leave(p.data);
    });
  }

  if (reg) reg.addEventListener("submit", async function (e) {
    e.preventDefault(); A.show($("formError"), ""); A.show($("formOk"), "");
    var pw = $("password").value, again = $("confirmPassword").value;
    A.fieldError("fullName", $("fullName").value.trim() ? "" : "Please enter your full name.");
    checkEmail();
    A.fieldError("password", !pw ? "Please choose a password." : pw.length < 8 ? "Use at least 8 characters." : "");
    A.fieldError("confirmPassword", !again ? "Please type the password again." : again !== pw ? "The two passwords do not match." : "");
    if (firstBad(["fullName", "email", "password", "confirmPassword"])) return;
    var b = reg.querySelector("[type=submit]"); b.disabled = true;
    var r = await A.db.auth.signUp({ email: $("email").value.trim(), password: pw, options: { data: { full_name: $("fullName").value.trim() } } });
    if (r.error) {
      b.disabled = false;
      if (r.error.code === "weak_password") { A.fieldError("password", "Please choose a stronger password."); $("password").focus(); }
      else if (r.error.code === "email_address_invalid") { A.fieldError("email", "This email address cannot be used. Try another one."); $("email").focus(); }
      else A.show($("formError"), r.error.code === "user_already_exists" ? "We could not create this account. If you already have one, log in instead." : A.message(r.error));
      return;
    }
    if (r.data.session) return leave({ role: "customer" });
    reg.reset(); b.disabled = false; /* only when Confirm email is on in Supabase */
    A.show($("formOk"), "Check your email and open the link we sent. Then log in.");
  });
})();
