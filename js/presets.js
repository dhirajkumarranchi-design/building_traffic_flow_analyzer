/* ============================================================
   SCENARIO PRESETS — Industry &amp; Shift
   Selecting one of these overwrites the fields it drives; every
   field remains individually editable afterward.
============================================================ */
const INDUSTRY_PRESETS={
  fsp_bfsi:      {label:'FSP / BFSI GCC',              short:'FSP / BFSI GCC',      serviceRate:15, lingerTime:150, carOcc:1.15, bikeOcc:1.05, codeOLF:7, avgAttendancePct:75, peakAttendancePct:85},
  it_tech:       {label:'IT / Tech Services',           short:'IT / Tech Services',  serviceRate:20, lingerTime:90,  carOcc:1.15, bikeOcc:1.05, codeOLF:7, avgAttendancePct:70, peakAttendancePct:88},
  manufacturing: {label:'Manufacturing / Plant',         short:'Manufacturing / Plant',serviceRate:10, lingerTime:180, carOcc:1.20, bikeOcc:1.15, codeOLF:7, avgAttendancePct:85, peakAttendancePct:95},
  corporate_hq:  {label:'Corporate HQ / Mixed-Use',      short:'Corporate HQ',        serviceRate:12, lingerTime:200, carOcc:1.10, bikeOcc:1.00, codeOLF:7, avgAttendancePct:65, peakAttendancePct:80},
  coworking:     {label:'Co-working / Flex Campus',      short:'Co-working / Flex',   serviceRate:18, lingerTime:100, carOcc:1.05, bikeOcc:1.00, codeOLF:7, avgAttendancePct:60, peakAttendancePct:90},
};
const ATTENDANCE_SCENARIOS={
  day0:{label:'Day 0 — Design / Max Capacity', pct:100, desc:'Full designed headcount present — the hard upper bound every system must never fail against.'},
  day1:{label:'Day 1 — Average Attendance',    desc:'A typical working day — hybrid/WFH patterns, normal absence.'},
  day2:{label:'Day 2 — Peak Attendance',       desc:'A high-attendance day — all-hands, month-end, festival return-to-office.'},
};
const SHIFT_PRESETS={
  general_india: {label:'General / Day — India (09:00–18:00)',        short:'General — India',    peakHourPct:60, phf:0.70, arrivalPeakTime:9.00, hoursToDeparturePeak:9.00},
  india_apac:    {label:'India / APAC (06:30–15:30)',                 short:'India / APAC',       peakHourPct:65, phf:0.72, arrivalPeakTime:6.50, hoursToDeparturePeak:9.00},
  uk_europe:     {label:'UK / Europe (13:00–22:00)',                  short:'UK / Europe',        peakHourPct:68, phf:0.68, arrivalPeakTime:13.00,hoursToDeparturePeak:9.00},
  us_east:       {label:'US – East Coast (18:30–03:30)',              short:'US – East Coast',    peakHourPct:72, phf:0.62, arrivalPeakTime:18.50,hoursToDeparturePeak:9.00},
  us_west:       {label:'US – West Coast (21:30–06:30)',              short:'US – West Coast',    peakHourPct:74, phf:0.60, arrivalPeakTime:21.50,hoursToDeparturePeak:9.00},
  rotational:    {label:'Rotational A/B/C (round-the-clock)',         short:'Rotational A/B/C',   peakHourPct:62, phf:0.65, arrivalPeakTime:7.00, hoursToDeparturePeak:0.50},
  multi_shift:   {label:'Multi-Shift Campus (bidirectional changeover)',short:'Multi-Shift Changeover', peakHourPct:70, phf:0.55, arrivalPeakTime:14.00,hoursToDeparturePeak:0.50},
  custom:        {label:'Custom shift — set your own times',          short:'Custom',             peakHourPct:60, phf:0.70, arrivalPeakTime:9.00, hoursToDeparturePeak:9.00},
};
// Thumb-rule tab uses cruder round-number equivalents of the same shift patterns
const THUMB_SHIFT_PRESETS={
  general_india:{peakHourPct:70, sub15Pct:30},
  india_apac:   {peakHourPct:75, sub15Pct:30},
  uk_europe:    {peakHourPct:75, sub15Pct:35},
  us_east:      {peakHourPct:80, sub15Pct:35},
  us_west:      {peakHourPct:80, sub15Pct:35},
  rotational:   {peakHourPct:70, sub15Pct:30},
  multi_shift:  {peakHourPct:80, sub15Pct:40},
  custom:       null, // custom: keep the user's own values
};

