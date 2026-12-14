# Pathforth · evaluation branch

Serve this folder over HTTP with `python -m http.server 8080 --bind 127.0.0.1`. Open [the evaluator guide](http://127.0.0.1:8080/navigator/#/evaluator) or [the guest flow](http://127.0.0.1:8080/navigator/). The root redirects to the navigator. No build step or sign-in. Use fictional answers only.

The browser uses native ES modules, a self-only CSP, the repository data and English/Spanish dictionaries. The older src/app.js and styles.css are retained for history and are not loaded. All pathways, pay comparisons and resource suggestions are computed locally. The optional reader is off. See worker/DEPLOY.md. Typed descriptions are transient. Coded answers, sample approvals, selected pathways and consent previews live in this tab's sessionStorage. Start over clears Pathforth state. No case is sent. Public directory entries never accept simulated changes.

The evaluator can run three scenarios, view aggregate examples, try a fictional program edit, import a small CSV and compare an offered wage. All users can see the simulated roles. No protected records, production identity controls, automated external feeds, confirmed vacancies or case management are provided. See NEEDS-HUMAN.md and data/SOURCES.md.

## Verification

Use Node 22+ and run `npm test`. In a separate QA environment install Python Playwright and Chromium, and provide a local axe-core script in AXE_PATH. CHROMIUM_PATH may specify a Chromium executable. Run `python qa/qa.py` from a fresh checkout. It serves the app on loopback, tests the public directory links separately, and saves results under qa/evidence/<git-sha>/. Keep evidence outside the deployment. Browser traces may include the fictional answers. Automated checks do not establish WCAG conformance.

No third-party runtime packages. Occupational data references BLS and O*NET. The source review and licensing questions are documented separately. Test tooling is not distributed with the static app.
