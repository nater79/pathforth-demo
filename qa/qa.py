#!/usr/bin/env python3
"""Headless QA for Pathforth demo: full job-seeker flow, 7/30-day plan, consent handoff, stubs and Staff view.
axe-core (WCAG 2.0/2.1 A+AA + best-practice) on every screen, console errors, horizontal overflow, small tap targets.
Usage: AXE_PATH=/path/to/axe.min.js python3 qa/qa.py <base_url> <screenshot_dir>
"""
import json, os, sys
from playwright.sync_api import sync_playwright

BASE = sys.argv[1].rstrip('/') + '/'
OUT = sys.argv[2]
AXE = open(os.environ.get('AXE_PATH', 'node_modules/axe-core/axe.min.js')).read()
os.makedirs(OUT, exist_ok=True)
ANSWERS = {
  'goal': ['training'], 'interests': ['healthcare'], 'workStatus': ['recent'], 'skills': ['caring', 'people'],
  'education': ['1'], 'ageGroup': ['25plus'], 'schedule': ['evenings'], 'payNeed': ['18'], 'childcare': ['under5'],
  'transport': ['car_unreliable'], 'housing': ['behind_utility'], 'access': ['lang_es'],
}
SHOTS = {'landing': '01-landing', 'q3-workStatus': '02-intake-step', 'plan': '03-plan', 'handoff': '04-handoff-consent',
         'partners': '05-stub-partners', 'employers': '06-stub-employers', 'staff-dash': '07-staff-dashboard', 'staff-queue': '08-staff-queue'}
results = {'base': BASE, 'viewports': {}}

def check(page, name, vp):
    page.wait_for_timeout(250)
    if not page.evaluate("typeof axe !== 'undefined'"): page.evaluate(AXE)
    r = page.evaluate("async () => (await axe.run(document, {runOnly: {type: 'tag', values: ['wcag2a','wcag2aa','wcag21a','wcag21aa','best-practice']}})).violations.map(v => ({id: v.id, impact: v.impact, n: v.nodes.length, target: v.nodes[0] && v.nodes[0].target}))")
    ov = page.evaluate("document.documentElement.scrollWidth > document.documentElement.clientWidth")
    small = page.evaluate("""() => Array.from(document.querySelectorAll('a.btn, button, .jump a, input[type=radio] + label, input[type=checkbox] + label, select, summary, .footer-links a'))
        .filter(e => e.offsetParent !== null && !e.closest('.visually-hidden')).map(e => e.getBoundingClientRect()).filter(b => b.height < 44 || b.width < 44).length""")
    results['viewports'][vp]['screens'].append({'screen': name, 'axe': r, 'overflow': ov, 'smallTargets': small})
    if name in SHOTS: page.screenshot(path=os.path.join(OUT, '%s-%s.png' % (SHOTS[name], vp)), full_page=True)
    flag = ('AXE %d' % len(r) if r else '') + (' OVERFLOW' if ov else '') + (' SMALL %d' % small if small else '')
    print(vp, name, flag or 'ok', r if r else '')