/* ============================================================
   LABEL HELPERS — what the header and reports call the selected
   industry and shift(s). A preset whose driven values were edited
   is shown as "(modified)"; edited shift times are shown explicitly.
============================================================ */
const INDUSTRY_DRIVEN_KEYS=['lingerTime','carOcc','bikeOcc','codeOLF']; // gate flow now comes from the gate type
function industryLabel(s){
  if(s.industryPreset==='custom') return (s.customIndustryName||'').trim() || 'Custom industry';
  const p=INDUSTRY_PRESETS[s.industryPreset];
  if(!p) return '—';
  const modified=INDUSTRY_DRIVEN_KEYS.some(k=>s[k]!=null && Math.abs(s[k]-p[k])>1e-9);
  return p.short+(modified?' (modified)':'');
}
function clockToHours(str){
  if(!str || !/^\d{1,2}:\d{2}/.test(str)) return null;
  const [h,m]=str.split(':').map(Number);
  return h+m/60;
}
function hoursToClockInput(h){
  return formatClock(h);
}
// Effective arrival-peak and departure-peak clock times for one shift in the mix.
// Single shift: the panel's own timing fields. Multiple shifts: per-shift overrides, else the preset.
function shiftTimes(m,state,single){
  const p=SHIFT_PRESETS[m.shiftKey]||SHIFT_PRESETS.general_india;
  if(single){
    const arr=state.arrivalPeakTime??p.arrivalPeakTime;
    const hrs=state.hoursToDeparturePeak??p.hoursToDeparturePeak;
    return {arr, hrs, dep:arr+hrs};
  }
  const arr=m.arr??p.arrivalPeakTime;
  const presetDep=(p.arrivalPeakTime+p.hoursToDeparturePeak)%24;
  const depClock=m.dep??presetDep;
  let hrs=((depClock-arr)%24+24)%24;
  if(hrs<0.25) hrs=p.hoursToDeparturePeak>=0.25?p.hoursToDeparturePeak:0.5;
  return {arr, hrs, dep:arr+hrs};
}
function shiftLabel(m,state,single){
  const p=SHIFT_PRESETS[m.shiftKey];
  if(!p) return '—';
  const t=shiftTimes(m,state,single);
  const win=formatClock(t.arr)+'–'+formatClock(t.dep);
  if(m.shiftKey==='custom') return 'Custom · '+win;
  const changed=Math.abs(t.arr-p.arrivalPeakTime)>1e-6 || Math.abs(t.hrs-p.hoursToDeparturePeak)>1e-6;
  return p.short+(changed?' · '+win:'');
}
function shiftMixLabel(state){
  const mix=(state.shiftMix&&state.shiftMix.length)?state.shiftMix:[{shiftKey:state.shiftPreset,pct:100}];
  const single=mix.length<=1;
  if(single) return shiftLabel(mix[0],state,true);
  return mix.map(m=>shiftLabel(m,state,false)).join(' + ');
}

/* ============================================================
   FIELD CONFIG — TAB 1 (parametric)
============================================================ */
const T1_GROUPS=[
 {name:'Daily timing — when it happens', hidden:true, fields:[
   {key:'arrivalPeakTime',label:'Arrival Peak Time',unit:'24h clock',min:0,max:23.75,step:0.25,def:9.00,dec:2,formatFn:v=>'≈ '+formatClock(v)},
   {key:'hoursToDeparturePeak',label:'Hours to Departure Peak',unit:'hours',min:0.25,max:16,step:0.25,def:9.00,dec:2,formatFn:v=>'≈ '+fmtDuration(v)},
 ]},
 {name:'Demand — who arrives', fields:[
   {key:'population',label:'Total Headcount',unit:'people',min:500,max:30000,step:100,def:9000},
   {key:'peakHourPct',label:'% Population in Peak Hour',unit:'%',min:30,max:90,step:1,def:60},
 ]},
 {name:'Basement parking — feeds Lift Banks below', noteFn:()=>'Car and two-wheeler arrivals here become available as a "Car + two-wheeler arrivals only" population option for any Lift Bank — use it to model a dedicated basement shuttle.', fields:[
   {key:'carSpaces',label:'Car Parking Spaces',unit:'spaces',min:0,max:5000,step:10,def:1000},
   {key:'carOcc',label:'Car Occupancy Factor',unit:'ppl/car',min:1,max:2,step:0.05,def:1.15,dec:2},
   {key:'bikeSpaces',label:'Two-Wheeler Spaces',unit:'spaces',min:0,max:3000,step:10,def:300},
   {key:'bikeOcc',label:'Two-Wheeler Occupancy',unit:'ppl/bike',min:1,max:1.5,step:0.05,def:1.05,dec:2},
 ]},
 {name:'Reception service', fields:[
   {key:'lanes',label:'Reception Lanes / Turnstiles',unit:'lanes',min:1,max:30,step:1,def:10},
   {key:'serviceRate',label:'Service Rate per Lane (μ)',unit:'ppl/min',min:4,max:30,step:1,def:15},
   {key:'lingerTime',label:'Post-Clearance Linger Time',unit:'sec',min:0,max:300,step:10,def:150},
 ]},
 {name:'Physical — space &amp; egress', fields:[
   {key:'lobbyArea',label:'Reception Lobby Area',unit:'sf',min:500,max:100000,step:500,def:5000},
   {key:'codeOLF',label:'Code Occupant Load Factor',unit:'sf/person',min:2,max:80,step:0.01,def:7,dec:2},
   {key:'egressWidthFactor',label:'Egress Width Factor',unit:'in/person',min:0.15,max:0.3,step:0.01,def:0.20,dec:2},
   {key:'availableEgressWidth',label:'Available Clear Egress Width',unit:'inches',min:24,max:400,step:6,def:180},
 ]},
];
const LOS_SELECT_DEFAULT=7; // LOS C

