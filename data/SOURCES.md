# Data sources (Pathforth demo)

Everything shown in the app carries a source and an as-of date. Two kinds of data:

## 1. Public data (labeled "Public data")

| What | Source | As of | File / field |
|---|---|---|---|
| Median hourly and annual wage, 25th/75th percentile hourly, employment count | U.S. Bureau of Labor Statistics, Occupational Employment and Wage Statistics (OEWS), **Charlotte-Concord-Gastonia, NC-SC MSA (area 16740)**. Downloaded from https://www.bls.gov/oes/special-requests/oesm25ma.zip (file MSA_M2025_dl.xlsx) | May 2025 estimates; retrieved 2026-12-14 | data/occupations.json → charlotte.*; extracted rows in data/raw/oews_may2025_charlotte_msa_selected.csv |
| Projected growth 2025-35, annual openings, typical entry education, work experience, on-the-job training | U.S. Bureau of Labor Statistics, Employment Projections, Table 1.2 (national, not local). https://www.bls.gov/emp/ind-occ-matrix/occupation.xlsx | 2025-35 projections; retrieved 2026-12-14 | national.*, typicalEntryEducation, onTheJobTraining |
| Key skills (top Essential + Transferable Skills) | O*NET OnLine occupation summary pages, e.g. https://www.onetonline.org/link/summary/29-2061.00 | Retrieved 2026-12-14 | keySkills, onetCode, onetTitle |

Notes:
- 36 occupations were chosen as a demo sample of entry and middle-skill jobs common in workforce programs. Selection is ours, not an official list.
- Teaching Assistants (25-9045) have annual wages only in OEWS; the app shows hourly as "estimated from yearly" (annual / 2080).
- Two occupations (EMTs 29-2042, Teaching Assistants 25-9045) returned no parsable O*NET skills, so none are shown.
- Growth is national (BLS does not publish MSA projections). The app says "U.S. growth".

## 2. Pathforth demo rules (labeled "Pathforth demo rule")

- **Demand level** (High / Medium / Lower): points from Charlotte employment (10,000+ = 2, 3,000+ = 1) plus national growth (8%+ = 2, 3%+ = 1). 3+ points = High, 2 = Medium, else Lower. This is a transparent demo rule, not an official forecast.
- **Training path** wording is mapped from the BLS typical entry education and on-the-job training category (apprenticeship, postsecondary nondegree award, associate, bachelor's, or on-the-job).
- "Ready now" means the person's stated education meets the BLS typical entry education.

## 3. Synthetic data (labeled "Synthetic sample")

- data/providers.json: all 19 providers, programs, eligibility rules, schedules and contacts are **made up**. Names start with "Sample". They are not real organizations or partners. Phone numbers use the reserved fictional range 555-0100 to 555-0199. Each record has source "Synthetic demo record", asOf 2026-12-14, and verifiedOn null until a staff user marks it verified in the Staff view (demo).
- Counselor contact (555) 010-0199 and counselor@example.org are synthetic.
- The only real numbers shown are 911 and the 988 Suicide & Crisis Lifeline, as public safety lines (not partners).

## Rebuild

    # download the two BLS files into _research/ (see URLs above), unzip oesm25ma.zip, then:
    python3 scripts/build_data.py && python3 scripts/add_sources.py
