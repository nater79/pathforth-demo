#!/usr/bin/env python3
"""Attach source / as-of metadata to data/occupations.json after scripts/build_data.py."""
import json, os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
p = os.path.join(ROOT, 'data', 'occupations.json')
o = json.load(open(p))
o['_label'] = "Public figures (BLS, O*NET) with source and as-of date for each field. Training-path wording and demand level are Pathforth rules, labeled as such. Demo data only."
o['sources'] = {
 "oews": {"name": "U.S. Bureau of Labor Statistics, Occupational Employment and Wage Statistics (OEWS), Charlotte-Concord-Gastonia NC-SC MSA (16740)", "asOf": "May 2025 estimates", "url": "https://www.bls.gov/oes/special-requests/oesm25ma.zip", "retrieved": "2026-12-14"},
 "ep": {"name": "U.S. Bureau of Labor Statistics, Employment Projections 2025-35 (national), Table 1.2", "asOf": "2025-35 projections", "url": "https://www.bls.gov/emp/ind-occ-matrix/occupation.xlsx", "retrieved": "2026-12-14"},
 "onet": {"name": "O*NET OnLine occupation summaries (Essential and Transferable Skills)", "asOf": "Retrieved 2026-12-14", "url": "https://www.onetonline.org/", "retrieved": "2026-12-14"},
 "rules": {"name": "Pathforth demo rules (demand rating and training-path wording derived from the BLS fields above)", "asOf": "2026-12-14", "url": "data/SOURCES.md", "retrieved": "2026-12-14"}
}
for x in o['occupations']:
    x['sourceRefs'] = {"wages": "oews", "employment": "oews", "growth": "ep", "entryEducation": "ep", "keySkills": "onet", "demandLevel": "rules", "trainingPath": "rules"}
json.dump(o, open(p, 'w'), indent=1)
print('sources attached to', len(o['occupations']), 'occupations')