function getDefaultT1State(){
  const s={};
  T1_GROUPS.forEach(g=>g.fields.forEach(f=>s[f.key]=null));
  s.losTarget=LOS_SELECT_DEFAULT;
  s.industryPreset='';
  s.gateType='';
  s.shiftPreset='';
  s.shiftMix=[{shiftKey:'', pct:100}];
  s.liftBanks=[{
    name:'Main Passenger Bank', passengerLifts:null, fireLifts:null, carCapacity:null,
    rttMode:'direct', rtt:null, floors:null, floorHeight:null, carSpeed:null, doorTime:null,
    popMode:'pct', popPct:null, customPop:null, bypassReception:false, targetHC5:null
  }];
  s.projectName='';
  s.preparedFor='';
  s.preparedBy='';
  s.phfMode='direct'; // 'direct' or 'derived'
  s.q1=null; s.q2=null; s.q3=null; s.q4=null; // % of peak hour, per 15-min quarter
  s.attendanceScenario='day2'; // 'day0'|'day1'|'day2'
  s.avgAttendancePct=null;
  s.peakAttendancePct=null;
  s.metricEgressEnabled=true;
  s.stairWidthFactor=null;
  s.corridorWidthFactor=null;
  s.availableStairWidth=null;
  s.availableCorridorWidth=null;
  s.fireDoorWidth=null;
  s.olfClassification='nbcs_concentrated';
  s.simServiceVar='typical';
  s.simLoadFactor=80;
  s.customIndustryName='';
  // jump lifts (parking levels → ground floor) and turnstile clusters per lift bank
  s.jumpEnabled=false; s.jumpCars=4; s.jumpCarCapacity=14; s.jumpRtt=110; s.jumpFloors=3;
  s.jumpSharePct=null; s.jumpWalkSec=20; s.jumpBankWeights=null;
  s.gateClustersOn=false; s.gateClusterLanes=[];
  // Apply the default Industry/Shift selections to the fields they drive — a genuinely
  // selected configuration is real information, not a guess, so these start populated
  // (raw project facts like population, spaces, and areas remain correctly blank above).
  // Nothing is pre-selected: industry and shift fill their fields only when the user picks them.
  s.losTarget=null;
  return s;
}
let T1_STATE=getDefaultT1State();

