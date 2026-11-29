/* ============================================================
   GUIDED SETUP + READINESS
   - The app starts blank. No result is shown until the required
     project facts are entered and every other empty value is
     either entered or accepted as a suggestion (one click).
   - A 6-step setup asks for the data in a sensible order:
     Project → Method → Plan → People → Building → Check → Run.
============================================================ */
const OFFICE_TYPES={
  premium:{label:'Premium / Grade A+', m2:10, note:'10 m² open plan · 12 m² cellular'},
  regular:{label:'Regular / Grade A', m2:8,  note:'8 m² open plan · 10 m² cellular'},
  lowEnd: {label:'Low-end / dense',   m2:5,  note:'5 m² open plan · 8 m² cellular'},
  bpo:    {label:'BPO / specialised', m2:6,  note:'6–10 m²'},
};
const TENANCY={multi:{label:'Multi-tenant',hc5:13,range:'10–15%'}, single:{label:'Single tenant',hc5:20,range:'15–25%'}};
const BANK_GUIDES={passengerLifts:8,fireLifts:2,carCapacity:13,rtt:120,floors:12,floorHeight:3.6,carSpeed:2.0,doorTime:8,targetHC5:13};
const SF=10.7639;

/* ---------- what is needed before results can show ---------- */
function t1Required(s){
  const miss=[];
  if(s.population==null) miss.push({label:'Total headcount',step:4});
  if(!s.industryPreset) miss.push({label:'Industry type',step:4});
  if(!(s.shiftMix||[]).some(m=>m.shiftKey)) miss.push({label:'Shift',step:4});
  if(s.lanes==null) miss.push({label:'Turnstile lanes',step:5});
  if(s.lobbyArea==null) miss.push({label:'Lobby area',step:5});
  (s.liftBanks||[]).forEach((b,i)=>{
    const n=b.name||('Bank '+(i+1));
    if(b.passengerLifts==null) miss.push({label:n+': number of lifts',step:5});
    if(b.carCapacity==null) miss.push({label:n+': car capacity',step:5});
    if(b.rttMode==='derived'){ if(b.floors==null) miss.push({label:n+': floors served',step:5}); }
    else if(b.rtt==null) miss.push({label:n+': round trip time (or floors served)',step:5});
  });
  return miss;
}
function t1Suggestions(s){
  const out=[];
  T1_GROUPS.forEach(g=>g.fields.forEach(f=>{
    if(s[f.key]!=null||['population','lanes','lobbyArea'].includes(f.key)) return;
    if(f.key==='serviceRate'){ const g=GATE_TYPES[s.gateType]||GATE_TYPES.speedgate; out.push({label:'Turnstile flow per lane — '+g.label.toLowerCase()+(s.gateType?'':' (assumed)'),value:g.plan,unit:f.unit,apply:()=>{ s.serviceRate=g.plan; }}); return; }
    if(f.key==='carSpaces'||f.key==='bikeSpaces'){ out.push({label:f.label+' (none entered)',value:0,unit:f.unit,apply:()=>{ s[f.key]=0; }}); return; }
    out.push({label:f.label,value:f.def,unit:f.unit,apply:()=>{ s[f.key]=f.def; }});
  }));
  if(s.losTarget==null) out.push({label:'LOS target',value:'C ('+LOS_SELECT_DEFAULT+' sf/person)',unit:'',apply:()=>{ s.losTarget=LOS_SELECT_DEFAULT; }});
  if(s.phfMode!=='derived'&&s.phf==null) out.push({label:'Peak hour factor',value:0.7,unit:'',apply:()=>{ s.phf=0.7; }});
  const ip=INDUSTRY_PRESETS[s.industryPreset]||{};
  if(s.attendanceScenario!=='day0'){
    if(s.avgAttendancePct==null) out.push({label:'Average attendance',value:ip.avgAttendancePct||75,unit:'%',apply:()=>{ s.avgAttendancePct=ip.avgAttendancePct||75; }});
    if(s.peakAttendancePct==null) out.push({label:'Peak attendance',value:ip.peakAttendancePct||85,unit:'%',apply:()=>{ s.peakAttendancePct=ip.peakAttendancePct||85; }});
  }
  const pctBanks=(s.liftBanks||[]).filter(b=>!b.popMode||b.popMode==='pct');
  (s.liftBanks||[]).forEach((b,i)=>{
    const n=b.name||('Bank '+(i+1));
    const add=(k,label,unit,v)=>{ if(b[k]==null) out.push({label:n+': '+label,value:v,unit,apply:()=>{ b[k]=v; }}); };
    add('fireLifts','fire lifts (counted as passenger cars)','lifts',0);
    add('targetHC5','target HC5','%',BANK_GUIDES.targetHC5);
    if(b.rttMode==='derived'){ add('floorHeight','floor height','m',BANK_GUIDES.floorHeight); add('carSpeed','car speed (travel time ≤ 30 s, NBCS 5A Table 6)','m/s',liftSpeedFor(b.floors,b.floorHeight,b.liftType)); if(!b.liftType) out.push({label:n+': lift type',value:LIFT_TYPES[LIFT_TYPE_DEFAULT].label,unit:'',apply:()=>{ b.liftType=LIFT_TYPE_DEFAULT; }}); }
    if((!b.popMode||b.popMode==='pct')&&b.popPct==null) add('popPct','share of headcount','%',Math.round(1000/Math.max(pctBanks.length,1))/10);
  });
  return out;
}
function t1Ready(s){ s=s||T1_STATE; return !t1Required(s).length && !t1Suggestions(s).length; }

