/* ============================================================
   INIT
============================================================ */
const OLF_CLASSIFICATIONS=[
  {value:'nbcs_concentrated', label:'NBCS Assembly — concentrated, no fixed seating (0.65 m²)', sf:nbcsSf(0.65), assembly:true},
  {value:'nbcs_lounge', label:'NBCS Assembly — less concentrated / arrival lounge (1.40 m²)', sf:nbcsSf(1.40), assembly:true},
  {value:'nbcs_business', label:'NBCS Business, Group E (7.1 m² net)', sf:nbcsSf(7.1), assembly:false},
  {value:'assembly', label:'International (IBC) standing space (0.46 m²)', sf:5, assembly:true},
];
const OLF_LEGACY={business:'nbcs_lounge'};
function makeLOSSelectExtra(){
  const wrap=document.createElement('div');
  wrap.className='panelGroup';
  wrap.innerHTML=`<h4>Design Target</h4><div class="field"><label>LOS Target <span class="unit">Fruin</span></label>
    <div class="fieldRow"><select id="losSelect">
      ${LOS_LEVELS.map(l=>`<option value="${l.min}" ${l.min===T1_STATE.losTarget?'selected':''}>LOS ${l.code} — ≥${l.min} sf/person</option>`).join('')}
    </select></div></div>
    <div class="field"><label>Occupant Load Classification</label><div class="fieldRow"><select id="olfClassSelect">
      <option value="">— Select a classification —</option>
      ${OLF_CLASSIFICATIONS.map(c=>`<option value="${c.value}" ${c.value===(OLF_LEGACY[T1_STATE.olfClassification]||T1_STATE.olfClassification)?'selected':''}>${c.label} (${c.sf} sf/person)</option>`).join('')}
      <option value="custom">Custom — set Code Occupant Load Factor manually</option>
    </select></div>
    <div class="note" style="margin-top:2px">Sets the Code Occupant Load Factor field above. ${NBCS.name} Part F, Table 2 (net area). A security lobby where people stand and queue is closest to “concentrated”. Confirm with the fire consultant.</div></div>`;
  wrap.querySelector('#losSelect').addEventListener('change',e=>{ T1_STATE.losTarget=parseFloat(e.target.value); renderTab1(); });
  wrap.querySelector('#olfClassSelect').addEventListener('change',e=>{
    T1_STATE.olfClassification=e.target.value;
    const cls=OLF_CLASSIFICATIONS.find(c=>c.value===e.target.value);
    if(cls) T1_STATE.codeOLF=cls.sf;
    refreshTab1Panel();
  });
  return wrap;
}

function makeMetricEgressGroup(){
  const wrap=document.createElement('div');
  wrap.className='panelGroup';
  const h=document.createElement('h4'); h.textContent='Egress check — '+NBCS.name; wrap.appendChild(h);
  const enableField=document.createElement('div'); enableField.className='field';
  enableField.innerHTML=`<label class="bypassLabel"><input type="checkbox" id="metricEgressChk" ${T1_STATE.metricEgressEnabled?'checked':''}> Egress check to ${NBCS.name} (mm per person)</label>`;
  wrap.appendChild(enableField);

  if(T1_STATE.metricEgressEnabled){
    const note=document.createElement('div'); note.className='note'; note.style.margin='2px 0 8px';
    note.textContent='Occupant load (lobby area ÷ occupant load factor) × mm per person (Part F, Table 3), rounded up to half-units of 250 mm (cl. 4.4.2.3(b)), and not less than the minimum widths of cl. 4.4.2.4.1(b) and 4.4.2.4.3.2(e). Turnstiles, lifts and escalators do not count as exit width (cl. 4.2.14). Available widths are optional.';
    wrap.appendChild(note);
    wrap.appendChild(makeInlineNumberField({key:'stairWidthFactor',label:'Staircase Width Factor',unit:'mm/person',min:6,max:16,step:0.5,guide:10}));
    wrap.appendChild(makeInlineNumberField({key:'corridorWidthFactor',label:'Corridor / Door Width Factor',unit:'mm/person',min:4,max:10,step:0.5,guide:6.5}));
    wrap.appendChild(makeInlineNumberField({key:'availableStairWidth',label:'Available Staircase Width (optional)',unit:'mm',min:500,max:6000,step:100,guide:2000}));
    wrap.appendChild(makeInlineNumberField({key:'availableCorridorWidth',label:'Available Corridor/Door Width (optional)',unit:'mm',min:500,max:6000,step:100,guide:2000}));
    wrap.appendChild(makeInlineNumberField({key:'fireDoorWidth',label:'Fire Safety Door Width (optional, informational)',unit:'mm',min:500,max:3000,step:100,guide:1000}));
  } else {
    const note=document.createElement('div'); note.className='note'; note.style.marginTop='2px';
    note.textContent='Off. The international Egress Width Factor (in/person) check in Physical — space & egress still applies.';
    wrap.appendChild(note);
  }

  wrap.querySelector('#metricEgressChk').addEventListener('change',e=>{
    T1_STATE.metricEgressEnabled=e.target.checked;
    refreshTab1Panel();
  });
  return wrap;
}