/* ============================================================
   FIELD CONFIG — TAB 2 (thumb rule)
============================================================ */
const T2_GROUPS=[
 {name:'Population &amp; peak (thumb)', fields:[
   {key:'population',label:'Total Headcount',unit:'people',min:500,max:30000,step:100,def:9000},
   {key:'arrivalPeakTimeThumb',label:'Arrival Peak Time',unit:'24h clock',min:0,max:23.75,step:0.25,def:9.00,dec:2,formatFn:v=>'≈ '+formatClock(v)},
   {key:'hoursToDeparturePeakThumb',label:'Hours to Departure Peak',unit:'hours',min:0.25,max:16,step:0.25,def:9.00,dec:2,formatFn:v=>'≈ '+fmtDuration(v)},
   {key:'peakHourPct',label:'% Arriving in Peak Hour',unit:'%',min:40,max:90,step:5,def:70},
   {key:'sub15Pct',label:'% of Peak Hour in Busiest 15-min',unit:'%',min:15,max:50,step:5,def:30},
 ]},
 {name:'Lobby area rule', fields:[
   {key:'densityTarget',label:'Target Density (rule of thumb)',unit:'sf/person',min:5,max:20,step:1,def:10},
   {key:'lobbyArea',label:'Actual Lobby Area',unit:'sf',min:500,max:100000,step:500,def:5000},
 ]},
 {name:'Reception lanes rule', fields:[
   {key:'laneRate',label:'Assumed Throughput per Lane',unit:'ppl/min',min:5,max:20,step:1,def:10},
   {key:'actualLanes',label:'Number of Turnstile Lanes',unit:'lanes',min:1,max:30,step:1,def:10},
 ]},
 {name:'Elevator rule — floor-count driven', fields:[
   {key:'buildingFloors',label:'Number of Floors Served',unit:'floors',min:2,max:80,step:1,def:12},
   {key:'targetHC5Thumb',label:'Target 5-min Handling Capacity',unit:'%',min:8,max:25,step:1,def:13},
   {key:'liftBankCount',label:'Number of Lift Banks',unit:'banks',min:1,max:6,step:1,def:1},
   {key:'actualPassengerLifts',label:'Passenger Elevators',unit:'lifts',min:0,max:40,step:1,def:8},
   {key:'actualFireLifts',label:'Fire Lifts (dual-mode, counted)',unit:'lifts',min:0,max:10,step:1,def:2},
   {key:'actualJumpLifts',label:'Jump Lifts (basement → reception)',unit:'lifts',min:0,max:10,step:1,def:0},
 ]},
];
function getDefaultT2State(){
  const s={};
  T2_GROUPS.forEach(g=>g.fields.forEach(f=>s[f.key]=null));
  s.shiftPreset='';
  s.projectName='';
  s.preparedFor='';
  s.preparedBy='';
  s.attendanceScenario='day2';
  s.avgAttendancePct=null;
  s.peakAttendancePct=null;
  return s;
}
let T2_STATE=getDefaultT2State();

/* ============================================================
   INPUT PANEL RENDERER (config-driven)
============================================================ */
function withGuides(state,groups){
  const eff={...state};
  groups.forEach(g=>g.fields.forEach(f=>{ if(eff[f.key]==null) eff[f.key]=f.def; }));
  return eff;
}

