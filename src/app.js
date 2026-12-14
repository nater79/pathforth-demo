import { QUESTIONS, toProfile } from "./intake/questions.js";
import { buildPlan, hourlyOf } from "./engine/rules.js";
import { enhancePlan } from "./engine/aiAdapter.js";
import { renderPlan } from "./plan/render.js";
import { loadLang, t, getLang } from "./i18n.js";
import { loadData, saveProviderEdit, markVerified, addReferral, getReferrals, setReferralStatus, resetStaff, EDITABLE } from "./data.js";

// ---------- session answers (cleared by Start over / closing the tab) ----------
const KEY = "pathforth.answers.v1";
let memory = {};
const store = {
  get() { try { return JSON.parse(sessionStorage.getItem(KEY)) || memory; } catch (e) { return memory; } },
  set(a) { memory = a; try { sessionStorage.setItem(KEY, JSON.stringify(a)); } catch (e) {} },
  clear() { memory = {}; try { sessionStorage.removeItem(KEY); } catch (e) {} }
};

// ---------- helpers ----------
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const $ = (sel) => document.querySelector(sel);
const money = (n) => (n == null ? t("common.na") : "$" + Number(n).toLocaleString("en-US", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 }));
const synth = () => `<span class="badge">${esc(t("common.synthetic"))}</span>`;
const pub = () => `<span class="badge badge-public">${esc(t("common.public"))}</span>`;
const src = (key) => `<span class="src">${esc(t("common.source"))}: ${esc(t("src." + key))}</span>`;
const provSrc = (p) => `<span class="src">${esc(t("src.synthetic", { d: p.asOf }))} · ${esc(p.verifiedOn ? t("src.verified", { d: p.verifiedOn }) : t("src.unverified"))}</span>`;

function setPage(title, html) {
  document.title = title + " | " + t("app.titleSuffix");
  $("#view").innerHTML = html;
  const h = $("#view h1");
  if (h) { h.setAttribute("tabindex", "-1"); h.focus({ preventScroll: true }); }
  window.scrollTo(0, 0);
}

function chrome() {
  $(".skip-link").textContent = t("skipLink");
  $("#banner").textContent = t("banner");
  $("#brandName").textContent = t("app.name");
  $("#brandTag").textContent = t("app.tagline") + " · " + t("app.demo");
  $("#hdrNav").setAttribute("aria-label", t("nav.label"));
  $("#hdrTalk").textContent = t("nav.talk");
  $("#hdrStart").textContent = t("nav.startOver");
  $("#esc-h").textContent = t("escalate.title");
  $("#escBody").innerHTML = `
    <p>${esc(t("escalate.intro"))}</p>
    <ul class="plain">
      <li><strong>${esc(t("escalate.phone"))}:</strong> (555) 010-0199 ${synth()}</li>
      <li><strong>${esc(t("escalate.email"))}:</strong> counselor@example.org ${synth()}</li>
      <li><strong>${esc(t("escalate.hours"))}:</strong> ${esc(t("escalate.hoursValue"))} ${synth()}</li>
    </ul>
    <p class="muted">${esc(t("escalate.sampleNote"))}</p>
    <p><a class="btn btn-secondary" href="#/seekers/handoff" data-close>${esc(t("escalate.handoff"))}</a></p>
    <div class="crisis">
      <p><strong>${esc(t("escalate.danger"))}</strong> ${esc(t("escalate.dangerText"))}</p>
      <p><strong>${esc(t("escalate.crisis"))}</strong> ${esc(t("escalate.crisisText"))}</p>
    </div>`;
  $("#escClose").textContent = t("common.close");
  $("#footer").innerHTML = `<p><strong>${esc(t("footer.credit"))}</strong></p><p>${esc(t("footer.disclaimer"))}</p>
    <p class="footer-links"><a href="#/privacy">${esc(t("footer.privacy"))}</a> <a href="https://github.com/nater79/pathforth-demo/blob/main/data/SOURCES.md">${esc(t("footer.sources"))}</a> <a href="#/staff">${esc(t("nav.staff"))}</a></p>`;
}

