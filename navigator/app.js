import {loadLang,t} from '../src/i18n.js'
import {hourlyOf} from '../src/engine/rules.js'
import {groups,many,compute,report,eligible} from './model.js'
const $=id=>document.getElementById(id)
const data=async file=>(await fetch('../data/'+file+'.json')).json()
const [{occupations},{providers},directory]=await Promise.all(['occupations','providers','public'].map(data))
const fresh=()=>({lang:'en',answers:{},done:[],queue:[],calls:0,plans:0,status:[],refer:[]})
let s={...fresh(),...JSON.parse(sessionStorage.getItem('pf')||'{}')},a=s.answers
let page,n,previous='intake/1',proposal=null
const save=()=>sessionStorage.setItem('pf',JSON.stringify(s))
const text=(k)=>t(k)
const cat=k=>t(k==='training'?'learn':k)
const btn=(id,label=id,cls='')=>'<button type="button" id="'+id+'" class="'+cls+'">'+t(label)+'</button>'
const link=(k,label=k,cls='')=>'<button type="button" class="'+cls+'" data-route="'+k+'">'+t(label)+'</button>'
const list=arr=>arr.map(text).join(', ')||t('none')
const options=(vals,sel)=>vals.map(v=>'<option value="'+v+'" '+(v===sel?'selected':'')+'>'+t(v||'blank')+'</option>').join('')
const human=()=>'<p class="hint">'+t('safety').replace(/911|988|211/g,x=>'<a href="tel:'+x+'">'+x+'</a>')+'</p><p>NCWorks Career Center · <a href="tel:+17045662870">704-566-2870</a></p>'
function record(r){
 return '<details class="record" data-index="'+directory.indexOf(r)+'"><summary>'+r.name+'</summary><p>'+(r.checked?t('checked')+' '+r.checked:t('confirm'))+'</p><a target="_blank" rel="noopener noreferrer" href="'+r.url+'">'+t('source')+' · '+r.name+' ↗</a><p>'+t('verify')+'</p></details>'
}
function promptView(){
 let h='<ol class="steps">'+groups.map((_,i)=>'<li class="'+(i<n?'current':'')+'"><span class="bar"></span></li>').join('')+'</ol>'
 h+='<p class="stepcount">'+t('stage')+' '+n+' / 7</p><h2>'+t('q'+n)+'</h2><p class="fine">'+t('optional')+'</p>'
 if(n===3&&a.goal!=='first')h+='<label class="field">'+t('last')+'<select id="last" name="last">'+options(['',...occupations.filter(o=>eligible(o,a)).map(o=>o.soc)],a.last)+'</select></label>'
 if(n===5)h+='<label class="field">'+t('pay')+'<input id="pay" name="pay" type="number" min="0" max="999" step="0.01" value="'+(a.pay||'')+'"></label>'
 for(const [k,codes] of Object.entries(groups[n-1])){
  let multi=many.includes(k)
  h+='<fieldset><legend>'+t(k)+'</legend><div class="choices">'+codes.split(' ').map(v=>'<label class="choice"><input type="'+(multi?'checkbox':'radio')+'" name="'+k+'" value="'+v+'" '+((multi?a[k]?.includes(v):a[k]===v)?'checked':'')+'>'+t(v)+'</label>').join('')+'</div></fieldset>'
 }
 return h+'<div id="urgent" role="status">'+(n===6&&a.needs?.includes('no_place')?human():'')+'</div><p class="fine" id="mode">'+mode()+'</p><label class="field">'+t('typed')+'<input id="typed" autocomplete="off" maxlength="280" spellcheck="false"></label>'+btn('read','read','text')+'<div id="reply" role="status"></div><div class="actions">'+(n>1?btn('back','back','secondary'):'')+btn('skip','skip','secondary')+btn('next',n===7?'build':'next')+'</div>'
}
const mode=()=>t('off')
function interpret(){
 const value=$('typed').value.toLowerCase().trim()
 $('typed').value=''
 const codes=Object.values(groups[n-1]).join(' ').split(' ').filter(v=>value===t(v).toLowerCase())
 if(!codes.length)return $('reply').textContent=t('try')
 proposal=codes
 $('reply').innerHTML='<strong>'+t('review')+'</strong> '+list(codes)+btn('apply')
}
function wage(o,last,target){
 const m=hourlyOf(o),c=o.charlotte
 const block=(label,v,estimate=false)=>'<div>'+t(label)+'<b>'+(v==null?t('na'):'$'+v.toFixed(2))+'</b><small>'+t('wage')+(estimate?' · '+t('annual'):'')+'</small></div>'
 return '<div class="pay">'+block('p25',c.hourly25th)+block('median',m,!c.medianHourly)+block('p75',c.hourly75th)+(target?block('target',m-target,!c.medianHourly):'')+(last?block('diff',m-hourlyOf(last),!c.medianHourly||!last.charlotte.medianHourly):'')+'</div>'
}
function match(r,last){
 const o=r.o
 return '<article class="match" data-soc="'+o.soc+'"><h4>'+t(o.soc)+'</h4><p>'+r.reasons.map(x=>t(({skills:'uses',pay:'target'})[x.k.split('.').pop()]||x.k.split('.').pop())).join(' · ')+'</p>'+wage(o,last,a.pay)+'<p>'+t('route')+' · '+t(String(o.entryEducationRank))+(o.workExperience!=='None'?' · '+t('experience'):'')+' <small>('+t('educationSource')+')</small></p>'+(last?'<p>'+t('shared')+' · '+list(r.shared)+'</p>':'')+'<p>'+t('gap')+' · '+(r.gap.length?list(r.gap):t('na'))+' <small>('+t('skillsSource')+')</small></p><button class="noprint secondary" data-job="'+o.soc+'">'+t(s.job===o.soc?'chosen':'choose')+'</button></article>'
}
function plan(){
 const m=compute(a,occupations,providers),first=m.cats[0]
 const tip=c=>t('tip_'+c)
 const checklist=m.cats.map(c=>'<label class="complete"><input type="checkbox" data-done="'+c+'" '+(s.done.includes(c)?'checked':'')+'>'+tip(c)+'</label>').join('')
 const resources=m.cats.map(c=>{
  const related=({no_place:'utility',language:'coaching',accessibility:'coaching',youth:'coaching'})[c]||c
  const ids=m.steps.find(step=>step.category===c)?.providers||[]
  const sample=ids.filter(id=>providers.some(p=>p.id===id)).map(id=>'Sample Partner '+(1+providers.findIndex(p=>p.id===id)))
  return '<section class="section"><h3>'+cat(c)+'</h3><p>'+tip(c)+'</p>'+directory.filter(r=>r.category===related&&(r!==directory[5]||a.interests==='healthcare')).map(record).join('')+(sample.length?'<p class="fine">'+t('sim')+' · '+sample.join(', ')+'</p>':'')+'</section>'
 }).join('')
 return '<section id="first" class="result-top"><h2>'+t('firstStep')+'</h2><h3>'+tip(first)+'</h3></section>'+(a.needs?.includes('no_place')?human():'')+(a.ageGroup==='under18'?'<p class="hint">'+t('youthNote')+'</p>':'')+'<h3>'+t('week')+'</h3>'+checklist+'<div class="actions noprint">'+'<button id="handoff" data-route="consent">'+t('consent')+'</button>'+btn('print','print','secondary')+'</div><p class="fine">'+t('sim')+' · '+mode()+'</p><h2>'+t('explore')+'</h2><p>'+t('basis')+'</p>'+(m.last?'<p class="hint">'+t('transfer')+' '+t(m.last.soc)+'</p>':'')+['readyNow','withTraining'].map(k=>!m[k].length?'':'<section id="'+k+'"><h3>'+t(k)+'</h3><p>'+t(k==='readyNow'?'readyNote':'trainingStep')+'</p>'+m[k].map(r=>match(r,m.last)).join('')+'</section>').join('')+'<h2>'+t('month')+'</h2><p>'+t('monthText')+'</p>'+resources+'<p class="hint">'+t('notice')+'</p>'+btn('edit')+btn('reset','reset','secondary')
}
function request(){
 return {needs:compute(a,occupations,providers).cats.filter(c=>!['jobs','training','coaching'].includes(c)),...(s.job?{pathway:s.job}:{})}
}
const showRequest=r=>'<p>'+t('needs')+' · '+list(r.needs)+'</p><p>'+t('chosen')+' · '+(r.pathway?t(r.pathway):t('none'))+'</p>'
function sandbox(){
 if(page==='staff')return s.queue.map(r=>'<div class="hint">'+showRequest(r)+'</div>').join('')||t('none')
 if(page==='leadership')return '<p>'+t('baseline')+'</p><div class="phasegrid">'+[['plans',420+s.plans],['requests',35+s.queue.length],['outcomes',36],['housing',3+s.queue.filter(r=>r.needs.includes('housing')).length]].map(([k,v])=>'<div class="card">'+t(k)+' <strong id="'+(k==='requests'?'total':k)+'">'+(report(v)==='suppressed'?t('suppressed'):v)+'</strong></div>').join('')+'</div>'
 if(page==='employers')return '<label class="field">'+t('route')+'<select id="role">'+options(occupations.map(o=>o.soc),s.role)+'</select></label>'+wage(occupations.find(o=>o.soc===s.role)||occupations[0])+record(directory[6])
 return providers.map((p,i)=>'<details><summary>Sample Partner '+(i+1)+' · '+cat(p.category)+'</summary>'+['status','refer'].map(k=>'<button data-op="'+k+'" data-id="'+p.id+'">'+t(s[k].includes(p.id)?(k==='status'?'pending':'remove'):k)+'</button>').join('')+'</details>').join('')
}
const extra=()=>({
 consent:()=>'<p>'+t('sim')+'</p><p>'+t('share')+'</p>'+showRequest(request())+'<label class="complete"><input type="checkbox" id="agree">'+t('agree')+'</label><div class="actions"><button disabled id="send">'+t('send')+'</button>'+link('plan')+'</div>',
 directory:()=>directory.map(record).join(''),
 coach:()=>human()+record(directory[7]),
 privacy:()=>'<p>'+t('privacyText')+'</p>'+human(),
 about:()=>'<p>'+t('org')+'</p><p>'+t('notice')+'</p><p>'+t('noModel')+'</p>'+human()
}[page]||(()=>'<p class="hint">'+t('sim')+'</p>'+sandbox()))()
const nav=['intake','partners','employers','leadership']
const other=['staff','directory','privacy','about','coach','consent']
function render(){
 proposal=null
 const parts=location.hash.slice(2).split('/')
 page=[...nav,...other,'plan'].includes(parts[0])?parts[0]:'intake'
 n=/^[1-7]$/.test(parts[1])?Number(parts[1]):1
 const seeking=['intake','plan'].includes(page)
 document.title=(page==='intake'?t('q'+n):t(page))+' | Pathforth'
 $('seeker').hidden=!seeking;$('phase').hidden=seeking
 $('nav').innerHTML=nav.map(k=>link(k)).join('')
 $('nav').querySelector('[data-route="'+(seeking?'intake':page)+'"]')?.setAttribute('aria-current','page')
 $('language').textContent=s.lang==='en'?'Español':'English'
 $('banner').textContent=t('banner')+(s.lang==='es'?' · '+t('draft'):'')
 $('by').textContent=t('brand');document.querySelector('.brand').setAttribute('aria-label','Pathforth '+t('brand'))
 document.querySelector('.skip').textContent=t('skipNav')
 $('help').textContent=t('coach');$('help').hidden=page==='coach'
 $('foot').innerHTML='<p>'+t('org')+'</p>'+other.slice(0,4).map(k=>link(k)).join('')+btn('resetFoot','reset')
 if(seeking){
 $('phase').replaceChildren()
 $('hero-title').textContent=t(page==='plan'?'plan':'headline')
 $('hero-copy').textContent=t(page==='plan'?'notice':'copy')
 $('sample').hidden=page!=='intake'||n!==1
 $('sample').textContent=t('sample')+' →'
 $('side').innerHTML='<h2>'+t('help')+'</h2><p>'+t('helpText')+'</p>'+link('coach','coach','btn')
 $('private').innerHTML='<h2>'+t('privacy')+'</h2><p>'+t('privacyText')+'</p>'+link('directory','directory','text')
 $('screen').innerHTML=page==='plan'?plan():promptView()
 }else{
 $('screen').replaceChildren()
 $('phase').innerHTML='<h1 tabindex="-1" id="phase-title">'+t(page)+'</h1>'+extra()+'<div class="actions">'+btn('close','close','secondary')+'</div>'
 }
 const focus=seeking?$('screen').querySelector('h2'):$('phase-title')
 focus.tabIndex=-1;focus.focus({preventScroll:true});window.scrollTo(0,0)
 if(page==='intake'&&n>1)$('workspace').scrollIntoView()
}
function go(dest){
 if(dest==='intake')dest='intake/1'
 previous=location.hash.slice(2)||'intake/1'
 if(previous===dest)render();else location.hash='/'+dest
}
function change(k,v){
 a[k]=v;delete s.job;s.done=[]
 if(a.goal==='first'||(a.last&&!occupations.some(o=>o.soc===a.last&&eligible(o,a))))delete a.last
 save()
}
function toggle(arr,v){return arr.includes(v)?arr.filter(i=>i!==v):[...arr,v]}
document.onchange=e=>{
 const b=e.target,k=b.name
 if(k==='pay'){if(b.checkValidity())change(k,b.valueAsNumber||null);return}
 if(k){change(k,many.includes(k)?[...document.querySelectorAll('input[name="'+k+'"]:checked')].map(x=>x.value):b.value)
 if(k==='needs')$('urgent').innerHTML=a.needs.includes('no_place')?human():''
 }else if(b.id==='agree')$('send').disabled=!b.checked
 else if(b.dataset.done){s.done=toggle(s.done,b.dataset.done);save()}
 else if(b.id==='role'){s.role=b.value;save();render()}
}
document.onclick=async e=>{
 const b=e.target.closest('button');if(!b)return
 if(b.dataset.route)return go(b.dataset.route)
 if(b.dataset.job){s.job=b.dataset.job;save();document.querySelectorAll('[data-job]').forEach(x=>x.textContent=t(x===b?'chosen':'choose'));return}
 if(b.dataset.op){let k=b.dataset.op;s[k]=toggle(s[k],b.dataset.id);save();b.textContent=t(s[k].includes(b.dataset.id)?(k==='status'?'pending':'remove'):k);return}
 switch(b.dataset.action||b.id){
 case 'language':s.lang=s.lang==='en'?'es':'en';await loadLang(s.lang);save();return render()
 case 'sample':s.answers=a={interests:'healthcare',skills:['caring'],education:'1',needs:['childcare'],goal:'job_now'};s.done=[];delete s.job;s.plans++;save();return go('plan')
 case 'edit':return go('intake/1')
 case 'close':return go(previous)
 case 'back':return go('intake/'+(n-1))
 case 'read':return interpret()
 case 'apply':for(const v of proposal||[]){const el=document.querySelector('#screen input[value="'+v+'"]');if(el&&!el.checked)el.click()}$('reply').replaceChildren();return
 case 'skip':for(const k of [...Object.keys(groups[n-1]),...(n===3?['last']:n===5?['pay']:[])])delete a[k];s.done=[];delete s.job;save();break
 case 'next':if($('pay')&&!$('pay').reportValidity())return;break
 case 'send':if(!$('agree').checked)return;s.queue.push(request());save();return go('staff')
 case 'resetFoot':case 'reset':sessionStorage.removeItem('pf');s=fresh();a=s.answers;await loadLang('en');previous='intake/1';history.replaceState(null,'','#/intake/1');return render()
 case 'print':return window.print()
 default:return
 }
 if(n===7){s.plans++;save();return go('plan')}
 go('intake/'+(n+1))
}
let expanded=[]
window.onbeforeprint=()=>{expanded=Array.from(document.querySelectorAll('details:not([open])'));expanded.forEach(d=>d.open=true)}
window.onafterprint=()=>expanded.forEach(d=>d.open=false)
if(!location.hash)history.replaceState(null,'','#/intake/1')
await loadLang(s.lang);window.onhashchange=render;render()
