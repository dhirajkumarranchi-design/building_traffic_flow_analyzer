function renderTab1(){
  const s=T1_STATE;
  if(!t1Ready(s)){ updateTitleMeta(); document.getElementById('t1results').innerHTML=notReadyHTML('tab1'); return; }
  const r=computeTab1(s);
  updateTitleMeta();
  const dayProfile=r.dayProfile; // scaled per current Attendance Scenario — do not recompute from raw state
  const ov=analyzeOverlap(dayProfile.bins);
  const root=document.getElementById('t1results');

  const worst=r.checks[0];
  const band=marginBand(worst.margin);

  let html='';
  html+=`<div class="exportBar">
    <input type="text" id="t1ProjectName" placeholder="Project / Site name (e.g. Business Park, Tower B)" value="${escapeHtml(s.projectName||'')}">
    <input type="text" id="t1PreparedFor" placeholder="Prepared for (client/stakeholder)" value="${escapeHtml(s.preparedFor||'')}">
    <input type="text" id="t1PreparedBy" placeholder="Prepared by (your name/firm)" value="${escapeHtml(s.preparedBy||'')}">
  </div>
  <div class="exportBar">
    <button type="button" class="exportBtn" onclick="exportPDF('tab1')">Full report · PDF</button>
    <button type="button" class="exportBtn secondary" onclick="exportWord('tab1')">Full report · Word</button>
    <button type="button" class="exportBtn secondary" onclick="exportSummary('tab1')">One-page summary</button>
  </div>`;
  html+=`<div class="card answersCard" id="answersCard"><div class="answersHead"><h4>Design answers</h4><span class="byline">Running ${SIM_RUNS} simulated mornings…</span></div><div class="simLoading" style="height:150px"></div></div>`;
  html+=`<div class="banner ${band}">
    <div><div class="tag">Governing Constraint</div><h3>${worst.name}</h3><div class="note">${worst.detail}</div>
      <p style="margin:8px 0 0;font-size:13px;color:var(--ink-2);max-width:640px;line-height:1.5"><b>In plain terms:</b> ${plainLanguageSummary(worst,r,s)}</p></div>
    <div class="marginval"><span class="tag">Margin</span><b>${worst.margin>=0?'+':''}${fmt(worst.margin,1)}%</b><span class="badge ${band}">${marginLabel(worst.margin)}</span></div>
  </div>`;

  // Day 0 / Day 1 / Day 2 scenario comparison — computed independently, current selection highlighted
  const scenarioResults = {
    day0: computeTab1({...s, attendanceScenario:'day0'}),
    day1: computeTab1({...s, attendanceScenario:'day1'}),
    day2: computeTab1({...s, attendanceScenario:'day2'}),
  };
  html+=`<div class="card"><h4>Scenario Comparison — Day 0 / Day 1 / Day 2</h4>
    <table class="calcTable">
      <tr><th>Scenario</th><th class="num">Attendance</th><th class="num">Population</th><th class="num">Governing System</th><th class="num">Margin</th></tr>
      ${Object.entries(scenarioResults).map(([key,sr])=>{
        const w=sr.checks[0]; const active=key===s.attendanceScenario;
        return `<tr class="${active?'hl':''}">
          <td>${active?'▶ ':''}${escapeHtml(ATTENDANCE_SCENARIOS[key].label)}</td>
          <td class="num">${fmt(sr.attendanceRate,0)}%</td>
          <td class="num">${fmt(sr.designPopulation*sr.attendanceRate/100,0)}</td>
          <td class="num">${escapeHtml(w.name)}</td>
          <td class="num"><span class="badge ${marginBand(w.margin)}">${w.margin>=0?'+':''}${fmt(w.margin,1)}%</span></td>
        </tr>`;
      }).join('')}
    </table>
    <p class="note" style="margin-top:8px">▶ marks the scenario currently shown in detail below. Design (Day 0) is the hard ceiling every system must clear at 100% headcount; Day 1/Day 2 rates are editable peer-industry guidelines in the Attendance Scenario panel.</p>
  </div>`;

  const peakArrBin = dayProfile.bins.reduce((best,b)=>b.arrival>best.arrival?b:best, dayProfile.bins[0]);
  const peakDepBin = dayProfile.bins.reduce((best,b)=>b.departure>best.departure?b:best, dayProfile.bins[0]);

  html+=`<div class="kpiGrid">
    <div class="kpi"><div class="l">Arrival Peak</div><div class="v">${formatClock(peakArrBin.t)}</div></div>
    <div class="kpi"><div class="l">Departure Peak</div><div class="v">${formatClock(peakDepBin.t)}</div></div>
    <div class="kpi"><div class="l">Peak Arrival Rate (λ)</div><div class="v">${fmt(r.lambda,1)} <span>ppl/min</span></div></div>
    <div class="kpi"><div class="l">Concurrent in Lobby (L)</div><div class="v">${r.stable?fmt(r.Ltotal):'∞'} <span>people</span></div></div>
    <div class="kpi"><div class="l">Utilization (ρ)</div><div class="v">${fmt(r.rho*100,0)}<span>%</span></div>
      <div class="m ${marginBand(r.marginReception)}">${r.marginReception>=0?'+':''}${fmt(r.marginReception,0)}% margin</div></div>
  </div>`;

  html+=renderInsights(generateInsightsTab1(r,s,dayProfile,ov));

  const overlapHtml = ov.significant
    ? `<div class="callout amber"><b>Common peak: ${formatClock(ov.windowStart)}–${formatClock(ov.windowEnd)}.</b> Arrival and departure traffic overlap here — people coming in and people leaving cross paths in the same lobby at the same time. At the worst moment, roughly ${fmt(ov.maxOverlap,1)} ppl/min are moving in <i>each</i> direction simultaneously. This is the bidirectional-crush pattern — worth separating entry and exit paths physically during this window.</div>`
    : `<div class="callout green"><b>No significant overlap.</b> Arrival (peak ${formatClock(dayProfile.start)}) and departure (peak ${formatClock(dayProfile.end)}) are well separated — the lobby sees two distinct one-way rush periods with a quiet stretch in between.</div>`;

  html+=`<div class="twoCol">
    <div class="card"><h4>Daily Traffic Profile — arrival vs. departure</h4>
      ${dayProfile.multiShift ? `<div class="note" style="margin-bottom:8px">Combining ${dayProfile.shiftCurves.length} shifts: ${dayProfile.shiftCurves.map(sc=>sc.label+' ('+fmt(sc.popShare,0)+' ppl)').join(', ')}</div>` : ''}
      <div class="chartLegend">
        <span><i style="background:#3b5bdb"></i>Arrival${dayProfile.multiShift?' (combined)':''}</span>
        <span><i style="background:#e8913a"></i>Departure${dayProfile.multiShift?' (combined)':''}</span>
        <span><i style="background:#8b6fd6"></i>Overlap — both at once</span>
      </div>
      <div class="chartWrap"><svg id="arrivalSvg"></svg></div>
      ${overlapHtml}
      <p class="note" style="margin-top:8px">People arriving each day: ${fmt(dayProfile.PHV)} across ${dayProfile.multiShift? 'all shifts\u2019 peak hours':'the peak hour'}. Curve shape is a calibrated illustration, not raw badge data — the departure curve is drawn sharper than arrival because exits typically concentrate harder than entries.</p></div>
    <div class="card"><h4>Margin of Safety — all five checks</h4><div id="marginChartDiv" style="padding-top:6px"></div></div>
  </div>`;

  html+=simPlaceholderHTML();

  html+=`<div class="twoCol">
    <div class="card">
      <h4>Reception Queue — M/M/c (Erlang C)</h4>
      <table class="calcTable">
        <tr><td>Offered load (a = λ/μ)</td><td class="num">${fmt(r.a,2)} Erlangs</td></tr>
        <tr><td>Lanes (c)</td><td class="num">${fmt(r.c)}</td></tr>
        <tr><td>Utilization (ρ = a/c)</td><td class="num">${fmt(r.rho*100,1)}%</td></tr>
        <tr><td>P(wait) — Erlang C</td><td class="num">${r.stable?fmt(r.erl.Pwait*100,1)+'%':'—'}</td></tr>
        <tr><td>Avg. wait in queue (Wq)</td><td class="num">${r.stable?fmt(r.Wq*60,1)+' sec':'unstable'}</td></tr>
        <tr><td>Avg. time in system (W)</td><td class="num">${r.stable?fmt(r.W*60,1)+' sec':'unstable'}</td></tr>
        <tr><td>At reception (L = λW)</td><td class="num">${r.stable?fmt(r.Lservice,1)+' ppl':'—'}</td></tr>
        <tr><td>Post-clearance linger</td><td class="num">${fmt(r.Llinger,1)} ppl</td></tr>
        <tr class="hl"><td>Total concurrent in lobby</td><td class="num">${r.stable?fmt(r.Ltotal,0)+' ppl':'∞ — unstable'}</td></tr>
      </table>
      ${!r.stable?'<div class="callout red">Arrivals exceed total lane capacity — queue grows without bound. Increase lanes or service rate.</div>':''}
    </div>
    <div class="card">
      <h4>Lobby at Peak — density illustration</h4>
      <div class="densityIllus">
        <div class="box" style="flex:1"><div id="densityDots"></div><div class="dotbox-cap">actual: ${r.stable?fmt(r.density,1):'—'} sf/person</div></div>
        <div class="box" style="flex:1"><div id="densityDotsTarget"></div><div class="dotbox-cap">LOS target: ${fmt(s.losTarget,1)} sf/person</div></div>
      </div>
      <table class="calcTable" style="margin-top:10px">
        <tr><td>Lobby area</td><td class="num">${fmt(s.lobbyArea)} sf</td></tr>
        <tr><td>Code Occupant Load Factor</td><td class="num">${fmt(s.codeOLF,1)} sf/person</td></tr>
        <tr class="hl"><td>Code Max Occupant Load</td><td class="num">${fmt(r.occupantLoadMax)} ppl</td></tr>
      </table>
    </div>
  </div>`;

  html+=`<div class="card">
    <h4>Egress &amp; Reception</h4>
    <div class="gaugeRow">
      <div class="gaugeCard"><div class="gtitle">Reception Utilization ρ</div><svg id="gRho"></svg></div>
    </div>
    <table class="calcTable" style="margin-top:14px">
      <tr><th>Check</th><th class="num">Required</th><th class="num">Available / Actual</th><th class="num">Margin</th></tr>
      <tr><td>Occupant load (area ÷ OLF)</td><td class="num">—</td><td class="num">${fmt(r.occupantLoadMax)} ppl</td><td class="num">—</td></tr>
      <tr><td>Egress width</td><td class="num">${fmt(r.requiredEgressWidth)} in</td><td class="num">${fmt(s.availableEgressWidth)} in</td><td class="num"><span class="badge ${marginBand(r.marginEgress)}">${r.marginEgress>=0?'+':''}${fmt(r.marginEgress,1)}%</span></td></tr>
      ${r.metricEgress? `
      <tr><td>Staircase width (${fmt(r.metricEgress.stairFactor,1)} mm/person, min ${fmt(r.metricEgress.minStair)} mm) ${codeTag('Part F, Table 3')}</td><td class="num">${fmt(r.metricEgress.requiredStairWidth)} mm</td><td class="num">${r.metricEgress.availStair!=null?fmt(r.metricEgress.availStair)+' mm':'not entered'}</td><td class="num">${r.metricEgress.marginStair!=null?`<span class="badge ${marginBand(r.metricEgress.marginStair)}">${r.metricEgress.marginStair>=0?'+':''}${fmt(r.metricEgress.marginStair,1)}%</span>`:'—'}</td></tr>
      <tr><td>Corridor/door width (${fmt(r.metricEgress.corridorFactor,1)} mm/person, min ${fmt(r.metricEgress.minDoor)} mm) ${codeTag('Part F, Table 3')}</td><td class="num">${fmt(r.metricEgress.requiredCorridorWidth)} mm</td><td class="num">${r.metricEgress.availCorr!=null?fmt(r.metricEgress.availCorr)+' mm':'not entered'}</td><td class="num">${r.metricEgress.marginCorr!=null?`<span class="badge ${marginBand(r.metricEgress.marginCorr)}">${r.metricEgress.marginCorr>=0?'+':''}${fmt(r.metricEgress.marginCorr,1)}%</span>`:'—'}</td></tr>
      ${r.metricEgress.fireDoorWidth!=null?`<tr><td>Fire safety door width (informational)</td><td class="num">—</td><td class="num">${fmt(r.metricEgress.fireDoorWidth)} mm</td><td class="num">—</td></tr>`:''}
      `:''}
    </table>
  </div>`;

  r.bankResults.forEach((br,bi)=>{
    html+=`<div class="card">
      <h4>Lift Bank — ${escapeHtml(br.name)}</h4>
      <div class="gaugeRow">
        <div class="gaugeCard"><div class="gtitle">Interval</div><svg id="gInterval_${bi}"></svg></div>
        <div class="gaugeCard"><div class="gtitle">HC5%</div><svg id="gHC_${bi}"></svg></div>
        <div class="gaugeCard"><div class="gtitle">Real-time Queue ρ</div><svg id="gRhoLift_${bi}"></svg></div>
      </div>
      <table class="calcTable" style="margin-top:14px">
        <tr><th>Metric</th><th class="num">Value</th></tr>
        <tr><td>Total lifts (passenger + fire)</td><td class="num">${fmt(br.totalLifts)}</td></tr>
        ${(()=>{ const b=s.liftBanks[bi]; return b&&b.rttMode==='derived'?`<tr><td colspan="2" class="note">${escapeHtml(liftSummary(b))}</td></tr>`:''; })()}
        <tr><td>Round trip time (RTT)</td><td class="num">${fmt(br.rtt,0)} sec</td></tr>
        ${(()=>{ const b=s.liftBanks[bi]; if(!b||!b.doubleDeck) return ''; const rate=b.escRate??ESC_RATE_DEFAULT, need=br.lambdaBank/2; return `<tr><td>Escalator to the upper-deck lobby (half the people)</td><td class="num">${fmt(need,0)} of ${fmt(rate,0)}/min · <span class="badge ${need<rate*0.8?'green':need<rate?'amber':'red'}">${fmt(need/rate*100,0)}% busy</span></td></tr>`; })()}
        ${(()=>{ const b=s.liftBanks[bi]; if(!b||b.rttMode!=='derived'||b.floors==null||b.carSpeed==null) return ''; const t=liftTravelTime(b.floors,b.floorHeight,b.carSpeed); return `<tr><td>Travel time to the top floor ${codeTag(LIFT_TRAVEL.ref,'draft')}</td><td class="num">≈ ${fmt(t,0)} s · ${liftTravelGrade(t)}</td></tr>`; })()}
        <tr><td>Population served</td><td class="num">${fmt(br.population,0)} ppl</td></tr>
        <tr><td>5-min handling capacity</td><td class="num">${fmt(br.hc5,1)}%</td></tr>
        <tr><td>Interval ${codeTag(NBCS.lift.interval.ref,'draft')}</td><td class="num">${fmt(br.interval,1)} s · ${nbcsIntervalGrade(br.interval)}</td></tr>
        <tr class="hl"><td>HC5% margin</td><td class="num"><span class="badge ${marginBand(br.marginHC5Combined)}">${br.marginHC5Combined>=0?'+':''}${fmt(br.marginHC5Combined,1)}%</span></td></tr>
        <tr><td>Real-time arrival rate (λ) vs capacity</td><td class="num">${fmt(br.lambdaBank,1)} vs ${fmt(br.bankCapacity,1)} ppl/min</td></tr>
        <tr class="hl"><td>Real-time queue margin</td><td class="num"><span class="badge ${marginBand(br.marginRealtime)}">${br.marginRealtime>=0?'+':''}${fmt(br.marginRealtime,1)}%</span></td></tr>
      </table>
      <p class="note" style="margin-top:8px">The real-time row checks this bank against the rate people are actually arriving at it, rather than a flat share of total headcount — typically the more revealing of the two lift metrics.</p>
    </div>`;
  });

  html+=`<div class="card">
    <h4>Arrival Mode Split — descriptive</h4>
    <table class="calcTable">
      <tr><th>Mode</th><th class="num">People</th><th class="num">% of Headcount</th></tr>
      <tr><td>Car (basement parking)</td><td class="num">${fmt(r.carPeople)}</td><td class="num">${fmt(r.carPeople/s.population*100,1)}%</td></tr>
      <tr><td>Two-wheeler</td><td class="num">${fmt(r.bikePeople)}</td><td class="num">${fmt(r.bikePeople/s.population*100,1)}%</td></tr>
      <tr><td>Walk-in / shuttle / public transport</td><td class="num">${fmt(r.otherPeople)}</td><td class="num">${fmt(r.otherPeople/s.population*100,1)}%</td></tr>
    </table>
    <p class="note" style="margin-top:6px">Descriptive daily split by declared parking supply. If a lift bank\u2019s population is set to "Car + two-wheeler arrivals only" with reception bypass on, that population is already removed from Reception / Turnstiles demand above.</p>
  </div>`;

  root.innerHTML=html;
  scheduleSimRender();

  // charts (self-contained SVG/DIV — no external library)
  drawDualAreaChart(document.getElementById('arrivalSvg'),{bins:dayProfile.bins, width:620, height:250});

  drawMarginChart(document.getElementById('marginChartDiv'), r.checks);

  renderDotBox(document.getElementById('densityDots'),{sfPerPerson: r.stable? Math.max(r.density,0.5):0.5, boxSf:100, seed:3});
  renderDotBox(document.getElementById('densityDotsTarget'),{sfPerPerson: s.losTarget, boxSf:100, seed:5});

  drawGauge(document.getElementById('gRho'),{value:r.rho*100,max:130,decimals:0,unit:'%',
    zones:[{to:0.85/1.3,color:'#2f9e6a'},{to:1.0/1.3,color:'#c27a1a'},{to:1.0,color:'#d64545'}],
    sub:'ρ = a/c'});

  r.bankResults.forEach((br,bi)=>{
    const intervalEl=document.getElementById('gInterval_'+bi);
    if(intervalEl) drawGauge(intervalEl,{value:br.interval,max:60,decimals:0,unit:'s',
      zones:[{to:0.5,color:'#2f9e6a'},{to:0.667,color:'#c27a1a'},{to:1.0,color:'#d64545'}],
      sub:'target ≤30s'});
    const hcEl=document.getElementById('gHC_'+bi);
    if(hcEl){
      const bank=(s.liftBanks&&s.liftBanks[bi])||{targetHC5:13};
      const hcMax=Math.max(25,bank.targetHC5*1.5,br.hc5*1.2);
      drawGauge(hcEl,{value:br.hc5,max:hcMax,decimals:1,unit:'%',
        zones:[{to:(0.7*bank.targetHC5)/hcMax,color:'#d64545'},{to:bank.targetHC5/hcMax,color:'#c27a1a'},{to:1.0,color:'#2f9e6a'}],
        sub:'target '+fmt(bank.targetHC5,0)+'%'});
    }
    const rhoEl=document.getElementById('gRhoLift_'+bi);
    if(rhoEl) drawGauge(rhoEl,{value:br.rho*100,max:130,decimals:0,unit:'%',
      zones:[{to:0.85/1.3,color:'#2f9e6a'},{to:1.0/1.3,color:'#c27a1a'},{to:1.0,color:'#d64545'}],
      sub:'λ-based'});
  });

  const pnInput=document.getElementById('t1ProjectName');
  if(pnInput) pnInput.addEventListener('input',()=>{ T1_STATE.projectName=pnInput.value; });
  const pfInput=document.getElementById('t1PreparedFor');
  if(pfInput) pfInput.addEventListener('input',()=>{ T1_STATE.preparedFor=pfInput.value; });
  const pbInput=document.getElementById('t1PreparedBy');
  if(pbInput) pbInput.addEventListener('input',()=>{ T1_STATE.preparedBy=pbInput.value; });
}
