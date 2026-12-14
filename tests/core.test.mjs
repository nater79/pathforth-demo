import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {compute,report} from '../navigator/model.js'
const read=k=>JSON.parse(readFileSync(new URL('../'+k+'.json',import.meta.url)))
const jobs=read('data/occupations').occupations,providers=read('data/providers').providers
const es=read('i18n/es'),en=read('i18n/en')
assert.deepEqual(Object.keys(es).sort(),Object.keys(en).sort())
for(const k in en)assert.ok(es[k])
for(const interests of ['healthcare','unsure']){
 const r=compute({goal:'job_now',ageGroup:'under18',interests,education:'0'},jobs,providers)
 assert.ok(r.readyNow.length===3&&r.readyNow.every(x=>!x.o.entryEducationRank))
 assert.ok(r.cats.includes('youth'))
 assert.ok([...r.readyNow,...r.withTraining].every(x=>!['53-3032','29-2042','33-9032'].includes(x.o.soc)))
}
for(const job of jobs){
 const r=compute({last:job.soc},jobs,providers)
 for(const list of [r.readyNow,r.withTraining]){
 assert.ok(list.every((x,i)=>x.o!==job&&(!i||x.shared.length<=list[i-1].shared.length)))
 }
}
assert.equal(report(9),'suppressed')
assert.equal(report(10),10)
