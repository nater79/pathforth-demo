// Pathforth rules engine. Deterministic, zero-token, runs fully in the browser.
//
// Input : profile (src/intake/questions.js -> toProfile) + data { occupations, providers }.
// Output: a plan made of i18n KEYS (never free text), provider ids and occupation SOC codes.
//         src/plan/render.js turns keys into words; src/engine/aiAdapter.js may only reword.
//
// GROUNDING RULE: the engine never creates a wage, program, provider or eligibility rule.
// Every fact it returns is a reference (SOC code or provider id) into data/*.json, and the UI
// shows each fact with its source and as-of date.
//
// Ordering principle (RFP: "sequencing life-stabilization and wraparound supports alongside
// career coaching and training"): safety first, then supports that make it possible to show up
// (bills, childcare, transportation, language/access), then counseling, then training and jobs
// ordered by the person's goal.

export const ENGINE_VERSION = "pathforth-rules-0.2.0";

const PRIORITY = { shelter: 10, shutoff: 15, housing: 20, utility: 25, childcare: 30, transportation: 35, language: 38, accessibility: 39, youth: 40, coaching: 45, first: 50, transit_tip: 55, second: 60 };
const SUPPORT_CATS = ["housing", "utility", "childcare", "transportation", "language", "accessibility", "youth"];
const MIN_AGE_18 = ["53-3032", "29-2042", "33-9032"]; // demo rule: hide for under-18 users

const T = (k, p) => (p ? { k: k, p: p } : { k: k });

export function hourlyOf(occ) {
  const c = occ.charlotte || {};
  if (c.medianHourly) return c.medianHourly;
  if (c.medianAnnual) return Math.round((c.medianAnnual / 2080) * 100) / 100;
  return null;
}

export function readyNow(occ, profile) {
  const edu = profile.education == null ? 1 : profile.education;
  return occ.entryEducationRank <= edu;
}

export function scoreOccupation(occ, profile) {
  let score = 0;
  const reasons = [];
  if (profile.interests.length && profile.interests.includes(occ.field)) { score += 4; reasons.push(T("engine.reasons.interest")); }
  const overlap = occ.tags.filter((x) => profile.skills.includes(x));
  if (overlap.length) { score += 1.5 * overlap.length; reasons.push(T("engine.reasons.skills")); }
  const hr = hourlyOf(occ);
  if (profile.payNeed && hr != null) {
    if (hr >= profile.payNeed) { score += 1.5; reasons.push(T("engine.reasons.pay", { pay: profile.payNeed })); }
    else score -= 3;
  }
  if (occ.demandLevel === "High") { score += 2; reasons.push(T("engine.reasons.demand")); }
  else if (occ.demandLevel === "Medium") score += 1;
  const ready = readyNow(occ, profile);
  if (profile.goal === "job_now" || profile.goal === "better_pay") score += ready ? 2 : -1;
  if ((profile.goal === "training" || profile.goal === "change") && !ready) score += 1;
  if (occ.entryEducationRank >= 4 && (profile.education == null || profile.education < 3)) score -= 2;
  if (!reasons.length) reasons.push(T("engine.reasons.default"));
  return { score: Math.round(score * 10) / 10, reasons: reasons, ready: ready };
}

export function matchJobs(profile, occupations) {
  const pool = occupations.filter((o) => !(profile.ageGroup === "under18" && MIN_AGE_18.includes(o.soc)));
  const scored = pool.map((o) => Object.assign({ soc: o.soc }, scoreOccupation(o, profile), { pay: hourlyOf(o) || 0 }))
    .sort((a, b) => b.score - a.score || b.pay - a.pay);
  const strip = (s) => ({ soc: s.soc, score: s.score, reasons: s.reasons });
  return { readyNow: scored.filter((s) => s.ready).slice(0, 3).map(strip), withTraining: scored.filter((s) => !s.ready).slice(0, 3).map(strip) };
}

export function pickProviders(providers, category, profile, opts) {
  const o = opts || {};
  const sched = profile.schedule.filter((s) => s !== "parttime");
  return providers
    .filter((p) => p.category === category && (!o.tag || p.tags.includes(o.tag) || p.tags.length === 0))
    .map((p) => {
      let s = 0;
      if (sched.some((x) => p.schedule.includes(x))) s += 2;
      if (profile.language !== "en" && p.languages.includes(profile.language)) s += 3;
      if (o.tag && p.tags.includes(o.tag)) s += 2;
      return { id: p.id, s: s };
    })
    .sort((a, b) => b.s - a.s).slice(0, o.n || 2).map((x) => x.id);
}

function step(id, category, priority, key, providers, whyKey) {
  const k = "engine.steps." + key;
  return { id: id, category: category, priority: priority, title: T(k + ".title"), why: T(whyKey || k + ".why"), actions: [T(k + ".a1"), T(k + ".a2")], providers: providers || [], matches: [] };
}

