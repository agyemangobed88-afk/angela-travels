# Backend Guardrails

Rules for building the backend of any website or web system, in any language, framework or host. Written for developers and AI coding agents.

## How to use this file

1. Put it in the root of the project. If you use an AI agent, tell it to read this file before every task.
2. Fill in the project profile below. It decides which rules apply.
3. Before each release, work through the release gate in section 14.

**MUST** blocks a release. **SHOULD** needs a written reason to skip. **[V#]** marks a rule based on a video, listed under Sources. Rules without a mark are standard engineering practice added to fill gaps.

### Project profile

```yaml
project:            Angela Travels
purpose:            A travel blog where customers book demo trips and an admin manages the orders.
stack:              HTML, CSS, JavaScript; Supabase (PostgreSQL); Vercel
level:              2
has_accounts:       yes
has_payments:       no
receives_webhooks:  no
is_multi_tenant:    no
has_mobile_app:     no
personal_data:      name, email, booking dates, travellers, notes (made-up data only)
laws_that_apply:    not confirmed; a qualified person must check before any real data is used
```

### Pick a level

| Level | Typical project | Sections that apply |
|---|---|---|
| 1 | Brochure site, portfolio, or blog with at most a contact form | 1, 2, 3, 5, 10, 12, 14 |
| 2 | Accounts, a database, bookings, a shop | Level 1 plus 4, 6, 7, 8, 9, 11 |
| 3 | Many tenants, enterprise buyers, or high traffic | All sections |

Any "yes" in the profile also switches on its matching part of section 13, at every level. A site with accounts or payments is at least level 2.

## 1. Rules for AI agents

- **AI-1 MUST** read this file and the project profile before writing code. If a profile value is missing and affects the design, ask.
- **AI-2 MUST** keep a state file (such as `STATE.md`) listing what is done, what is in progress, the constraints and the decisions made. Read it before every task and update it after. [V18]
- **AI-3 MUST** split large work into chunks of about five to seven steps. Start each chunk in a fresh session with the state file. [V18]
- **AI-4 MUST NOT** invent packages, API methods or settings. Check that each one exists in its official documentation.
- **AI-5 MUST NOT** weaken a security rule, delete a test or silence an error to make something pass.
- **AI-6 MUST** ask a person before deleting data, changing production, running a destructive migration or spending money.
- **AI-7 MUST** report honestly what was tested, what was not, and which rules were skipped.
- **AI-8 MUST** write a support playbook with each feature, covering its likely failures. For login: failed resets, expired tokens and locked accounts. [V4]
- **AI-9 MUST** stop after each chunk, run the tests and give a person a short summary to approve before continuing. [V18]

## 2. Secrets and configuration

- **SEC-1 MUST** keep secrets out of source code, git history, logs, URLs and anything sent to the browser or a mobile app. [V2]
- **SEC-2 MUST** load secrets from environment variables or a secret manager. Commit only an `.env.example` file with empty values.
- **SEC-3 MUST** use different secrets for development, staging and production.
- **SEC-4 MUST** replace any exposed secret immediately. Deleting it from the code is not enough.
- **SEC-5 MUST** stop the app at startup if a required setting is missing.
- **SEC-6 SHOULD** give every key and database user the least access it needs.

## 3. Input, output and transport

- **IO-1 MUST** validate all input on the server for type, length, format and range. Browser checks only help the user.
- **IO-2 MUST** use parameterised queries or a safe query builder. Never join user input into SQL, shell commands or file paths.
- **IO-3 MUST** escape output for the place it appears, to prevent cross-site scripting.
- **IO-4 MUST** use HTTPS everywhere and redirect HTTP to it. [V17]
- **IO-5 MUST** send these headers on every response: [V23]
  - `Content-Security-Policy` that includes `frame-ancestors 'none'`, or `'self'` if you embed your own pages
  - `X-Frame-Options: DENY`, or `SAMEORIGIN` if you used `'self'`. Keep the two headers in agreement
  - `Strict-Transport-Security`, once HTTPS works on every subdomain it covers
  - `X-Content-Type-Options: nosniff`
- **IO-6 MUST** list the exact allowed origins in CORS. Never combine a wildcard or a reflected origin with credentials.
- **IO-7 MUST** protect cookie-based requests that change data against cross-site request forgery.
- **IO-8 MUST** check uploads by size and real content type, give them a new name, and store them where they cannot run as code.
- **IO-9 MUST** limit server requests to user-supplied URLs, and block internal network addresses.
- **IO-10 MUST** rate limit public forms and add spam protection.
- **IO-11 MUST** relax the framing rule only on the specific routes that other sites need to embed, never across the whole site. [V23]

## 4. Identity and access

- **AUTH-1 SHOULD** use a maintained auth provider or library instead of writing your own.
- **AUTH-2 MUST** store passwords with a slow, salted password hash such as Argon2id or bcrypt.
- **AUTH-3 MUST** check permission on the server for every request, including whether this user may access this exact record.
- **AUTH-4 MUST** deny access by default.
- **AUTH-5 MUST** set session cookies to `HttpOnly`, `Secure` and a suitable `SameSite`. Expire sessions, and end them on logout and password change.
- **AUTH-6 MUST** rate limit login, sign-up, password reset and code checks. Do not reveal whether an account exists.
- **AUTH-7 MUST** require multi-factor authentication for administrators, and SHOULD offer it to everyone.
- **AUTH-8 SHOULD** look at context as well as role: device, location, time, IP reputation and how sensitive the data is. Ask for extra proof or refuse when the risk is high. [V20]
- **AUTH-9 SHOULD** check SAML or OIDC single sign-on, SOC 2 status and security documents before choosing a provider, if you plan to sell to large organisations. [V22]
- **AUTH-10 SHOULD** know how you would move to another auth provider, including users and passwords, before you have many customers. [V22]
- **AUTH-11 MUST**, at level 3, verify identity and permission on calls between internal services too. Being inside the network is not proof. [V20]
- **AUTH-12 SHOULD**, at level 3, keep checking risk during a session, such as impossible travel, unusual data volume or attempts to gain more access. Challenge the user or end the session. [V20]

## 5. Dependencies

- **DEP-1 MUST** commit the lock file and install from it in every build. [V6]
- **DEP-2 MUST** run a vulnerability scan (such as `npm audit`) in the build pipeline, and book a monthly review to update what is safe and record what is not. [V6]
- **DEP-3 MUST** fix or formally accept every critical and high finding before release.
- **DEP-4 SHOULD** check that a new package is needed, maintained, correctly spelled and suitably licensed.
- **DEP-5 SHOULD** remove packages that are no longer used.

## 6. API design

- **API-1 MUST** version public APIs from the first release, for example `/v1/`. Put breaking changes in a new version. [V1]
- **API-2 MUST** announce breaking changes, send `Deprecation` and `Sunset` headers with the retirement date, and track use of the old version. Remove it once use reaches zero or the published date has passed. [V1]
- **API-3 MUST** authenticate every endpoint that is not deliberately public.
- **API-4 SHOULD** require an HMAC signature over the body and a timestamp for server-to-server calls that change data. Browsers cannot keep a signing key secret, so protect browser calls with sessions and IO-7. [V1]
- **API-5 MUST** accept an idempotency key where a repeated request could charge, order or send twice.
- **API-6 MUST** use correct status codes and one error format. Never return stack traces or database errors.
- **API-7 MUST** set limits on request rate, body size and page size. Paginate every list.
- **API-8 MUST** return only the fields the caller needs and may see.
- **API-9 SHOULD** describe the API in a machine-readable file, such as OpenAPI, and test against it.

## 7. Database

- **DB-1 MUST** change the schema only through versioned migrations stored in git.
- **DB-2 MUST** enforce data rules in the database with keys, unique constraints and required fields.
- **DB-3 MUST** use a transaction when several writes must succeed or fail together.
- **DB-4 MUST** list the real queries, and index the columns they use to filter, join and sort. Compare speed before and after on realistic data. [V13, V19]
- **DB-5 MUST** select only the columns needed, and avoid running one query per row in a loop. [V19]
- **DB-6 MUST** log queries slower than a set threshold, and review which run most and cost most. [V19]
- **DB-7 MUST** take automatic backups, keep a copy in a separate account or location, and test a restore on a schedule.
- **DB-8 SHOULD** make migrations safe for live traffic: add first, move data, remove later.
- **DB-9 MUST**, when using read replicas, send a user's reads to the primary for a short set time after they write. [V5]
- **DB-10 MUST** detect concurrent edits, for example with a version number on each record, and never drop one silently. Use last-write-wins only where losing an edit is acceptable. [V5]
- **DB-11 MUST**, when using read replicas, monitor lag and send reads to the primary when it passes a set limit. First confirm the primary can carry that load. [V5]
- **DB-12 SHOULD** cache data that is read often and changes rarely. Define how each cached item expires, and never share private data between users. [V11]

## 8. Personal data and deletion

- **DATA-1 MUST** collect only the data the feature needs, and record why it is held and for how long.
- **DATA-2 MUST** keep personal data, passwords, tokens and card details out of logs.
- **DATA-3 MUST** treat account deletion as a process: [V12]
  1. Confirm who the user is and end their sessions.
  2. Follow a map, made before launch, of every place their data lives and what happens to each: orders, messages, uploads, payments, sessions, support tickets, search, analytics and third parties.
  3. Deactivate the account at once, with a short stated retention window (30 days is common).
  4. Permanently delete or anonymise automatically when the window ends. Make sure the whole process fits the legal deadline.
  5. Keep only what the law requires, and record that the deletion happened.
- **DATA-4 MUST** be able to produce, on request, a report of everything held about a person. [V12]
- **DATA-5 MUST** have a qualified person confirm which privacy laws and deadlines apply. Under GDPR, answer a deletion request without undue delay and within one month. The 72-hour limit is for reporting a data breach to the regulator.

## 9. Code structure

Start simple. Add a pattern only when you have the problem it solves. [V24]

| Problem you have | Pattern to use |
|---|---|
| Database code mixed into business rules | Repository |
| Choosing between providers, such as payment gateways | Factory |
| One shared instance of settings or logging | Singleton (use rarely; prefer passing it in) |
| A growing pile of if/else rules | Strategy |
| Many actions follow one event | Observer, or a message queue |
| An object that needs many settings | Builder |
| External APIs with different formats | Adapter |
| Adding caching, logging or access checks around a service | Decorator or middleware |
| Reads and writes need to scale separately | CQRS (only with a proven need) |
| A failing service could take yours down | Circuit breaker, with a fallback response |

- **CODE-1 MUST** keep business rules separate from web, database and third-party code.
- **CODE-2 MUST** set a timeout on every external call.
- **CODE-3 MUST** retry only safe operations, with increasing delays and a limit.
- **CODE-4 SHOULD** move slow work, such as email and reports, to a background queue. Jobs must be safe to run twice.
- **CODE-5 SHOULD** start with one well-organised application, and split it only for a measured reason.

## 10. Testing and delivery

- **TEST-1 MUST** test every critical journey, such as sign-up, login, payment, deletion or the contact form.
- **TEST-2 MUST** test failures too: bad input, no permission, another user's record, a repeated request and a failed service.
- **TEST-3 MUST** run tests, code checks, secret scanning and dependency scanning automatically before merging.
- **TEST-4 MUST** use a staging environment without real personal data at levels 2 and 3. At level 1, a preview build is enough.
- **TEST-5 MUST** have a tested way to roll back.
- **TEST-6 SHOULD** load test at the traffic you expect at peak.

## 11. Monitoring and support

- **OPS-1 MUST** check the service from outside your own infrastructure, from more than one region if you have users in several, and alert a named person when it fails. [V10]
- **OPS-2 MUST** capture errors with the release version and a request ID. [V7, V11]
- **OPS-3 SHOULD** set service targets before launch and alert on them. Know what they mean: 99% uptime allows about 3 days 15 hours of downtime a year, 99.9% about 8 hours 45 minutes, and 99.99% about 52 minutes. [V10]
- **OPS-4 SHOULD** link logs, metrics and traces with a shared request ID, using a vendor-neutral standard such as OpenTelemetry. Aim to trace a failed request in under 60 seconds. [V10]
- **OPS-5 SHOULD** link session replay to error reports, and flag rage clicks (repeated fast clicks on one control) as a design fault. Mask all inputs and personal data, and get consent where required. [V7]
- **OPS-6 MUST** record security events: logins, permission changes, admin actions and deletions.
- **OPS-7 SHOULD** define three support tiers before the first customer: [V4]
  1. Known problem with a documented fix: resolved automatically.
  2. Unknown problem: context is collected and a person decides. The playbook is then updated.
  3. Many users, security or data affected: the incident plan says who is told, what is locked down and how customers are informed.
- **OPS-8 MUST** write a runbook for downtime, data leaks, a lost secret and restoring a backup.
- **OPS-9 MUST** give an AI support agent read-only access by default. It may run only pre-approved, reversible fixes, and every action is logged.
- **OPS-10 SHOULD** slow down releases when the service is missing its targets. [V10]

## 12. Basic reliability for every site

- **BASE-1 MUST** set up an uptime check and a contact who receives the alert.
- **BASE-2 MUST** keep the code, content and domain details backed up.
- **BASE-3 MUST** give more than one trusted person a way to recover the domain, hosting and code accounts, each protected by multi-factor authentication.
- **BASE-4 MUST** show a helpful error page that reveals no technical detail.
- **BASE-5 SHOULD** set a budget alert on every paid service.

## 13. Switch on when needed

### Payments (`has_payments`)

- **PAY-1 MUST** use a payment provider's hosted page or fields. Never store card numbers.
- **PAY-2 MUST** calculate prices on the server. Never trust an amount from the browser.
- **PAY-3 MUST** mark an order paid only after confirmation from the provider's server.
- **PAY-4 SHOULD** compare your orders with the provider's records regularly.
- **PAY-5 SHOULD** settle the business structure, tax registration and a separate bank account with a qualified adviser before taking money. [V15 caption]
- **PAY-6 MUST** publish a refund policy that matches your real terms, and link it at checkout before the customer pays. [V15]
- **PAY-7 MUST** alert on new disputes and on a rising dispute rate, well before the provider's limit. [V15]
- **PAY-8 SHOULD** prepare a dispute response before the first one arrives: transaction logs, proof of delivery, the refund policy as shown, and the reply deadline. [V15]

### Webhooks (`receives_webhooks`)

- **HOOK-1 MUST** verify the signature against the raw request body before doing anything else, using the provider's official library where there is one. [V9]
- **HOOK-2 MUST** reject old timestamps where the provider sends them.
- **HOOK-3 MUST** store each event ID and ignore repeats. [V9]
- **HOOK-4 SHOULD** reply quickly and process the event in the background.
- **HOOK-5 SHOULD** add a hard-to-guess URL and, where the provider publishes its IP addresses, an allow list that you keep up to date. These are extra layers and never replace HOOK-1. [V9]

### Many tenants (`is_multi_tenant`)

- **TEN-1 MUST** put a tenant ID on every tenant-owned record, and take the current tenant from the verified session, never from user input. [V13]
- **TEN-2 MUST** enforce isolation in the database where it supports this, such as with row-level security, as well as in the code. [V13]
- **TEN-3 MUST** run automated tests that try to read and change another tenant's data.
- **TEN-4 MUST** include the tenant in cache keys, file paths, search and background jobs.
- **TEN-5 MUST NOT** add one client's custom fields to the shared tables. Use an extension table or JSON field scoped to the tenant, loaded only for that tenant. [V3]
- **TEN-6 SHOULD** run heavy work, such as large reports, in per-tenant queues or workers with limits, so one tenant cannot slow down the others. [V3]
- **TEN-7 MUST** keep shared schema changes backwards compatible, and run tenant-specific changes separately for each tenant. [V3]

### Mobile app (`has_mobile_app`)

- **MOB-1 MUST** treat everything inside the app as public. Keep provider secrets on the server. [V2]
- **MOB-2 MUST** store tokens in the iOS Keychain or Android Keystore-backed storage, not in local storage. [V2, V17]
- **MOB-3 MUST** validate every deep link and its parameters. Use verified links (iOS Universal Links, Android App Links) for login and payment returns, because another app can claim a custom URL scheme. [V2]
- **MOB-4 SHOULD** consider certificate pinning for high-risk apps. Include a backup pin and an update plan, because an expired pin can lock out every user. [V2, V17]
- **MOB-5 SHOULD** encrypt highly sensitive fields as well as using HTTPS, where the risk justifies it. This never replaces HTTPS. [V17]

## 14. Release gate

Copy this into every release. Mark items that do not apply as N/A.

- [ ] The project profile and level are correct
- [ ] No secrets in the code, git history, browser files or logs
- [ ] All input is validated on the server
- [ ] HTTPS works and the security headers are present
- [ ] One user cannot open or change another user's records
- [ ] Rate limits work on forms, login and the API
- [ ] The lock file is committed and no critical or high finding is unresolved
- [ ] Tests pass, including the failure cases
- [ ] Frequent queries use indexes
- [ ] A backup has been restored successfully
- [ ] A rollback has been tested
- [ ] Every feature has a support playbook
- [ ] An outside uptime alert has reached a real person
- [ ] Account deletion works in every place data is stored
- [ ] The refund policy is visible at checkout and dispute alerts work
- [ ] Webhooks reject a fake signature and ignore a repeat
- [ ] Tenant isolation tests pass
- [ ] Every skipped rule is recorded below

### Exceptions

| Rule | Reason | Risk | Approved by | Review date |
|---|---|---|---|---|
| AI-3, AI-9 | Built in one session because the brief was given as one task. Nothing was put live without approval | Low | To confirm | Before submission |
| AUTH-5 | Supabase keeps the session in browser storage, not an HttpOnly cookie, because the site has no server of its own. A strict script policy lowers the risk | Medium | To confirm | Before real use |
| AUTH-7 | No multi-factor log in for the admin. The brief needs a test admin the teacher can use | Medium | To confirm | Before real use |
| IO-10 | The contact and newsletter forms send nothing. Sign up and log in use Supabase's own rate limits | Low | To confirm | Before real use |
| DATA-3, DATA-4 | Accounts are deleted and reported on by hand (see docs/SUPPORT.md). Demo data only | Medium | To confirm | Before real use |
| DB-7 | The free plan has no automatic backups. docs/SUPPORT.md gives the manual export | Medium | To confirm | Before real use |
| TEST-4 | No staging copy. Tests use a separate local database | Low | To confirm | Before real use |
| OPS-1, OPS-2, OPS-6, BASE-1 | No outside uptime alert or error service yet. Order changes are recorded in order_history and log ins in the Supabase logs | Medium | To confirm | Before submission |
| Confirm email | Turned off because the brief asks for it | Medium | The brief | Before real use |

## Sources

These rules come from the video transcripts. The transcripts were made automatically, so names and terms were checked against context.

| Mark | Topic | Creator |
|---|---|---|
| V1 | API signing, versioning and deprecation | The Faction Group LLC |
| V2 | Securing a web app shipped as a mobile app | The Faction Group LLC |
| V3 | Custom fields in a multi-tenant database | The Faction Group LLC |
| V4 | Support after launch | The Faction Group LLC |
| V5 | Replica lag and consistency | The Faction Group LLC |
| V6 | Dependency audits | The Faction Group LLC |
| V7 | Session replay | The Faction Group LLC |
| V9 | Stripe webhook verification | The Faction Group LLC |
| V10 | Monitoring, traces and service targets | The Faction Group LLC |
| V11 | Error tracking, caching and hosting | The Faction Group LLC |
| V12 | Account deletion | The Faction Group LLC |
| V13 | Multi-tenant platform | The Faction Group LLC |
| V15 | Payment disputes (video); registering a business (caption) | The Faction Group LLC |
| V17 | Mobile transport and token storage | The Faction Group LLC |
| V18 | AI agent state and task size | The Faction Group LLC |
| V19 | Indexes and slow queries | The Faction Group LLC |
| V20 | Context-aware access | The Faction Group LLC |
| V22 | Enterprise-ready authentication | The Faction Group LLC |
| V23 | Clickjacking headers | The Faction Group LLC |
| V24 | Ten backend design patterns | Cloud X Berry |

### Where this file differs from the videos

| Video | What it says | What this file says, and why |
|---|---|---|
| V12 | GDPR gives you 72 hours to delete a user's data | One month for deletion requests. The 72 hours is for reporting a breach |
| V1 | Sign every request that changes data | Sign server-to-server calls only. A key in a browser is not secret |
| V5 | Use last-write-wins for conflicts | Detect the conflict first, because last-write-wins loses an edit |
| V2, V17 | Pin certificates in every mobile app | Only for high-risk apps, with a backup pin |
| V23 | Set `DENY` together with `frame-ancestors 'self'` | Keep the two in agreement, because browsers would otherwise behave differently |

Not used: V8 (not downloaded), V14 (no speech), V16 (course promotion) and V21 (OSI model overview).