function buildPanel(container,groups,state,onChange,extraFactory,topExtraFactory){
  container.innerHTML='';
  if(topExtraFactory) container.appendChild(topExtraFactory());
  groups.forEach(g=>{
    if(g.hidden) return;
    const gEl=document.createElement('div'); gEl.className='panelGroup';
    const h=document.createElement('h4'); h.innerHTML=g.name; gEl.appendChild(h);
    if(g.noteFn){
      const gn=g.noteFn(state);
      if(gn){ const gnEl=document.createElement('div'); gnEl.className='note'; gnEl.style.margin='0 0 8px'; gnEl.innerHTML=gn; gEl.appendChild(gnEl); }
    }
    g.fields.forEach(f=>{
      const field=document.createElement('div'); field.className='field';
      field.innerHTML=`<label>${f.label} <span class="unit">${f.unit}</span></label>`;
      const row=document.createElement('div'); row.className='fieldRow';
      const range=document.createElement('input'); range.type='range'; range.min=f.min; range.max=f.max; range.step=f.step;
      const num=document.createElement('input'); num.type='number'; num.min=f.min; num.max=f.max; num.step=f.step;
      const cap=document.createElement('div'); cap.className='note guideCap'; cap.style.marginTop='2px';
      const syncAll=()=>{
        const v=state[f.key];
        range.value=(v==null?f.def:v);
        num.value=(v==null?'':(f.dec?Number(v).toFixed(f.dec):v));
        num.placeholder=f.dec?Number(f.def).toFixed(f.dec):f.def;
        num.classList.toggle('isGuideValue', v==null);
        syncCaption();
      };
      const syncCaption=()=>{
        const v=state[f.key];
        if(f.formatFn&&v!=null){ cap.textContent=f.formatFn(v); }
        else if(f.formatFn){ cap.innerHTML='Suggested: '+f.formatFn(f.def)+' <button type="button" class="useBtn">Use</button>'; cap.querySelector('.useBtn').onclick=()=>{ state[f.key]=f.def; syncAll(); onChange(); }; }
        else if(v==null){ cap.innerHTML='Suggested: '+(f.dec?Number(f.def).toFixed(f.dec):f.def)+(f.unit?(' '+f.unit):'')+' <button type="button" class="useBtn">Use</button>';
          cap.querySelector('.useBtn').onclick=()=>{ state[f.key]=f.def; syncAll(); onChange(); }; }
        else { cap.textContent=''; }
      };
      syncAll();
      range.addEventListener('input',()=>{ state[f.key]=parseFloat(range.value); syncAll(); onChange(); });
      num.addEventListener('input',()=>{
        if(num.value===''){ state[f.key]=null; }
        else { let v=parseFloat(num.value); if(!isNaN(v)){ state[f.key]=v; range.value=clamp(v,f.min,f.max); } }
        syncCaption(); onChange();
      });
      num.addEventListener('blur',()=>{
        if(state[f.key]!=null){ state[f.key]=clamp(state[f.key],f.min,f.max); syncAll(); onChange(); }
      });
      row.appendChild(range); row.appendChild(num);
      field.appendChild(row);
      field.appendChild(cap);
      gEl.appendChild(field);
    });
    container.appendChild(gEl);
  });
  if(extraFactory) container.appendChild(extraFactory());
  const btnRow=document.createElement('div'); btnRow.style.cssText='display:flex;gap:8px;margin-top:8px;';
  const clearBtn=document.createElement('button'); clearBtn.className='resetBtn secondary'; clearBtn.textContent='Clear all';
  const loadBtn=document.createElement('button'); loadBtn.className='resetBtn'; loadBtn.textContent='Load example';
  clearBtn.addEventListener('click',()=>{
    groups.forEach(g=>g.fields.forEach(f=>state[f.key]=null));
    if(state.losTarget!==undefined) state.losTarget=null;
    if(state.industryPreset!==undefined) state.industryPreset='';
    if(state.shiftPreset!==undefined) state.shiftPreset='';
    if(state.phfMode!==undefined){ state.phfMode='direct'; state.phf=null; state.q1=null; state.q2=null; state.q3=null; state.q4=null; }
    if(state.shiftMix!==undefined){ state.shiftMix=[{shiftKey:'', pct:null}]; }
    if(state.liftBanks!==undefined){ state.liftBanks=[{name:'Main Passenger Bank',passengerLifts:null,fireLifts:null,carCapacity:null,rttMode:'direct',rtt:null,floors:null,floorHeight:null,carSpeed:null,doorTime:null,popMode:'pct',popPct:null,customPop:null,bypassReception:false,targetHC5:null}]; }
    if(state.attendanceScenario!==undefined){ state.attendanceScenario='day2'; state.avgAttendancePct=null; state.peakAttendancePct=null; }
    buildPanel(container,groups,state,onChange,extraFactory,topExtraFactory);
    onChange();
    if(typeof updateTitleMeta==='function') updateTitleMeta();
  });
  loadBtn.addEventListener('click',()=>{
    groups.forEach(g=>g.fields.forEach(f=>state[f.key]=f.def));
    if(state.losTarget!==undefined) state.losTarget=LOS_SELECT_DEFAULT;
    if(state.industryPreset!==undefined) state.industryPreset='fsp_bfsi';
    if(state.shiftPreset!==undefined) state.shiftPreset='general_india';
    if(state.phfMode!==undefined){ state.phfMode='direct'; state.phf=SHIFT_PRESETS.general_india.phf; state.q1=20; state.q2=35; state.q3=30; state.q4=15; }
    if(state.shiftMix!==undefined){ state.shiftMix=[{shiftKey:'general_india', pct:100}]; }
    if(state.liftBanks!==undefined){ state.liftBanks=[{name:'Main Passenger Bank',passengerLifts:8,fireLifts:2,carCapacity:13,rttMode:'direct',rtt:120,floors:12,floorHeight:3.6,carSpeed:2.0,doorTime:8,popMode:'pct',popPct:100,customPop:1000,bypassReception:false,targetHC5:13}]; }
    if(state.attendanceScenario!==undefined){ state.attendanceScenario='day2'; state.avgAttendancePct=(INDUSTRY_PRESETS.fsp_bfsi||{}).avgAttendancePct||75; state.peakAttendancePct=(INDUSTRY_PRESETS.fsp_bfsi||{}).peakAttendancePct||85; }
    buildPanel(container,groups,state,onChange,extraFactory,topExtraFactory);
    onChange();
    if(typeof updateTitleMeta==='function') updateTitleMeta();
  });
  btnRow.appendChild(clearBtn); btnRow.appendChild(loadBtn);
  container.appendChild(btnRow);
}
