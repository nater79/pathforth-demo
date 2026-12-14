import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {matchJobs} from '../src/engine/rules.js'
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8')
const {occupations}=JSON.parse(read('data/occupations.json'))
const html=read('navigator/index.html')
assert.ok(!/regal|bough|medallion|flag|crown|unsafe-inline/i.test(html))
assert.ok(!/Suggested career/i.test(read('navigator/app.js')))
for(const goal of ['unsure','job_now']){
  const profile={goal,skills:[],interests:goal==='unsure'?[]:['healthcare'],education:0}
  const matches=matchJobs(profile,occupations)
  assert.ok(matches.readyNow.length>1 && matches.readyNow.length<=3)
  assert.ok(matches.withTraining.length<=3)
  assert.ok(matches.readyNow.every(m=>occupations.find(o=>o.soc===m.soc).entryEducationRank===0))
  assert.ok(matches.withTraining.every(m=>occupations.find(o=>o.soc===m.soc).entryEducationRank>0))
}
for(const record of JSON.parse(read('data/public.json'))){
  assert.ok(record.url.startsWith('https://'))
  assert.ok(record.checked || read('NEEDS-HUMAN.md').includes(record.url))
  assert.ok(!('status' in record))
}
