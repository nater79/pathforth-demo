// Data access. Reads data/*.json and applies Staff view (demo) edits saved in this browser.
const LS_PROV = "pathforth.staff.providerEdits.v1";
const LS_REF = "pathforth.staff.referrals.v1";

let base = null;
const ls = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
};

export async function loadData() {
  if (!base) {
    const [o, p] = await Promise.all([fetch("data/occupations.json").then((r) => r.json()), fetch("data/providers.json").then((r) => r.json())]);
    base = { occupations: o.occupations, sources: o.sources, providers: p.providers };
  }
  const edits = ls.get(LS_PROV, {});
  return {
    occupations: base.occupations,
    sources: base.sources,
    providers: base.providers.map((p) => Object.assign({}, p, edits[p.id] || {}))
  };
}

export const EDITABLE = ["name", "whatTheyDo", "eligibility", "phone"];

export function saveProviderEdit(id, fields) {
  const edits = ls.get(LS_PROV, {});
  const cur = edits[id] || {};
  if (fields.phone != null) { cur.contact = { phone: fields.phone, note: "Synthetic sample contact." }; delete fields.phone; }
  edits[id] = Object.assign(cur, fields, { editedOn: today() });
  ls.set(LS_PROV, edits);
}

export function markVerified(id) {
  const edits = ls.get(LS_PROV, {});
  edits[id] = Object.assign(edits[id] || {}, { verifiedOn: today() });
  ls.set(LS_PROV, edits);
}

export function addReferral(needs) {
  const refs = ls.get(LS_REF, []);
  const id = "R-" + String(refs.length + 1).padStart(3, "0");
  refs.push({ id: id, date: today(), needs: needs, status: "new" });
  ls.set(LS_REF, refs);
  return id;
}
export function getReferrals() { return ls.get(LS_REF, []); }
export function setReferralStatus(id, status) { const r = getReferrals(); r.forEach((x) => { if (x.id === id) x.status = status; }); ls.set(LS_REF, r); }
export function resetStaff() { try { localStorage.removeItem(LS_PROV); localStorage.removeItem(LS_REF); } catch (e) {} }

export function today() {
  const d = new Date();
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}