// ---------- screens ----------
function landing() {
  setPage(t("app.name"), `
  <section class="hero">
    <p class="eyebrow">${esc(t("landing.eyebrow"))}</p>
    <h1>${esc(t("landing.title"))}</h1>
    <p class="lead">${esc(t("landing.lead"))}</p>
  </section>
  <h2 class="section-title">${esc(t("landing.who"))}</h2>
  <ul class="cards audiences" role="list">
    <li class="card primary-card"><h3>${esc(t("landing.seekerTitle"))}</h3><p>${esc(t("landing.seekerText"))}</p>
      <a class="btn btn-primary" href="#/seekers/start">${esc(t("landing.seekerCta"))}</a></li>
    <li class="card"><h3>${esc(t("landing.partnerTitle"))} <span class="badge badge-later">${esc(t("common.laterPhase"))}</span></h3><p>${esc(t("landing.partnerText"))}</p>
      <a class="btn btn-secondary" href="#/partners">${esc(t("landing.partnerCta"))}</a></li>
    <li class="card"><h3>${esc(t("landing.employerTitle"))} <span class="badge badge-later">${esc(t("common.laterPhase"))}</span></h3><p>${esc(t("landing.employerText"))}</p>
      <a class="btn btn-secondary" href="#/employers">${esc(t("landing.employerCta"))}</a></li>
  </ul>
  <section class="note" aria-labelledby="priv-h">
    <h2 id="priv-h">${esc(t("landing.privacyTitle"))}</h2>
    <p>${esc(t("landing.privacyText"))} <a href="#/privacy">${esc(t("landing.privacyLink"))}</a></p>
  </section>`);
}

function privacy() {
  setPage(t("privacy.title"), `<h1>${esc(t("privacy.title"))}</h1>
  <ul class="plain">${["p1", "p2", "p3", "p4", "p5", "p6"].map((k) => `<li>${esc(t("privacy." + k))}</li>`).join("")}</ul>
  <p>${esc(t("privacy.help"))}</p><p><a class="btn btn-secondary" href="#/">${esc(t("common.home"))}</a></p>`);
}

function seekerStart() {
  setPage(t("start.title"), `
  <div class="chat-intro"><span class="avatar" aria-hidden="true">P</span>
  <div><h1>${esc(t("start.title"))}</h1>
  <p class="lead">${esc(t("start.lead", { n: QUESTIONS.length }))}</p></div></div>
  <ul class="plain"><li>${esc(t("start.b1"))}</li><li>${esc(t("start.b2"))}</li><li>${esc(t("start.b3"))}</li></ul>
  <div class="actions"><a class="btn btn-primary" href="#/seekers/q/1">${esc(t("start.cta"))}</a>
  <a class="btn btn-secondary" href="#/">${esc(t("common.back"))}</a></div>`);
}

function answerText(q, v) {
  if (v == null || (Array.isArray(v) && !v.length)) return t("chat.skipped");
  return (Array.isArray(v) ? v : [v]).map((o) => t("q." + q.id + ".options." + o)).join(", ");
}

