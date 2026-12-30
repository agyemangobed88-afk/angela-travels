# Angela Travels

Travel blog with customer accounts, trip booking and an admin area. Plain HTML, CSS and JavaScript on Vercel, with accounts and data in Supabase.

| Folder | What is in it |
|---|---|
| `*.html`, `admin/` | The pages |
| `css/`, `js/` | Styles and scripts. `js/supabase.js` is the Supabase library, version 2.121.0 |
| `images/`, `media/`, `fonts/` | Photos and logo (.jpg, .svg), videos and captions (.mp4, .vtt), fonts (.woff2) |
| `supabase/migrations/` | The whole database: tables, access rules and order functions |
| `tests/` | `run.sh` attacks the database rules and clicks through the pages on a local copy |
| `docs/SUPPORT.md` | What to do when something goes wrong |
| `STATE.md` | What is done and what is left |

`js/config.js` holds the project URL and the publishable key. Both are safe to publish. Never add the secret key or the database password.

## Make an admin

1. Create an account on the site.
2. In Supabase open Table Editor, `profiles`, and change that person's `role` to `admin`.
3. Log out and log in again.