function makeAttendanceScenarioGroupFor(state,refreshFn,renderFn,idPrefix){
  const wrap=document.createElement('div');
  wrap.className='panelGroup';
  wrap.innerHTML=`<h4>Attendance Scenario</h4>
    <div class="field"><label>Scenario</label><div class="fieldRow"><select id="${idPrefix}AttScenarioSel">
      ${Object.entries(ATTENDANCE_SCENARIOS).map(([k,v])=>`<option value="${k}" ${k===state.attendanceScenario?'selected':''}>${v.label}</option>`).join('')}
    </select></div></div>
    <div class="note" style="margin:2px 0 8px">${ATTENDANCE_SCENARIOS[state.attendanceScenario].desc}</div>`;

  if(state.attendanceScenario!=='day0'){
    const key = state.attendanceScenario==='day1' ? 'avgAttendancePct' : 'peakAttendancePct';
    const guideVal = (INDUSTRY_PRESETS[state.industryPreset]||{})[key] || (key==='avgAttendancePct'?75:85);
    const f=document.createElement('div'); f.className='field';
    f.innerHTML=`<label>${key==='avgAttendancePct'?'Average':'Peak'} Attendance Rate <span class="unit">%</span></label>`;
    const row=document.createElement('div'); row.className='fieldRow';
    const range=document.createElement('input'); range.type='range'; range.min=30; range.max=100; range.step=1; range.value=state[key]??guideVal;
    const num=document.createElement('input'); num.type='number'; num.min=30; num.max=100; num.step=1; num.value=state[key]??'';
    num.placeholder=guideVal;
    range.addEventListener('input',()=>{ state[key]=parseFloat(range.value); num.value=state[key]; renderFn(); });
    num.addEventListener('input',()=>{ if(num.value===''){state[key]=null;} else {let v=parseFloat(num.value); if(!isNaN(v)){ state[key]=v; range.value=clamp(v,30,100); }} renderFn(); });
    num.addEventListener('blur',()=>{ if(state[key]!=null){ state[key]=clamp(state[key],30,100); num.value=state[key]; range.value=state[key]; renderFn(); } });
    row.appendChild(range); row.appendChild(num);
    f.appendChild(row);
    const cap=document.createElement('div'); cap.className='note'; cap.style.marginTop='2px';
    cap.textContent = state[key]==null ? `Guideline (peer industry benchmark): ${guideVal}%` : '';
    f.appendChild(cap);
    wrap.appendChild(f);
  }
  const noteEditable=document.createElement('div'); noteEditable.className='note'; noteEditable.style.marginTop='2px';
  noteEditable.textContent='Day 1 and Day 2 rates are always yours to set — the guideline shown is a peer-industry starting point, not a fixed value.';
  wrap.appendChild(noteEditable);

  wrap.querySelector('#'+idPrefix+'AttScenarioSel').addEventListener('change',e=>{
    state.attendanceScenario=e.target.value;
    refreshFn();
  });
  return wrap;
}
function makeAttendanceScenarioGroup(){ return makeAttendanceScenarioGroupFor(T1_STATE, refreshTab1Panel, renderTab1, 't1'); }

function makeIndustrySelector(){
  const wrap=document.createElement('div');
  wrap.className='panelGroup';
  const isCustom=T1_STATE.industryPreset==='custom';
  wrap.innerHTML=`<h4>Scenario Presets</h4>
    <div class="field"><label>Industry Type</label><div class="fieldRow"><select id="industrySelect">
      ${T1_STATE.industryPreset?'':'<option value="" selected>— Select an industry —</option>'}
      ${Object.entries(INDUSTRY_PRESETS).map(([k,v])=>`<option value="${k}" ${k===T1_STATE.industryPreset?'selected':''}>${v.label}</option>`).join('')}
      <option value="custom" ${isCustom?'selected':''}>Custom — name your own</option>
    </select></div></div>
    ${isCustom?`<div class="field"><label>Industry name</label><div class="fieldRow"><input type="text" id="industryName" class="bankName" placeholder="e.g. Hospital, Pharma R&amp;D, Retail HQ" value="${escapeHtml(T1_STATE.customIndustryName||'')}"></div></div>`:''}
    <div class="note" style="margin-top:2px">${isCustom
      ? 'Custom keeps your current values. Set service rate, linger time, occupancy factors and code OLF below, and the attendance rates in Attendance Scenario.'
      : 'Picking a preset fills the fields it drives below (linger time, occupancy factors, code OLF). The turnstile flow comes from the gate type. Edit any of them and the label shows “(modified)”.'}</div>`;
  wrap.querySelector('#industrySelect').addEventListener('change',e=>{
    const key=e.target.value;
    T1_STATE.industryPreset=key;
    const p=INDUSTRY_PRESETS[key];
    if(p){
      T1_STATE.lingerTime=p.lingerTime;
      T1_STATE.carOcc=p.carOcc; T1_STATE.bikeOcc=p.bikeOcc; T1_STATE.codeOLF=p.codeOLF;
    }
    refreshTab1Panel(); updateTitleMeta();
  });
  const nameEl=wrap.querySelector('#industryName');
  if(nameEl) nameEl.addEventListener('input',()=>{ T1_STATE.customIndustryName=nameEl.value; updateTitleMeta(); });
  return wrap;
}

function applyShiftPresetAsSingle(state, key){
  const p=SHIFT_PRESETS[key];
  state.shiftPreset=key;
  if(!p){
    // No shift explicitly chosen — leave timing fields blank rather than silently assuming a preset.
    state.peakHourPct=null; state.phf=null; state.arrivalPeakTime=null; state.hoursToDeparturePeak=null;
    return;
  }
  if(key==='custom'){
    // Custom: keep whatever timing and peak values are already set; fill only blanks.
    if(state.peakHourPct==null) state.peakHourPct=p.peakHourPct;
    if(state.phf==null){ state.phf=p.phf; state.phfMode='direct'; }
    if(state.arrivalPeakTime==null) state.arrivalPeakTime=p.arrivalPeakTime;
    if(state.hoursToDeparturePeak==null) state.hoursToDeparturePeak=p.hoursToDeparturePeak;
    return;
  }
  state.peakHourPct=p.peakHourPct; state.phf=p.phf; state.phfMode='direct';
  state.arrivalPeakTime=p.arrivalPeakTime; state.hoursToDeparturePeak=p.hoursToDeparturePeak;
}

