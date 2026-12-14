// ============================================================================
// AI ADAPTER CONTRACT (provider-agnostic). The ONE place an LLM plugs in.
//
//   interface PlanAdapter {
//     name: string;
//     enhance(input: { profile: MinimalProfile, plan: RenderedPlan, locale: string }): Promise<RenderedPlan>;
//   }
//   enhancePlan(profile, renderedPlan, data) => Promise<RenderedPlan>   // what the app calls
//
// Default adapter: NoopAdapter (returns the plan unchanged). The demo ships with NO keys and makes NO AI calls.
// Example: createHttpEndpointAdapter({ endpoint }) posts to YOUR server (e.g. a Cloudflare Worker or any
// backend) that holds the model key and calls whichever model you choose (OpenAI, Azure OpenAI, Claude,
// open-source...). Keys never ship to the browser.
//
// GROUNDING RULES (enforced by validateAgainstData, whatever the model returns):
//   1. The model explains; it never invents wages, programs, providers or eligibility.
//   2. It may only reword these text fields: plan.summary, step.title, step.why, step.actions[i],
//      match.reasons[i], sevenDay[i].text, thirtyDay[i].text.
//   3. Step ids, order, providers (ids in data/providers.json) and job matches (SOC codes in
//      data/occupations.json) always come from the rules plan. Anything the adapter adds is dropped.
//   4. A reworded field that introduces a number, dollar amount or percent not already in that field
//      is rejected and the rules wording is kept. Facts are displayed from the data files, with source
//      and as-of date, never from model text.
//   5. Any error, timeout or malformed reply falls back to the rules plan.
//   6. Only a minimized, coded profile is sent. The separate intake reader below has its own redaction and consent gate.
// ============================================================================

export const NoopAdapter = { name: "noop", enhance: async (input) => input.plan };

// Example stub for a generic server endpoint. Not active in the demo.
export function createHttpEndpointAdapter(opts) {
  const o = Object.assign({ endpoint: null, timeoutMs: 8000 }, opts);
  return {
    name: "http:" + o.endpoint,
    async enhance(input) {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), o.timeoutMs);
      try {
        const res = await fetch(o.endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input), signal: ctrl.signal });
        if (!res.ok) throw new Error("adapter http " + res.status);
        return await res.json();
      } finally { clearTimeout(timer); }
    }
  };
}

let active = NoopAdapter;
export function setAdapter(adapter) { active = adapter && typeof adapter.enhance === "function" ? adapter : NoopAdapter; }
export function getAdapterName() { return active.name; }

export function minimize(p) {
  return { goal: p.goal, interests: p.interests, education: p.education, childcare: p.childcare, transport: p.transport, housing: p.housing, language: p.language, access: p.access };
}

export async function enhancePlan(profile, plan, data, locale) {
  if (active === NoopAdapter) return plan;
  try {
    const out = await active.enhance({ profile: minimize(profile), plan: plan, locale: locale || "en" });
    return validateAgainstData(plan, out, data).plan;
  } catch (e) {
    return plan;
  }
}

const MAX_LEN = 600;
const numbers = (s) => (String(s).match(/\$?\d[\d,]*(\.\d+)?%?/g) || []).map((x) => x.replace(/,/g, ""));

// Keep a reworded string only if it is a non-empty string, short enough, and adds no new numbers.
function grounded(candidate, original, dropped, where) {
  if (typeof candidate !== "string" || !candidate.trim() || candidate.length > MAX_LEN) { if (candidate != null) dropped.push(where + ": invalid text"); return original; }
  const allowed = numbers(original);
  const extra = numbers(candidate).filter((n) => !allowed.includes(n));
  if (extra.length) { dropped.push(where + ": new figures " + extra.join(" ")); return original; }
  return candidate.trim();
}

export function validateAgainstData(rulesPlan, aiPlan, data) {
  const dropped = [];
  if (!aiPlan || typeof aiPlan !== "object") return { plan: rulesPlan, dropped: ["whole reply: not an object"] };
  const providerIds = new Set(data.providers.map((p) => p.id));
  const socs = new Set(data.occupations.map((o) => o.soc));
  const aiSteps = {};
  (Array.isArray(aiPlan.steps) ? aiPlan.steps : []).forEach((s) => {
    if (!s || !rulesPlan.steps.some((r) => r.id === s.id)) { dropped.push("step " + (s && s.id) + ": not in rules plan"); return; }
    aiSteps[s.id] = s;
  });
  const steps = rulesPlan.steps.map((r) => {
    const a = aiSteps[r.id];
    if (!a) return r;
    (a.providers || []).forEach((id) => { if (!r.providers.includes(id)) dropped.push("step " + r.id + ": provider " + id + (providerIds.has(id) ? " not chosen by rules" : " not in directory")); });
    (a.matches || []).forEach((m) => { const soc = m && m.soc; if (!r.matches.some((x) => x.soc === soc)) dropped.push("step " + r.id + ": match " + soc + (socs.has(soc) ? " not chosen by rules" : " not in occupation data")); });
    const aMatch = {}; (a.matches || []).forEach((m) => { if (m && m.soc) aMatch[m.soc] = m; });
    return Object.assign({}, r, {
      title: grounded(a.title, r.title, dropped, r.id + ".title"),
      why: grounded(a.why, r.why, dropped, r.id + ".why"),
      actions: r.actions.map((x, i) => grounded(a.actions && a.actions[i], x, dropped, r.id + ".actions[" + i + "]")),
      providers: r.providers,
      matches: r.matches.map((m) => { const am = aMatch[m.soc]; return am ? Object.assign({}, m, { reasons: m.reasons.map((x, i) => grounded(am.reasons && am.reasons[i], x, dropped, m.soc + ".reasons")) }) : m; })
    });
  });
  const list = (orig, cand, name) => orig.map((item, i) => {
    const c = Array.isArray(cand) ? cand[i] : null;
    return c && c.stepId === item.stepId ? Object.assign({}, item, { text: grounded(c.text, item.text, dropped, name + "[" + i + "]") }) : item;
  });
  if (Array.isArray(aiPlan.sevenDay) && aiPlan.sevenDay.length > rulesPlan.sevenDay.length) dropped.push("sevenDay: extra items");
  if (Array.isArray(aiPlan.thirtyDay) && aiPlan.thirtyDay.length > rulesPlan.thirtyDay.length) dropped.push("thirtyDay: extra items");
  const plan = Object.assign({}, rulesPlan, {
    summary: grounded(aiPlan.summary, rulesPlan.summary, dropped, "summary"),
    steps: steps,
    sevenDay: list(rulesPlan.sevenDay, aiPlan.sevenDay, "sevenDay"),
    thirtyDay: list(rulesPlan.thirtyDay, aiPlan.thirtyDay, "thirtyDay"),
    aiEnhanced: true
  });
  return { plan: plan, dropped: dropped };
}

// The intake path accepts closed codes only. Never publish proposed model prose.
export function validateCodes(reply, allowed) {
 const invalid = {codes:[], dropped:['Rejected non-canonical intake response']}
 if(!reply||Object.keys(reply).length!==1||!Array.isArray(reply.codes)||reply.codes.length>8||
    reply.codes.some(c=>typeof c!=='string'||!allowed.includes(c)||/\d/.test(c)))return invalid
 return {codes:[...new Set(reply.codes)],dropped:[]}
}
export async function readCodes(endpoint,input,allowed,adapter=createHttpEndpointAdapter({endpoint,timeoutMs:8000})){
 try{return validateCodes(await adapter.enhance(input),allowed)}
 catch{return {codes:[],dropped:['Adapter unavailable']}}
}