function question(n) {
  const idx = Math.min(Math.max(1, n), QUESTIONS.length) - 1;
  const q = QUESTIONS[idx], a = store.get(), val = a[q.id], multi = q.type === "multi", total = QUESTIONS.length;
  const history = QUESTIONS.slice(0, idx).map((pq) => `
    <li class="msg msg-bot"><span class="who">${esc(t("chat.bot"))}</span>${esc(t("q." + pq.id + ".title"))}</li>
    <li class="msg msg-me"><span class="who">${esc(t("chat.you"))}</span>${esc(answerText(pq, a[pq.id]))}</li>`).join("");
  const opts = q.options.map((o, i) => {
    const id = "opt-" + q.id + "-" + i;
    const on = multi ? Array.isArray(val) && val.includes(o) : val === o;
    return `<li><input type="${multi ? "checkbox" : "radio"}" id="${id}" name="${q.id}" value="${esc(o)}" ${on ? "checked" : ""}><label for="${id}">${esc(t("q." + q.id + ".options." + o))}</label></li>`;
  }).join("");
  setPage(t("q." + q.id + ".title"), `
  <div class="progress-wrap"><label for="prog" class="progress-label">${esc(t("chat.progress", { i: idx + 1, n: total }))}</label>
    <progress id="prog" max="${total}" value="${idx + 1}">${idx + 1} / ${total}</progress></div>
  ${history ? `<details class="history"><summary>${esc(t("chat.historyLabel"))} (${idx})</summary><ol class="chat" role="list">${history}</ol></details>` : ""}
  <form id="qform" class="chat-current" novalidate>
    <fieldset aria-describedby="help-${q.id}">
      <legend class="msg msg-bot msg-q"><span class="who">${esc(t("chat.bot"))}</span><h1>${esc(t("q." + q.id + ".title"))}</h1></legend>
      <p id="help-${q.id}" class="help">${esc(t("q." + q.id + ".help"))}${multi ? " " + esc(t("chat.chooseAll")) : ""}</p>
      <ul class="options" role="list">${opts}</ul>
    </fieldset>
    <div class="actions">
      <button type="submit" class="btn btn-primary">${esc(idx + 1 === total ? t("common.seePlan") : t("common.next"))}</button>
      <button type="button" class="btn btn-secondary" id="backBtn">${esc(t("common.back"))}</button>
      <button type="button" class="btn btn-link" id="skipBtn">${esc(t("common.skip"))}</button>
    </div>
  </form>`);
  const form = $("#qform");
  if (q.exclusive) form.addEventListener("change", (e) => {
    if (e.target.name !== q.id || !e.target.checked) return;
    form.querySelectorAll("input[name='" + q.id + "']").forEach((el) => {
      if ((e.target.value === q.exclusive) !== (el.value === q.exclusive)) el.checked = false;
    });
  });
  const go = (save) => {
    const cur = store.get();
    if (save) { const picked = Array.from(form.querySelectorAll("input[name='" + q.id + "']:checked")).map((el) => el.value); cur[q.id] = multi ? picked : picked[0] || null; }
    else delete cur[q.id];
    store.set(cur);
    location.hash = idx + 1 === total ? "#/seekers/plan" : "#/seekers/q/" + (idx + 2);
  };
  form.addEventListener("submit", (e) => { e.preventDefault(); go(true); });
  $("#skipBtn").addEventListener("click", () => go(false));
  $("#backBtn").addEventListener("click", () => { location.hash = idx === 0 ? "#/seekers/start" : "#/seekers/q/" + idx; });
}

async function currentPlan() {
  const data = await loadData();
  const profile = toProfile(store.get());
  const rendered = renderPlan(buildPlan(profile, data));
  const plan = await enhancePlan(profile, rendered, data, getLang()); // AI hook: no-op by default
  return { data, profile, plan };
}

