/* ============================================================
   RENDER TAB 1
============================================================ */
/* ============================================================
   EXPORT — PDF (print stylesheet) & Word (HTML-compatible .doc)
============================================================ */
function escapeHtml(str){ const d=document.createElement('div'); d.textContent=str==null?'':String(str); return d.innerHTML; }

function rptBadge(margin){
  const band=marginBand(margin);
  return `<span class="rptBadge ${band}">${margin>=0?'+':''}${fmt(margin,1)}%</span>`;
}
function rptStat(num,unit,label,desc,warn){
  return `<div class="rptStat${warn?' warn':''}"><div class="rptStatNum">${num}<span>${unit}</span></div><div class="rptStatLabel">${escapeHtml(label)}</div>${desc?`<div class="rptStatDesc">${escapeHtml(desc)}</div>`:''}</div>`;
}
function rptStatRow(stats,format){
  if(format==='word'){
    // Word's engine does not reliably lay out inline-block/flex — use a real table instead.
    const w=Math.floor(100/stats.length);
    return `<table style="width:100%;border-collapse:collapse;margin:10pt 0;table-layout:fixed"><tr>${stats.map(st=>`
      <td style="width:${w}%;vertical-align:top;background:#f7f8fa;border:none;padding:10pt">
        <div style="font-size:20pt;font-weight:600;color:${st.warn?'#d64545':'#111827'}">${st.num}<span style="font-size:10pt;font-weight:normal;color:#666"> ${st.unit}</span></div>
        <div style="font-size:8pt;color:#666;letter-spacing:0">${escapeHtml(st.label)}</div>
        ${st.desc?`<div style="font-size:8pt;color:#444;margin-top:4pt">${escapeHtml(st.desc)}</div>`:''}
      </td>`).join('')}</tr></table>`;
  }
  return `<div class="rptStatRow">${stats.map(st=>rptStat(st.num,st.unit,st.label,st.desc,st.warn)).join('')}</div>`;
}
function rptPageBreakHTML(format){
  // The canonical Word-safe manual page break; a plain empty div does not reliably break in Word.
  if(format==='word') return `<br clear="all" style="mso-special-character:line-break;page-break-before:always">`;
  return `<div class="rptPageBreak"></div>`;
}
function rptFootHTML(left,right,format){
  if(format==='word') return `<div class="rptFoot">${left}<br>${right}</div>`;
  return `<div class="rptFoot"><span>${left}</span><span>${right}</span></div>`;
}
function rptLetterhead(title,subtitle){
  return `<div class="rptLetterhead">
    <svg class="rptMark" width="32" height="32" viewBox="0 0 36 36" fill="none"><rect width="36" height="36" rx="9" fill="#111827"/><rect x="8" y="17" width="8" height="11" rx="1.5" fill="#fff" opacity=".55"/><rect x="19" y="10" width="9" height="18" rx="1.5" fill="#fff"/></svg>
    <div><h1>${escapeHtml(title)}</h1><p class="rptSubtitle">${escapeHtml(subtitle)}</p></div>
  </div>`;
}

function rptCoverPage(subtitle,proj,preparedFor,preparedBy,dateStr,format){
  return `<div class="rptCover">
    <svg style="margin-bottom:24px" width="56" height="56" viewBox="0 0 36 36" fill="none"><rect width="36" height="36" rx="9" fill="#111827"/><rect x="8" y="17" width="8" height="11" rx="1.5" fill="#fff" opacity=".55"/><rect x="19" y="10" width="9" height="18" rx="1.5" fill="#fff"/></svg>
    <h1 style="font-size:30px;margin:0 0 6px;">Building Traffic Flow Analyser</h1>
    <p class="rptSubtitle" style="font-size:12.5px;margin:0 0 40px;">${escapeHtml(subtitle)}</p>
    <table class="rptCoverMeta">
      <tr><td>Project</td><td><b>${escapeHtml(proj)}</b></td></tr>
      <tr><td>Prepared for</td><td><b>${preparedFor?escapeHtml(preparedFor):'\u2014'}</b></td></tr>
      <tr><td>Prepared by</td><td><b>${preparedBy?escapeHtml(preparedBy):'\u2014'}</b></td></tr>
      <tr><td>Date</td><td><b>${dateStr}</b></td></tr>
    </table>
  </div>
  ${rptPageBreakHTML(format)}`;
}

