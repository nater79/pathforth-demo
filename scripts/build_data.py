#!/usr/bin/env python3
"""Rebuild data/occupations.json from public sources.

Inputs (download into _research/ first, see data/SOURCES.md):
  - BLS OEWS May 2025 MSA file: _research/oesm25ma/MSA_M2025_dl.xlsx  (area 16740 = Charlotte-Concord-Gastonia, NC-SC)
  - BLS Employment Projections 2025-35: _research/occupation.xlsx (Table 1.2)
  - O*NET OnLine summary pages (fetched live, cached in _research/onet/)
"""
import json, os, re, time, urllib.request, csv, html

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
R = os.path.join(ROOT, '_research')
OUT = os.path.join(ROOT, 'data')

# soc, field, skill tags (our tagging, used by the rules engine)
OCCS = [
 ("31-1131","healthcare",["caring","people"]),
 ("31-9092","healthcare",["caring","office","people"]),
 ("29-2052","healthcare",["detail","customer","computers"]),
 ("29-2061","healthcare",["caring","people","detail"]),
 ("29-1141","healthcare",["caring","people","detail"]),
 ("31-9091","healthcare",["caring","detail"]),
 ("29-2042","healthcare",["caring","driving","people"]),
 ("43-6013","healthcare",["office","computers","customer"]),
 ("47-2111","trades",["building","detail"]),
 ("49-9021","trades",["building","driving"]),
 ("47-2152","trades",["building"]),
 ("51-4121","trades",["building","detail"]),
 ("47-2031","trades",["building"]),
 ("49-3023","trades",["building","detail"]),
 ("49-9071","trades",["building"]),
 ("53-3032","logistics",["driving"]),
 ("53-3033","logistics",["driving","customer"]),
 ("53-7062","logistics",["warehouse"]),
 ("53-7051","logistics",["warehouse","driving"]),
 ("43-5071","logistics",["warehouse","computers","detail"]),
 ("15-1232","tech",["computers","customer"]),
 ("15-1212","tech",["computers","detail"]),
 ("43-4051","office",["customer","computers","people"]),
 ("43-3031","office",["money","computers","detail"]),
 ("43-6014","office",["office","computers","detail"]),
 ("43-4171","office",["customer","office","people"]),
 ("13-2011","office",["money","computers","detail"]),
 ("35-2014","hospitality",["cooking"]),
 ("41-2031","hospitality",["customer","people","money"]),
 ("41-2011","hospitality",["customer","money"]),
 ("37-2011","hospitality",["building"]),
 ("33-9032","hospitality",["people","detail"]),
 ("39-9011","education",["caring","people"]),
 ("25-9045","education",["caring","people"]),
 ("51-9061","manufacturing",["detail","warehouse"]),
 ("51-4041","manufacturing",["building","detail","computers"]),
]

def load_oews():
    cache = os.path.join(R,'clt_oews_2025.json')
    if not os.path.exists(cache):
        import openpyxl
        ws = openpyxl.load_workbook(os.path.join(R,'oesm25ma','MSA_M2025_dl.xlsx'), read_only=True).worksheets[0]
        hdr, out = None, []
        for row in ws.iter_rows(values_only=True):
            if hdr is None: hdr = row; continue
            if str(row[0]) == '16740': out.append(dict(zip(hdr, row)))
        json.dump(out, open(cache,'w'), default=str)
    rows = json.load(open(cache))
    return {r['OCC_CODE']: r for r in rows if str(r.get('O_GROUP')) == 'detailed' and str(r.get('AREA')) == '16740'}

def load_ep():
    import openpyxl
    wb = openpyxl.load_workbook(os.path.join(R,'occupation.xlsx'), read_only=True)
    ws = wb['Table 1.2']
    out = {}
    for row in ws.iter_rows(min_row=3, values_only=True):
        if row[1]: out[row[1]] = row
    return out

def onet(soc):
    os.makedirs(os.path.join(R,'onet'), exist_ok=True)
    code = None
    for suf in ['00','01','02','03','04','05','06','07','08']:
        p = os.path.join(R,'onet','%s.%s.html' % (soc, suf))
        if os.path.exists(p): code = '%s.%s' % (soc, suf); break
    if not code:
        for suf in ['00','01','02','03','04','05','06','07','08']:
            try:
                req = urllib.request.Request('https://www.onetonline.org/link/summary/%s.%s' % (soc, suf), headers={'User-Agent':'Mozilla/5.0 (demo data build)'})
                data = urllib.request.urlopen(req, timeout=30).read()
                code = '%s.%s' % (soc, suf); p = os.path.join(R,'onet',code+'.html'); open(p,'wb').write(data); time.sleep(0.6); break
            except Exception:
                time.sleep(0.3)
    if not code: return {'onetCode': None, 'onetTitle': None, 'skills': [], 'brightOutlook': False}
    t = open(p, encoding='utf-8', errors='ignore').read()
    def section(key, n):
        i = t.find('id="%s"' % key)
        if i < 0: return []
        j = t.find('class="reportsection"', i + 40)
        seg = t[i:(j if j > 0 else i + 6000)]
        s = re.sub(r'<[^>]+>', ' ', seg); s = html.unescape(re.sub(r'\s+', ' ', s))
        s = s.replace('Related occupations', '|')
        return [x.strip() for x in re.findall(r'(?:\||displayed \( Show all Show top 5 \)|displayed)\s*([A-Z][A-Za-z ,\-]+?) — ', s)][:n]
    title = re.search(r'<title>[^<]*? - ([^<]+)</title>', t)
    return {
        'onetCode': code,
        'onetTitle': html.unescape(title.group(1)).strip() if title else None,
        'skills': [x.strip() for x in section('EssentialSkills',3) + section('TransferableSkills',3)],
    }