let lastPlanText = "";
async function planScreen() {
  setPage(t("plan.title"), `<h1>${esc(t("plan.building"))}</h1><p role="status">${esc(t("common.loading"))}</p>`);
  const { data, plan } = await currentPlan();
  const prov = Object.fromEntries(data.providers.map((x) => [x.id, x]));
  const occ = Object.fromEntries(data.occupations.map((x) => [x.soc, x]));

  const providerCard = (id) => { const x = prov[id]; if (!x) return ""; return `<li class="provider">
      <p class="provider-name">${esc(x.name)} ${synth()}</p><p>${esc(x.whatTheyDo)}</p>
      <p class="meta">${esc(t("plan.eligibility"))}: ${esc(x.eligibility)} · ${esc(t("plan.phone"))}: ${esc(x.contact.phone)} (${esc(t("plan.notReal"))})</p>
      <p class="meta">${provSrc(x)}</p></li>`; };
  const matchCard = (m) => { const o = occ[m.soc]; if (!o) return ""; const hr = hourlyOf(o); return `<li class="match">
      <h4>${esc(o.title)} <span class="muted soc">SOC ${esc(o.soc)}</span> ${pub()}</h4>
      <dl class="facts">
        <div><dt>${esc(t("plan.pay"))}</dt><dd>${esc(t("plan.payValue", { h: money(hr), a: money(o.charlotte.medianAnnual) }))}${o.charlotte.medianHourly ? "" : esc(t("plan.payEstimate"))}<br>${src("oews")}</dd></div>
        <div><dt>${esc(t("plan.demand"))}</dt><dd>${esc(t("plan.demandValue", { level: o.demandLevel, jobs: o.charlotte.employment ? o.charlotte.employment.toLocaleString("en-US") : t("common.na"), g: o.national.growthPct2025_35 == null ? t("common.na") : o.national.growthPct2025_35 + "%" }))}<br>${src("oews")}; ${src("ep")}; ${src("rules")}</dd></div>
        <div><dt>${esc(t("plan.entry"))}</dt><dd>${esc(o.typicalEntryEducation || t("common.na"))}<br>${src("ep")}</dd></div>
        <div><dt>${esc(t("plan.path"))}</dt><dd>${esc(o.trainingPath.label)} (${esc(o.trainingPath.typicalLength)})<br>${src("rules")}</dd></div>
        ${o.keySkills.length ? `<div><dt>${esc(t("plan.skills"))}</dt><dd>${esc(o.keySkills.slice(0, 4).join(", "))}<br>${src("onet")}</dd></div>` : ""}
      </dl>
      <p class="why-match"><strong>${esc(t("plan.whyFits"))}</strong> ${esc(m.reasons.join("; "))}.</p></li>`; };

  const steps = plan.steps.map((s) => `
    <li class="step" id="step-${esc(s.id)}">
      <h3><span class="step-num" aria-hidden="true">${s.order}</span><span class="visually-hidden">${esc(t("plan.stepLabel", { n: s.order }))} </span>${esc(s.title)}</h3>
      <p class="why"><strong>${esc(t("plan.whyStep", { n: s.order }))}</strong> ${esc(s.why)}</p>
      <ul class="todo">${s.actions.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>
      ${s.matches.length ? `<h4 class="sub">${esc(s.id === "jobs" ? t("plan.jobMatches") : t("plan.trainingMatches"))}</h4><ul class="matches" role="list">${s.matches.map(matchCard).join("")}</ul>` : ""}
      ${s.providers.length ? `<h4 class="sub">${esc(t("plan.whereToGo"))}</h4><ul class="providers" role="list">${s.providers.map(providerCard).join("")}</ul>` : ""}
    </li>`).join("");
  const checklist = (items, idp) => `<ol class="checklist" role="list">${items.map((x, i) => `<li><input type="checkbox" id="${idp}-${i}"><label for="${idp}-${i}">${esc(x.text)} <span class="muted">(${esc(t("plan.fromStep", { n: x.order }))})</span></label></li>`).join("")}</ol>`;

  lastPlanText = planToText(plan, prov, occ);
  setPage(t("plan.title"), `
  <p class="eyebrow">${esc(t("plan.eyebrow"))}</p>
  <h1>${esc(t("plan.title"))}</h1>
  <p class="lead">${esc(plan.summary)}</p>
  ${plan.aiEnhanced ? `<p class="muted">${esc(t("plan.aiNote"))}</p>` : ""}
  <div class="actions no-print">
    <button type="button" class="btn btn-primary" id="printBtn">${esc(t("plan.print"))}</button>
    <button type="button" class="btn btn-secondary" id="copyBtn">${esc(t("plan.copy"))}</button>
    <a class="btn btn-secondary" href="#/seekers/handoff">${esc(t("plan.handoff"))}</a>
    <a class="btn btn-link" href="#/seekers/q/1">${esc(t("plan.change"))}</a>
  </div>
  <p id="copyStatus" class="status" role="status" aria-live="polite"></p>
  <nav class="jump no-print" aria-label="${esc(t("plan.tabsLabel"))}"><a href="#p7" data-jump="p7">${esc(t("plan.tab7"))}</a><a href="#p30" data-jump="p30">${esc(t("plan.tab30"))}</a><a href="#pall" data-jump="pall">${esc(t("plan.tabSteps"))}</a></nav>
  <section class="horizon" id="p7" aria-labelledby="h7"><h2 id="h7">${esc(t("plan.h7"))}</h2>${checklist(plan.sevenDay, "d7")}</section>
  <section class="horizon" id="p30" aria-labelledby="h30"><h2 id="h30">${esc(t("plan.h30"))}</h2>${checklist(plan.thirtyDay, "d30")}</section>
  <section id="pall" aria-labelledby="hall"><h2 id="hall">${esc(t("plan.hSteps"))}</h2><ol class="plan" role="list">${steps}</ol></section>
  <p class="disclaimer">${esc(t("plan.disclaimer"))}</p>
  <div class="actions no-print">
    <a class="btn btn-primary" href="#/seekers/handoff">${esc(t("plan.handoff"))}</a>
    <button type="button" class="btn btn-secondary" data-escalate>${esc(t("plan.talk"))}</button>
    <button type="button" class="btn btn-link" data-startover>${esc(t("plan.startOver"))}</button>
  </div>`);
  $("#printBtn").addEventListener("click", () => window.print());
  $("#copyBtn").addEventListener("click", copyPlan);
}