export function buildPlan(profile, data) {
  const P = data.providers, h = profile.housing, steps = [];
  if (h.includes("no_place")) steps.push(step("shelter", "housing", PRIORITY.shelter, "shelter", pickProviders(P, "housing", profile, { tag: "shelter", n: 1 })));
  if (h.includes("shutoff")) steps.push(step("shutoff", "utility", PRIORITY.shutoff, "shutoff", pickProviders(P, "utility", profile, { n: 1 })));
  if (h.includes("behind_rent") || h.includes("may_lose")) steps.push(step("housing", "housing", PRIORITY.housing, "housing", pickProviders(P, "housing", profile, { tag: "rent", n: 1 })));
  if (h.includes("behind_utility") && !h.includes("shutoff")) steps.push(step("utility", "utility", PRIORITY.utility, "utility", pickProviders(P, "utility", profile, { n: 1 })));
  if (profile.childcare && profile.childcare !== "no") steps.push(step("childcare", "childcare", PRIORITY.childcare, "childcare", pickProviders(P, "childcare", profile, { tag: profile.childcare === "school" ? "school" : "under5", n: 2 })));
  if (["car_unreliable", "rides", "none", "walkbike"].includes(profile.transport)) steps.push(step("transportation", "transportation", PRIORITY.transportation, "transportation", pickProviders(P, "transportation", profile, { tag: profile.transport === "car_unreliable" ? "car" : "transit", n: 2 })));
  else if (profile.transport === "transit") steps.push(step("transit_tip", "transportation", PRIORITY.transit_tip, "transit_tip", pickProviders(P, "transportation", profile, { tag: "transit", n: 1 })));
  if (profile.language !== "en") steps.push(step("language", "language", PRIORITY.language, "language", pickProviders(P, "language", profile, { n: 1 })));
  if (profile.access.length) steps.push(step("accessibility", "accessibility", PRIORITY.accessibility, "accessibility", pickProviders(P, "accessibility", profile, { n: 1 })));
  if (profile.ageGroup === "under18" || profile.ageGroup === "18to24") steps.push(step("youth", "youth", PRIORITY.youth, "youth", pickProviders(P, "youth", profile, { n: 1 })));
  steps.push(step("coaching", "coaching", PRIORITY.coaching, "coaching", pickProviders(P, "coaching", profile, { n: 2 }), profile.goal === "unsure" ? "engine.steps.coaching.whyUnsure" : null));

  const jobs = matchJobs(profile, data.occupations);
  const jobsFirst = !profile.goal || ["job_now", "better_pay", "unsure"].includes(profile.goal);
  const trainingIds = [];
  jobs.withTraining.map((j) => data.occupations.find((o) => o.soc === j.soc).field).concat(profile.interests)
    .forEach((f) => pickProviders(P, "training", profile, { tag: f, n: 1 }).forEach((id) => { if (!trainingIds.includes(id)) trainingIds.push(id); }));
  if (!profile.skills.includes("computers")) pickProviders(P, "training", profile, { tag: "digital", n: 1 }).forEach((id) => { if (!trainingIds.includes(id)) trainingIds.push(id); });

  const jobStep = step("jobs", "jobs", jobsFirst ? PRIORITY.first : PRIORITY.second, jobsFirst ? "jobsNow" : "jobsWhile", pickProviders(P, "jobs", profile, { n: 1 }),
    jobsFirst && profile.goal === "better_pay" ? "engine.steps.jobsNow.whyPay" : null);
  jobStep.matches = jobs.readyNow;
  const trainStep = step("training", "training", jobsFirst ? PRIORITY.second : PRIORITY.first, jobsFirst ? "trainLater" : "trainFirst", trainingIds.slice(0, 3));
  trainStep.matches = jobs.withTraining;
  steps.push(jobStep, trainStep);
  steps.sort((a, b) => a.priority - b.priority);
  steps.forEach((s, i) => { s.order = i + 1; });

  // 7-day / 30-day action plans, built only from the steps' own actions.
  const sevenDay = [], thirtyDay = [];
  steps.forEach((s) => {
    const urgent = SUPPORT_CATS.includes(s.category) || s.id === "coaching" || s.priority === PRIORITY.first;
    if (urgent) { sevenDay.push({ stepId: s.id, order: s.order, text: s.actions[0] }); thirtyDay.push({ stepId: s.id, order: s.order, text: s.actions[1] }); }
    else { thirtyDay.push({ stepId: s.id, order: s.order, text: s.actions[0] }, { stepId: s.id, order: s.order, text: s.actions[1] }); }
  });
  thirtyDay.push({ stepId: "coaching", order: steps.find((s) => s.id === "coaching").order, text: T("engine.steps.checkin.a") });

  const supports = steps.filter((s) => SUPPORT_CATS.includes(s.category)).length;
  return {
    engine: ENGINE_VERSION,
    createdAt: new Date().toISOString(),
    summary: supports ? T("engine.summarySupports", { n: steps.length, s: supports, firstStep: steps[0].id }) : T("engine.summary", { n: steps.length, firstStep: steps[0].id }),
    steps: steps, sevenDay: sevenDay, thirtyDay: thirtyDay
  };
}
