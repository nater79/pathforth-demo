import {matchJobs,buildPlan} from '../src/engine/rules.js'
const $=id=>document.getElementById(id)
const load=async file=>(await fetch('../data/'+file+'.json')).json()
const {occupations}=await load('occupations'),{providers}=await load('providers'),directory=await load('public')
const org="Prototype by Navexia LLC with ACED Development. Not affiliated with or endorsed by Charlotte Works, CELC, NCWorks, the City of Charlotte, Mecklenburg County or any organization listed."
const steps={
 housing:['Find housing support','If rent or housing is at risk, call 211 to ask about help today.'],
 utility:['Keep utilities connected','Ask about help with bills before the shutoff date.'],
 childcare:['Arrange care','Compare available care with your expected hours before accepting a shift.'],
 transportation:['Check your route','Plan a trip to work or training and check fares and return times.'],
 coaching:['Talk with a coach','Review pay, experience and education before committing to a pathway.'],
 jobs:['Explore openings','Look up the role and compare the posting with your current skills.'],
 training:['Check training options','Ask about prerequisites, start dates, funding and time to completion.'],
 reentry:['Ask for reentry support','Discuss your options privately with a coach. Do not enter record details here.']
}
const names={healthcare:'Healthcare',tech:'Technology',trades:'Skilled trades',office:'Office services',logistics:'Logistics',unsure:'Not sure yet',job_now:'I need income now',training:'I can train first',caring:'Care',people:'Helping people',computers:'Computers',customer:'Customer service',building:'Building',warehouse:'Warehouse',0:'No diploma',1:'High school',2:'Certificate',4:'Bachelor’s degree',behind_rent:'Housing',behind_utility:'Utility bills',childcare:'Childcare',transportation:'Transportation',no_place:'No safe place tonight',reentry:'Reentry'}
const prompts=[['interests','What kind of work interests you?','healthcare tech trades office logistics unsure'],['goal','When do you need income?','job_now training'],['skills','What skills have you used?','caring people computers customer building warehouse',true],['education','What education have you completed?','0 1 2 4'],['needs','What would help you start?','behind_rent behind_utility childcare transportation no_place reentry',true]]
let state=JSON.parse(sessionStorage.getItem('pf')||'{}'),step=0
const save=()=>sessionStorage.setItem('pf',JSON.stringify(state))
function title(s){document.title=s+' | Pathforth';const el=document.querySelector('#seeker:not([hidden]) #screen h2,#phase:not([hidden]) h1');if(el){el.tabIndex=-1;el.focus()}}
function act(id,s){return '<button type="button" data-action="'+id+'">'+s+'</button>'}
function intake(){
 const [k,q,list,multi]=prompts[step]
 $('screen').innerHTML='<p class="stepcount">'+(step+1)+' / '+prompts.length+'</p><h2>'+q+'</h2><fieldset><legend class="fine">Optional</legend><div class="choices">'+list.split(' ').map(v=>'<label class="choice"><input type="'+(multi?'checkbox':'radio')+'" name="'+k+'" value="'+v+'" '+((state[k]||[]).includes(v)?'checked':'')+'>'+names[v]+'</label>').join('')+'</div></fieldset><div class="actions">'+(step?act('back','Back'):'')+act('next',step===4?'Build my plan':'Continue')+act('reset','Start over')+'</div>'
 title(q)
}
function record(r){return '<details><summary>'+r.name+'</summary><p>'+(r.checked?'Public information · checked '+r.checked:'Confirm with provider')+'</p><a target="_blank" rel="noopener noreferrer" href="'+r.url+'">Source · '+r.name+' ↗</a><p>Ask about availability, cost and entry requirements.</p></details>'}
const help='Immediate danger · <a href="tel:911">911</a> · <a href="tel:988">988 Suicide & Crisis Lifeline</a> · <a href="tel:211">211 local resources</a>'
function results(){
 const needs=state.needs||[],p={skills:state.skills||[],interests:(state.interests||[]).filter(x=>x!=='unsure'),goal:state.goal?.[0]||'unsure',education:Number(state.education?.[0]||0),housing:needs,childcare:needs.includes('childcare')?'yes':'no',transport:needs.includes('transportation')?'none':'',language:'en',schedule:[],access:[]}
 const next=c=>'<section class="section"><h3>'+steps[c][0]+'</h3><p>'+steps[c][1]+'</p><label class="complete"><input type="checkbox" data-done="'+c+'" '+(state.done?.includes(c)?'checked':'')+'> Mark complete</label>'+directory.filter(r=>r.category===c && (r!==directory[5]||p.interests.includes('healthcare'))).map(record).join('')+'</section>'
 const matches=matchJobs(p,occupations),plan=buildPlan(p,{occupations,providers})
 const reasons={interest:'matches your interest',skills:'uses your skills',demand:'higher demand in this sample',default:'education and pay comparison'}
 const group=(key,label)=>!matches[key].length?'':'<h3>'+label+'</h3>'+matches[key].map(m=>{const o=occupations.find(x=>x.soc===m.soc);return '<article class="planitem"><strong>'+o.title+'</strong><p>'+m.reasons.map(r=>reasons[r.k.split('.').pop()]).join(', ')+' · '+o.typicalEntryEducation+'</p><p>'+o.trainingPath.label+'</p></article>'}).join('')
 $('screen').innerHTML='<h2>Explore your options</h2><p>This is a starting list based on your selected skills and interests, education and sample demand. If you skipped skills, the list uses education, demand and pay. Skipped education uses no diploma. Confirm qualifications with a coach.</p>'+(needs.includes('no_place')?help:'')+group('readyNow','Can start now')+group('withTraining','With training')+'<h3>Your next steps</h3><p>In the next 7 days, focus on immediate support and call a coach. Over 30 days, compare openings and training requirements. These are planning suggestions only.</p>'+[...new Set([...(needs.includes('reentry')?['reentry']:[]),...plan.steps.map(s=>s.category)])].map(next).join('')+'<div class="actions">'+act('edit','Edit answers')+act('print','Print')+act('reset','Start over')+'</div>'
 title('Your options')
}
function counts(){return 'Pending verification · '+(state.status||[]).length+' / Sample handoff · '+(state.refer||[]).length}
function view(v){
 const job=v==='seeker';$('seeker').hidden=!job;$('phase').hidden=job
 document.querySelectorAll('[data-view]').forEach(b=>b.dataset.view===v?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current'))
 if(job)return state.complete?results():intake()
 const label={partners:'Partners',employers:'Employers',leadership:'Leadership'}[v]
 $('phase').innerHTML='<h1 id="phase-title">'+label+'</h1><p>Simulated · tab only</p>'+(v==='partners'?'<p id="counts" role="status">'+counts()+'</p>'+providers.map((p,i)=>'<details data-id="'+p.id+'"><summary>Sample Partner '+(i+1)+' · '+p.category+'</summary><p>'+p.whatTheyDo+'</p>'+act('status',state.status?.includes(p.id)?'Cancel verification request':'Request verification')+act('refer',state.refer?.includes(p.id)?'Remove from handoff':'Add to handoff')+'</details>').join(''):v==='employers'?'<label class="field">Role<select id="role">'+occupations.map(o=>'<option>'+o.title+'</option>').join('')+'</select></label><p id="skills">'+occupations[0].keySkills.join(', ')+'</p>'+record(directory[6]):'<label class="field">Fictional monthly plans<select id="area"><option>All areas</option><option>Healthcare</option><option>Technology</option><option>Skilled trades</option></select></label><p role="status" id="plans">420 plans</p><p>Groups under ten are suppressed.</p>')
 title(label)
}
document.onchange=e=>{const b=e.target;if(b.dataset.done){
 const done=new Set(state.done||[])
 if(b.checked)done.add(b.dataset.done);else done.delete(b.dataset.done)
 state.done=[...done];save();return
 }else if(b.id==='area')$('plans').textContent=['420 plans','180 plans','140 plans','Suppressed'][b.selectedIndex];else if(b.id==='role')$('skills').textContent=occupations[b.selectedIndex].keySkills.join(', ');else if(b.name){state.done=[];state[b.name]=Array.from(document.querySelectorAll('#screen input:checked'),i=>i.value);save()}}
document.onclick=e=>{
 const b=e.target.closest('button');if(!b)return
 if(b.dataset.view)return view(b.dataset.view)
 switch(b.dataset.action){
 case 'next':if(step===4)state.complete=true;else step++;save();return view('seeker')
 case 'back':step--;return intake()
 case 'edit':state.complete=false;step=0;save();return intake()
 case 'reset':state={};sessionStorage.removeItem('pf');step=0;return view('seeker')
 case 'sample':state={status:state.status,refer:state.refer,interests:['healthcare'],goal:['job_now'],skills:['caring'],needs:['childcare'],education:['1'],complete:true};save();return view('seeker')
 case 'status':case 'refer':{
  const k=b.dataset.action,id=b.closest('details').dataset.id
  const ids=new Set(state[k]||[])
  if(ids.has(id))ids.delete(id);else ids.add(id)
  state[k]=[...ids];save()
  b.textContent=k==='status'?(ids.has(id)?'Cancel verification request':'Request verification'):(ids.has(id)?'Remove from handoff':'Add to handoff')
  $('counts').textContent=counts();return
 }
 case 'print':return window.print()
 case 'close':return $('modal').close()
 default:document.title=b.textContent.trim()+' | Pathforth';$('modal-title').textContent=b.textContent.trim();$('modal-content').innerHTML='<p>'+help+'</p><p>NCWorks Career Center · <a href="tel:+17045662870">704-566-2870</a></p>'+record(directory[7])+'<p>Sample answers only. Coded choices stay in sessionStorage until Start over or tab closure. No login, analytics, cookies, model calls or automatic referrals. Hosts may log page requests. External links and printed copies have separate privacy implications.</p><p>Rules and sample data only. No placement, benefits, eligibility or openings confirmed. Training and demand are demo rules. Pay and entry education use the repository’s BLS snapshot. Job postings, program costs and availability must be confirmed. No model connected.</p><p>'+org+'</p>';$('modal').showModal()
 }}
view('seeker')
let expanded=[]
window.onbeforeprint=()=>{expanded=Array.from(document.querySelectorAll('details:not([open])'));expanded.forEach(d=>d.open=true)}
window.onafterprint=()=>expanded.forEach(d=>d.open=false)
$('modal').onclose=()=>{document.title=(document.querySelector('#seeker:not([hidden]) #screen h2,#phase:not([hidden]) h1')?.textContent||'Navigator')+' | Pathforth'}