function planToText(p, prov, occ) {
  const L = [t("plan.copyHeader"), t("plan.copyNote"), "", p.summary, "", t("plan.h7") + ":"];
  p.sevenDay.forEach((x) => L.push(" [ ] " + x.text));
  L.push("", t("plan.h30") + ":"); p.thirtyDay.forEach((x) => L.push(" [ ] " + x.text));
  L.push("", t("plan.hSteps") + ":");
  p.steps.forEach((s) => {
    L.push(s.order + ". " + s.title, "   " + t("plan.whyStep", { n: s.order }) + " " + s.why);
    s.matches.forEach((m) => { const o = occ[m.soc]; if (o) L.push("   * " + o.title + " (SOC " + o.soc + "): " + money(hourlyOf(o)) + "/hr [" + t("src.oews") + "]"); });
    s.providers.forEach((id) => prov[id] && L.push("   > " + prov[id].name + " [" + t("common.synthetic") + "] " + prov[id].contact.phone));
  });
  L.push("", t("escalate.title") + ": (555) 010-0199 [" + t("common.synthetic") + "]");
  return L.join("\n");
}

async function copyPlan() {
  const status = $("#copyStatus");
  try { await navigator.clipboard.writeText(lastPlanText); status.textContent = t("plan.copied"); }
  catch (e) {
    const ta = document.createElement("textarea"); ta.value = lastPlanText; ta.setAttribute("aria-label", t("plan.copy")); ta.className = "copy-fallback";
    document.body.appendChild(ta); ta.select(); let ok = false; try { ok = document.execCommand("copy"); } catch (err) {} ta.remove();
    status.textContent = ok ? t("plan.copied") : t("plan.copyFailed");
  }
}

async function handoff() {
  const { profile, plan } = await currentPlan();
  const needs = plan.steps.map((s) => s.category).filter((c, i, a) => c !== "coaching" && a.indexOf(c) === i);
  setPage(t("handoff.title"), `
  <h1>${esc(t("handoff.title"))}</h1>
  <p class="lead">${esc(t("handoff.lead"))}</p>
  <section class="note" aria-labelledby="what-h">
    <h2 id="what-h">${esc(t("handoff.whatTitle"))}</h2>
    <p>${esc(t("handoff.whatIntro"))}</p>
    <dl class="summary">
      <div><dt>${esc(t("handoff.goal"))}</dt><dd>${esc(profile.goal ? t("q.goal.options." + profile.goal) : t("handoff.none"))}</dd></div>
      <div><dt>${esc(t("handoff.needs"))}</dt><dd>${esc(needs.map((c) => t("categories." + c)).join(", ") || t("handoff.none"))}</dd></div>
      <div><dt>${esc(t("handoff.steps"))}</dt><dd><ol>${plan.steps.map((s) => `<li>${esc(s.title)}</li>`).join("")}</ol></dd></div>
    </dl>
    <p class="muted">${esc(t("handoff.notShared"))}</p>
  </section>
  <form id="hform" novalidate>
    <div class="consent"><input type="checkbox" id="consent" aria-describedby="consentHint"><label for="consent">${esc(t("handoff.consent"))}</label></div>
    <p id="consentHint" class="help">${esc(t("handoff.needConsent"))}</p>
    <div class="actions"><button type="submit" class="btn btn-primary" id="sendBtn" aria-disabled="true">${esc(t("handoff.send"))}</button>
    <a class="btn btn-secondary" href="#/seekers/plan">${esc(t("handoff.backToPlan"))}</a></div>
    <p id="hstatus" class="status" role="status" aria-live="polite"></p>
  </form>`);
  const cb = $("#consent"), btn = $("#sendBtn");
  cb.addEventListener("change", () => btn.setAttribute("aria-disabled", cb.checked ? "false" : "true"));
  $("#hform").addEventListener("submit", (e) => {
    e.preventDefault();
    if (!cb.checked) { $("#hstatus").textContent = t("handoff.needConsent"); cb.focus(); return; }
    const id = addReferral(needs);
    setPage(t("handoff.doneTitle"), `<h1>${esc(t("handoff.doneTitle"))}</h1><p class="lead">${esc(t("handoff.doneText"))}</p>
      <p class="muted">${esc(t("staff.refId"))}: ${esc(id)}</p>
      <div class="actions"><a class="btn btn-primary" href="#/seekers/plan">${esc(t("handoff.backToPlan"))}</a></div>`);
  });
}

