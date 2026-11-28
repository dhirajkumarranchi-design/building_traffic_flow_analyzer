/* ============================================================
   ANALYST INSIGHTS — generated live from current inputs
============================================================ */
function insightIcon(sev){
  const colors={red:'#d64545',amber:'#c27a1a',green:'#2f9e6a',info:'#3b5bdb'};
  const c=colors[sev]||colors.info;
  return `<svg viewBox="0 0 20 20"><circle cx="10" cy="10" r="9" fill="${c}" opacity="0.14"/><circle cx="10" cy="10" r="4" fill="${c}"/></svg>`;
}

function renderInsights(insights){
  return `<div class="card"><div class="insightsHead"><h4>Insights</h4><span class="byline">Auto-generated from current inputs</span></div>
    ${insights.map(i=>`<div class="insightCard ${i.sev}"><div class="icon">${insightIcon(i.sev)}</div><div class="body"><b>${i.title}</b><p>${i.text}</p></div></div>`).join('')}
  </div>`;
}

function generateInsightsTab1(r,s,dp,ov){
  const insights=[];
  const worst=r.checks[0], second=r.checks[1];

  insights.push({sev:marginBand(worst.margin), title:'Governing System — '+worst.name,
    text:plainLanguageSummary(worst,r,s)});

  const totalLiftCount = r.bankResults.reduce((sum,b)=>sum+b.totalLifts,0);
  const popPerLift = totalLiftCount>0 ? s.population/totalLiftCount : Infinity;
  let liftBand;
  if(popPerLift<=130) liftBand='within Grade-A / prestige office range (1 per 100\u2013130)';
  else if(popPerLift<=200) liftBand='within standard commercial office range (1 per 150\u2013200)';
  else if(popPerLift<=300) liftBand='within lower-grade / cost-driven range (1 per 200\u2013300)';
  else liftBand='below even lower-grade benchmarks (worse than 1 per 300)';
  insights.push({sev: popPerLift>300?'red':(popPerLift>200?'amber':'green'), title:'Vertical Transport Loading',
    text:`Across ${r.bankResults.length} lift bank${r.bankResults.length>1?'s':''} totalling ${fmt(totalLiftCount)} lifts for ${fmt(s.population)} people, this building runs roughly 1 lift per ${fmt(popPerLift,0)} people \u2014 ${liftBand}.`});

  r.bankResults.forEach(br=>{
    insights.push({sev:marginBand(Math.min(br.marginHC5Combined,br.marginRealtime)), title:`Lift Bank — ${br.name}`,
      text:`${fmt(br.totalLifts)} lifts (RTT ${fmt(br.rtt,0)}s) serving ${fmt(br.population,0)} people: HC5% is ${fmt(br.hc5,1)}% (margin ${br.marginHC5Combined>=0?'+':''}${fmt(br.marginHC5Combined,1)}%). Measured in real time, it can clear ${fmt(br.bankCapacity,1)} ppl/min against ${fmt(br.lambdaBank,1)} ppl/min arriving (margin ${br.marginRealtime>=0?'+':''}${fmt(br.marginRealtime,1)}%) \u2014 ${br.marginRealtime<0?'a queue that keeps growing at peak':'keeping pace in real time'}.`});
  });

  insights.push({sev:marginBand(r.marginReception), title:'Reception Throughput',
    text: r.stable
      ? `At ${fmt(r.rho*100,0)}% utilization, the average wait is only ${fmt(r.Wq*60,1)} seconds \u2014 parallel lanes absorb burstiness well even when busy. ${r.rho>0.85? 'That said, utilization above 85% leaves little slack for an above-average burst \u2014 a delayed shuttle unloading all at once will queue quickly.':'There is comfortable headroom at this lane count.'}`
      : `Arrivals (${fmt(r.lambda,1)} ppl/min) exceed total lane capacity (${fmt(r.c*r.mu,1)} ppl/min) \u2014 the queue has no steady state and grows for as long as the peak lasts. This is the most urgent fix in the model.`});

  if(r.stable){
    let losRead;
    if(r.density>=13) losRead='LOS A \u2014 free circulation, effectively uncrowded';
    else if(r.density>=10) losRead='LOS B \u2014 adequate space, occasional minor conflicts';
    else if(r.density>=7) losRead='LOS C \u2014 comfortable standing, some restriction to flow';
    else if(r.density>=3) losRead='LOS D \u2014 limited flow, personal space compromised';
    else losRead='LOS E/F \u2014 crowded, uncomfortably tight';
    insights.push({sev: r.density>=7?'green':(r.density>=3?'amber':'red'), title:'Crowd Density at Peak',
      text:`Roughly ${fmt(r.Ltotal,0)} people occupy the lobby at any instant during peak \u2014 ${fmt(r.density,1)} sf/person, reading as ${losRead}. Floor area is rarely the binding constraint in practice, and that holds here${worst.name==='Lobby Density (LOS)'?', though in this configuration it is the tightest system.':'.'}`});
  }

  insights.push({sev: ov.significant?'amber':'green', title:'Daily Traffic Pattern',
    text: ov.significant
      ? `${dp.multiShift?`Across the ${dp.shiftCurves.length} shifts combined, arrival`:'Arrival'} and departure overlap around ${formatClock(ov.windowStart)}\u2013${formatClock(ov.windowEnd)}, with roughly ${fmt(ov.maxOverlap,1)} ppl/min moving in each direction at once. This bidirectional pattern is harder on a lobby than either flow alone \u2014 physically separating entry and exit paths during this window would help.`
      : dp.multiShift
        ? `Across the ${dp.shiftCurves.length} shifts combined (${dp.shiftCurves.map(sc=>sc.label).join(', ')}), arrival and departure peaks stay well separated \u2014 no bidirectional crush at the modeled shift timings.`
        : `Arrival (${formatClock(dp.start)}) and departure (${formatClock(dp.end)}) peaks are well separated \u2014 the lobby runs two independent one-way rushes rather than a continuous bidirectional load.`});

  insights.push({sev:'info', title:'Where to Focus Next',
    text: worst.margin<0
      ? `${worst.name} is the system to fix first \u2014 it is already failing at the modeled peak.${second? ' Once resolved, '+second.name+' becomes the next tightest system at '+(second.margin>=0?'+':'')+fmt(second.margin,1)+'% margin.':''}`
      : `No system is currently failing. ${worst.name} has the least headroom at ${worst.margin>=0?'+':''}${fmt(worst.margin,1)}% \u2014 worth monitoring if headcount or shift patterns grow.`});

  return insights;
}

