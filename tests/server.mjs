// Local test server: the site with its real security headers, a small stand-in for Supabase sign-in,
// and a proxy to PostgREST. Test use only.
import http from "node:http"; import fs from "node:fs"; import path from "node:path"; import crypto from "node:crypto"; import pg from "pg";
const ROOT = path.resolve(import.meta.dirname, ".."), PORT = 4000, SECRET = "local-test-secret-that-is-at-least-32-chars";
const pool = new pg.Pool({ database: "at" });
const heads = JSON.parse(fs.readFileSync(path.join(ROOT, "vercel.json"))).headers[0].headers;
const b64 = (x) => Buffer.from(x).toString("base64url");
const jwt = (u) => { const h = b64('{"alg":"HS256","typ":"JWT"}') + "." + b64(JSON.stringify({ sub: u.id, role: "authenticated", email: u.email, exp: Math.floor(Date.now() / 1000) + 3600 })); return h + "." + crypto.createHmac("sha256", SECRET).update(h).digest("base64url"); };
const user = (u) => ({ id: u.id, email: u.email, aud: "authenticated", role: "authenticated", app_metadata: {}, user_metadata: u.raw_user_meta_data, created_at: new Date().toISOString() });
const session = (u) => ({ access_token: jwt(u), token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: u.id, user: user(u) });
const TYPES = { html: "text/html; charset=utf-8", css: "text/css", js: "text/javascript", svg: "image/svg+xml", woff2: "font/woff2", vtt: "text/vtt", jpg: "image/jpeg", mp4: "video/mp4" };
http.createServer(async (q, s) => {
  const u = new URL(q.url, "http://localhost"); let body = ""; for await (const c of q) body += c;
  const json = (c, o) => { s.writeHead(c, { "content-type": "application/json", "x-supabase-api-version": "2024-01-01" }); s.end(o ? JSON.stringify(o) : ""); };
  try {
    if (u.pathname.startsWith("/auth/v1/")) {
      const p = u.pathname.slice(9), d = body ? JSON.parse(body) : {};
      if (p === "signup") {
        const r = await pool.query("insert into auth.users(email,raw_user_meta_data,pw) values($1,$2,$3) on conflict do nothing returning *", [d.email, d.data, d.password]);
        return r.rows[0] ? json(200, session(r.rows[0])) : json(422, { code: "user_already_exists", message: "exists" });
      }
      if (p === "token") {
        const r = u.searchParams.get("grant_type") === "password" ? await pool.query("select * from auth.users where email=$1 and pw=$2", [d.email, d.password]) : await pool.query("select * from auth.users where id=$1", [d.refresh_token]);
        return r.rows[0] ? json(200, session(r.rows[0])) : json(400, { code: "invalid_credentials", message: "Invalid login credentials" });
      }
      return json(p === "logout" ? 204 : 404);
    }
    if (u.pathname.startsWith("/rest/v1/")) {
      const h = { ...q.headers }; delete h.host; delete h.apikey; delete h["content-length"]; if (!/^Bearer ey/.test(h.authorization || "")) delete h.authorization;
      const r = http.request({ port: 4001, method: q.method, path: u.pathname.slice(8) + u.search, headers: { ...h, ...(body ? { "content-length": Buffer.byteLength(body) } : {}) } }, (x) => { s.writeHead(x.statusCode, x.headers); x.pipe(s); });
      r.on("error", () => json(502, {})); return r.end(body);
    }
    let f = decodeURIComponent(u.pathname); if (f.endsWith("/")) f += "index.html";
    const file = path.join(ROOT, f), H = Object.fromEntries(heads.map((x) => [x.key, x.value]));
    if (f === "/js/config.js") { s.writeHead(200, { ...H, "content-type": "text/javascript" }); return s.end(`window.AT_CONFIG={url:"http://localhost:${PORT}",key:"local"};`); }
    if (file.startsWith(ROOT) && fs.existsSync(file)) { s.writeHead(200, { ...H, "content-type": TYPES[f.split(".").pop()] || "text/plain" }); return s.end(fs.readFileSync(file)); }
    if (/\.jpg$/.test(f)) { s.writeHead(200, { ...H, "content-type": "image/svg+xml" }); return s.end('<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720"><rect width="1280" height="720" fill="#5b8aa0"/></svg>'); }
    s.writeHead(404, { ...H, "content-type": TYPES.html }); s.end(fs.readFileSync(path.join(ROOT, "404.html")));
  } catch (e) { console.error(e); json(500, {}); }
}).listen(PORT);