async function partners() {
  const data = await loadData();
  const cats = Object.keys(t("categories"));
  setPage(t("partners.title"), `
  <p class="eyebrow"><span class="badge badge-later">${esc(t("common.laterPhase"))}</span></p>
  <h1>${esc(t("partners.title"))}</h1><p class="lead">${esc(t("partners.lead"))}</p>
  <ul class="cards" role="list">${[1, 2, 3].map((i) => `<li class="card"><h2 class="h3">${esc(t("partners.c" + i + "t"))}</h2><p>${esc(t("partners.c" + i))}</p></li>`).join("")}</ul>
  <section class="note" aria-labelledby="dir-h"><h2 id="dir-h">${esc(t("partners.tryTitle"))}</h2><p>${esc(t("partners.tryText"))}</p>
    <label for="catSel">${esc(t("partners.filter"))}</label>
    <select id="catSel">${cats.map((c) => `<option value="${c}">${esc(t("categories." + c))}</option>`).join("")}</select>
    <ul id="dirList" class="providers" role="list" aria-live="polite"></ul></section>
  <p><a class="btn btn-secondary" href="#/">${esc(t("common.home"))}</a></p>`);
  const draw = () => { const c = $("#catSel").value; $("#dirList").innerHTML = data.providers.filter((p) => p.category === c).map((x) => `<li class="provider"><p class="provider-name">${esc(x.name)} ${synth()}</p><p>${esc(x.whatTheyDo)}</p>
    <p class="meta">${esc(t("partners.schedule"))}: ${esc(x.schedule.join(", ").replace(/_/g, " "))} · ${esc(t("partners.languages"))}: ${esc(x.languages.join(", "))} · ${esc(t("partners.ages"))}: ${esc(x.ages)}</p><p class="meta">${provSrc(x)}</p></li>`).join(""); };
  $("#catSel").addEventListener("change", draw); draw();
}

function employers() {
  setPage(t("employers.title"), `
  <p class="eyebrow"><span class="badge badge-later">${esc(t("common.laterPhase"))}</span></p>
  <h1>${esc(t("employers.title"))}</h1><p class="lead">${esc(t("employers.lead"))}</p>
  <ul class="cards" role="list">${[1, 2, 3, 4].map((i) => `<li class="card"><h2 class="h3">${esc(t("employers.c" + i + "t"))}</h2><p>${esc(t("employers.c" + i))}</p></li>`).join("")}</ul>
  <p><a class="btn btn-secondary" href="#/">${esc(t("common.home"))}</a></p>`);
}