function rptSignOff(preparedBy){
  return `<h2>Sign-off</h2>
  <table class="rptSignTable">
    <tr><td>Prepared by</td><td>${preparedBy?escapeHtml(preparedBy):'&nbsp;'}</td><td>Date</td><td>&nbsp;</td></tr>
    <tr><td>Reviewed by</td><td>&nbsp;</td><td>Date</td><td>&nbsp;</td></tr>
    <tr><td>Approved by</td><td>&nbsp;</td><td>Date</td><td>&nbsp;</td></tr>
  </table>`;
}

function rptProvenanceRow(label,rawVal,displayVal,unit){
  const isGuideline = rawVal==null;
  return `<tr><td>${escapeHtml(label)}</td><td>${displayVal}${unit?(' '+unit):''}</td><td>${isGuideline?'<span class="rptBadge amber">Guideline Default</span>':'<span class="rptBadge green">Your Input</span>'}</td></tr>`;
}

function buildScenarioDetailSectionTab1(sectionLabel,sr,s,format){
  const w2=sr.checks[0];
  const chartHtml = format==='pdf'? embedSvgChart(drawDualAreaChart,{bins:sr.dayProfile.bins,width:640,height:190}) : '<p class="note" style="font-size:10.5px;color:#888">Chart image available in the PDF export.</p>';
  const marginChartHtml = format==='pdf'? `<div style="max-width:500px">${embedDivChart(drawMarginChart,sr.checks)}</div>` : '<p class="note" style="font-size:10.5px;color:#888">Chart image available in the PDF export.</p>';
  return `<h2>${escapeHtml(sectionLabel)}</h2>
    ${rptStatRow([
      {num:fmt(sr.designPopulation*sr.attendanceRate/100,0), unit:'people', label:'Population', desc:`${fmt(sr.attendanceRate,0)}% attendance`},
      {num:fmt(sr.lambda,1), unit:'ppl/min', label:'Peak arrival (\u03bb)', desc:''},
      {num:(w2.margin>=0?'+':'')+fmt(w2.margin,1), unit:'%', label:'Governing margin', desc:w2.name, warn:w2.margin<0},
    ], format)}
    <table class="rptTable"><tr><th>Check</th><th>Required / Target</th><th>Actual / Modeled</th><th>Margin</th></tr>
      <tr><td>Reception Throughput</td><td>${fmt(sr.lambda,1)} ppl/min demand</td><td>${fmt(sr.c*sr.mu)} ppl/min capacity</td><td>${rptBadge(sr.marginReception)}</td></tr>
      <tr><td>Lobby Density (LOS)</td><td>${fmt(s.losTarget,1)} sf/person target</td><td>${sr.stable?fmt(sr.density,1):'\u2014'} sf/person</td><td>${rptBadge(sr.marginDensity)}</td></tr>
      <tr><td>Code Occupant Load</td><td>${fmt(sr.occupantLoadMax)} ppl max</td><td>${sr.stable?fmt(sr.Ltotal,0):'\u221e'} ppl modeled</td><td>${rptBadge(sr.marginCode)}</td></tr>
      <tr><td>Egress Width</td><td>${fmt(sr.requiredEgressWidth)} in required</td><td>${fmt(s.availableEgressWidth)} in available</td><td>${rptBadge(sr.marginEgress)}</td></tr>
      ${sr.metricEgress? `<tr><td>Staircase Width (metric)</td><td>${fmt(sr.metricEgress.requiredStairWidth)} mm</td><td>${sr.metricEgress.availStair!=null?fmt(sr.metricEgress.availStair)+' mm':'not entered'}</td><td>${sr.metricEgress.marginStair!=null?rptBadge(sr.metricEgress.marginStair):'\u2014'}</td></tr>
      <tr><td>Corridor/Door Width (metric)</td><td>${fmt(sr.metricEgress.requiredCorridorWidth)} mm</td><td>${sr.metricEgress.availCorr!=null?fmt(sr.metricEgress.availCorr)+' mm':'not entered'}</td><td>${sr.metricEgress.marginCorr!=null?rptBadge(sr.metricEgress.marginCorr):'\u2014'}</td></tr>`:''}
      ${sr.bankResults.map(br=>`<tr><td>${escapeHtml(br.name)} \u2014 HC5%</td><td>target set per bank</td><td>${fmt(br.hc5,2)}%</td><td>${rptBadge(br.marginHC5Combined)}</td></tr>
      <tr><td>${escapeHtml(br.name)} \u2014 Real-time Queue</td><td>${fmt(br.bankCapacity,1)} ppl/min capacity</td><td>${fmt(br.lambdaBank,1)} ppl/min arriving</td><td>${rptBadge(br.marginRealtime)}</td></tr>`).join('')}
    </table>
    <p style="font-size:12px">Arrival peak ${formatClock(sr.dayProfile.start)}, departure peak ${formatClock(sr.dayProfile.end)}.</p>
    ${chartHtml}
    <p style="font-size:12px;margin-top:10px"><b>Margin of Safety</b> \u2014 every check on one comparable scale; the weakest system governs.</p>
    ${marginChartHtml}`;
}