const T2_REQUIRED=['population','lobbyArea','actualLanes','buildingFloors','actualPassengerLifts'];
function t2Required(s){
  const miss=[];
  const lab={population:'Total headcount',lobbyArea:'Lobby area',actualLanes:'Turnstile lanes',buildingFloors:'Floors served',actualPassengerLifts:'Passenger lifts'};
  if(!s.shiftPreset) miss.push({label:'Shift',step:4});
  T2_REQUIRED.forEach(k=>{ if(s[k]==null) miss.push({label:lab[k],step:k==='population'?4:5}); });
  return miss;
}
function t2Suggestions(s){
  const out=[];
  T2_GROUPS.forEach(g=>g.fields.forEach(f=>{ if(s[f.key]==null&&!T2_REQUIRED.includes(f.key)) out.push({label:f.label,value:f.def,unit:f.unit,apply:()=>{ s[f.key]=f.def; }}); }));
  if(s.attendanceScenario!=='day0'){
    if(s.avgAttendancePct==null) out.push({label:'Average attendance',value:75,unit:'%',apply:()=>{ s.avgAttendancePct=75; }});
    if(s.peakAttendancePct==null) out.push({label:'Peak attendance',value:85,unit:'%',apply:()=>{ s.peakAttendancePct=85; }});
  }
  return out;
}
function t2Ready(s){ s=s||T2_STATE; return !t2Required(s).length && !t2Suggestions(s).length; }
/* smallest standard speed that keeps the travel time to the top at or below 30 s (NBCS 5A Table 6, middle of "Good") */
function liftSpeedFor(floors,floorH,type){ const f=floors||12, t=LIFT_TYPES[type];
  const v=STD_SPEEDS.find(x=>liftTravelTime(f,floorH,x)<=LIFT_TRAVEL.target)||STD_SPEEDS[STD_SPEEDS.length-1];
  return t?clamp(v,t.vmin,t.vmax):v; }

/* ---------- empty state shown instead of results ---------- */
function notReadyHTML(tab){
  const s=tab==='tab1'?T1_STATE:T2_STATE;
  const miss=tab==='tab1'?t1Required(s):t2Required(s), sug=tab==='tab1'?t1Suggestions(s):t2Suggestions(s);
  return `<div class="card readyCard">
    <div class="readyIcon">${READY_SVG}</div>
    <h3>Enter your project data to see results</h3>
    <p class="note">No result is shown until the analysis has real inputs. Use the guided setup, or fill the panel on the left.</p>
    ${miss.length?`<div class="readyList"><h5>Still needed (${miss.length})</h5><ul>${miss.map(m=>`<li>✗ ${escapeHtml(m.label)}</li>`).join('')}</ul></div>`:''}
    ${sug.length?`<div class="readyList"><h5>Empty — a suggested value is available (${sug.length})</h5><ul>${sug.slice(0,8).map(x=>`<li>${escapeHtml(x.label)}: <b>${escapeHtml(String(x.value))}</b> ${escapeHtml(x.unit||'')}</li>`).join('')}${sug.length>8?`<li>… and ${sug.length-8} more</li>`:''}</ul>
      <button type="button" class="exportBtn secondary" onclick="acceptAllSuggestions('${tab}')" ${miss.length?'disabled title="Enter the values still needed first"':''}>Use all ${sug.length} suggested values</button></div>`:''}
    <div class="readyBtns"><button type="button" class="exportBtn" onclick="wizOpen('${tab==='tab1'?'detailed':'quick'}')">Start guided setup</button>
      <button type="button" class="exportBtn secondary" onclick="loadDemoProject(true)">See the demo instead</button></div>
  </div>`;
}
const READY_SVG=`<svg viewBox="0 0 220 70" width="220" height="70" aria-hidden="true"><g fill="none" stroke="#c9c4bc" stroke-width="2"><rect x="4" y="18" width="40" height="34" rx="6"/><rect x="62" y="18" width="40" height="34" rx="6"/><rect x="120" y="18" width="40" height="34" rx="6"/><rect x="178" y="18" width="38" height="34" rx="6"/></g><g fill="#9ca3af" font-family="Inter,sans-serif" font-size="10" text-anchor="middle"><text x="24" y="39">People</text><text x="82" y="39">Gates</text><text x="140" y="39">Lobby</text><text x="197" y="39">Lifts</text></g><g stroke="#c9c4bc" stroke-width="2"><path d="M45 35h15M103 35h15M161 35h15"/></g></svg>`;
function acceptAllSuggestions(tab){
  const s=tab==='tab1'?T1_STATE:T2_STATE;
  (tab==='tab1'?t1Suggestions(s):t2Suggestions(s)).forEach(x=>x.apply());
  if(tab==='tab1'){ refreshTab1Panel(); updateTitleMeta(); } else refreshTab2Panel();
}

