// Grounding tests for the AI adapter validator. Run: node tests/adapter.test.mjs
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { buildPlan } from "../src/engine/rules.js";
import { validateAgainstData } from "../src/engine/aiAdapter.js";
import { toProfile } from "../src/intake/questions.js";

const data = {
  occupations: JSON.parse(readFileSync(new URL("../data/occupations.json", import.meta.url))).occupations,
  providers: JSON.parse(readFileSync(new URL("../data/providers.json", import.meta.url))).providers
};
const profile = toProfile({ goal: "job_now", interests: ["healthcare"], education: "1", childcare: "under5", housing: ["shutoff"], payNeed: "18" });
const raw = buildPlan(profile, data);
// Minimal stand-in for src/plan/render.js (which needs the browser i18n loader)
const plan = { summary: "Your plan has " + raw.steps.length + " steps.", steps: raw.steps.map((s) => ({ id: s.id, order: s.order, category: s.category, title: s.title.k, why: s.why.k, actions: s.actions.map((a) => a.k), providers: s.providers, matches: s.matches.map((m) => ({ soc: m.soc, reasons: m.reasons.map((r) => r.k) })) })), sevenDay: raw.sevenDay.map((x) => ({ stepId: x.stepId, order: x.order, text: x.text.k })), thirtyDay: raw.thirtyDay.map((x) => ({ stepId: x.stepId, order: x.order, text: x.text.k })) };

// 1. Ordering: shutoff before childcare before coaching before jobs
const ids = raw.steps.map((s) => s.id);
assert.ok(ids.indexOf("shutoff") < ids.indexOf("childcare") && ids.indexOf("childcare") < ids.indexOf("coaching") && ids.indexOf("coaching") < ids.indexOf("jobs"));
// 2. Every provider / SOC referenced exists in the data
raw.steps.forEach((s) => { s.providers.forEach((p) => assert.ok(data.providers.some((x) => x.id === p))); s.matches.forEach((m) => assert.ok(data.occupations.some((o) => o.soc === m.soc))); });

// 3. A misbehaving model: invents a wage, a provider, a program step and a job
const evil = JSON.parse(JSON.stringify(plan));
evil.summary = "Nurses here earn $95 an hour!";
evil.steps[0].why = "You are eligible for a $500 grant.";
evil.steps[0].title = "Stop the shutoff today";
evil.steps[0].providers = evil.steps[0].providers.concat(["pr-made-up"]);
evil.steps.push({ id: "fake-program", title: "Join the Free Laptop Program", why: "x", actions: [] });
const jobs = evil.steps.find((s) => s.id === "jobs"); jobs.matches.push({ soc: "99-9999", reasons: ["made up"] });
const { plan: out, dropped } = validateAgainstData(plan, evil, data);
assert.equal(out.summary, plan.summary, "invented wage in summary must be dropped");
assert.equal(out.steps[0].why, plan.steps[0].why, "invented dollar grant must be dropped");
assert.equal(out.steps[0].title, "Stop the shutoff today", "harmless rewording is kept");
assert.deepEqual(out.steps[0].providers, plan.steps[0].providers, "unknown provider dropped");
assert.ok(!out.steps.some((s) => s.id === "fake-program"), "invented step dropped");
assert.ok(!out.steps.find((s) => s.id === "jobs").matches.some((m) => m.soc === "99-9999"), "invented job dropped");
console.log("adapter grounding tests passed; dropped:", dropped.length, "items");
dropped.forEach((d) => console.log("  -", d));