function generateInsightsTab2(items,s,r){
  const insights=[];
  const worst=[...items].sort((a,b)=>a.margin-b.margin)[0];
  insights.push({sev:marginBand(worst.margin), title:'Thumb-Rule Governing Item \u2014 '+worst.name,
    text:`Required ${fmt(worst.required)} ${worst.unit} vs. actual ${fmt(worst.actual)} ${worst.unit} \u2014 a ${worst.margin>=0?'+':''}${fmt(worst.margin,1)}% margin. ${worst.margin<0? 'This is a shortfall under even the more conservative thumb-rule method \u2014 worth treating as a priority check in Tab 01.':'This clears the conservative thumb-rule bar comfortably.'}`});

  insights.push({sev:'info', title:'How This Compares to the Full Model',
    text:`Thumb-rule area requirements are typically higher than the queueing model in Tab 01, since this method assumes the entire 15-minute arrival volume is present in the lobby simultaneously. Treat this as a conservative upper bound, not a like-for-like comparison.`});

  const liftRatio=r.elevatorRatio;
  let band = liftRatio<=130?'Grade-A range':(liftRatio<=200?'standard commercial range':(liftRatio<=300?'lower-grade range':'below typical benchmarks entirely'));
  insights.push({sev: marginBand(r.liftMargin), title:'Elevator Loading (Rule of Thumb)',
    text:`With ${fmt(s.buildingFloors)} floors served, the derived RTT is \u2248${fmt(r.rttThumb)}s, giving a ratio of 1 lift per ${fmt(liftRatio,0)} people \u2014 ${band}. ${fmt(r.actualMainLifts)} passenger+fire lifts across ${fmt(s.liftBankCount)} bank${s.liftBankCount>1?'s':''} (\u2248${fmt(r.liftsPerBank,1)}/bank) against a requirement of ${fmt(r.requiredLifts)} (\u2248${fmt(r.requiredPerBank,1)}/bank).${s.actualJumpLifts>0?` ${fmt(s.actualJumpLifts)} jump lift(s) carry basement parking arrivals to reception and are excluded from this ratio \u2014 model them independently in Tab 01\u2019s Lift Banks.`:''}`});

  return insights;
}
