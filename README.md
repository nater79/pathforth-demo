# Pathforth (Demo) · Powered by Navexia

A working, static prototype of a plain-language career and support navigator for job seekers in Charlotte-Mecklenburg.
It is the upfront working demonstration for the Charlotte Works / CELC "AI-Enabled Workforce & Ecosystem Navigator" RFP.

**Live demo:** https://nater79.github.io/pathforth-demo/ (private demo shared by link: noindex, robots.txt disallows all)
**Prototype by Navexia LLC with ACED Development.**

> Demo only. Job and wage figures are public BLS / O*NET data with source and date. All providers, programs, eligibility rules and contacts are **synthetic** and labeled that way. No real partners, clients or statistics are claimed.

---

## Run it locally

No build step, no dependencies, no keys.

    git clone https://github.com/nater79/pathforth-demo && cd pathforth-demo
    python3 -m http.server 8080        # or any static server (npx serve, etc.)
    open http://localhost:8080/

ES modules and fetch() need a server; opening index.html from disk won't work.

Tests: `node tests/adapter.test.mjs` (rules ordering + AI grounding validator).
QA: `AXE_PATH=path/to/axe.min.js python3 qa/qa.py <url> <outdir>` (Playwright + axe-core, full flow at 1440/768/390).

## Architecture

    index.html                 shell: header, "Talk to a real person" dialog, footer
    styles.css                 mobile-first, WCAG 2.1 AA (focus, 44px targets, contrast, reduced motion, print)
    i18n/en.json               ALL UI strings (source language)
    i18n/es.json               DRAFT Spanish stub (a few keys; missing keys fall back to English). Try ?lang=es
    src/i18n.js                t(key, params) helper + loader
    src/app.js                 hash router + screens (landing, intake chat, plan, handoff, stubs, staff view)
    src/intake/questions.js    intake structure (ids, option codes) + toProfile()
    src/engine/rules.js        deterministic rules engine: matching, ordering, 7/30-day plans (returns i18n keys + ids)
    src/plan/render.js         turns the rules plan into words in the current language
    src/engine/aiAdapter.js    THE AI hook: provider-agnostic adapter + grounding validator
    src/data.js                loads data/*.json, applies Staff view edits (localStorage)
    data/occupations.json      36 occupations: BLS OEWS Charlotte MSA wages, BLS projections, O*NET skills
    data/providers.json        19 synthetic providers
    data/SOURCES.md            sources, dates and rules for every field
    scripts/                   rebuild occupations.json from BLS/O*NET downloads
    tests/, qa/                grounding tests, accessibility/flow QA

Flow: intake answers → toProfile() → buildPlan() (rules, zero tokens) → renderPlan() (words) → enhancePlan() (AI hook, no-op by default) → screen.
Facts (wages, demand, skills, provider details) are **never** taken from plan text: the UI reads them from data/*.json by SOC code / provider id and prints the source and as-of date next to each.

## How the rules work (src/engine/rules.js)

1. **Supports first.** Steps are ordered by a fixed priority: safe place tonight → utility shutoff → rent → past-due bills → childcare → transportation → language → accessibility → young adult program → career counselor → training/jobs.
2. **Goal decides training vs jobs.** "Find a job soon", "better pay" or "not sure" puts *Apply to jobs you can get now* before training; "train" or "change careers" puts training first and keeps a job step for income.
3. **Job matching (deterministic).** Each occupation scores: +4 interest field match, +1.5 per skill tag overlap, +1.5 if Charlotte median pay meets the pay goal (−3 if below), +2/+1 for High/Medium demand, +2 if ready now and the goal is income, +1 for training paths when the goal is training, −2 for bachelor's-level paths without a degree. Top 3 "ready now" (meets BLS typical entry education) and top 3 "with training". Under-18 users don't see jobs with an 18+ demo age rule.
4. **Providers.** Picked by category and tag, preferring schedule and language fit (Spanish speakers get Spanish-capable providers first).
5. **7-day / 30-day plans.** Built only from the steps' own actions: first action of every support, counselor and lead step goes in the next 7 days; the rest plus a counselor check-in go in the next 30 days.
6. Every step carries a plain-language "why" tied to the person's answers.

## The AI hook (src/engine/aiAdapter.js)

    interface PlanAdapter { name: string; enhance(input: { profile, plan, locale }): Promise<RenderedPlan> }
    enhancePlan(profile, renderedPlan, data, locale) => Promise<RenderedPlan>   // called by app.js
    setAdapter(adapter)                                                        // swap in a real adapter

- **Default:** NoopAdapter. The demo makes no AI calls and has no keys.
- **Example stub:** createHttpEndpointAdapter({ endpoint }) posts { profile (minimized, coded), plan, locale } to *your* server.
- **Grounding contract (enforced by validateAgainstData):** the model explains, it never invents wages, programs, providers or eligibility. It may only reword summary, step title/why/actions, match reasons and 7/30-day item text. Unknown steps, providers not in data/providers.json, SOC codes not in data/occupations.json, extra plan items, and any reworded text that adds a new number, dollar amount or percent are **dropped**, and the rules wording is kept. Errors/timeouts fall back to the rules plan. See tests/adapter.test.mjs.

### Wiring an LLM (server-side, keys never in the browser)

1. Deploy a small endpoint, e.g. a Cloudflare Worker, holding the key as a secret (`wrangler secret put LLM_API_KEY`):

        export default {
          async fetch(req, env) {
            if (req.method !== "POST") return new Response("POST only", { status: 405 });
            const { plan, locale } = await req.json();
            const prompt = "Reword this job-seeker plan in warm, plain language at a 6th-grade level (" + locale + "). " +
              "Return the SAME JSON shape. Change only text fields. Do not add numbers, wages, programs, eligibility or providers.";
            const r = await fetch(env.LLM_URL, { method: "POST",
              headers: { "Authorization": "Bearer " + env.LLM_API_KEY, "Content-Type": "application/json" },
              body: JSON.stringify({ /* provider-specific body with prompt + JSON.stringify(plan) */ }) });
            const text = /* extract the model's JSON reply */ "";
            return new Response(text, { headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "https://YOUR-DOMAIN" } });
          }
        };