with sync_playwright() as p:
    b = p.chromium.launch()
    for vp, (w, h) in {'1440': (1440, 900), '768': (768, 1024), '390': (390, 844)}.items():
        ctx = b.new_context(viewport={'width': w, 'height': h})
        page = ctx.new_page()
        errors = []
        page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
        page.on('pageerror', lambda e: errors.append(str(e)))
        results['viewports'][vp] = {'screens': []}
        page.goto(BASE, wait_until='networkidle'); page.wait_for_selector('h1')
        check(page, 'landing', vp)
        page.focus('a[href="#/seekers/start"]'); page.keyboard.press('Enter')   # keyboard-only start
        page.wait_for_selector('a[href="#/seekers/q/1"]')
        check(page, 'seekers-start', vp)
        page.click('a[href="#/seekers/q/1"]')
        for i, (qid, vals) in enumerate(ANSWERS.items()):
            page.wait_for_selector('input[name="%s"]' % qid)
            assert page.get_attribute('#prog', 'value') == str(i + 1)
            for v in vals:
                if i % 2 == 0:  # alternate keyboard and pointer input
                    page.focus('input[name="%s"][value="%s"]' % (qid, v)); page.keyboard.press('Space')
                else:
                    page.click('input[name="%s"][value="%s"] + label' % (qid, v))
            assert all(page.is_checked('input[name="%s"][value="%s"]' % (qid, v)) for v in vals), qid
            check(page, 'q%d-%s' % (i + 1, qid), vp)
            if i == 1:
                page.click('#backBtn'); page.wait_for_selector('input[name="goal"]')
                assert page.is_checked('input[name="goal"][value="training"]')
                page.click('button[type=submit]'); page.wait_for_selector('input[name="interests"]')
            page.click('button[type=submit]')
        page.wait_for_selector('ol.plan li.step')
        results['viewports'][vp]['planSteps'] = page.eval_on_selector_all('ol.plan li.step h3', 'els => els.map(e => e.innerText.replace(/\\s+/g, " "))')
        results['viewports'][vp]['sevenDay'] = page.eval_on_selector_all('#p7 li label', 'els => els.map(e => e.innerText)')
        results['viewports'][vp]['thirtyDayCount'] = page.eval_on_selector_all('#p30 li', 'els => els.length')
        results['viewports'][vp]['sourcesShown'] = page.eval_on_selector_all('.src', 'els => els.length')
        check(page, 'plan', vp)
        page.click('[data-escalate]'); page.wait_for_selector('dialog[open]')
        check(page, 'talk-to-person-dialog', vp)
        if vp == '1440': page.screenshot(path=os.path.join(OUT, '09-talk-to-person-1440.png'))
        page.keyboard.press('Escape')
        page.goto(BASE + '#/seekers/handoff'); page.wait_for_selector('#consent')
        page.click('#sendBtn', force=True); page.wait_for_timeout(150)
        assert page.inner_text('#hstatus').strip() != '', 'consent not enforced'
        check(page, 'handoff', vp)
        page.check('#consent'); page.click('#sendBtn'); page.wait_for_selector('text=nothing was sent')
        check(page, 'handoff-done', vp)
        page.goto(BASE + '#/partners'); page.wait_for_selector('#dirList li'); check(page, 'partners', vp)
        page.goto(BASE + '#/employers'); page.wait_for_selector('h1'); check(page, 'employers', vp)
        page.goto(BASE + '#/privacy'); page.wait_for_selector('h1'); check(page, 'privacy', vp)
        page.goto(BASE + '#/staff/dash'); page.wait_for_selector('.kpis'); check(page, 'staff-dash', vp)
        results['viewports'][vp]['staffReferrals'] = page.inner_text('.kpis li:first-child .kpi')
        page.goto(BASE + '#/staff/queue'); page.wait_for_selector('[data-verify]'); check(page, 'staff-queue', vp)
        n0 = page.eval_on_selector_all('[data-verify]', 'e => e.length'); page.click('[data-verify]'); page.wait_for_timeout(200)
        assert page.eval_on_selector_all('[data-verify]', 'e => e.length') == n0 - 1, 'verify failed'
        page.goto(BASE + '#/staff/dir'); page.wait_for_selector('form.edit', state='attached')
        page.click('.provider details summary'); page.fill('form.edit input[name=eligibility]', 'Edited in QA (synthetic)')
        page.click('form.edit button[type=submit]'); page.wait_for_selector('text=Saved.')
        check(page, 'staff-dir', vp)
        page.goto(BASE + '#/staff/ref'); page.wait_for_selector('table'); check(page, 'staff-ref', vp)
        page.click('#resetStaff')
        page.click('#hdrStart'); page.wait_for_timeout(250)
        cleared = page.evaluate("sessionStorage.getItem('pathforth.answers.v1')") is None
        page.goto(BASE + '#/seekers/q/1')
        for i in range(len(ANSWERS)):
            page.wait_for_selector('#skipBtn'); page.click('#skipBtn')
        page.wait_for_selector('ol.plan li.step'); check(page, 'plan-all-skipped', vp)
        results['viewports'][vp]['sessionClearedOnStartOver'] = cleared
        results['viewports'][vp]['consoleErrors'] = errors
        print(vp, 'console errors:', errors, 'cleared:', cleared)
        ctx.close()
    b.close()

V = results['viewports'].values()
results['summary'] = {'axeViolations': sum(len(s['axe']) for v in V for s in v['screens']),
  'overflowScreens': sum(1 for v in V for s in v['screens'] if s['overflow']),
  'smallTargetScreens': sum(1 for v in V for s in v['screens'] if s['smallTargets']),
  'consoleErrors': sum(len(v['consoleErrors']) for v in V), 'screensChecked': sum(len(v['screens']) for v in V)}
json.dump(results, open(os.path.join(OUT, 'qa-results.json'), 'w'), indent=1)
print('SUMMARY', results['summary'])
r = results['viewports']['1440']
print('PLAN STEPS:', r['planSteps']); print('7-DAY:', r['sevenDay']); print('30-day items:', r['thirtyDayCount'], 'sources shown:', r['sourcesShown'])
