// Turns the rules plan (i18n keys) into words in the current language.
// The output ("RenderedPlan") is what the AI adapter may reword. Facts are NOT in this text:
// wages, demand, skills and provider details are shown straight from data/*.json with sources.
import { t } from "../i18n.js";

const tx = (o) => (o && o.k ? t(o.k, o.p) : String(o || ""));

export function renderPlan(plan) {
  const stepTitle = (id) => { const s = plan.steps.find((x) => x.id === id); return s ? tx(s.title) : ""; };
  const sp = plan.summary.p || {};
  return {
    engine: plan.engine,
    createdAt: plan.createdAt,
    summary: t(plan.summary.k, Object.assign({}, sp, { first: stepTitle(sp.firstStep).toLowerCase() })),
    steps: plan.steps.map((s) => ({
      id: s.id, order: s.order, category: s.category,
      title: tx(s.title), why: tx(s.why), actions: s.actions.map(tx),
      providers: s.providers.slice(),
      matches: s.matches.map((m) => ({ soc: m.soc, reasons: m.reasons.map(tx) }))
    })),
    sevenDay: plan.sevenDay.map((x) => ({ stepId: x.stepId, order: x.order, text: tx(x.text) })),
    thirtyDay: plan.thirtyDay.map((x) => ({ stepId: x.stepId, order: x.order, text: tx(x.text) }))
  };
}