function makeShiftMixGroup(){
  const wrap=document.createElement('div');
  wrap.className='panelGroup';
  const mix=T1_STATE.shiftMix;
  const multi=mix.length>1;

  const h=document.createElement('h4'); h.textContent='Shift Mix'; wrap.appendChild(h);

  mix.forEach((m,i)=>{
    const row=document.createElement('div'); row.className='field';
    row.innerHTML=`<label>${multi?'Shift '+(i+1):'Shift Type'}${multi?` <span class="unit">${fmt(m.pct,0)}% of headcount</span>`:''}</label>`;
    const fr=document.createElement('div'); fr.className='fieldRow';
    const sel=document.createElement('select');
    sel.innerHTML=`<option value="" ${m.shiftKey?'':'selected'}>— Select a shift —</option>`+
      Object.entries(SHIFT_PRESETS).map(([k,v])=>`<option value="${k}" ${k===m.shiftKey?'selected':''}>${v.label}</option>`).join('');
    sel.addEventListener('change',()=>{
      const prev=shiftTimes(T1_STATE.shiftMix[i],T1_STATE,T1_STATE.shiftMix.length===1);
      T1_STATE.shiftMix[i].shiftKey=sel.value;
      if(sel.value==='custom'){ T1_STATE.shiftMix[i].arr=prev.arr; T1_STATE.shiftMix[i].dep=prev.dep%24; }
      else { delete T1_STATE.shiftMix[i].arr; delete T1_STATE.shiftMix[i].dep; }
      if(T1_STATE.shiftMix.length===1) applyShiftPresetAsSingle(T1_STATE, sel.value);
      refreshTab1Panel(); updateTitleMeta();
    });
    fr.appendChild(sel);
    if(multi){
      const pctInput=document.createElement('input'); pctInput.type='number'; pctInput.min=0; pctInput.max=100; pctInput.step=5; pctInput.value=m.pct; pctInput.style.width='58px';
      pctInput.addEventListener('input',()=>{
        let v=parseFloat(pctInput.value); if(isNaN(v)) v=0;
        T1_STATE.shiftMix[i].pct=clamp(v,0,100);
        renderTab1();
        if(sumNoteEl) sumNoteEl.innerHTML=sumNoteHTML();
      });
      pctInput.addEventListener('change',()=>{ refreshTab1Panel(); updateTitleMeta(); });
      fr.appendChild(pctInput);
      const rmBtn=document.createElement('button'); rmBtn.type='button'; rmBtn.textContent='×'; rmBtn.title='Remove this shift';
      rmBtn.className='rmBtn';
      rmBtn.addEventListener('click',()=>{
        T1_STATE.shiftMix.splice(i,1);
        if(T1_STATE.shiftMix.length===1){
          applyShiftPresetAsSingle(T1_STATE, T1_STATE.shiftMix[0].shiftKey);
          T1_STATE.shiftMix[0].pct=100;
        }
        refreshTab1Panel(); updateTitleMeta();
      });
      fr.appendChild(rmBtn);
    }
    row.appendChild(fr);
    if(m.shiftKey){
      // Arrival-peak and departure-peak clock times for this shift — editable for every shift.
      const t=shiftTimes(m,T1_STATE,!multi);
      const times=document.createElement('div'); times.className='fieldRow shiftTimes';
      times.innerHTML=`<label class="timeLbl">Arrive<input type="time" step="300" value="${hoursToClockInput(t.arr)}"></label>
        <label class="timeLbl">Leave<input type="time" step="300" value="${hoursToClockInput(t.dep)}"></label>`;
      const [arrIn,depIn]=times.querySelectorAll('input');
      const apply=()=>{
        const a=clockToHours(arrIn.value), d=clockToHours(depIn.value);
        if(a==null||d==null) return;
        let hrs=((d-a)%24+24)%24; if(hrs<0.25) hrs=0.25;
        if(!multi){ T1_STATE.arrivalPeakTime=a; T1_STATE.hoursToDeparturePeak=hrs; }
        else { T1_STATE.shiftMix[i].arr=a; T1_STATE.shiftMix[i].dep=(a+hrs)%24; }
        renderTab1(); updateTitleMeta();
      };
      arrIn.addEventListener('change',apply); depIn.addEventListener('change',apply);
      row.appendChild(times);
      const cap=document.createElement('div'); cap.className='note guideCap';
      const sp=SHIFT_PRESETS[m.shiftKey];
      const edited=m.shiftKey!=='custom' && (Math.abs(t.arr-sp.arrivalPeakTime)>1e-6 || Math.abs(t.hrs-sp.hoursToDeparturePeak)>1e-6);
      cap.textContent = edited ? 'Edited — preset is '+formatClock(sp.arrivalPeakTime)+'–'+formatClock(sp.arrivalPeakTime+sp.hoursToDeparturePeak) : 'Times of peak arrival and peak departure';
      row.appendChild(cap);
    }
    wrap.appendChild(row);
  });

  const sumNoteHTML=()=>{
    if(!multi) return '';
    const total=T1_STATE.shiftMix.reduce((s,m)=>s+m.pct,0);
    const warn=Math.abs(total-100)>0.5;
    return warn
      ? `<span style="color:var(--amber)">Shares sum to ${fmt(total,0)}% — should total 100% (auto-normalized meanwhile).</span>`
      : `Shares sum to 100%.`;
  };
  let sumNoteEl=null;
  if(multi){
    sumNoteEl=document.createElement('div'); sumNoteEl.className='note'; sumNoteEl.style.margin='2px 0 8px';
    sumNoteEl.innerHTML=sumNoteHTML();
    wrap.appendChild(sumNoteEl);
  }

  if(mix.length<4){
    const addBtn=document.createElement('button'); addBtn.type='button'; addBtn.className='addShiftBtn';
    
    addBtn.textContent='+ Add another shift';
    addBtn.addEventListener('click',()=>{
      T1_STATE.shiftMix.push({shiftKey:'', pct:null});
      refreshTab1Panel(); updateTitleMeta();
    });
    wrap.appendChild(addBtn);
  }

  const note=document.createElement('div'); note.className='note'; note.style.marginTop='8px';
  note.textContent = multi
    ? 'Shifts combine on the Daily Traffic Profile below. Each shift keeps its own times above; peak-hour % and PHF come from its preset (Custom uses 60% and 0.70). Stagger the times to test a staggered start.'
    : 'Add another shift to model a multi-shift campus or a staggered start — curves combine automatically, and overlap between shifts is flagged as a common peak.';
  wrap.appendChild(note);

  return wrap;
}