/* ============================================================
   THE 6-STEP SETUP
============================================================ */
const WIZ={open:false,step:0,method:null,office:null,tenancy:null,plan:null,popMode:'count',nua:null};
const WIZ_STEPS=['Start','Project','Method','Plan','People','Building','Check'];

function wizOpen(method){
  WIZ.open=true; WIZ.step=method?1:0;
  if(method) WIZ.method=method;
  let el=document.getElementById('wiz');
  if(!el){ el=document.createElement('div'); el.id='wiz'; el.className='wizBack'; document.body.appendChild(el); }
  el.style.display='flex'; wizRender();
}
function wizClose(){ WIZ.open=false; const el=document.getElementById('wiz'); if(el) el.style.display='none'; }
function wizNewProject(){
  // start from blank states
  Object.assign(T1_STATE,getDefaultT1State()); Object.assign(T2_STATE,getDefaultT2State());
  WIZ.method=null; WIZ.office=null; WIZ.tenancy=null; WIZ.plan=null; WIZ.popMode='count'; WIZ.nua=null;
  if(typeof PLAN!=='undefined'){ PLAN.src=null; PLAN.markers={entrance:null,gates:[],jump:null,lobby:null,banks:[]}; }
  refreshTab1Panel(); refreshTab2Panel(); updateTitleMeta();
  WIZ.step=1; wizRender();
}
function wizGo(n){ WIZ.step=n; if(n===3&&WIZ.method==='quick') WIZ.step=WIZ.step>WIZ._last?4:2; WIZ._last=WIZ.step; wizRender(); }
function wizNext(){ let n=WIZ.step+1; if(n===3&&WIZ.method==='quick') n=4; WIZ._last=n; WIZ.step=n; wizRender(); }
function wizBack(){ let n=WIZ.step-1; if(n===3&&WIZ.method==='quick') n=2; WIZ._last=n; WIZ.step=Math.max(n,1); wizRender(); }

function wizRender(){
  const el=document.getElementById('wiz'); if(!el) return;
  if(WIZ.step===0){ el.innerHTML=wizStartHTML(); wizWire(el); return; }
  const steps=WIZ_STEPS.slice(1).map((t,i)=>{ const n=i+1, skip=n===3&&WIZ.method==='quick';
    return `<li class="${n===WIZ.step?'on':''} ${n<WIZ.step?'done':''} ${skip?'skip':''}"><button type="button" ${skip||n>WIZ.step?'disabled':''} data-go="${n}"><span>${n<WIZ.step?'✓':n}</span>${t}</button></li>`; }).join('');
  const body=[null,wizProjectHTML,wizMethodHTML,wizPlanHTML,wizPeopleHTML,wizBuildingHTML,wizCheckHTML][WIZ.step]();
  const canNext=wizCanNext();
  el.innerHTML=`<div class="wizBox" role="dialog" aria-modal="true" aria-label="Project setup">
    <aside class="wizRail"><div class="wizBrand">New project</div><ol>${steps}</ol>
      <button type="button" class="wizSkip" onclick="wizClose()">Skip — use the input panels</button></aside>
    <main class="wizMain"><div class="wizBody">${body}</div>
      <div class="wizFoot">${WIZ.step>1?'<button type="button" class="exportBtn secondary" id="wizBack">Back</button>':'<span></span>'}
        ${WIZ.step<6?`<span class="wizHint">${canNext===true?'':escapeHtml(canNext)}</span><button type="button" class="exportBtn" id="wizNext" ${canNext===true?'':'disabled'}>Next</button>`:''}</div></main></div>`;
  wizWire(el);
}
function wizCanNext(){
  const s1=T1_STATE,s2=T2_STATE;
  if(WIZ.step===1) return WIZ.office&&WIZ.tenancy?true:'Pick the office type and tenancy';
  if(WIZ.step===2) return WIZ.method?true:'Choose a method';
  if(WIZ.step===4){ if(WIZ.method==='quick') return s2.population!=null&&s2.shiftPreset?true:'Enter headcount and shift';
    return s1.population!=null&&s1.industryPreset&&(s1.shiftMix||[]).some(m=>m.shiftKey)?true:'Enter headcount, industry and shift'; }
  if(WIZ.step===5){ const miss=WIZ.method==='quick'?t2Required(s2):t1Required(s1); return miss.length?'Still needed: '+miss.map(m=>m.label).join(', '):true; }
  return true;
}