def num(v):
    try: return float(v)
    except Exception: return None

def path_for(edu, ojt):
    e = (edu or '').lower(); o = (ojt or '').lower()
    if 'apprenticeship' in o:
        return {"type":"apprenticeship","label":"Registered apprenticeship (earn while you learn)","typicalLength":"Usually multi-year, paid","steps":["Ask a career coach about local apprenticeship openings","Apply to an apprenticeship sponsor or pre-apprenticeship program","Work and train at the same time while you earn"]}
    if 'postsecondary nondegree' in e:
        return {"type":"certificate","label":"Short-term certificate or license program","typicalLength":"Weeks to about a year","steps":["Compare approved training programs (community college or training provider)","Ask a career coach whether you may qualify for training funds (for example WIOA)","Finish the program and any required state exam or license"]}
    if "associate" in e:
        return {"type":"associate","label":"Associate degree (about 2 years)","typicalLength":"About 2 years full time","steps":["Talk to a community college advisor about the program","Apply for financial aid (FAFSA) and ask about training funds","Look for entry jobs in the field while you study"]}
    if "bachelor" in e:
        return {"type":"bachelor","label":"Bachelor's degree (about 4 years)","typicalLength":"About 4 years full time","steps":["Start with a related entry-level job or certificate","Talk to a college advisor about transfer and part-time options","Apply for financial aid (FAFSA)"]}
    return {"type":"onthejob","label":"Apply now and learn on the job","typicalLength":"Training usually happens on the job","steps":["Update a simple resume","Apply to openings and ask about paid on-the-job training","Ask a career coach about short courses that help you stand out"]}

EDU_RANK = {"No formal educational credential":0,"High school diploma or equivalent":1,"Some college, no degree":2,"Postsecondary nondegree award":2,"Associate's degree":3,"Bachelor's degree":4,"Master's degree":5,"Doctoral or professional degree":6}

def demand(emp, growth):
    # Our transparent rule (not an official forecast); see data/SOURCES.md
    pts = 0
    if emp is not None: pts += 2 if emp >= 10000 else 1 if emp >= 3000 else 0
    if growth is not None: pts += 2 if growth >= 8 else 1 if growth >= 3 else 0
    return "High" if pts >= 3 else "Medium" if pts >= 2 else "Lower"

def main():
    oews, ep = load_oews(), load_ep()
    occs, raw = [], []
    for soc, field, tags in OCCS:
        o = oews.get(soc); e = ep.get(soc)
        if not o: print('MISSING OEWS', soc); continue
        n = onet(soc)
        emp = num(o['TOT_EMP']); growth = num(e[8]) if e else None
        edu = e[12] if e else None; ojt = e[14] if e else None
        occs.append({
            "soc": soc,
            "onetCode": n['onetCode'], "onetTitle": n['onetTitle'],
            "title": o['OCC_TITLE'],
            "field": field,
            "tags": tags,
            "charlotte": {
                "employment": int(emp) if emp else None,
                "medianHourly": num(o['H_MEDIAN']),
                "medianAnnual": num(o['A_MEDIAN']),
                "hourly25th": num(o['H_PCT25']),
                "hourly75th": num(o['H_PCT75']),
                "source": "BLS OEWS May 2025, Charlotte-Concord-Gastonia NC-SC MSA (16740)"
            },
            "national": {
                "growthPct2025_35": growth,
                "annualOpenings": round(num(e[10])*1000) if e and num(e[10]) else None,
                "source": "BLS Employment Projections 2025-35 (national)"
            },
            "typicalEntryEducation": edu,
            "entryEducationRank": EDU_RANK.get(edu, 1),
            "workExperience": e[13] if e else None,
            "onTheJobTraining": ojt,
            "demandLevel": demand(emp, growth),
            "keySkills": n['skills'],
            "trainingPath": path_for(edu, ojt),
            "sampleData": True
        })
        raw.append([soc, o['OCC_TITLE'], o['TOT_EMP'], o['H_MEDIAN'], o['A_MEDIAN'], o['H_PCT25'], o['H_PCT75'], o['LOC_QUOTIENT']])
    json.dump({"_label":"Sample data for a demo. Public figures from BLS and O*NET; see data/SOURCES.md. Demand level is our own rule, not an official forecast.","area":"Charlotte-Concord-Gastonia, NC-SC MSA","occupations":occs}, open(os.path.join(OUT,'occupations.json'),'w'), indent=1)
    os.makedirs(os.path.join(OUT,'raw'), exist_ok=True)
    with open(os.path.join(OUT,'raw','oews_may2025_charlotte_msa_selected.csv'),'w',newline='') as f:
        w = csv.writer(f); w.writerow(['OCC_CODE','OCC_TITLE','TOT_EMP','H_MEDIAN','A_MEDIAN','H_PCT25','H_PCT75','LOC_QUOTIENT']); w.writerows(raw)
    print(len(occs), 'occupations written. NOTE: run scripts/add_sources.py next to attach source/as-of metadata.')
    for x in occs: print(x['soc'], x['title'][:40], x['charlotte']['medianHourly'], x['charlotte']['employment'], x['national']['growthPct2025_35'], x['typicalEntryEducation'], '|', x['onTheJobTraining'], '|', x['demandLevel'], x['keySkills'])

if __name__ == '__main__': main()