function makePHFGroup(){
  const wrap=document.createElement('div');
  wrap.className='panelGroup';
  const multiActive = T1_STATE.shiftMix && T1_STATE.shiftMix.length>1;
  wrap.innerHTML=`<h4>Peak Hour Factor (PHF)</h4>
    ${multiActive?'<div class="note" style="margin:0 0 8px"><span style="color:var(--amber)">Inactive — each shift in the mix uses its own preset PHF.</span></div>':''}
    <div class="field"><label>How do you want to set it?</label><div class="fieldRow"><select id="phfModeSelect">
      <option value="direct" ${T1_STATE.phfMode==='direct'?'selected':''}>Direct entry (typed or from preset)</option>
      <option value="derived" ${T1_STATE.phfMode==='derived'?'selected':''}>Calculate from arrival split</option>
    </select></div></div>`;

  if(T1_STATE.phfMode==='direct'){
    const f=document.createElement('div'); f.className='field';
    f.innerHTML=`<label>Peak Hour Factor <span class="unit"></span></label>`;
    const row=document.createElement('div'); row.className='fieldRow';
    const range=document.createElement('input'); range.type='range'; range.min=0.5; range.max=1; range.step=0.01; range.value=T1_STATE.phf??0.70;
    const num=document.createElement('input'); num.type='number'; num.min=0.5; num.max=1; num.step=0.01;
    num.value=T1_STATE.phf==null?'':T1_STATE.phf.toFixed(2);
    num.placeholder='0.70';
    range.addEventListener('input',()=>{ T1_STATE.phf=parseFloat(range.value); num.value=T1_STATE.phf.toFixed(2); renderTab1(); });
    num.addEventListener('input',()=>{
      if(num.value===''){ T1_STATE.phf=null; }
      else { let v=parseFloat(num.value); if(!isNaN(v)){ T1_STATE.phf=v; range.value=clamp(v,0.5,1); } }
      renderTab1();
    });
    num.addEventListener('blur',()=>{
      if(T1_STATE.phf!=null){ T1_STATE.phf=clamp(T1_STATE.phf,0.5,1); num.value=T1_STATE.phf.toFixed(2); range.value=T1_STATE.phf; renderTab1(); }
    });
    row.appendChild(range); row.appendChild(num); f.appendChild(row);
    const cap=document.createElement('div'); cap.className='note'; cap.style.marginTop='2px';
    cap.textContent= T1_STATE.phf==null ? 'Guideline: 0.70. Typed directly, or set by the Shift preset above.' : 'Typical range: 0.55 (bursty) to 0.90 (even).';
    f.appendChild(cap);
    wrap.appendChild(f);
  } else {
    const note=document.createElement('div'); note.className='note'; note.style.margin='4px 0 10px';
    note.textContent='Split the busiest hour into four 15-minute quarters — how much of that hour\u2019s arrivals fall in each. PHF is calculated from this, not guessed.';
    wrap.appendChild(note);

    const readout=document.createElement('div'); readout.id='phfReadout'; readout.className='callout';

    const updateReadout=()=>{
      const sum=T1_STATE.q1+T1_STATE.q2+T1_STATE.q3+T1_STATE.q4;
      const eff=getEffectivePHF(T1_STATE);
      const maxQ=Math.max(T1_STATE.q1,T1_STATE.q2,T1_STATE.q3,T1_STATE.q4);
      const warn=Math.abs(sum-100)>0.5;
      readout.className='callout'+(warn?' amber':' green');
      readout.innerHTML=`<b>Calculated PHF = ${fmt(eff,2)}</b><br><span class="note">Quarters sum to ${fmt(sum,0)}%${warn?' — should total 100% (auto-normalized meanwhile)':''}. Busiest quarter: ${fmt(maxQ,0)}%.<br>PHF = 1 ÷ (4 × busiest-quarter fraction)</span>`;
    };

    const guideQ={q1:20,q2:35,q3:30,q4:15};
    ['q1','q2','q3','q4'].forEach((k,i)=>{
      const f=document.createElement('div'); f.className='field';
      f.innerHTML=`<label>Quarter ${i+1} (min ${i*15}–${(i+1)*15}) <span class="unit">% of hour</span></label>`;
      const row=document.createElement('div'); row.className='fieldRow';
      const range=document.createElement('input'); range.type='range'; range.min=0; range.max=100; range.step=1; range.value=T1_STATE[k]??guideQ[k];
      const num=document.createElement('input'); num.type='number'; num.min=0; num.max=100; num.step=1; num.value=T1_STATE[k]??''; num.placeholder=guideQ[k];
      const sync=()=>{ updateReadout(); renderTab1(); };
      range.addEventListener('input',()=>{ T1_STATE[k]=parseFloat(range.value); num.value=T1_STATE[k]; sync(); });
      num.addEventListener('input',()=>{
        if(num.value===''){ T1_STATE[k]=null; }
        else { let v=parseFloat(num.value); if(!isNaN(v)){ T1_STATE[k]=v; range.value=clamp(v,0,100); } }
        sync();
      });
      num.addEventListener('blur',()=>{
        if(T1_STATE[k]!=null){ T1_STATE[k]=clamp(T1_STATE[k],0,100); num.value=T1_STATE[k]; range.value=T1_STATE[k]; sync(); }
      });
      row.appendChild(range); row.appendChild(num); f.appendChild(row);
      wrap.appendChild(f);
    });
    wrap.appendChild(readout);
    updateReadout();
  }

  wrap.querySelector('#phfModeSelect').addEventListener('change',e=>{
    T1_STATE.phfMode=e.target.value;
    refreshTab1Panel();
  });
  return wrap;
}