function embedSvgChart(drawFn,params){
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  drawFn(svg,params);
  return svg.outerHTML;
}
function embedDivChart(drawFn,params){
  const div=document.createElement('div');
  drawFn(div,params);
  return div.outerHTML;
}

function buildReportHTML(tab,mode,format){
  mode=mode||'full'; format=format||'pdf';
  const dateStr=new Date().toLocaleDateString(undefined,{year:'numeric',month:'long',day:'numeric'});
  if(tab==='tab1'){
    const s=T1_STATE;
    const r=computeTab1(s);
    const dp=r.dayProfile;
    const ov=analyzeOverlap(dp.bins);
    const worst=r.checks[0];
    const projRaw=(s.projectName||'').trim() || 'Untitled Project';
    const proj=escapeHtml(projRaw);

    if(mode==='summary'){
      const chartHtml = format==='pdf' ? `<div style="margin:10px 0">${embedSvgChart(drawDualAreaChart,{bins:dp.bins,width:640,height:170})}</div>` : '';
      return `<div class="rpt">
        ${rptLetterhead('Building Traffic Flow Analyser','1-Page Executive Summary')}
        <table class="rptMeta"><tr><td>Project</td><td><b>${proj}</b></td><td>Date</td><td><b>${dateStr}</b></td></tr>
        <tr><td>Prepared for</td><td><b>${s.preparedFor?escapeHtml(s.preparedFor):'\u2014'}</b></td><td>Scenario</td><td><b>${escapeHtml(ATTENDANCE_SCENARIOS[s.attendanceScenario].label)} (${fmt(r.attendanceRate,0)}%)</b></td></tr></table>
        ${rptStatRow([
          {num:fmt(r.designPopulation*r.attendanceRate/100,0), unit:'people', label:'Population', desc:`${fmt(r.attendanceRate,0)}% attendance`},
          {num:fmt(r.lambda,1), unit:'ppl/min', label:'Peak arrival (\u03bb)', desc:''},
          {num:fmt(r.rho*100,0), unit:'%', label:'Reception utilization', desc:''},
          {num:(worst.margin>=0?'+':'')+fmt(worst.margin,1), unit:'%', label:'Governing margin', desc:worst.name, warn:worst.margin<0},
        ], format)}
        <div class="rptCallout"><b>Governing constraint: ${escapeHtml(worst.name)}</b> \u2014 margin ${rptBadge(worst.margin)}<br>${escapeHtml(worst.detail)}</div>
        <p>${escapeHtml(plainLanguageSummary(worst,r,s))}</p>
        ${chartHtml}
        ${rptSignOff(s.preparedBy)}
        ${rptFootHTML('Building Traffic Flow Analyser \u00b7 '+proj, 'Generated '+dateStr, format)}
      </div>`;
    }

    const insights=generateInsightsTab1(r,s,dp,ov);
    const scenarios={
      day0: computeTab1({...s, attendanceScenario:'day0'}),
      day1: computeTab1({...s, attendanceScenario:'day1'}),
      day2: computeTab1({...s, attendanceScenario:'day2'}),
    };
    const coverHtml = mode==='full' ? rptCoverPage('Design Report — Full Parametric Model', projRaw, s.preparedFor, s.preparedBy, dateStr, format) : '';
    const bank0=(s.liftBanks&&s.liftBanks[0])||{};
    const provRows=[
      rptProvenanceRow('Total Headcount', s.population, fmt(r.designPopulation), 'people'),
      rptProvenanceRow('Car Parking Spaces', s.carSpaces, fmt(s.carSpaces??1000), 'spaces'),
      rptProvenanceRow('Two-Wheeler Spaces', s.bikeSpaces, fmt(s.bikeSpaces??300), 'spaces'),
      rptProvenanceRow('Car Occupancy Factor', s.carOcc, fmt(s.carOcc??1.15,2), 'ppl/car'),
      rptProvenanceRow('Two-Wheeler Occupancy', s.bikeOcc, fmt(s.bikeOcc??1.05,2), 'ppl/bike'),
      rptProvenanceRow('% Population in Peak Hour', s.peakHourPct, fmt(s.peakHourPct??60), '%'),
      rptProvenanceRow('Peak Hour Factor', s.phfMode==='derived'?null:s.phf, fmt(getEffectivePHF(s),2), ''),
      rptProvenanceRow('Reception Lanes', s.lanes, fmt(s.lanes??10), 'lanes'),
      rptProvenanceRow('Service Rate per Lane', s.serviceRate, fmt(s.serviceRate??15), 'ppl/min'),
      rptProvenanceRow('Reception Lobby Area', s.lobbyArea, fmt(s.lobbyArea??5000), 'sf'),
      rptProvenanceRow('Code Occupant Load Factor', s.codeOLF, fmt(s.codeOLF??5,2), 'sf/person'),
      rptProvenanceRow('Egress Width Factor', s.egressWidthFactor, fmt(s.egressWidthFactor??0.20,2), 'in/person'),
      rptProvenanceRow('Available Egress Width', s.availableEgressWidth, fmt(s.availableEgressWidth??180), 'in'),
      rptProvenanceRow(`Lift Bank "${escapeHtml(bank0.name||'Main Passenger Bank')}" \u2014 Passenger Lifts`, bank0.passengerLifts, fmt(bank0.passengerLifts??8), 'lifts'),
      rptProvenanceRow(`Lift Bank "${escapeHtml(bank0.name||'Main Passenger Bank')}" \u2014 Fire Lifts`, bank0.fireLifts, fmt(bank0.fireLifts??2), 'lifts'),
      rptProvenanceRow(`Lift Bank "${escapeHtml(bank0.name||'Main Passenger Bank')}" \u2014 Car Capacity`, bank0.carCapacity, fmt(bank0.carCapacity??13), 'people'),
      rptProvenanceRow(`Lift Bank "${escapeHtml(bank0.name||'Main Passenger Bank')}" \u2014 RTT`, bank0.rttMode==='derived'?null:bank0.rtt, fmt(getBankRTT(bank0),0), 'sec'),
    ];
    const guidelineCount=[s.population,s.carSpaces,s.bikeSpaces,s.carOcc,s.bikeOcc,s.peakHourPct,(s.phfMode==='derived'?'x':s.phf),s.lanes,s.serviceRate,s.lobbyArea,s.codeOLF,s.egressWidthFactor,s.availableEgressWidth,bank0.passengerLifts,bank0.fireLifts,bank0.carCapacity,(bank0.rttMode==='derived'?'x':bank0.rtt)].filter(v=>v==null).length;

    let html=`<div class="rpt">
      ${coverHtml}
      ${rptLetterhead('Building Traffic Flow Analyser','Design Report — Full Parametric Model')}
      <table class="rptMeta"><tr><td>Project</td><td><b>${proj}</b></td><td>Date</td><td><b>${dateStr}</b></td></tr>
      <tr><td>Industry</td><td><b>${escapeHtml(industryLabel(s))}</b></td><td>Shift</td><td><b>${escapeHtml(shiftMixLabel(s))}</b></td></tr>
      <tr><td>Scenario shown</td><td colspan="3"><b>${escapeHtml(ATTENDANCE_SCENARIOS[s.attendanceScenario].label)} (${fmt(r.attendanceRate,0)}% attendance)</b></td></tr></table>

      <h2>1. Executive Summary</h2>
      ${rptStatRow([
        {num:fmt(r.designPopulation*r.attendanceRate/100,0), unit:'people', label:'Population at this scenario', desc:`${fmt(r.designPopulation)} design headcount × ${fmt(r.attendanceRate,0)}% attendance`},
        {num:fmt(r.lambda,1), unit:'ppl/min', label:'Peak arrival rate (λ)', desc:'Feeds reception queue, density, and every lift bank\u2019s real-time check'},
        {num:(worst.margin>=0?'+':'')+fmt(worst.margin,1), unit:'%', label:'Governing margin', desc:worst.name, warn:worst.margin<0},
      ], format)}
      <div class="rptCallout"><b>Governing constraint: ${escapeHtml(worst.name)}</b> — margin ${rptBadge(worst.margin)}<br>${escapeHtml(worst.detail)}</div>
      <p>${escapeHtml(plainLanguageSummary(worst,r,s))}</p>

      <h2>2. Insights</h2>
      ${insights.map(i=>`<p><b>${escapeHtml(i.title)}.</b> ${escapeHtml(i.text)}</p>`).join('')}

      <h2>3. Scenario Comparison — Day 0 / Day 1 / Day 2</h2>
      <table class="rptTable"><tr><th>Scenario</th><th>Attendance</th><th>Population</th><th>Governing System</th><th>Margin</th></tr>
        ${Object.entries(scenarios).map(([key,sr])=>{
          const w2=sr.checks[0]; const active=key===s.attendanceScenario;
          return `<tr${active?' class="rptHl"':''}><td>${active?'▶ ':''}${escapeHtml(ATTENDANCE_SCENARIOS[key].label)}</td><td>${fmt(sr.attendanceRate,0)}%</td><td>${fmt(sr.designPopulation*sr.attendanceRate/100,0)}</td><td>${escapeHtml(w2.name)}</td><td>${rptBadge(w2.margin)}</td></tr>`;
        }).join('')}
      </table>
      <p class="note" style="font-size:11px;color:#888;margin-top:-8px">Day 0 = 100% design capacity (hard ceiling). Day 1/Day 2 rates are editable peer-industry guidelines, shown for the currently selected Industry preset.</p>

      ${rptPageBreakHTML(format)}
      ${buildSimReportSection(4,s,format)}

      ${rptPageBreakHTML(format)}
      <h2>5. Key Inputs</h2>
      <table class="rptTable"><tr><th>Parameter</th><th>Value</th></tr>
        <tr><td>Total Headcount (design)</td><td>${fmt(r.designPopulation)} people</td></tr>
        <tr><td>Car / Two-wheeler Spaces</td><td>${fmt(s.carSpaces)} / ${fmt(s.bikeSpaces)}</td></tr>
        <tr><td>Arrival Peak / Departure Peak</td><td>${formatClock(dp.start)} / ${formatClock(dp.end)}</td></tr>
        <tr><td>Reception Lanes / Service Rate</td><td>${fmt(s.lanes)} lanes @ ${fmt(s.serviceRate)} ppl/min</td></tr>
        <tr><td>Reception Lobby Area</td><td>${fmt(s.lobbyArea)} sf</td></tr>
        <tr><td>Code Occupant Load Factor</td><td>${fmt(s.codeOLF,2)} sf/person${(()=>{const c=OLF_CLASSIFICATIONS.find(c=>c.value===(OLF_LEGACY[s.olfClassification]||s.olfClassification)); return c?' ('+c.label+', NBCS 2026 Part F Table 2)':'';})()}</td></tr>
        <tr><td>Available Egress Width</td><td>${fmt(s.availableEgressWidth)} in</td></tr>
        ${r.bankResults.map((br,bi)=>`<tr><td>Lift Bank: ${escapeHtml(br.name)}</td><td>${fmt(br.totalLifts)} lifts, RTT ${fmt(br.rtt,0)}s, serving ${fmt(br.population,0)} ppl${(s.liftBanks&&s.liftBanks[bi]&&s.liftBanks[bi].walkSec!=null)?`, ${fmt(s.liftBanks[bi].walkSec)} s walk from the turnstiles`:''}</td></tr>`).join('')}
        ${s.planApplied?`<tr><td>Floor plan</td><td>Lanes, lobby area, lift banks and walk times measured from ${escapeHtml(s.planApplied.name||'the plan')}</td></tr>`:''}
      </table>

      ${rptPageBreakHTML(format)}
      ${buildScenarioDetailSectionTab1('6. Day 0 \u2014 Full Detailed Analysis (Design / Max Capacity)', scenarios.day0, s, format)}

      ${rptPageBreakHTML(format)}
      ${buildScenarioDetailSectionTab1('7. Day 1 \u2014 Full Detailed Analysis (Average Attendance)', scenarios.day1, s, format)}

      ${rptPageBreakHTML(format)}
      ${buildScenarioDetailSectionTab1('8. Day 2 \u2014 Full Detailed Analysis (Peak Attendance)', scenarios.day2, s, format)}

      ${rptPageBreakHTML(format)}
      <h2>9. Assumptions &amp; Data Provenance</h2>
      <p style="font-size:11.5px;color:#666">${guidelineCount} of ${provRows.length} core inputs are still on guideline defaults \u2014 review before treating this as a final estimate.</p>
      <table class="rptTable"><tr><th>Parameter</th><th>Value Used</th><th>Source</th></tr>${provRows.join('')}</table>

      <h2>10. Methodology Notes</h2>
      <p>Reception throughput uses M/M/c (Erlang C) queueing. Vertical transport is checked two ways per lift bank: the industry-standard 5-minute handling capacity (HC5%, total-population basis) and a real-time queue check (arrival-rate basis, λ from the same peak model driving reception). Egress width follows an IBC-style occupant-load × width-factor method; an optional metric (mm/person) check is available for staircase and corridor/door sizing, rounded to 500mm modules with a 2m minimum at reception level. The morning simulation (section 4) tracks every person individually through reception and each lift bank over ${SIM_RUNS} random mornings; it was validated against Erlang C (reception) and theoretical lift handling capacity. Full methodology is documented in the Guide tab of the tool.</p>

      ${rptPageBreakHTML(format)}
      ${rptSignOff(s.preparedBy)}
      ${rptFootHTML('Building Traffic Flow Analyser \u00b7 '+escapeHtml(proj), 'Generated '+dateStr+' \u00b7 Planning-stage estimate \u2014 verify against local code before construction', format)}
    </div>`;
    return html;
  } else {
    const s=T2_STATE;
    const r=computeTab2(s);
    const items=[
      {name:'Lobby Area', required:r.requiredArea, actual:s.lobbyArea, unit:'sf', margin:r.areaMargin},
      {name:'Reception Lanes', required:r.requiredLanes, actual:s.actualLanes, unit:'lanes', margin:r.laneMargin},
      {name:'Lifts', required:r.requiredLifts, actual:r.actualMainLifts, unit:'lifts', margin:r.liftMargin},
    ];
    const worst2=[...items].sort((a,b)=>a.margin-b.margin)[0];
    const projRaw2=(s.projectName||'').trim() || 'Untitled Project';
    const proj=escapeHtml(projRaw2);

    if(mode==='summary'){
      const chartHtml = format==='pdf' ? `<div style="margin:10px 0">${embedSvgChart(drawDualAreaChart,{bins:r.dayProfile.bins,width:640,height:170})}</div>` : '';
      return `<div class="rpt">
        ${rptLetterhead('Building Traffic Flow Analyser','1-Page Executive Summary — Thumb-Rule')}
        <table class="rptMeta"><tr><td>Project</td><td><b>${proj}</b></td><td>Date</td><td><b>${dateStr}</b></td></tr>
        <tr><td>Prepared for</td><td><b>${s.preparedFor?escapeHtml(s.preparedFor):'\u2014'}</b></td><td>Scenario</td><td><b>${escapeHtml(ATTENDANCE_SCENARIOS[s.attendanceScenario].label)} (${fmt(r.attendanceRate,0)}%)</b></td></tr></table>
        ${rptStatRow([
          {num:fmt(r.designPopulation*r.attendanceRate/100,0), unit:'people', label:'Population', desc:`${fmt(r.attendanceRate,0)}% attendance`},
          {num:fmt(r.lambda,1), unit:'ppl/min', label:'Peak arrival rate', desc:''},
          {num:(worst2.margin>=0?'+':'')+fmt(worst2.margin,1), unit:'%', label:'Governing margin', desc:worst2.name, warn:worst2.margin<0},
        ], format)}
        <div class="rptCallout"><b>Thumb-rule governing item: ${escapeHtml(worst2.name)}</b> \u2014 margin ${rptBadge(worst2.margin)}<br>Required ${fmt(worst2.required)} ${worst2.unit} vs actual ${fmt(worst2.actual)} ${worst2.unit}</div>
        ${chartHtml}
        ${rptSignOff(s.preparedBy)}
        ${rptFootHTML('Building Traffic Flow Analyser \u00b7 '+proj, 'Generated '+dateStr, format)}
      </div>`;
    }

    const insights2=generateInsightsTab2(items,s,r);
    const t2Scenarios={
      day0: computeTab2({...s, attendanceScenario:'day0'}),
      day1: computeTab2({...s, attendanceScenario:'day1'}),
      day2: computeTab2({...s, attendanceScenario:'day2'}),
    };
    const coverHtml2 = mode==='full' ? rptCoverPage('Thumb-Rule Report — Quick Estimate', projRaw2, s.preparedFor, s.preparedBy, dateStr, format) : '';
    const t2ProvRows=[
      rptProvenanceRow('Total Headcount', s.population, fmt(r.designPopulation), 'people'),
      rptProvenanceRow('Arrival Peak Time', s.arrivalPeakTimeThumb, formatClock(s.arrivalPeakTimeThumb??9), ''),
      rptProvenanceRow('% Arriving in Peak Hour', s.peakHourPct, fmt(s.peakHourPct??70), '%'),
      rptProvenanceRow('% of Peak Hour in Busiest 15-min', s.sub15Pct, fmt(s.sub15Pct??30), '%'),
      rptProvenanceRow('Target Density', s.densityTarget, fmt(s.densityTarget??10), 'sf/person'),
      rptProvenanceRow('Actual Lobby Area', s.lobbyArea, fmt(s.lobbyArea??5000), 'sf'),
      rptProvenanceRow('Lane Throughput', s.laneRate, fmt(s.laneRate??10), 'ppl/min'),
      rptProvenanceRow('Number of Turnstile Lanes', s.actualLanes, fmt(s.actualLanes??10), 'lanes'),
      rptProvenanceRow('Number of Floors Served', s.buildingFloors, fmt(s.buildingFloors??12), 'floors'),
      rptProvenanceRow('Target 5-min Handling Capacity', s.targetHC5Thumb, fmt(s.targetHC5Thumb??13), '%'),
      rptProvenanceRow('Passenger Elevators', s.actualPassengerLifts, fmt(s.actualPassengerLifts??8), 'lifts'),
      rptProvenanceRow('Fire Lifts', s.actualFireLifts, fmt(s.actualFireLifts??2), 'lifts'),
    ];
    const t2GuidelineCount=[s.population,s.arrivalPeakTimeThumb,s.peakHourPct,s.sub15Pct,s.densityTarget,s.lobbyArea,s.laneRate,s.actualLanes,s.buildingFloors,s.targetHC5Thumb,s.actualPassengerLifts,s.actualFireLifts].filter(v=>v==null).length;

    let html=`<div class="rpt">
      ${coverHtml2}
      ${rptLetterhead('Building Traffic Flow Analyser','Thumb-Rule Report — Quick Estimate')}
      <table class="rptMeta"><tr><td>Project</td><td><b>${proj}</b></td><td>Date</td><td><b>${dateStr}</b></td></tr>
      <tr><td>Scenario shown</td><td colspan="3"><b>${escapeHtml(ATTENDANCE_SCENARIOS[s.attendanceScenario].label)} (${fmt(r.attendanceRate,0)}% attendance)</b></td></tr></table>

      <h2>1. Insights</h2>
      ${rptStatRow([
        {num:fmt(r.designPopulation*r.attendanceRate/100,0), unit:'people', label:'Population at this scenario', desc:''},
        {num:fmt(r.lambda,1), unit:'ppl/min', label:'Peak arrival rate', desc:''},
        {num:(worst2.margin>=0?'+':'')+fmt(worst2.margin,1), unit:'%', label:'Governing margin', desc:worst2.name, warn:worst2.margin<0},
      ], format)}
      ${insights2.map(i=>`<p><b>${escapeHtml(i.title)}.</b> ${escapeHtml(i.text)}</p>`).join('')}

      <h2>2. Scenario Comparison — Day 0 / Day 1 / Day 2</h2>
      <table class="rptTable"><tr><th>Scenario</th><th>Attendance</th><th>Population</th><th>Governing Item</th><th>Margin</th></tr>
        ${Object.entries(t2Scenarios).map(([key,sr])=>{
          const srItems=[{name:'Lobby Area',margin:sr.areaMargin},{name:'Reception Lanes',margin:sr.laneMargin},{name:'Lifts',margin:sr.liftMargin}];
          const w2=[...srItems].sort((a,b)=>a.margin-b.margin)[0];
          const active=key===s.attendanceScenario;
          return `<tr${active?' class="rptHl"':''}><td>${active?'▶ ':''}${escapeHtml(ATTENDANCE_SCENARIOS[key].label)}</td><td>${fmt(sr.attendanceRate,0)}%</td><td>${fmt(sr.designPopulation*sr.attendanceRate/100,0)}</td><td>${escapeHtml(w2.name)}</td><td>${rptBadge(w2.margin)}</td></tr>`;
        }).join('')}
      </table>

      ${rptPageBreakHTML(format)}
      <h2>3. Key Inputs</h2>
      <table class="rptTable"><tr><th>Parameter</th><th>Value</th></tr>
        <tr><td>Total Headcount</td><td>${fmt(r.designPopulation)} people</td></tr>
        <tr><td>Arrival Peak Time</td><td>${formatClock(s.arrivalPeakTimeThumb)}</td></tr>
        <tr><td>% Peak Hour / % Busiest 15-min</td><td>${fmt(s.peakHourPct)}% / ${fmt(s.sub15Pct)}%</td></tr>
        <tr><td>Target Density</td><td>${fmt(s.densityTarget)} sf/person</td></tr>
        <tr><td>Lane Throughput</td><td>${fmt(s.laneRate)} ppl/min/lane</td></tr>
        <tr><td>Floors Served / Lift Banks</td><td>${fmt(s.buildingFloors)} floors, ${fmt(s.liftBankCount)} bank${s.liftBankCount>1?'s':''}</td></tr>
        <tr><td>Passenger / Fire / Jump Lifts</td><td>${fmt(s.actualPassengerLifts)} / ${fmt(s.actualFireLifts)} / ${fmt(s.actualJumpLifts)}</td></tr>
        <tr><td>Derived Elevator Ratio</td><td>1 per ${fmt(r.elevatorRatio,0)} people (RTT \u2248 ${fmt(r.rttThumb)}s from floor count)</td></tr>
      </table>

      <h2>4. Required vs. Actual</h2>
      <table class="rptTable"><tr><th>Item</th><th>Required</th><th>Actual</th><th>Margin</th></tr>
        ${items.map(it=>`<tr><td>${escapeHtml(it.name)}</td><td>${fmt(it.required)} ${it.unit}</td><td>${fmt(it.actual)} ${it.unit}</td><td>${rptBadge(it.margin)}</td></tr>`).join('')}
      </table>
      <div class="rptCallout">Thumb-rule estimate \u2014 a conservative simplification of the full parametric model in Tab 01. Jump lifts carry basement parking arrivals to reception and are excluded from the elevator ratio above, since they serve a different population and a much shorter trip.</div>

      ${rptPageBreakHTML(format)}
      ${buildScenarioDetailSectionTab2('5. Day 0 \u2014 Full Detail (Design / Max Capacity)', t2Scenarios.day0, s, format)}

      ${rptPageBreakHTML(format)}
      ${buildScenarioDetailSectionTab2('6. Day 1 \u2014 Full Detail (Average Attendance)', t2Scenarios.day1, s, format)}

      ${rptPageBreakHTML(format)}
      ${buildScenarioDetailSectionTab2('7. Day 2 \u2014 Full Detail (Peak Attendance)', t2Scenarios.day2, s, format)}

      ${rptPageBreakHTML(format)}
      <h2>8. Assumptions &amp; Data Provenance</h2>
      <p style="font-size:11.5px;color:#666">${t2GuidelineCount} of ${t2ProvRows.length} core inputs are still on guideline defaults \u2014 review before treating this as a final estimate.</p>
      <table class="rptTable"><tr><th>Parameter</th><th>Value Used</th><th>Source</th></tr>${t2ProvRows.join('')}</table>

      ${rptPageBreakHTML(format)}
      ${rptSignOff(s.preparedBy)}
      ${rptFootHTML('Building Traffic Flow Analyser \u00b7 '+proj, 'Generated '+dateStr, format)}
    </div>`;
    return html;
  }
}

