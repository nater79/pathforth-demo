// Intake definition: structure only. All user-facing words live in i18n/<lang>.json
// so the same flow can be translated (RFP: architecture must support English + Spanish).
// type: "single" (radio) or "multi" (checkboxes). Every question can be skipped.

export const QUESTIONS = [
  { id: "goal", type: "single", options: ["job_now", "better_pay", "training", "change", "unsure"] },
  { id: "interests", type: "multi", options: ["healthcare", "trades", "logistics", "tech", "office", "hospitality", "education", "manufacturing", "unsure"] },
  { id: "workStatus", type: "single", options: ["working", "recent", "past", "never"] },
  { id: "skills", type: "multi", options: ["customer", "people", "caring", "driving", "computers", "office", "building", "warehouse", "cooking", "money", "detail"] },
  { id: "education", type: "single", options: ["0", "1", "2", "3", "4"] },
  { id: "ageGroup", type: "single", options: ["under18", "18to24", "25plus"] },
  { id: "schedule", type: "multi", options: ["weekday_day", "evenings", "weekends", "parttime"] },
  { id: "payNeed", type: "single", options: ["0", "15", "18", "22", "28"] },
  { id: "childcare", type: "single", options: ["no", "under5", "school", "both", "sometimes"] },
  { id: "transport", type: "single", options: ["car", "car_unreliable", "transit", "rides", "walkbike", "none"] },
  { id: "housing", type: "multi", exclusive: "none", options: ["behind_rent", "may_lose", "no_place", "behind_utility", "shutoff", "none"] },
  { id: "access", type: "multi", exclusive: "none", options: ["lang_es", "lang_other", "reading", "hearing", "vision", "mobility", "phone", "none"] }
];

// Turns raw answers (strings / arrays from the form) into the profile the rules engine reads.
export function toProfile(answers) {
  const a = answers || {};
  const arr = (v) => (Array.isArray(v) ? v : v ? [v] : []);
  const access = arr(a.access);
  return {
    goal: a.goal || null,
    interests: arr(a.interests).filter((x) => x !== "unsure"),
    workStatus: a.workStatus || null,
    skills: arr(a.skills),
    education: a.education != null && a.education !== "" ? Number(a.education) : null,
    ageGroup: a.ageGroup || null,
    schedule: arr(a.schedule),
    payNeed: a.payNeed ? Number(a.payNeed) : 0,
    childcare: a.childcare || null,
    transport: a.transport || null,
    housing: arr(a.housing).filter((x) => x !== "none"),
    language: access.includes("lang_es") ? "es" : access.includes("lang_other") ? "other" : "en",
    access: access.filter((x) => !["lang_es", "lang_other", "none"].includes(x))
  };
}