function makeInlineNumberField(f){
  const field=document.createElement('div'); field.className='field';
  field.innerHTML=`<label>${f.label} <span class="unit">${f.unit}</span></label>`;
  const row=document.createElement('div'); row.className='fieldRow';
  const guide=f.guide!=null?f.guide:f.min;
  const range=document.createElement('input'); range.type='range'; range.min=f.min; range.max=f.max; range.step=f.step; range.value=T1_STATE[f.key]??guide;
  const num=document.createElement('input'); num.type='number'; num.min=f.min; num.max=f.max; num.step=f.step;
  num.value=T1_STATE[f.key]==null?'':T1_STATE[f.key];
  num.placeholder=guide;
  const cap=document.createElement('div'); cap.className='note guideCap'; cap.style.marginTop='2px';
  cap.textContent=T1_STATE[f.key]==null?'Guideline: '+guide+' '+f.unit:'';
  range.addEventListener('input',()=>{ T1_STATE[f.key]=parseFloat(range.value); num.value=T1_STATE[f.key]; cap.textContent=''; renderTab1(); });
  num.addEventListener('input',()=>{
    if(num.value===''){ T1_STATE[f.key]=null; cap.textContent='Guideline: '+guide+' '+f.unit; }
    else { let v=parseFloat(num.value); if(!isNaN(v)){ T1_STATE[f.key]=v; range.value=clamp(v,f.min,f.max); cap.textContent=''; } }
    renderTab1();
  });
  num.addEventListener('blur',()=>{
    if(T1_STATE[f.key]!=null){ T1_STATE[f.key]=clamp(T1_STATE[f.key],f.min,f.max); num.value=T1_STATE[f.key]; range.value=T1_STATE[f.key]; renderTab1(); }
  });
  row.appendChild(range); row.appendChild(num);
  field.appendChild(row);
  field.appendChild(cap);
  return field;
}

function makeBankNumberField(bank,key,label,unit,min,max,step,dec,guide){
  const field=document.createElement('div'); field.className='field';
  field.innerHTML=`<label>${label} <span class="unit">${unit}</span></label>`;
  const row=document.createElement('div'); row.className='fieldRow';
  const range=document.createElement('input'); range.type='range'; range.min=min; range.max=max; range.step=step; range.value=bank[key]??guide;
  const num=document.createElement('input'); num.type='number'; num.min=min; num.max=max; num.step=step;
  num.value=bank[key]==null?'':(dec?Number(bank[key]).toFixed(dec):bank[key]);
  num.placeholder=dec?Number(guide).toFixed(dec):guide;
  const cap=document.createElement('div'); cap.className='note guideCap'; cap.style.marginTop='2px';
  cap.textContent=bank[key]==null?'Guideline: '+(dec?Number(guide).toFixed(dec):guide)+' '+unit:'';
  range.addEventListener('input',()=>{ bank[key]=parseFloat(range.value); num.value=dec?bank[key].toFixed(dec):bank[key]; cap.textContent=''; renderTab1(); });
  num.addEventListener('input',()=>{
    if(num.value===''){ bank[key]=null; cap.textContent='Guideline: '+(dec?Number(guide).toFixed(dec):guide)+' '+unit; }
    else { let v=parseFloat(num.value); if(!isNaN(v)){ bank[key]=v; range.value=clamp(v,min,max); cap.textContent=''; } }
    renderTab1();
  });
  num.addEventListener('blur',()=>{
    if(bank[key]!=null){ bank[key]=clamp(bank[key],min,max); num.value=dec?bank[key].toFixed(dec):bank[key]; range.value=bank[key]; renderTab1(); }
  });
  row.appendChild(range); row.appendChild(num);
  field.appendChild(row);
  field.appendChild(cap);
  return field;
}