/* ---------- step 0: start ---------- */
function wizStartHTML(){
  return `<div class="wizBox wizStart" role="dialog" aria-modal="true" aria-label="Start">
    <div class="wizStartHead"><h2>Building Traffic Flow Analyser</h2>
      <p>Answers five questions for the morning peak in an office building:</p>
      <ol class="wizQs"><li>Are the turnstiles enough?</li><li>How much queue space is needed?</li><li>Is the lobby area enough?</li><li>Where is the bottleneck — are the jump lifts enough?</li><li>Up to where should the queue space go?</li></ol></div>
    <div class="wizChoices">
      <button type="button" class="wizChoice main" onclick="wizNewProject()"><b>New project</b><span>Six short steps: project, method, plan, people, building, check.</span></button>
      <button type="button" class="wizChoice" onclick="wizClose();document.getElementById('sessionFileInput').click()"><b>Open a saved session</b><span>A .json file saved from this tool.</span></button>
      <button type="button" class="wizChoice" onclick="wizClose();loadDemoProject(true)"><b>Demo + tour</b><span>A fictional tower with every feature, and a 2-minute tour.</span></button>
    </div>
    <p class="wizFine">Planning-level tool: a fair, early idea — not a certified traffic study. <button type="button" class="linkBtn" onclick="wizClose()">Skip to the input panels</button></p>
  </div>`;
}
/* ---------- step 1: project ---------- */
function wizProjectHTML(){
  const s=T1_STATE;
  return `<h3>1 · Project</h3><p class="wizLead">Who is this for, and what kind of office is it? These set the NBCS 2026 targets.</p>
    <div class="wizGrid2">
      <label>Project / site name<input type="text" data-w="projectName" value="${escapeHtml(s.projectName||'')}" placeholder="e.g. Tower B, Business Park"></label>
      <label>Prepared for<input type="text" data-w="preparedFor" value="${escapeHtml(s.preparedFor||'')}" placeholder="Client"></label>
      <label>Prepared by<input type="text" data-w="preparedBy" value="${escapeHtml(s.preparedBy||'')}" placeholder="Your name / firm"></label>
    </div>
    <h5>Office type <span class="codeTag">NBCS 2026 · Part D, 5A Table 2</span></h5>
    <div class="wizCards">${Object.entries(OFFICE_TYPES).map(([k,o])=>`<button type="button" class="wizCard ${WIZ.office===k?'on':''}" data-office="${k}"><b>${o.label}</b><span>${o.note} per person</span></button>`).join('')}</div>
    <h5>Tenancy <span class="codeTag">NBCS 2026 · Part D, 5A Table 3</span></h5>
    <div class="wizCards">${Object.entries(TENANCY).map(([k,t])=>`<button type="button" class="wizCard ${WIZ.tenancy===k?'on':''}" data-ten="${k}"><b>${t.label}</b><span>Lift handling capacity ${t.range} in 5 min</span></button>`).join('')}</div>`;
}
/* ---------- step 2: method ---------- */
function wizMethodHTML(){
  const card=(k,title,time,lines,svg)=>`<button type="button" class="wizMethod ${WIZ.method===k?'on':''}" data-method="${k}">${svg}<b>${title}</b><span class="wizTime">${time}</span><ul>${lines.map(l=>`<li>${l}</li>`).join('')}</ul></button>`;
  return `<h3>2 · Method</h3><p class="wizLead">Pick how deep to go. You can switch later — both stay available as tabs.</p>
    <div class="wizMethods">
      ${card('quick','Quick check','About 6 inputs · 1 minute',['Rules of thumb for lobby area, lanes and lifts','Good for feasibility and early massing','Errs on the safe side (asks for more)'],METHOD_SVG.quick)}
      ${card('detailed','Detailed','About 15 inputs · 5 minutes',['Queue model, lift traffic formulas (NBCS 5A)','30 simulated mornings, on your plan','Answers all five questions with dimensions'],METHOD_SVG.detailed)}
    </div>`;
}
const METHOD_SVG={
  quick:`<svg viewBox="0 0 160 60" width="160" height="60" aria-hidden="true"><rect x="10" y="10" width="40" height="40" rx="8" fill="#eef2ff"/><text x="30" y="35" text-anchor="middle" font-size="16" fill="#3b5bdb">÷</text><path d="M56 30h30" stroke="#9ca3af" stroke-width="2"/><rect x="92" y="14" width="58" height="32" rx="8" fill="#e8f5ee"/><text x="121" y="34" text-anchor="middle" font-size="11" fill="#2f9e6a">OK / short</text></svg>`,
  detailed:`<svg viewBox="0 0 160 60" width="160" height="60" aria-hidden="true"><g fill="#3b5bdb">${Array.from({length:18},(_,i)=>`<circle cx="${12+i*5+(i%3)*2}" cy="${20+(i*7)%22}" r="2.2" opacity=".75"/>`).join('')}</g><path d="M108 8v44M130 8v44" stroke="#c9c4bc" stroke-width="2"/><rect x="112" y="18" width="14" height="22" rx="2" fill="#fbe7d3"/><polyline points="6,56 40,54 70,40 95,46 150,52" fill="none" stroke="#e8913a" stroke-width="2"/></svg>`,
};
/* ---------- step 3: plan (detailed only) ---------- */
function wizPlanHTML(){
  const ms=(typeof planMeasures==='function'&&PLAN.src&&PLAN.mPerUnit)?planMeasures():null;
  let found='';
  if(PLAN.src){
    const mk=PLAN.markers;
    found=`<div class="wizFound"><b>${escapeHtml(PLAN.src.name||'Plan')}</b> loaded.
      ${PLAN.src.kind==='dxf'?`<ul>
        <li>${mk.banks.length?'✓':'✗'} Lift banks: ${mk.banks.map(b=>escapeHtml(b.name)+' ('+b.cars+' cars)').join(', ')||'none found'}</li>
        <li>${mk.gates.length?'✓':'✗'} Turnstile lanes: ${mk.gates.reduce((a,g)=>a+(g.lanes||0),0)||'none found'}</li>
        <li>${mk.lobby?'✓':'✗'} Lobby: ${ms&&ms.lobbyM2?fmt(ms.lobbyM2,0)+' m²':'not found'}</li>
        <li>${mk.jump?'✓':'–'} Jump lifts: ${mk.jump?mk.jump.cars+' cars':'none found'}</li></ul>
        <p class="note">These values fill step 5. You can correct anything there, and fix the markings later in Plan simulation.</p>`
      :`<p class="note">After setup, open <b>Plan simulation</b> to set the scale and mark the lifts, turnstiles and lobby with a few clicks.</p>`}</div>`;
  }
  return `<h3>3 · Plan</h3><p class="wizLead">A ground-floor plan lets the tool measure the lobby, find the lifts and turnstiles, and show the queues on the drawing.</p>
    <div class="wizPlanRow">
      <label class="wizDrop"><input type="file" id="wizPlanFile" accept=".dxf,.pdf,.png,.jpg,.jpeg,.webp"><b>Upload a plan</b><span>DXF (best: found automatically) · PDF · PNG / JPG</span></label>
      <button type="button" class="wizCard ${WIZ.plan==='none'?'on':''}" id="wizNoPlan"><b>No plan yet</b><span>I will type the areas and counts</span></button>
    </div>
    <p class="note" id="planLoadNote"></p>${found}`;
}
/* ---------- step 4: people ---------- */
function wizPeopleHTML(){
  const quick=WIZ.method==='quick', s=quick?T2_STATE:T1_STATE, off=OFFICE_TYPES[WIZ.office]||OFFICE_TYPES.regular;
  const shiftKey=quick?s.shiftPreset:((s.shiftMix||[])[0]||{}).shiftKey;
  return `<h3>4 · People</h3><p class="wizLead">How many people, what kind of work, and when they arrive.</p>
    <div class="wizToggle"><button type="button" data-pm="count" class="${WIZ.popMode==='count'?'on':''}">I know the headcount</button><button type="button" data-pm="area" class="${WIZ.popMode==='area'?'on':''}">Estimate from floor area</button></div>
    ${WIZ.popMode==='count'
      ?`<label class="wizField">Total headcount (design)<input type="number" min="1" step="10" data-n="population" value="${s.population??''}" placeholder="e.g. 4000"></label>`
      :`<div class="wizGrid2"><label class="wizField">Net usable office area (m²)<input type="number" min="1" id="wizNua" value="${WIZ.nua??''}" placeholder="excl. cores, shafts, plant"></label>
        <div class="wizCalc">÷ ${off.m2} m² per person (${escapeHtml(off.label)}) = <b id="wizNuaOut">${WIZ.nua?fmt(Math.round(WIZ.nua/off.m2)):'—'}</b> people <span class="codeTag unverified">NBCS · Part D, 5A Table 2</span></div></div>`}
    <div class="wizGrid2">
      ${quick?'':`<label class="wizField">Industry type<select data-sel="industry"><option value="">— Select —</option>${Object.entries(INDUSTRY_PRESETS).map(([k,v])=>`<option value="${k}" ${k===s.industryPreset?'selected':''}>${v.label}</option>`).join('')}</select><small>Sets the gate service rate, linger time and attendance.</small></label>`}
      <label class="wizField">Main shift<select data-sel="shift"><option value="">— Select —</option>${Object.entries(SHIFT_PRESETS).filter(([k])=>k!=='custom').map(([k,v])=>`<option value="${k}" ${k===shiftKey?'selected':''}>${v.label}</option>`).join('')}</select><small>More shifts or staggered starts: add them later in the panel.</small></label>
      <label class="wizField">Design for<select data-sel="scenario">${Object.entries(ATTENDANCE_SCENARIOS).map(([k,v])=>`<option value="${k}" ${k===s.attendanceScenario?'selected':''}>${v.label}</option>`).join('')}</select><small>Day 0 = everyone present (code check).</small></label>
    </div>
    ${quick?'':`<h5>Parking (optional)</h5><div class="wizGrid2">
      <label class="wizField">Car parking spaces<input type="number" min="0" data-n="carSpaces" value="${s.carSpaces??''}" placeholder="0 if none"></label>
      <label class="wizField">Two-wheeler spaces<input type="number" min="0" data-n="bikeSpaces" value="${s.bikeSpaces??''}" placeholder="0 if none"></label></div>`}`;
}
/* ---------- step 5: building ---------- */
function wizBuildingHTML(){
  const quick=WIZ.method==='quick';
  if(quick){ const s=T2_STATE;
    return `<h3>5 · Building</h3><p class="wizLead">The counts and areas you have now.</p>
      <div class="wizGrid2">
        <label class="wizField">Lobby area (m²)<input type="number" min="1" data-m2="lobbyArea" value="${s.lobbyArea!=null?Math.round(s.lobbyArea/SF):''}"><small>${s.lobbyArea!=null?fmt(s.lobbyArea)+' sf':''}</small></label>
        <label class="wizField">Turnstile lanes<input type="number" min="1" data-n="actualLanes" value="${s.actualLanes??''}"></label>
        <label class="wizField">Floors served by the lifts<input type="number" min="1" data-n="buildingFloors" value="${s.buildingFloors??''}"></label>
        <label class="wizField">Lift banks<input type="number" min="1" max="6" data-n="liftBankCount" value="${s.liftBankCount??''}" placeholder="1"></label>
        <label class="wizField">Passenger lifts (all banks)<input type="number" min="0" data-n="actualPassengerLifts" value="${s.actualPassengerLifts??''}"></label>
        <label class="wizField">Fire lifts used as passenger lifts<input type="number" min="0" data-n="actualFireLifts" value="${s.actualFireLifts??''}" placeholder="0"></label>
        <label class="wizField">Jump lifts (parking → lobby)<input type="number" min="0" data-n="actualJumpLifts" value="${s.actualJumpLifts??''}" placeholder="0"></label>
      </div>`; }
  const s=T1_STATE, banks=s.liftBanks;
  return `<h3>5 · Building</h3><p class="wizLead">${PLAN.src&&PLAN.markers.banks.length?'Filled from your plan — check and correct.':'The counts and areas you have now.'}</p>
    <div class="wizGrid2">
      <label class="wizField">Turnstile lanes${s.gateClustersOn?' (all clusters)':''}<input type="number" min="1" data-n="lanes" value="${s.lanes??''}"></label>
      <label class="wizField">Gate type<select data-sel="gate"><option value="">— Select —</option>${Object.entries(GATE_TYPES).map(([k,v])=>`<option value="${k}" ${k===s.gateType?'selected':''}>${v.label}</option>`).join('')}</select><small>${GATE_TYPES[s.gateType]?`Makers: ${GATE_TYPES[s.gateType].maker}/min per lane · planning ${GATE_TYPES[s.gateType].plan}/min`:'Sets the flow per lane'}</small></label>
      <label class="wizField">Lobby area (m²)<input type="number" min="1" data-m2="lobbyArea" value="${s.lobbyArea!=null?Math.round(s.lobbyArea/SF):''}"><small>${s.lobbyArea!=null?fmt(s.lobbyArea)+' sf':'The space between the entrance and the lift lobbies'}</small></label>
    </div>
    <h5>Lift banks <button type="button" class="linkBtn" id="wizAddBank">+ add a bank</button></h5>
    <div class="wizBanks">${banks.map((b,i)=>`<div class="wizBank">
      <input type="text" class="wizBankName" data-b="${i}" data-bk="name" value="${escapeHtml(b.name||'')}">
      <label>Passenger lifts<input type="number" min="1" data-b="${i}" data-bk="passengerLifts" value="${b.passengerLifts??''}"></label>
      <label>Car size<select data-b="${i}" data-bk="carCapacity"><option value="">—</option>${[8,10,13,16,20,24].map(p=>`<option value="${p}" ${b.carCapacity===p?'selected':''}>${p} persons · ${p*68} kg</option>`).join('')}</select></label>
      <label>Floors served<input type="number" min="1" data-b="${i}" data-bk="floors" value="${b.floors??''}"></label>
      <label>Lift type<select data-b="${i}" data-bk="liftType" data-str="1"><option value="">—</option>${Object.entries(LIFT_TYPES).map(([k,t])=>`<option value="${k}" ${b.liftType===k?'selected':''}>${t.label}</option>`).join('')}</select></label>
      ${banks.length>1?`<button type="button" class="linkBtn" data-delbank="${i}" aria-label="Remove">✕</button>`:''}
    </div>`).join('')}</div>
    <p class="note">The round trip time is calculated from the floors served, the lift type and the doors (NBCS 5A method). Door type, destination control and double-deck lifts are in the panel after setup.</p>
    <h5>Jump lifts (parking → ground floor)</h5>
    <div class="wizGrid2"><label class="wizField wizCheck"><input type="checkbox" id="wizJump" ${s.jumpEnabled?'checked':''}> The parking levels connect to the lobby by separate lifts</label>
      ${s.jumpEnabled?`<label class="wizField">Number of jump lifts<input type="number" min="1" data-n="jumpCars" value="${s.jumpCars??''}"></label>`:''}</div>`;
}
/* ---------- step 6: check ---------- */
function wizCheckHTML(){
  const quick=WIZ.method==='quick', s=quick?T2_STATE:T1_STATE;
  const miss=quick?t2Required(s):t1Required(s), sug=quick?t2Suggestions(s):t1Suggestions(s);
  return `<h3>6 · Check</h3>
    ${miss.length?`<div class="wizMiss"><h5>Still needed</h5><ul>${miss.map(m=>`<li><button type="button" class="linkBtn" data-go="${m.step}">✗ ${escapeHtml(m.label)}</button></li>`).join('')}</ul></div>`
      :`<p class="wizLead">✓ All required project data is in.</p>`}
    ${sug.length?`<h5>Suggested values for the empty fields (${sug.length})</h5><p class="note">These are typical values. They are used only if you accept them. You can change any of them later in the panel.</p>
      <table class="wizSug"><tr><th>Field</th><th>Suggested</th></tr>${sug.map(x=>`<tr><td>${escapeHtml(x.label)}</td><td><b>${escapeHtml(String(x.value))}</b> ${escapeHtml(x.unit||'')}</td></tr>`).join('')}</table>`:''}
    <div class="wizRun"><button type="button" class="exportBtn" id="wizRun" ${miss.length?'disabled':''}>${sug.length?`Accept ${sug.length} suggestions and run`:'Run the analysis'}</button>
      ${sug.length&&!miss.length?'<button type="button" class="exportBtn secondary" id="wizRunEdit">Fill them myself in the panel</button>':''}</div>`;
}

