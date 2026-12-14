// Translation helper. All UI strings live in i18n/<lang>.json. English is the source.
// es.json is a DRAFT stub; any missing key falls back to English, then to the key itself.
// Usage: await loadLang("en"); t("plan.title"); t("chat.progress", { i: 2, n: 12 })
const dicts = {};
let current = "en";

export async function loadLang(code) {
  if (!dicts.en) dicts.en = await fetch("i18n/en.json").then((r) => r.json());
  if (code !== "en" && !dicts[code]) {
    try { dicts[code] = await fetch("i18n/" + code + ".json").then((r) => r.json()); } catch (e) { code = "en"; }
  }
  current = code;
  document.documentElement.lang = code;
}

export function getLang() { return current; }

function read(dict, key) {
  return key.split(".").reduce((o, k) => (o && o[k] != null ? o[k] : undefined), dict);
}

export function t(key, params) {
  let v = read(dicts[current], key);
  if (v == null) v = read(dicts.en, key);
  if (v == null) return key;
  if (typeof v !== "string") return v;
  return params ? v.replace(/\{(\w+)\}/g, (m, k) => (params[k] != null ? String(params[k]) : m)) : v;
}