function makeLiftBanksGroup(){
  const wrap=document.createElement('div');
  wrap.className='panelGroup';
  const h=document.createElement('h4'); h.textContent='Lift Banks'; wrap.appendChild(h);
  const banks=T1_STATE.liftBanks;

  banks.forEach((bank,i)=>{
    const box=document.createElement('div');
    box.style.cssText='border:1px solid var(--line-soft);padding:10px;margin-bottom:10px;background:var(--paper-3)';

    const nameRow=document.createElement('div'); nameRow.className='field';
    nameRow.innerHTML=`<label>Bank Name</label>`;
    const nameFr=document.createElement('div'); nameFr.className='fieldRow';
    const nameInput=document.createElement('input'); nameInput.type='text'; nameInput.value=bank.name;
    nameInput.className='bankName';
    nameInput.addEventListener('input',()=>{ bank.name=nameInput.value||('Bank '+(i+1)); renderTab1(); });
    nameFr.appendChild(nameInput);
    if(banks.length>1){
      const rmBtn=document.createElement('button'); rmBtn.type='button'; rmBtn.textContent='×'; rmBtn.title='Remove this bank';
      rmBtn.className='rmBtn';
      rmBtn.addEventListener('click',()=>{ T1_STATE.liftBanks.splice(i,1); refreshTab1Panel(); });
      nameFr.appendChild(rmBtn);
    }
    nameRow.appendChild(nameFr);
    box.appendChild(nameRow);

    box.appendChild(makeBankNumberField(bank,'passengerLifts','Passenger Elevators','lifts',0,30,1,undefined,8));
    box.appendChild(makeBankNumberField(bank,'fireLifts','Fire Lifts (dual-mode)','lifts',0,10,1,undefined,0));
    box.appendChild(makeBankNumberField(bank,'carCapacity','Car Capacity','people',6,26,1,undefined,13));

    const rttModeField=document.createElement('div'); rttModeField.className='field';
    rttModeField.innerHTML=`<label>Round Trip Time</label><div class="fieldRow"><select class="rttModeSel">
      <option value="direct" ${bank.rttMode==='direct'?'selected':''}>Direct entry</option>
      <option value="derived" ${bank.rttMode==='derived'?'selected':''}>Calculate from floors &amp; speed</option>
    </select></div>`;
    box.appendChild(rttModeField);
    rttModeField.querySelector('.rttModeSel').addEventListener('change',e=>{ bank.rttMode=e.target.value; refreshTab1Panel(); });

    if(bank.rttMode==='direct'){
      box.appendChild(makeBankNumberField(bank,'rtt','RTT','sec',30,240,5,undefined,120));
    } else {
      box.appendChild(makeBankNumberField(bank,'floors','Floors Served','floors',2,80,1,undefined,12));
      box.appendChild(makeBankNumberField(bank,'floorHeight','Floor Height','m',2.4,5,0.1,1,3.6));
      box.appendChild(makeBankNumberField(bank,'carSpeed','Car Speed','m/s',0.4,10,0.1,1,2.0));
      box.appendChild(makeBankLiftOptions(bank));
      box.appendChild(makeBankNumberField(bank,'doorTime','Time per Stop (override)','sec',4,20,0.5,1,Math.round(liftStopTime(Object.assign({},bank,{doorTime:null}))*10)/10));
      const rttVal=deriveRTT(bank), warn=liftSpeedWarning(bank);
      const readout=document.createElement('div'); readout.className='callout';
      readout.innerHTML=`<b>Calculated RTT \u2248 ${fmt(rttVal,0)} sec</b> ${codeTag('Part D, 5A cl. 4.2.5','draft')}<br><span class="note">RTT = 2\u00b7H\u00b7tv + (S+1)\u00b7(T\u2212tv) + 2\u00b7P\u00b7tp. T = doors + one-floor run (${fmt(liftStopTime(bank),1)} s), tp = 1.2 s. ${escapeHtml(liftSummary(bank))}.</span>${warn?`<br><span class="badTxt">${escapeHtml(warn)}</span>`:''}`;
      box.appendChild(readout);
    }

    const popModeField=document.createElement('div'); popModeField.className='field';
    popModeField.innerHTML=`<label>Population Served</label><div class="fieldRow"><select class="popModeSel">
      <option value="pct" ${bank.popMode==='pct'?'selected':''}>% of total headcount</option>
      <option value="carbike" ${bank.popMode==='carbike'?'selected':''}>Car + two-wheeler arrivals only</option>
      <option value="custom" ${bank.popMode==='custom'?'selected':''}>Custom fixed number</option>
    </select></div>`;
    box.appendChild(popModeField);
    popModeField.querySelector('.popModeSel').addEventListener('change',e=>{ bank.popMode=e.target.value; refreshTab1Panel(); });

    if(bank.popMode==='pct'){
      box.appendChild(makeBankNumberField(bank,'popPct','% of Total Headcount','%',1,100,1,undefined,100));
    } else if(bank.popMode==='custom'){
      box.appendChild(makeBankNumberField(bank,'customPop','Custom Population','people',10,30000,10,undefined,1000));
    } else {
      const bypassField=document.createElement('div'); bypassField.className='field';
      bypassField.innerHTML=`<label class="bypassLabel"><input type="checkbox" class="bypassChk" ${bank.bypassReception?'checked':''}> This traffic badges in here, bypassing the reception queue</label>`;
      box.appendChild(bypassField);
      bypassField.querySelector('.bypassChk').addEventListener('change',e=>{ bank.bypassReception=e.target.checked; renderTab1(); });
    }

    box.appendChild(makeBankNumberField(bank,'targetHC5','Target 5-min Handling Capacity','%',8,25,1,undefined,13));

    wrap.appendChild(box);
  });

  const btnRow=document.createElement('div'); btnRow.style.cssText='display:flex;gap:8px;margin-top:4px;';
  if(banks.length<5){
    const addBtn=document.createElement('button'); addBtn.type='button'; addBtn.className='addShiftBtn';
    
    addBtn.textContent='+ Add lift bank';
    addBtn.addEventListener('click',()=>{
      T1_STATE.liftBanks.push({name:'Bank '+(banks.length+1),passengerLifts:null,fireLifts:null,carCapacity:null,rttMode:'direct',rtt:null,floors:null,floorHeight:null,carSpeed:null,doorTime:null,popMode:'pct',popPct:null,customPop:null,bypassReception:false,targetHC5:null});
      refreshTab1Panel();
    });
    btnRow.appendChild(addBtn);

    const quickBtn=document.createElement('button'); quickBtn.type='button'; quickBtn.className='addShiftBtn';
    
    quickBtn.textContent='+ Basement shuttle';
    quickBtn.addEventListener('click',()=>{
      T1_STATE.liftBanks.push({name:'Basement Shuttle',passengerLifts:null,fireLifts:null,carCapacity:null,rttMode:'direct',rtt:null,floors:null,floorHeight:null,carSpeed:null,doorTime:null,popMode:'carbike',popPct:null,customPop:null,bypassReception:false,targetHC5:null});
      refreshTab1Panel();
    });
    btnRow.appendChild(quickBtn);
  }
  wrap.appendChild(btnRow);

  const note=document.createElement('div'); note.className='note'; note.style.marginTop='8px';
  note.textContent='Add a bank for each independent lift group — main passenger bank, basement-to-reception jump lift, or any other separate group. Fire lifts count toward capacity here since they run as ordinary passenger cars in normal operation.';
  wrap.appendChild(note);

  return wrap;
}

function makeTopBlocks(){
  const frag=document.createDocumentFragment();
  frag.appendChild(makeIndustrySelector());
  frag.appendChild(makeGateTypeGroup());
  frag.appendChild(makeAttendanceScenarioGroup());
  frag.appendChild(makeShiftMixGroup());
  frag.appendChild(makePHFGroup());
  frag.appendChild(makeLiftBanksGroup());
  frag.appendChild(makeJumpClusterGroup());
  frag.appendChild(makeMetricEgressGroup());
  return frag;
}