function buildScenarioDetailSectionTab2(sectionLabel,sr,s,format){
  const srItems=[
    {name:'Lobby Area', required:sr.requiredArea, actual:s.lobbyArea, unit:'sf', margin:sr.areaMargin},
    {name:'Reception Lanes', required:sr.requiredLanes, actual:s.actualLanes, unit:'lanes', margin:sr.laneMargin},
    {name:'Lifts', required:sr.requiredLifts, actual:sr.actualMainLifts, unit:'lifts', margin:sr.liftMargin},
  ];
  const w2=[...srItems].sort((a,b)=>a.margin-b.margin)[0];
  const chartHtml = format==='pdf'? embedSvgChart(drawDualAreaChart,{bins:sr.dayProfile.bins,width:640,height:190}) : '<p class="note" style="font-size:10.5px;color:#888">Chart image available in the PDF export.</p>';
  return `<h2>${escapeHtml(sectionLabel)}</h2>
    ${rptStatRow([
      {num:fmt(sr.designPopulation*sr.attendanceRate/100,0), unit:'people', label:'Population', desc:`${fmt(sr.attendanceRate,0)}% attendance`},
      {num:fmt(sr.lambda,1), unit:'ppl/min', label:'Peak arrival rate', desc:''},
      {num:(w2.margin>=0?'+':'')+fmt(w2.margin,1), unit:'%', label:'Governing margin', desc:w2.name, warn:w2.margin<0},
    ], format)}
    <table class="rptTable"><tr><th>Item</th><th>Required</th><th>Actual</th><th>Margin</th></tr>
      ${srItems.map(it=>`<tr><td>${escapeHtml(it.name)}</td><td>${fmt(it.required)} ${it.unit}</td><td>${fmt(it.actual)} ${it.unit}</td><td>${rptBadge(it.margin)}</td></tr>`).join('')}
    </table>
    ${chartHtml}`;
}

function exportPDF(tab){
  if(!(tab==='tab1'?t1Ready():t2Ready())){ setSessionNote('Enter the project data first — the report needs real inputs.',true); return; }
  document.getElementById('printSheet').innerHTML = buildReportHTML(tab,'full','pdf');
  window.print();
}
function exportSummary(tab){
  if(!(tab==='tab1'?t1Ready():t2Ready())){ setSessionNote('Enter the project data first — the report needs real inputs.',true); return; }
  document.getElementById('printSheet').innerHTML = buildReportHTML(tab,'summary','pdf');
  window.print();
}