/* ---------- wiring ---------- */
function wizWire(el){
  const s1=T1_STATE, s2=T2_STATE, cur=()=>WIZ.method==='quick'?s2:s1;
  const q=(sel,fn)=>el.querySelectorAll(sel).forEach(fn);
  const nb=el.querySelector('#wizNext'); if(nb) nb.onclick=wizNext;
  const bb=el.querySelector('#wizBack'); if(bb) bb.onclick=wizBack;
  q('[data-go]',b=>b.onclick=()=>{ WIZ.step=+b.dataset.go; if(WIZ.step===3&&WIZ.method==='quick') WIZ.step=2; wizRender(); });
  const live=()=>{ const n=el.querySelector('#wizNext'), c=wizCanNext(); if(n){ n.disabled=c!==true; } const h=el.querySelector('.wizHint'); if(h) h.textContent=c===true?'':c; };
  q('[data-w]',i=>i.oninput=()=>{ s1[i.dataset.w]=i.value; s2[i.dataset.w]=i.value; });
  q('[data-office]',b=>b.onclick=()=>{ WIZ.office=b.dataset.office; wizRender(); });
  q('[data-ten]',b=>b.onclick=()=>{ WIZ.tenancy=b.dataset.ten; const h=TENANCY[WIZ.tenancy].hc5; s1.liftBanks.forEach(x=>{ x.targetHC5=h; }); s2.targetHC5Thumb=h; wizRender(); });
  q('[data-method]',b=>b.onclick=()=>{ WIZ.method=b.dataset.method; wizRender(); });
  q('[data-pm]',b=>b.onclick=()=>{ WIZ.popMode=b.dataset.pm; wizRender(); });
  q('[data-n]',i=>i.oninput=()=>{ const v=i.value===''?null:Math.max(0,parseFloat(i.value)); cur()[i.dataset.n]=isNaN(v)?null:v; if(i.dataset.n==='population'){ s1.population=cur().population; s2.population=cur().population; } live(); });
  q('[data-m2]',i=>i.oninput=()=>{ const v=i.value===''?null:parseFloat(i.value); const sf=v==null||isNaN(v)?null:Math.round(v*SF); cur()[i.dataset.m2]=sf; const sm=i.parentNode.querySelector('small'); if(sm) sm.textContent=sf!=null?fmt(sf)+' sf':''; live(); });
  const nua=el.querySelector('#wizNua'); if(nua) nua.oninput=()=>{ WIZ.nua=nua.value===''?null:parseFloat(nua.value); const off=OFFICE_TYPES[WIZ.office]||OFFICE_TYPES.regular; const p=WIZ.nua?Math.round(WIZ.nua/off.m2):null; s1.population=p; s2.population=p; const o=el.querySelector('#wizNuaOut'); if(o) o.textContent=p?fmt(p):'—'; live(); };
  q('[data-sel]',sel=>sel.onchange=()=>{
    const v=sel.value, k=sel.dataset.sel;
    if(k==='industry'){ s1.industryPreset=v; const p=INDUSTRY_PRESETS[v]; if(p){ INDUSTRY_DRIVEN_KEYS.forEach(key=>{ s1[key]=p[key]; }); s1.avgAttendancePct=p.avgAttendancePct; s1.peakAttendancePct=p.peakAttendancePct; } }
    if(k==='shift'){ if(v){ s1.shiftMix=[{shiftKey:v,pct:100}]; applyShiftPresetAsSingle(s1,v); const tp=THUMB_SHIFT_PRESETS[v], sp=SHIFT_PRESETS[v]; s2.shiftPreset=v; if(tp){ s2.peakHourPct=tp.peakHourPct; s2.sub15Pct=tp.sub15Pct; } if(sp){ s2.arrivalPeakTimeThumb=sp.arrivalPeakTime; s2.hoursToDeparturePeakThumb=sp.hoursToDeparturePeak; } } else { s1.shiftMix=[{shiftKey:'',pct:100}]; s2.shiftPreset=''; } }
    if(k==='gate'){ s1.gateType=v; const g=GATE_TYPES[v]; s1.serviceRate=g?g.plan:null; const sm=sel.parentNode.querySelector('small'); if(sm) sm.textContent=g?`Makers: ${g.maker}/min per lane · planning ${g.plan}/min`:'Sets the flow per lane'; }
    if(k==='scenario'){ s1.attendanceScenario=v; s2.attendanceScenario=v; }
    live();
  });
  // plan
  const pf=el.querySelector('#wizPlanFile'); if(pf) pf.onchange=async()=>{ const f=pf.files[0]; if(!f) return; WIZ.plan='file'; await planHandleFile(f); if(PLAN.src&&PLAN.src.kind==='dxf'&&PLAN.markers.banks.length){ try{ planApply(); }catch(e){} } wizRender(); };
  const np=el.querySelector('#wizNoPlan'); if(np) np.onclick=()=>{ WIZ.plan='none'; wizRender(); };
  // banks
  q('[data-bk]',i=>{ const ev=i.tagName==='SELECT'?'onchange':'oninput'; i[ev]=()=>{ const b=s1.liftBanks[+i.dataset.b], k=i.dataset.bk;
    if(k==='name'||i.dataset.str) b[k]=i.value; else { const v=i.value===''?null:parseFloat(i.value); b[k]=isNaN(v)?null:v; }
    if(k==='floors'){ b.rttMode='derived'; b.carSpeed=b.carSpeed??null; }
    live(); }; });
  const ab=el.querySelector('#wizAddBank'); if(ab) ab.onclick=()=>{ s1.liftBanks.push({name:'Bank '+(s1.liftBanks.length+1),passengerLifts:null,fireLifts:null,carCapacity:null,rttMode:'derived',rtt:null,floors:null,floorHeight:null,carSpeed:null,doorTime:null,popMode:'pct',popPct:null,customPop:null,bypassReception:false,targetHC5:WIZ.tenancy?TENANCY[WIZ.tenancy].hc5:null}); wizRender(); };
  q('[data-delbank]',b=>b.onclick=()=>{ s1.liftBanks.splice(+b.dataset.delbank,1); wizRender(); });
  const jc=el.querySelector('#wizJump'); if(jc) jc.onchange=()=>{ s1.jumpEnabled=jc.checked; if(jc.checked&&s1.jumpCars==null) s1.jumpCars=2; wizRender(); };
  const run=el.querySelector('#wizRun'); if(run) run.onclick=()=>wizFinish(true);
  const re=el.querySelector('#wizRunEdit'); if(re) re.onclick=()=>wizFinish(false);
}
function wizFinish(accept){
  const quick=WIZ.method==='quick';
  // banks with floors but no RTT use the derived method
  T1_STATE.liftBanks.forEach(b=>{ if(b.rtt==null&&b.floors!=null) b.rttMode='derived'; });
  if(accept) acceptAllSuggestions(quick?'tab2':'tab1');
  wizClose();
  refreshTab1Panel(); refreshTab2Panel(); updateTitleMeta();
  const tab=quick?'tab2':(PLAN.src&&PLAN.markers.banks.length&&PLAN.mPerUnit?'plan':'tab1');
  const btn=document.querySelector(`.tabbtn[data-tab="${tab}"]`); if(btn) btn.click();
  setSessionNote(quick?'Quick check ready. For the full analysis, use Parametric model.':'Analysis ready. Save session keeps your inputs.');
}