function makeBankLiftOptions(bank){
  const d=document.createElement('div'); d.className='liftOpts';
  const sel=(k,opts,cur)=>`<select data-lo="${k}">${opts.map(([v,l])=>`<option value="${v}" ${String(cur??'')===String(v)?'selected':''}>${l}</option>`).join('')}</select>`;
  d.innerHTML=`<div class="field"><label>Lift type</label><div class="fieldRow">${sel('liftType',[['','— Select —'],...Object.entries(LIFT_TYPES).map(([k,t])=>[k,t.label+' ('+t.vmin+'–'+t.vmax+' m/s)'])],bank.liftType)}</div></div>
    <div class="field"><label>Doors</label><div class="fieldRow">${sel('doorType',[['centre','Centre-opening'],['side','Side-opening']],bank.doorType||'centre')}${sel('doorWidth',DOOR_WIDTHS.map(w=>[w,w+' mm']),bank.doorWidth||1100)}</div></div>
    <div class="field"><label>Control</label><div class="fieldRow">${sel('control',[['conventional','Conventional (up / down buttons)'],['dcs','Destination control (approx.)']],bank.control||'conventional')}</div></div>
    <div class="field"><label class="chk"><input type="checkbox" data-lo="doubleDeck" ${bank.doubleDeck?'checked':''}> Double-deck cars (approx.)</label></div>
    ${bank.doubleDeck?`<div class="field"><label>Mezzanine rise (m) · escalator flow (people/min)</label><div class="fieldRow"><input type="number" min="2" max="10" step="0.1" data-lo="mezzRise" value="${bank.mezzRise??4.5}"><input type="number" min="20" max="150" step="5" data-lo="escRate" value="${bank.escRate??ESC_RATE_DEFAULT}"></div><div class="note">Car capacity is per deck. Half the people ride the escalator to the upper-deck lobby.</div></div>`:''}`;
  d.querySelectorAll('[data-lo]').forEach(el=>{
    el.addEventListener('change',()=>{ const k=el.dataset.lo;
      if(el.type==='checkbox') bank[k]=el.checked;
      else if(['doorWidth','mezzRise','escRate'].includes(k)) bank[k]=el.value===''?null:parseFloat(el.value);
      else bank[k]=el.value||(k==='liftType'?'':null);
      refreshTab1Panel(); });
  });
  return d;
}

function makeGateTypeGroup(){
  const s=T1_STATE, g=GATE_TYPES[s.gateType];
  const wrap=document.createElement('div'); wrap.className='group';
  wrap.innerHTML=`<div class="groupTitle">Turnstile / speed gate type</div>
    <select id="gateTypeSelect" class="industrySelect"><option value="">— Select —</option>${Object.entries(GATE_TYPES).map(([k,v])=>`<option value="${k}" ${k===s.gateType?'selected':''}>${v.label}</option>`).join('')}</select>
    <div class="note">${g?`Makers state ${g.maker} people/min per lane. Suggested for planning: <b>${g.plan}</b> (${escapeHtml(g.src)}). ${GATE_NOTE}`:'Sets the suggested flow per lane, from makers’ published data.'}</div>`;
  wrap.querySelector('#gateTypeSelect').addEventListener('change',e=>{ s.gateType=e.target.value; const ng=GATE_TYPES[s.gateType]; if(ng) s.serviceRate=ng.plan; refreshTab1Panel(); });
  return wrap;
}

// Jump lifts (parking → GF) and turnstile clusters (one per lift bank).
function makeJumpClusterGroup(){
  const s=T1_STATE, r=computeTab1(s);
  const banks=(s.liftBanks&&s.liftBanks.length)?s.liftBanks:[];
  const eff=withGuides(s,T1_GROUPS);
  const wrap=document.createElement('div'); wrap.className='panelGroup';
  const autoShare=Math.round(r.bypassFraction*100);
  const num=(key,label,unit,val,min,max,step,ph)=>`<div class="field"><label>${label}<span class="unit">${unit}</span></label><div class="fieldRow"><input type="number" data-jc="${key}" min="${min}" max="${max}" step="${step}" value="${val??''}" ${ph?`placeholder="${ph}"`:''} style="width:100%"></div></div>`;
  const wSel = banks.length>1 ? `<div class="field"><label>Jump-lift arrivals then use</label><div class="fieldRow"><select data-jc="jumpTarget">
      <option value="same" ${!Array.isArray(s.jumpBankWeights)?'selected':''}>The same lift split as everyone</option>
      ${banks.map((b,i)=>`<option value="${i}" ${Array.isArray(s.jumpBankWeights)&&s.jumpBankWeights[i]===1&&s.jumpBankWeights.filter(x=>x>0).length===1?'selected':''}>Mostly ${escapeHtml(b.name||'Bank '+(i+1))} (nearest)</option>`).join('')}
    </select></div></div>` : '';
  const clusterRows = (s.gateClustersOn && banks.length>1) ? banks.map((b,i)=>`<div class="field"><label>Lanes for ${escapeHtml(b.name||'Bank '+(i+1))}<span class="unit">lanes</span></label><div class="fieldRow"><input type="number" data-jcl="${i}" min="1" max="30" step="1" value="${(s.gateClusterLanes||[])[i]??''}" style="width:100%"></div></div>`).join('')
      + `<div class="note">Total ${fmt((s.gateClusterLanes||[]).reduce((a,v)=>a+(+v||0),0))} lanes (Reception Lanes field: ${fmt(eff.lanes)}).</div>` : '';
  wrap.innerHTML=`<h4>Jump lifts &amp; turnstile clusters</h4>
    <label class="bypassLabel"><input type="checkbox" data-jc="jumpEnabled" ${s.jumpEnabled?'checked':''}> People from parking reach the ground floor by jump lifts</label>
    ${s.jumpEnabled?`
      ${num('jumpCars','Jump lifts','cars',s.jumpCars,1,20,1)}
      ${num('jumpCarCapacity','Car capacity','persons',s.jumpCarCapacity,4,40,1)}
      ${num('jumpRtt','Round trip time','sec',s.jumpRtt,30,400,5)}
      ${num('jumpSharePct','People arriving by parking','%',s.jumpSharePct,0,100,1,'auto '+autoShare+'% (from parking spaces)')}
      ${num('jumpWalkSec','Walk, jump-lift lobby → turnstiles','sec',s.jumpWalkSec,0,300,5)}
      ${wSel}`:'<div class="note">Turn on when basement or podium parking connects to the ground floor only through shuttle (jump) lifts. The queue then forms at the parking levels, off the ground-floor plan.</div>'}
    ${banks.length>1?`<label class="bypassLabel" style="margin-top:10px"><input type="checkbox" data-jc="gateClustersOn" ${s.gateClustersOn?'checked':''}> Each lift bank has its own turnstile cluster</label>${clusterRows}`:''}`;
  const rerender=(panel)=>{ if(panel) refreshTab1Panel(); else renderTab1(); };
  wrap.querySelectorAll('[data-jc]').forEach(el=>el.addEventListener('change',()=>{
    const k=el.dataset.jc;
    if(k==='jumpEnabled'){ s.jumpEnabled=el.checked; rerender(true); return; }
    if(k==='gateClustersOn'){
      s.gateClustersOn=el.checked;
      if(el.checked && (!Array.isArray(s.gateClusterLanes)||s.gateClusterLanes.length!==banks.length)){
        const sh=simBankShares(s,r), tot=sh.reduce((a,b)=>a+b,0)||1, L=Math.round(eff.lanes);
        s.gateClusterLanes=sh.map(x=>Math.max(1,Math.round(L*x/tot)));
      }
      rerender(true); return;
    }
    if(k==='jumpTarget'){ s.jumpBankWeights= el.value==='same'?null:banks.map((_,i)=>i===+el.value?1:0); rerender(false); return; }
    const v=el.value===''?null:+el.value; s[k]=v; rerender(false);
  }));
  wrap.querySelectorAll('[data-jcl]').forEach(el=>el.addEventListener('change',()=>{ s.gateClusterLanes[+el.dataset.jcl]=Math.max(1,Math.round(+el.value||1)); rerender(true); }));
  return wrap;
}

