/* ============================================================
   DEMO PROJECT — a complete fictional project that uses every
   feature, plus a guided tour that explains each one in place.
============================================================ */
const DEMO_NAME='DEMO — Orion Tech Park, Tower A (fictional)';
function buildDemoT1(){
  const s=getDefaultT1State();
  const ip=INDUSTRY_PRESETS.it_tech;
  Object.assign(s,{
    projectName:DEMO_NAME, preparedFor:'Demo client', preparedBy:'Building Traffic Flow Analyser',
    industryPreset:'custom', customIndustryName:'Tech & analytics campus (demo)',
    gateType:'speedgate', serviceRate:GATE_TYPES.speedgate.plan, lingerTime:120, carOcc:1.2, bikeOcc:ip.bikeOcc, codeOLF:ip.codeOLF,
    population:4000, carSpaces:620, bikeSpaces:540,
    availableEgressWidth:240,
    attendanceScenario:'day2', avgAttendancePct:70, peakAttendancePct:90,
    shiftPreset:'general_india',
    shiftMix:[
      {shiftKey:'general_india',pct:65},
      {shiftKey:'custom',pct:20,arr:8.0,dep:17.0},
      {shiftKey:'uk_europe',pct:15},
    ],
    liftBanks:[{name:'Main Passenger Bank', passengerLifts:3, fireLifts:1, carCapacity:13,
      rttMode:'derived', rtt:null, floors:14, floorHeight:3.6, carSpeed:2.5, doorTime:8,
      popMode:'pct', popPct:100, customPop:null, bypassReception:false, targetHC5:13}],
    simServiceVar:'typical', simLoadFactor:80,
  });
  return s;
}
function buildDemoT2(){
  const s=getDefaultT2State();
  Object.assign(s,{projectName:DEMO_NAME, preparedFor:'Demo client', preparedBy:'Building Traffic Flow Analyser',
    population:4000, shiftPreset:'general_india', attendanceScenario:'day2', avgAttendancePct:70, peakAttendancePct:90,
    lobbyArea:6860, actualLanes:6, buildingFloors:14, liftBankCount:2, actualPassengerLifts:6, actualFireLifts:2, actualJumpLifts:0});
  return s;
}
function loadDemoProject(startTour){
  if(typeof wizClose==="function") wizClose();
  if(typeof tourEnd==='function') tourEnd();
  replaceStateContents(T1_STATE,buildDemoT1(),getDefaultT1State);
  replaceStateContents(T2_STATE,buildDemoT2(),getDefaultT2State);
  acceptAllSuggestions('tab1'); acceptAllSuggestions('tab2');
  refreshTab1Panel(); refreshTab2Panel(); updateTitleMeta();
  // the plan: lifts, turnstiles, lobby and entrance found automatically, then measured into Tab 01
  planLoadDXFText(planSampleDXF(),'Demo — Tower A ground floor.dxf');
  planApply();
  // Bank A serves the larger, busier half of the floors — the tour shows what that does
  T1_STATE.liftBanks.forEach((b,i)=>{ if(b.popMode==='pct') b.popPct=i===0?60:40; });
  refreshTab1Panel(); renderTab1();
  PLAN.shown=true;
  setSessionNote('Demo loaded — a fictional building that uses every feature. <a href="#" onclick="tourStart();return false;">Take the tour again</a>',false,true);
  if(startTour) tourStart();
}

