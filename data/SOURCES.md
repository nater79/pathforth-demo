# Data sources (Pathforth demo)

Occupational figures are from the repository snapshot. They have not been independently audited.

## 1. Public data (labeled "Public data")

| What | Source | As of | File / field |
|---|---|---|---|
| Median hourly and annual wage, 25th/75th percentile hourly, employment count | U.S. Bureau of Labor Statistics, Occupational Employment and Wage Statistics (OEWS), **Charlotte-Concord-Gastonia, NC-SC MSA (area 16740)**. Downloaded from https://www.bls.gov/oes/special-requests/oesm25ma.zip (file MSA_M2025_dl.xlsx) | May 2025 estimates; retrieved 2026-12-14 | data/occupations.json → charlotte.*; extracted rows in data/raw/oews_may2025_charlotte_msa_selected.csv |
| Projected growth 2025-35, annual openings, typical entry education, work experience, on-the-job training | U.S. Bureau of Labor Statistics, Employment Projections, Table 1.2 (national, not local). https://www.bls.gov/emp/ind-occ-matrix/occupation.xlsx | 2025-35 projections; retrieved 2026-12-14 | national.*, typicalEntryEducation, onTheJobTraining |
| Key skills (top Essential + Transferable Skills) | O*NET OnLine occupation summary pages, e.g. https://www.onetonline.org/link/summary/29-2061.00 | Retrieved 2026-12-14 | keySkills, onetCode, onetTitle |

Notes:
- 36 occupations were chosen as a demo sample of entry and middle-skill jobs common in workforce programs. Selection is ours, not an official list.
- Teaching Assistants (25-9045) have annual wages only in OEWS; the engine estimates hourly (annual / 2080).
- Two occupations (EMTs 29-2042, Teaching Assistants 25-9045) returned no parsable O*NET skills, so none are shown.
- Growth is national (BLS does not publish MSA projections).

## 2. Pathforth demo rules (illustrative)

- **Demand level** (High / Medium / Lower): points from Charlotte employment (10,000+ = 2, 3,000+ = 1) plus national growth (8%+ = 2, 3%+ = 1). 3+ points = High, 2 = Medium, else Lower. This is a transparent demo rule, not an official forecast.
- **Training path** wording is mapped from the BLS typical entry education and on-the-job training category (apprenticeship, postsecondary nondegree award, associate, bachelor's, or on-the-job).
- "Ready now" compares education to typical entry education. The first-job option also screens for related experience. Missing education uses rank zero. Where a previous occupation is selected, the count of shared O*NET skills is the primary sort within each group, followed by the rules score and hourly pay. No credential or eligibility is inferred.


## Providers
Public sources and review dates are in public.json. Null means unverified. Contact 704-566-2870 is listed by Charlotte Works. Emergency references https://www.911.gov/ https://988lifeline.org/ https://nc211.org/. The partner dataset providers.json is fictional. Its tags and schedules are examples only. No status updates on real records.