function makeThumbShiftSelector(){
  const wrap=document.createElement('div');
  wrap.className='panelGroup';
  wrap.innerHTML=`<h4>Scenario Preset</h4>
    <div class="field"><label>Shift Type</label><div class="fieldRow"><select id="thumbShiftSelect">
      ${T2_STATE.shiftPreset?'':'<option value="" selected>— Select a shift —</option>'}
      ${Object.entries(SHIFT_PRESETS).map(([k,v])=>`<option value="${k}" ${k===T2_STATE.shiftPreset?'selected':''}>${v.label}</option>`).join('')}
    </select></div></div>
    <div class="note" style="margin-top:2px">Sets the thumb-rule % Peak Hour, % Busiest 15-min and peak times for this shift. Custom keeps your own values.</div>`;
  wrap.querySelector('#thumbShiftSelect').addEventListener('change',e=>{
    const p=THUMB_SHIFT_PRESETS[e.target.value];
    T2_STATE.shiftPreset=e.target.value;
    if(p){ T2_STATE.peakHourPct=p.peakHourPct; T2_STATE.sub15Pct=p.sub15Pct; }
    const sp=SHIFT_PRESETS[e.target.value];
    if(sp && e.target.value!=='custom'){ T2_STATE.arrivalPeakTimeThumb=sp.arrivalPeakTime; T2_STATE.hoursToDeparturePeakThumb=sp.hoursToDeparturePeak; }
    refreshTab2Panel();
  });
  return wrap;
}

function updateTitleMeta(){
  const iEl=document.getElementById('metaIndustry'), sEl=document.getElementById('metaShift');
  if(iEl) iEl.textContent = industryLabel(T1_STATE);
  if(sEl){
    const mix=T1_STATE.shiftMix||[];
    sEl.textContent = mix.length<=1 ? shiftMixLabel(T1_STATE) : `${shiftLabel(mix[0],T1_STATE,false)} + ${mix.length-1} more`;
    sEl.title = shiftMixLabel(T1_STATE);
  }
}

function refreshTab1Panel(){
  const panel=document.getElementById('t1panel');
  buildPanel(panel,T1_GROUPS,T1_STATE,()=>renderTab1(),makeLOSSelectExtra,makeTopBlocks);
  renderTab1();
}
function makeAttendanceScenarioGroupT2(){ return makeAttendanceScenarioGroupFor(T2_STATE, refreshTab2Panel, renderTab2, 't2'); }
function makeTab2TopBlocks(){
  const frag=document.createDocumentFragment();
  frag.appendChild(makeAttendanceScenarioGroupT2());
  frag.appendChild(makeThumbShiftSelector());
  return frag;
}

function refreshTab2Panel(){
  const panel=document.getElementById('t2panel');
  buildPanel(panel,T2_GROUPS,T2_STATE,()=>renderTab2(),null,makeTab2TopBlocks);
  renderTab2();
}

function initTab1(){
  refreshTab1Panel();
  updateTitleMeta();
}
function initTab2(){
  refreshTab2Panel();
}

document.querySelectorAll('.tabbtn').forEach(btn=>{
  btn.addEventListener('click',()=>{
    document.querySelectorAll('.tabbtn').forEach(b=>b.classList.remove('active'));
    document.querySelectorAll('.view').forEach(v=>v.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById('view-'+btn.dataset.tab).classList.add('active');
    if(btn.dataset.tab==='plan') planOnShow();
  });
});

buildDocIllustrations();
buildGuide();
initTab1();
initTab2();
if(!/[?&]nostart\b/.test(location.search)) wizOpen();
try{ if(localStorage.getItem('btfaDemoBannerHidden')==='1'){ const b=document.getElementById('demoBanner'); if(b) b.remove(); } }catch(e){}
