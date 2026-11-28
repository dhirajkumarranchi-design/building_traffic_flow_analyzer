/* ============================================================
   RENDER TAB 2
============================================================ */
function renderTab2(){
  const s=T2_STATE;
  if(!t2Ready(s)){ document.getElementById('t2results').innerHTML=notReadyHTML('tab2'); return; }
  const r=computeTab2(s);
  const root=document.getElementById('t2results');

  const items=[
    {name:'Lobby Area', required:r.requiredArea, actual:s.lobbyArea, unit:'sf', margin:r.areaMargin},
    {name:'Reception Lanes', required:r.requiredLanes, actual:s.actualLanes, unit:'lanes', margin:r.laneMargin},
    {name:'Lifts', required:r.requiredLifts, actual:r.actualMainLifts, unit:'lifts', margin:r.liftMargin},
  ];
  const worst=[...items].sort((a,b)=>a.margin-b.margin)[0];
  const band=marginBand(worst.margin);

  let html='';
  html+=`<div class="exportBar">
    <input type="text" id="t2ProjectName" placeholder="Project / Site name (e.g. Business Park, Tower B)" value="${escapeHtml(s.projectName||'')}">
    <input type="text" id="t2PreparedFor" placeholder="Prepared for (client/stakeholder)" value="${escapeHtml(s.preparedFor||'')}">
    <input type="text" id="t2PreparedBy" placeholder="Prepared by (your name/firm)" value="${escapeHtml(s.preparedBy||'')}">
  </div>
  <div class="exportBar">
    <button type="button" class="exportBtn" onclick="exportPDF('tab2')">Full report · PDF</button>
    <button type="button" class="exportBtn secondary" onclick="exportWord('tab2')">Full report · Word</button>
    <button type="button" class="exportBtn secondary" onclick="exportSummary('tab2')">One-page summary</button>
  </div>`;
  html+=`<div class="banner ${band}">
    <div><div class="tag">Thumb-Rule Governing Item</div><h3>${worst.name}</h3><div class="note">Required ${fmt(worst.required)} ${worst.unit} vs actual ${fmt(worst.actual)} ${worst.unit}</div></div>
    <div class="marginval"><span class="tag">Margin</span><b>${worst.margin>=0?'+':''}${fmt(worst.margin,1)}%</b><span class="badge ${band}">${marginLabel(worst.margin)}</span></div>
  </div>`;

  const t2Scenarios={
    day0: computeTab2({...s, attendanceScenario:'day0'}),
    day1: computeTab2({...s, attendanceScenario:'day1'}),
    day2: computeTab2({...s, attendanceScenario:'day2'}),
  };
  html+=`<div class="card"><h4>Scenario Comparison — Day 0 / Day 1 / Day 2</h4>
    <table class="calcTable">
      <tr><th>Scenario</th><th class="num">Attendance</th><th class="num">Population</th><th class="num">Governing Item</th><th class="num">Margin</th></tr>
      ${Object.entries(t2Scenarios).map(([key,sr])=>{
        const srItems=[
          {name:'Lobby Area', margin:sr.areaMargin},
          {name:'Reception Lanes', margin:sr.laneMargin},
          {name:'Lifts', margin:sr.liftMargin},
        ];
        const w2=[...srItems].sort((a,b)=>a.margin-b.margin)[0];
        const active=key===s.attendanceScenario;
        return `<tr class="${active?'hl':''}"><td>${active?'▶ ':''}${escapeHtml(ATTENDANCE_SCENARIOS[key].label)}</td><td class="num">${fmt(sr.attendanceRate,0)}%</td><td class="num">${fmt(sr.designPopulation*sr.attendanceRate/100,0)}</td><td class="num">${escapeHtml(w2.name)}</td><td class="num"><span class="badge ${marginBand(w2.margin)}">${w2.margin>=0?'+':''}${fmt(w2.margin,1)}%</span></td></tr>`;
      }).join('')}
    </table>
    <p class="note" style="margin-top:8px">▶ marks the scenario shown in detail below. Day 0 = 100% design capacity (fixed); Day 1/Day 2 rates are editable in the Attendance Scenario panel.</p>
  </div>`;

  html+=`<div class="kpiGrid">
    <div class="kpi"><div class="l">Peak Hour Volume</div><div class="v">${fmt(r.PHV)} <span>people</span></div></div>
    <div class="kpi"><div class="l">Peak 15-min Volume</div><div class="v">${fmt(r.V15)} <span>people</span></div></div>
    <div class="kpi"><div class="l">Peak Arrival Rate</div><div class="v">${fmt(r.lambda,1)} <span>ppl/min</span></div></div>
  </div>`;

  html+=renderInsights(generateInsightsTab2(items,s,r));

  const ov2=analyzeOverlap(r.dayProfile.bins);
  const overlapHtml2 = ov2.significant
    ? `<div class="callout amber"><b>Common peak: ${formatClock(ov2.windowStart)}–${formatClock(ov2.windowEnd)}.</b> Arrival and departure overlap — see Tab 01 for the full bidirectional-crush analysis.</div>`
    : `<div class="callout green">No significant overlap between arrival (${formatClock(r.dayProfile.start)}) and departure (${formatClock(r.dayProfile.end)}) peaks.</div>`;
  html+=`<div class="card"><h4>Daily Traffic Profile — arrival vs. departure (thumb-rule)</h4>
    <div class="chartLegend">
      <span><i style="background:#3b5bdb"></i>Arrival</span>
      <span><i style="background:#e8913a"></i>Departure</span>
      <span><i style="background:#8b6fd6"></i>Overlap</span>
    </div>
    <div class="chartWrap"><svg id="arrivalSvgT2"></svg></div>
    ${overlapHtml2}
    <p class="note" style="margin-top:8px">Illustrative curve derived from % Peak Hour and % Busiest 15-min — a simplified single-shift version of Tab 01's model, not a substitute for it.</p>
  </div>`;

  html+=`<div class="card"><h4>Quick Rule-of-Thumb Checks</h4>`;
  items.forEach(it=>{
    const pct=clamp((it.actual/Math.max(it.required,0.001))*100,0,160);
    const markerPct=clamp((it.required/Math.max(it.required,it.actual)*100),0,100)* (it.actual>=it.required?  (it.required/Math.max(it.actual,0.001))*100 : 100);
    const reqPos=clamp((it.required/Math.max(it.actual,it.required))*100,0,100);
    html+=`<div class="thumbBar">
      <div class="labels"><span>${it.name}</span><b>${it.margin>=0?'+':''}${fmt(it.margin,1)}% margin</b></div>
      <div class="barTrack"><div class="barFill actual" style="width:${clamp((it.actual/Math.max(it.actual,it.required))*100,0,100)}%;background:${band==='red'&&it===worst?'#d64545':'#3b5bdb'}"></div>
        <div class="barMarker" style="left:${clamp((it.required/Math.max(it.actual,it.required))*100,0,100)}%"></div></div>
      <div class="foot"><span>0</span><span>required: ${fmt(it.required)} ${it.unit}  |  actual: ${fmt(it.actual)} ${it.unit}</span></div>
    </div>`;
  });
  html+=`</div>`;

  html+=`<div class="card">
    <h4>Thumb-Rule Formulas Used</h4>
    <table class="calcTable">
      <tr><td>Peak Hour Volume</td><td class="num">${fmt(s.population)} × ${fmt(s.peakHourPct)}% = ${fmt(r.PHV)}</td></tr>
      <tr><td>Peak 15-min Volume</td><td class="num">${fmt(r.PHV)} × ${fmt(s.sub15Pct)}% = ${fmt(r.V15)}</td></tr>
      <tr><td>Required Area</td><td class="num">${fmt(r.V15)} × ${fmt(s.densityTarget)} sf/person = ${fmt(r.requiredArea)} sf</td></tr>
      <tr><td>Required Lanes</td><td class="num">${fmt(r.lambda,1)} ÷ ${fmt(s.laneRate)} ppl/min = ${fmt(r.requiredLanes)}</td></tr>
      <tr><td>RTT (from floor count)</td><td class="num">${fmt(s.buildingFloors)} floors → ≈${fmt(r.rttThumb)} sec</td></tr>
      <tr><td>Derived Elevator Ratio</td><td class="num">(100×10.4×300) ÷ (${fmt(r.rttThumb)}×${fmt(s.targetHC5Thumb)}%) ≈ ${fmt(r.elevatorRatio,0)} ppl/lift</td></tr>
      <tr><td>Required Lifts</td><td class="num">${fmt(s.population)} ÷ ${fmt(r.elevatorRatio,0)} ppl/lift = ${fmt(r.requiredLifts)}</td></tr>
    </table>
  </div>`;

  html+=`<div class="compareNote">
    <b>Why this differs from Tab 01:</b> the thumb rule multiplies the entire 15-minute arrival volume (${fmt(r.V15)} people) directly by a target density — it assumes everyone who arrives in that window is simultaneously present. Tab 01's queueing model recognises that most of them clear the lobby within seconds, so its concurrent-occupancy figure is much lower. Treat Tab 02 as a fast, conservative sanity check; treat Tab 01 as the design basis.
  </div>`;

  root.innerHTML=html;

  drawDualAreaChart(document.getElementById('arrivalSvgT2'),{bins:r.dayProfile.bins, width:620, height:220});

  const pnInput2=document.getElementById('t2ProjectName');
  if(pnInput2) pnInput2.addEventListener('input',()=>{ T2_STATE.projectName=pnInput2.value; });
  const pfInput2=document.getElementById('t2PreparedFor');
  if(pfInput2) pfInput2.addEventListener('input',()=>{ T2_STATE.preparedFor=pfInput2.value; });
  const pbInput2=document.getElementById('t2PreparedBy');
  if(pbInput2) pbInput2.addEventListener('input',()=>{ T2_STATE.preparedBy=pbInput2.value; });
}