/* ---------- guided tour ---------- */
const TOUR_STEPS=[
  {tab:'tab1', sel:'.titleblock', title:'A demo project is loaded',
   text:'This is a fictional office tower: 4,000 people, three shifts, two lift banks of four lifts, two jump lifts from the car park and six turnstile lanes. Every number is editable. The header shows the industry and the shifts that are in use.'},
  {tab:'tab1', sel:'.sessionBar', title:'Save, load and reload the demo',
   text:'Save session writes every input — and the floor plan — to one .json file. Load session restores it exactly. Demo reloads this example and its tour at any time.'},
  {tab:'tab1', sel:'#t1panel .panelGroup', group:'Scenario Presets', title:'1 · Industry — preset or your own',
   text:'Pick a preset to fill typical values, or choose Custom and name your own sector. Here it is “Tech & analytics campus”. If you edit a preset value, the label shows “(modified)”.'},
  {tab:'tab1', sel:'#t1panel .panelGroup', group:'Shift Mix', title:'2 · Shift mix and staggered times',
   text:'Up to four shifts, each with its own share of people and its own arrive and leave times. The demo staggers 08:00, 09:00 and 13:00 starts. Staggering is often the cheapest way to cut the peak.'},
  {tab:'tab1', sel:'#t1panel', title:'3 · Every other input',
   text:'Population, attendance (Day 0 / 1 / 2), parking, reception lanes, lobby area, egress widths and the lift banks. Blank fields use guide values, shown in grey. Clear all and Load example are at the bottom.'},
  {tab:'tab1', sel:'#t1results .banner', title:'4 · The verdict first',
   text:'The banner names the weakest part of the building — the governing constraint — and its margin. Green passes, amber is tight, red fails.'},
  {tab:'tab1', sel:'#t1results .kpiGrid', title:'5 · Key numbers',
   text:'Peak arrival rate, people in the lobby, reception load and lift capacity — each with its own pass/fail tag.'},
  {tab:'tab1', sel:'#arrivalSvg', closest:'.card', title:'6 · Daily traffic profile',
   text:'Arrivals (blue) and departures (orange) through the day for all shifts together. Purple marks where one shift leaving meets another arriving.'},
  {tab:'tab1', sel:'#answersCard', wait:'#answersCard .answer', title:'7 · Five design answers',
   text:'The five questions a design team asks: enough turnstiles? how much queue space? is the area enough? where is the bottleneck (are the jump lifts enough)? up to where should the queue zone go? Each has a one-line answer and the numbers behind it.'},
  {tab:'tab1', sel:'#simCard .simTiles', wait:'#simCard .simTiles', title:'8 · Morning peak simulation',
   text:'Thirty random mornings, every person tracked second by second through the turnstiles, the jump lifts and the lift banks. For each queue: the wait in the busiest hour, the longest queue and when the backlog clears.'},
  {tab:'tab1', sel:'#simCard .simCharts', wait:'#simCard .simCharts', title:'9 · Queues and waits over time',
   text:'The line is a typical morning; the shading covers 8 mornings in 10. To watch people move, use Plan simulation (step 15).'},
  {tab:'tab1', sel:'#simWhatIf', wait:'#simWhatIf .simWhatIfRow, #simWhatIf .simChartTitle', title:'10 · What would help',
   text:'For every queue that is not “Good”, the tool tests one more lane or lift — and finds how many you need to reach “Good”.'},
  {tab:'tab1', sel:'.insightsHead', closest:'.card', title:'11 · Insights in plain words',
   text:'A short written summary of what the numbers mean and what to change.'},
  {tab:'tab1', sel:'.exportBar', title:'12 · Reports',
   text:'Export a full PDF or Word report (cover, executive summary, simulation, Day 0/1/2 scenarios, assumptions, sign-off) or a one-page summary.'},
  {tab:'tab2', sel:'#view-tab2 .appGrid', title:'13 · Thumb rule — the quick check',
   text:'Rules of thumb for an early-stage estimate: lobby area per person, throughput per lane, and lifts by floor count. Use it to sanity-check the detailed model.'},
  {tab:'plan', sel:'#planPanel', title:'14 · Plan simulation — your drawing',
   text:'Load a DXF, PDF or image of the ground floor. In a DXF the tool finds lifts, jump lifts, turnstiles, the lobby and the entrance from layer and block names. With a PDF or image you set the scale and mark them with a few clicks.'},
  {tab:'plan', sel:'.psStage', wait:'#psPlay', title:'15 · The morning on the plan',
   text:'Press ▶ or pick “Busiest 15 min”. Each dot is one simulated person: blue walk in, orange come up the jump lifts. Zones turn green, amber or red as they fill. Red dots stand beyond the queue space.'},
  {tab:'plan', sel:'.psSide', wait:'#psHotList li', title:'16 · Congestion points',
   text:'Numbered pins mark the turnstile queue, the lift lobbies, the jump-lift door surge and where the two flows meet, with live counts. The gauge shows people waiting at the parking levels, off the drawing.'},
  {tab:'plan', sel:'#psAnswers', wait:'#psAnswers .answer', title:'17 · Answers measured on the plan',
   text:'On the plan the answers use the real queue depths and widths. The dashed zones show the queue space needed, with dimensions: red where the drawn space is too small.'},
  {tab:'doc', sel:'.tabnav', title:'18 · Guide — and a note on accuracy',
   text:'The Guide shows the method in diagrams. This tool gives a fair, early-stage idea. It does not replace professional simulation software or the code consultant. Your turn: change any input or load your own plan.'},
];
let TOUR={i:-1};
function tourStart(){ TOUR.i=0; tourShow(); }
function tourEnd(){
  TOUR.i=-1;
  ['tourShade','tourCard'].forEach(id=>{ const el=document.getElementById(id); if(el) el.remove(); });
  window.removeEventListener('resize',tourPlace); window.removeEventListener('scroll',tourPlace,true);
}
function tourTarget(st){
  let el=null;
  if(st.group){ el=[...document.querySelectorAll(st.sel)].find(g=>{ const h=g.querySelector('h4'); return h&&h.textContent.includes(st.group); })||null; }
  else el=document.querySelector(st.sel);
  if(el&&st.closest) el=el.closest(st.closest)||el;
  return el;
}
function tourShow(){
  const st=TOUR_STEPS[TOUR.i]; if(!st){ tourEnd(); return; }
  const btn=document.querySelector(`.tabbtn[data-tab="${st.tab}"]`);
  if(btn && !btn.classList.contains('active')) btn.click();
  const token=TOUR.token=(TOUR.token||0)+1;
  const t0=performance.now();
  const ready=()=>{
    if(token!==TOUR.token) return;
    const el=tourTarget(st), waited=!st.wait||document.querySelector(st.wait);
    if((!el||!waited) && performance.now()-t0<4000){ setTimeout(ready,120); return; }
    tourRender(el,st);
  };
  ready();
}
function tourRender(el,st){
  let shade=document.getElementById('tourShade'), card=document.getElementById('tourCard');
  if(!shade){ shade=document.createElement('div'); shade.id='tourShade'; document.body.appendChild(shade);
    window.addEventListener('resize',tourPlace); window.addEventListener('scroll',tourPlace,true); }
  if(!card){ card=document.createElement('div'); card.id='tourCard'; card.setAttribute('role','dialog'); card.setAttribute('aria-live','polite'); document.body.appendChild(card); }
  const n=TOUR_STEPS.length, last=TOUR.i===n-1;
  card.innerHTML=`<div class="tourStep">${TOUR.i+1} / ${n}</div><h4>${st.title}</h4><p>${st.text}</p>
    <div class="tourBtns"><button type="button" class="tourSkip">${last?'Close':'Skip tour'}</button>
    ${TOUR.i>0?'<button type="button" class="tourBack">Back</button>':''}
    <button type="button" class="tourNext">${last?'Finish':'Next'}</button></div>`;
  card.querySelector('.tourSkip').onclick=tourEnd;
  card.querySelector('.tourNext').onclick=()=>{ TOUR.i++; tourShow(); };
  const bk=card.querySelector('.tourBack'); if(bk) bk.onclick=()=>{ TOUR.i--; tourShow(); };
  TOUR.el=el;
  if(el){ const r=el.getBoundingClientRect(); if(r.top<80||r.bottom>window.innerHeight-40) el.scrollIntoView({block:r.height>window.innerHeight*0.6?'start':'center',behavior:'instant'}); }
  tourPlace();
  card.querySelector('.tourNext').focus();
}
function tourPlace(){
  const shade=document.getElementById('tourShade'), card=document.getElementById('tourCard'); if(!shade||!card) return;
  const el=TOUR.el, pad=8, vw=window.innerWidth, vh=window.innerHeight;
  if(!el){ shade.style.cssText='left:50%;top:40%;width:0;height:0;'; card.style.left=Math.max(16,(vw-card.offsetWidth)/2)+'px'; card.style.top=Math.max(16,vh*0.3)+'px'; return; }
  const r=el.getBoundingClientRect();
  const top=Math.max(r.top-pad,4), left=Math.max(r.left-pad,4), h=Math.min(r.height+2*pad,vh-top-4), w=Math.min(r.width+2*pad,vw-left-4);
  shade.style.cssText=`left:${left}px;top:${top}px;width:${w}px;height:${h}px;`;
  const cw=card.offsetWidth, ch=card.offsetHeight;
  let cx, cy;
  if(r.right+16+cw<vw) { cx=r.right+16; cy=Math.min(Math.max(top,16),vh-ch-16); }       // right of target
  else if(r.left-16-cw>0) { cx=r.left-16-cw; cy=Math.min(Math.max(top,16),vh-ch-16); }     // left of target
  else if(top+h+16+ch<vh) { cx=Math.min(Math.max(left,16),vw-cw-16); cy=top+h+16; }        // below
  else if(top-16-ch>0) { cx=Math.min(Math.max(left,16),vw-cw-16); cy=top-16-ch; }          // above
  else { cx=vw-cw-16; cy=vh-ch-16; }                                                      // corner, over the target
  card.style.left=cx+'px'; card.style.top=cy+'px';
}
document.addEventListener('keydown',e=>{
  if(TOUR.i<0) return;
  if(e.key==='Escape') tourEnd();
  else if(e.key==='ArrowRight'){ TOUR.i++; tourShow(); }
  else if(e.key==='ArrowLeft'&&TOUR.i>0){ TOUR.i--; tourShow(); }
});