2. In src/app.js (or a config module): `import { setAdapter, createHttpEndpointAdapter } from "./engine/aiAdapter.js"; setAdapter(createHttpEndpointAdapter({ endpoint: "https://your-worker.example/enhance" }));`
3. Add the endpoint's origin to connect-src in the Content-Security-Policy meta tag in index.html.
4. Use a model tier/provider whose terms say no training on customer data and minimal retention (RFP Q9), and disclose them.
5. Conversational follow-up questions can use the same pattern: keep the coded intake as the source of truth, and have the model only phrase questions and explanations.

## What's real vs stubbed vs sample

| Area | Status |
|---|---|
| Job-seeker intake (conversational, one prompt at a time, real progress, back, skip, keyboard) | **Built** |
| Rules engine: career + resource matching, ordered "Do this first" steps with why | **Built** |
| 7-day and 30-day action plans, print, copy | **Built** |
| Counselor handoff with consent checkbox + summary of what's shared | **Built (demo sends nothing)**; stores an anonymous referral (need categories only) in this browser |
| "Talk to a real person" on every screen, crisis lines | **Built** (contact is synthetic) |
| Source + as-of date on every fact | **Built** |
| AI adapter interface, no-op default, HTTP example, grounding validator + tests | **Built**; no live model wired |
| Translation-ready i18n (en.json + t()), Spanish | en **built**; es.json is a **draft stub** |
| Staff view (demo): directory admin, verification queue, referral tracking, counts-only dashboard | **Built, light** (localStorage, no auth) |
| Community partner portal | **Stub** ("Coming in a later phase" + working synthetic directory browser) |
| Employers / small business, leadership insights | **Stub** |
| Occupation data | **Public** (BLS OEWS May 2025 Charlotte MSA, BLS EP 2025-35, O*NET) |
| Providers, programs, eligibility, contacts | **Synthetic** |

## Pathforth technical partner brief → status

| Brief requirement | Status |
|---|---|
| Conversational intake | Built (chat-style, rules-driven; LLM phrasing = later via adapter) |
| Career and resource matching | Built (deterministic) |
| 7- and 30-day action plans | Built |
| Counselor handoff with consent | Built (demo, sends nothing) |
| Resource directory administration | Built light (Staff view, localStorage) |
| Verification queue | Built light |
| Referral tracking | Built light (from demo handoffs) |
| Aggregated dashboard | Built light (counts only) |
| Grounded AI: every fact from approved records with source and date; model never invents | Built (source/date in UI; validator drops ungrounded output; tests) |
| Relational data + deterministic matching first; token-gated AI; provider-agnostic adapter | Built for demo (JSON files stand in for relational tables) |
| Human escalation path | Built (every screen) |
| WCAG 2.1 AA, mobile-first | Built; automated axe + Playwright QA pass (manual screen-reader testing = later) |
| Translation-ready (English first, Spanish later) | Built (en.json + t(); es.json draft stub) |
| Data minimization, consent controls | Built (no identity collected, session-only, consent before handoff) |
| Encrypted handling, role-based access, no training on customer data | Later (production backend; static demo stores nothing server-side) |
| Hosting on dedicated subdomain, ~1,000 sessions/month tiers | Later (demo on GitHub Pages) |
| Sample import, exception report, data refresh automation | Later (scripts/ shows the BLS/O*NET import pattern) |
| Monitoring, backups, SLA support, monthly reporting | Later |

## Privacy

Nothing leaves the device. No analytics, cookies or third-party scripts (CSP: self only). Answers live in sessionStorage and are erased on "Start over" or tab close. The only localStorage use is the Staff view (demo) data and anonymous referral records, which can be reset from the Staff view.

## Next steps for Evan

1. Replace data/*.json with Charlotte Works' occupation data and 24-partner matrix after award (keep the shape: id/SOC + source + asOf).
2. Move data to a relational store (e.g. Postgres or D1) behind a small read API; keep rules.js as pure functions.
3. Wire an adapter endpoint (above) for conversational phrasing and explanations; keep the validator.
4. Real staff auth + roles, audit log, server-side referral routing with consent records.
5. Professional Spanish translation of en.json; manual screen-reader and usability testing with job seekers.

## Ownership note

Built as a proposal demonstration. Under the RFP, custom code for the engagement would be owned by Charlotte Works / CELC. No third-party runtime libraries are used (axe-core and Playwright are QA-only tools).