// ---------- Staff view (demo) ----------
async function staff(tab) {
  const data = await loadData();
  const refs = getReferrals();
  const tabs = [["dash", "tDash"], ["dir", "tDir"], ["queue", "tQueue"], ["ref", "tRef"]];
  let body = "";
  if (tab === "dash") {
    const counts = {}; refs.forEach((r) => r.needs.forEach((n) => { counts[n] = (counts[n] || 0) + 1; }));
    const ver = data.providers.filter((p) => p.verifiedOn).length;
    body = `<h2>${esc(t("staff.dashTitle"))}</h2><p class="muted">${esc(t("staff.dashNote"))}</p>
      <ul class="kpis" role="list">
        <li><span class="kpi">${refs.length}</span>${esc(t("staff.kReferrals"))}</li>
        <li><span class="kpi">${data.providers.length}</span>${esc(t("staff.kProviders"))}</li>
        <li><span class="kpi">${ver}</span>${esc(t("staff.kVerified"))}</li>
        <li><span class="kpi">${data.providers.length - ver}</span>${esc(t("staff.kUnverified"))}</li></ul>
      <h3>${esc(t("staff.byNeed"))}</h3>
      ${Object.keys(counts).length ? `<table><caption class="visually-hidden">${esc(t("staff.byNeed"))}</caption><thead><tr><th scope="col">${esc(t("staff.need"))}</th><th scope="col">${esc(t("staff.count"))}</th></tr></thead><tbody>${Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<tr><td>${esc(t("categories." + k))}</td><td>${v}</td></tr>`).join("")}</tbody></table>` : `<p>${esc(t("staff.noData"))}</p>`}`;
  } else if (tab === "dir") {
    body = `<h2>${esc(t("staff.dirTitle"))}</h2><p class="muted">${esc(t("staff.dirNote"))}</p>
      <p id="sstatus" class="status" role="status" aria-live="polite"></p>
      <ul class="providers" role="list">${data.providers.map((p) => `<li class="provider"><p class="provider-name">${esc(p.name)} ${synth()}</p>
        <p class="meta">${esc(t("categories." + p.category))} · ${esc(p.contact.phone)} · ${provSrc(p)}</p>
        <details><summary>${esc(t("staff.edit"))}<span class="visually-hidden">: ${esc(p.name)}</span></summary>
        <form class="edit" data-id="${esc(p.id)}">
          <label for="n-${p.id}">${esc(t("staff.fName"))}</label><input id="n-${p.id}" name="name" value="${esc(p.name)}">
          <label for="w-${p.id}">${esc(t("staff.fWhat"))}</label><textarea id="w-${p.id}" name="whatTheyDo" rows="2">${esc(p.whatTheyDo)}</textarea>
          <label for="e-${p.id}">${esc(t("staff.fElig"))}</label><input id="e-${p.id}" name="eligibility" value="${esc(p.eligibility)}">
          <label for="p-${p.id}">${esc(t("staff.fPhone"))}</label><input id="p-${p.id}" name="phone" value="${esc(p.contact.phone)}">
          <button type="submit" class="btn btn-primary">${esc(t("staff.save"))}</button></form></details></li>`).join("")}</ul>`;
  } else if (tab === "queue") {
    const q = data.providers.filter((p) => !p.verifiedOn);
    body = `<h2>${esc(t("staff.queueTitle"))}</h2><p class="muted">${esc(t("staff.queueNote"))}</p>
      ${q.length ? `<ul class="providers" role="list">${q.map((p) => `<li class="provider"><p class="provider-name">${esc(p.name)} ${synth()}</p><p class="meta">${provSrc(p)}</p>
        <button type="button" class="btn btn-secondary" data-verify="${esc(p.id)}">${esc(t("staff.markVerified"))}<span class="visually-hidden">: ${esc(p.name)}</span></button></li>`).join("")}</ul>` : `<p>${esc(t("staff.queueEmpty"))}</p>`}`;
  } else {
    body = `<h2>${esc(t("staff.refTitle"))}</h2><p class="muted">${esc(t("staff.refNote"))}</p>
      ${refs.length ? `<div class="table-wrap"><table><caption class="visually-hidden">${esc(t("staff.refTitle"))}</caption><thead><tr><th scope="col">${esc(t("staff.refId"))}</th><th scope="col">${esc(t("staff.refDate"))}</th><th scope="col">${esc(t("staff.refNeeds"))}</th><th scope="col">${esc(t("staff.refStatus"))}</th></tr></thead><tbody>
      ${refs.map((r) => `<tr><td>${esc(r.id)}</td><td>${esc(r.date)}</td><td>${esc(r.needs.map((n) => t("categories." + n)).join(", "))}</td><td>${r.status === "new" ? `${esc(t("staff.statusNew"))} <button type="button" class="btn btn-link" data-contacted="${esc(r.id)}">${esc(t("staff.markContacted"))}<span class="visually-hidden">: ${esc(r.id)}</span></button>` : esc(t("staff.statusContacted"))}</td></tr>`).join("")}</tbody></table></div>` : `<p>${esc(t("staff.noData"))}</p>`}`;
  }
  setPage(t("staff.title"), `
  <p class="eyebrow"><span class="badge badge-later">${esc(t("app.demo"))}</span></p>
  <h1>${esc(t("staff.title"))}</h1><p>${esc(t("staff.lead"))}</p>
  <nav class="jump" aria-label="${esc(t("staff.tabsLabel"))}">${tabs.map(([k, l]) => `<a href="#/staff/${k}" ${k === tab ? 'aria-current="page"' : ""}>${esc(t("staff." + l))}</a>`).join("")}</nav>
  <section class="staff-body">${body}</section>
  <p class="actions"><button type="button" class="btn btn-link" id="resetStaff">${esc(t("staff.reset"))}</button></p>`);
  $("#resetStaff").addEventListener("click", () => { resetStaff(); staff(tab); });
  document.querySelectorAll("form.edit").forEach((f) => f.addEventListener("submit", (e) => {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(f).entries());
    saveProviderEdit(f.dataset.id, fd);
    staff("dir").then(() => { $("#sstatus").textContent = t("staff.saved"); });
  }));
  document.querySelectorAll("[data-verify]").forEach((b) => b.addEventListener("click", () => { markVerified(b.dataset.verify); staff("queue"); }));
  document.querySelectorAll("[data-contacted]").forEach((b) => b.addEventListener("click", () => { setReferralStatus(b.dataset.contacted, "contacted"); staff("ref"); }));
}

function notFound() { setPage(t("common.notFoundTitle"), `<h1>${esc(t("common.notFoundTitle"))}</h1><p><a class="btn btn-primary" href="#/">${esc(t("common.goHome"))}</a></p>`); }

// ---------- global handlers + router ----------
function openEscalation() { const d = $("#escalate"); if (typeof d.showModal === "function") d.showModal(); else d.setAttribute("open", ""); $("#esc-h").focus(); }
function closeEscalation() { const d = $("#escalate"); if (d.close) d.close(); else d.removeAttribute("open"); }

function route() {
  const h = location.hash.replace(/^#/, "") || "/";
  const m = h.match(/^\/seekers\/q\/(\d+)$/);
  const s = h.match(/^\/staff(?:\/(dash|dir|queue|ref))?$/);
  if (h === "/") return landing();
  if (h === "/privacy") return privacy();
  if (h === "/seekers/start") return seekerStart();
  if (m) return question(Number(m[1]));
  if (h === "/seekers/plan") return planScreen();
  if (h === "/seekers/handoff") return handoff();
  if (h === "/partners") return partners();
  if (h === "/employers") return employers();
  if (s) return staff(s[1] || "dash");
  if (["p7", "p30", "pall"].includes(h)) return; // in-page jumps on the plan
  return notFound();
}

document.addEventListener("click", (e) => {
  if (e.target.closest("[data-escalate]")) { e.preventDefault(); openEscalation(); return; }
  if (e.target.closest("[data-startover]")) { e.preventDefault(); store.clear(); if (location.hash === "#/" || !location.hash) route(); else location.hash = "#/"; return; }
  const j = e.target.closest("[data-jump]");
  if (j) { e.preventDefault(); const el = document.getElementById(j.dataset.jump); if (el) { const hd = el.querySelector("h2"); hd.setAttribute("tabindex", "-1"); el.scrollIntoView(); hd.focus({ preventScroll: true }); } return; }
  if (e.target.closest("[data-close]")) closeEscalation();
});
window.addEventListener("hashchange", route);

(async function init() {
  const lang = new URLSearchParams(location.search).get("lang") || "en";
  await loadLang(lang);
  chrome();
  route();
})();
