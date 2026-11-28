/* ============================================================
   DAILY TRAFFIC PROFILE — arrival curve overlaid with departure
   curve on a real clock, with automatic overlap ("common peak")
   detection. Both curves are the same trapezoid shape (calibrated
   to Peak Hour Volume & PHF); departure uses a lower effective PHF
   because egress is typically burstier than arrival.
============================================================ */
function computeTrapezoidParams(PHV,phf){
  const V15=PHV/(4*phf);
  const hTop=V15/15; // people/min at the busiest 15-min
  let hBase=(PHV-15*hTop-22.5*hTop)/22.5;
  hBase=Math.max(hBase, hTop*0.05);
  const shoulder=hBase*0.35;
  return {hTop,hBase,shoulder};
}
function trapezoidValueAt(relMin,p){
  const at=Math.abs(relMin);
  if(at<=7.5) return p.hTop;
  if(at<=30) return p.hTop + (p.hBase-p.hTop)*((at-7.5)/22.5);
  if(at<=45) return p.hBase + (p.shoulder-p.hBase)*((at-30)/15);
  return p.shoulder*0.5;
}
function buildDayProfile(s){
  const population = s.population??9000;
  const mix = (s.shiftMix && s.shiftMix.length) ? s.shiftMix : [{shiftKey:s.shiftPreset||'general_india', pct:100}];
  const totalPct = mix.reduce((sum,m)=>sum+(m.pct??100),0) || 100;
  const singleShift = mix.length===1;

  const shiftCurves = mix.map(m=>{
    const preset = SHIFT_PRESETS[m.shiftKey] || SHIFT_PRESETS.general_india;
    const popShare = population * ((m.pct??100)/totalPct);
    // Single shift: respect the user's own PHF-mode / peak-hour overrides (unchanged prior behavior).
    // Multiple shifts: each shift uses its own preset's timing & PHF — no per-shift override UI.
    const peakHourPct = singleShift ? (s.peakHourPct??preset.peakHourPct) : preset.peakHourPct;
    const phf = singleShift ? getEffectivePHF(s) : preset.phf;
    const st = shiftTimes(m, s, singleShift);
    const arrivalPeakTime = st.arr;
    const hoursToDeparturePeak = st.hrs;

    const PHV = popShare * (peakHourPct/100);
    const arrParams = computeTrapezoidParams(PHV, phf);
    const depPHF = clamp(phf*0.78, 0.40, 0.95);
    const depParams = computeTrapezoidParams(PHV, depPHF);
    return {start:arrivalPeakTime, end:arrivalPeakTime+hoursToDeparturePeak, arrParams, depParams, label:shiftLabel(m,s,singleShift), PHV, popShare};
  });

  let winStart=Infinity, winEnd=-Infinity;
  shiftCurves.forEach(sc=>{ winStart=Math.min(winStart, sc.start-1.25); winEnd=Math.max(winEnd, sc.end+1.25); });

  const bins=[];
  for(let t=winStart;t<=winEnd+1e-6;t+=5/60){
    let totalArr=0, totalDep=0;
    shiftCurves.forEach(sc=>{
      const relArr=(t-sc.start)*60, relDep=(t-sc.end)*60;
      totalArr += Math.max(trapezoidValueAt(relArr,sc.arrParams),0);
      totalDep += Math.max(trapezoidValueAt(relDep,sc.depParams),0);
    });
    bins.push({t, arrival:totalArr, departure:totalDep});
  }
  const PHV = shiftCurves.reduce((sum,sc)=>sum+sc.PHV,0);
  return {bins, shiftCurves, PHV,
    start: shiftCurves[0].start, end: shiftCurves[0].end,
    multiShift: !singleShift};
}
function analyzeOverlap(bins){
  let maxOverlap=0;
  bins.forEach(b=>{ const o=Math.min(b.arrival,b.departure); if(o>maxOverlap) maxOverlap=o; });
  const bigPeak=Math.max(...bins.map(b=>Math.max(b.arrival,b.departure)));
  const significant = maxOverlap > bigPeak*0.08;
  let windowStart=null, windowEnd=null;
  if(significant){
    const thresh=maxOverlap*0.4;
    bins.forEach(b=>{ const o=Math.min(b.arrival,b.departure); if(o>=thresh){ if(windowStart===null) windowStart=b.t; windowEnd=b.t; } });
  }
  return {maxOverlap,significant,windowStart,windowEnd,bigPeak};
}

/* ============================================================
   PHF — either typed/preset directly, or calculated from a
   4-quarter arrival split (PHF = 1 / (4 × busiest-quarter fraction))
============================================================ */
function getEffectivePHF(s){
  if(s.phfMode==='derived'){
    const q1=s.q1??20, q2=s.q2??35, q3=s.q3??30, q4=s.q4??15;
    const sum=q1+q2+q3+q4;
    const maxQ=Math.max(q1,q2,q3,q4);
    if(sum<=0) return 0.5;
    return clamp(1/(4*(maxQ/sum)), 0.25, 1.0);
  }
  return s.phf??0.70;
}

/* ============================================================
   RTT — either typed directly, or derived from floors served,
   floor height, car speed, door time, and car capacity.
   RTT = 2·H·tv + (S+1)·ts + 2·P·tp   (simplified planning-stage form)
============================================================ */
function deriveRTT(bank){
  const N=Math.max(bank.floors??12,2);
  const CC=bank.carCapacity??13;
  const P=CC*0.8; // practical passengers per trip
  const S=N*(1-Math.pow(1-1/N,P)); // expected probable stops
  const H=N*0.8; // simplified expected highest reversal floor (planning-stage approximation)
  const floorHeight=bank.floorHeight??3.6, carSpeed=bank.carSpeed??2.0, doorTime=bank.doorTime??8;
  const tv=floorHeight/Math.max(carSpeed,0.1); // sec per floor
  const tp=1.2; // sec per passenger, fixed
  return 2*H*tv + (S+1)*doorTime + 2*P*tp;
}
function getBankRTT(bank){ return bank.rttMode==='derived' ? deriveRTT(bank) : (bank.rtt??120); }
function getBankPopulation(bank,ctx){
  if(bank.popMode==='carbike') return ctx.carPeople+ctx.bikePeople;
  if(bank.popMode==='custom') return Math.max(bank.customPop??1000,1);
  return ctx.population*((bank.popPct??100)/100);
}
function getBankLambda(bank,ctx){
  if(bank.popMode==='carbike') return ctx.lambdaTotal*ctx.bypassFraction;
  if(bank.popMode==='custom') return ctx.lambdaTotal*Math.min((bank.customPop??1000)/Math.max(ctx.population,1),1);
  return ctx.lambdaTotal*((bank.popPct??100)/100);
}
function computeBank(bank,ctx){
  const passengerLifts=bank.passengerLifts??8, fireLifts=bank.fireLifts??2, carCapacity=bank.carCapacity??13, targetHC5=bank.targetHC5??13;
  const totalLifts=passengerLifts+fireLifts;
  const rtt=Math.max(getBankRTT(bank),10);
  const population=getBankPopulation(bank,ctx);
  const lambdaBank=getBankLambda(bank,ctx);
  const interval=rtt/Math.max(totalLifts,1);
  const hc5=(100*totalLifts*carCapacity*300)/(rtt*Math.max(population,1));
  const bankCapacity=(totalLifts*carCapacity*60)/rtt; // ppl/min
  const rho=lambdaBank/bankCapacity;
  const marginHC=((hc5-targetHC5)/targetHC5)*100;
  const marginInterval=((30-interval)/30)*100;
  const marginHC5Combined=Math.min(marginHC,marginInterval);
  const marginRealtime=((bankCapacity-lambdaBank)/bankCapacity)*100;
  return {name:bank.name,totalLifts,rtt,population,lambdaBank,interval,hc5,bankCapacity,rho,
          marginHC,marginInterval,marginHC5Combined,marginRealtime};
}

/* ============================================================
   TAB 1 — CALCULATION
============================================================ */
function computeTab1(rawS){
  const s=withGuides(rawS,T1_GROUPS);
  s.losTarget = s.losTarget ?? LOS_SELECT_DEFAULT;
  const attendanceRate = rawS.attendanceScenario==='day0' ? 100
    : rawS.attendanceScenario==='day1' ? (rawS.avgAttendancePct??(INDUSTRY_PRESETS[rawS.industryPreset]||{}).avgAttendancePct??75)
    : (rawS.peakAttendancePct??(INDUSTRY_PRESETS[rawS.industryPreset]||{}).peakAttendancePct??85);
  s.population = s.population*(attendanceRate/100);
  const carPeople=(s.carSpaces*s.carOcc)*(attendanceRate/100), bikePeople=(s.bikeSpaces*s.bikeOcc)*(attendanceRate/100);
  const otherPeople=Math.max(0,s.population-carPeople-bikePeople);

  const dp=buildDayProfile(s); // single source of truth for arrival timing, single- or multi-shift
  const lambdaTotal=Math.max(...dp.bins.map(b=>b.arrival));
  const PHV=dp.PHV;
  const V15=lambdaTotal*15;

  // A bank whose population is "car + two-wheeler arrivals" can optionally badge in at that bank
  // (bypassing the reception queue) while still physically routing through the lobby otherwise.
  const bypassFraction = s.population>0 ? clamp((carPeople+bikePeople)/s.population,0,1) : 0;
  const banks = (s.liftBanks&&s.liftBanks.length) ? s.liftBanks : [{name:'Main Passenger Bank',passengerLifts:8,fireLifts:2,carCapacity:13,rttMode:'direct',rtt:120,floors:12,floorHeight:3.6,carSpeed:2.0,doorTime:8,popMode:'pct',popPct:100,customPop:1000,bypassReception:false,targetHC5:13}];
  const anyBypass = banks.some(b=>b.popMode==='carbike'&&b.bypassReception);
  const lambda = anyBypass ? lambdaTotal*(1-bypassFraction) : lambdaTotal; // reception-bound rate

  const mu=s.serviceRate, c=s.lanes;
  const a=lambda/mu, rho=a/c;
  const erl=erlangC(a,c);
  let Wq=0,W=0,Lservice=0;
  const stable=erl.stable;
  if(stable){ Wq=erl.Pwait/(c*mu-lambda); W=Wq+1/mu; Lservice=lambda*W; }
  const lingerMin=s.lingerTime/60;
  const Llinger=lambda*lingerMin;
  const Ltotal= stable ? (Lservice+Llinger) : Infinity;

  const density= stable ? s.lobbyArea/Ltotal : 0;
  const occupantLoadMax=Math.floor(s.lobbyArea/s.codeOLF);
  const requiredEgressWidth=occupantLoadMax*s.egressWidthFactor;
  const egressMargin=((s.availableEgressWidth-requiredEgressWidth)/s.availableEgressWidth)*100;

  // Optional metric (mm/person) egress check — stair & corridor/door width factors, rounded to 500mm modules, 2m minimum.
  let metricEgress=null;
  if(rawS.metricEgressEnabled){
    const stairFactor=rawS.stairWidthFactor??10;
    const corridorFactor=rawS.corridorWidthFactor??6.5;
    const cls=(typeof OLF_CLASSIFICATIONS!=='undefined')?OLF_CLASSIFICATIONS.find(c=>c.value===(OLF_LEGACY[rawS.olfClassification]||rawS.olfClassification)):null;
    const isAssembly=cls?cls.assembly:true, E=NBCS.exit;
    const minStair=isAssembly&&occupantLoadMax>=E.assemblySmallPersons?E.minStairAssemblyMm:E.minStairMm;
    const minDoor=isAssembly?E.minDoorAssemblyMm:E.minDoorMm;
    const requiredStairWidth=Math.max(nbcsRoundWidth(occupantLoadMax*stairFactor),minStair);
    const requiredCorridorWidth=Math.max(nbcsRoundWidth(occupantLoadMax*corridorFactor),minDoor);
    const availStair=rawS.availableStairWidth, availCorr=rawS.availableCorridorWidth;
    const marginStair = availStair!=null ? ((availStair-requiredStairWidth)/availStair)*100 : null;
    const marginCorr = availCorr!=null ? ((availCorr-requiredCorridorWidth)/availCorr)*100 : null;
    metricEgress={minStair,minDoor,isAssembly,stairFactor,corridorFactor,requiredStairWidth,requiredCorridorWidth,availStair,availCorr,marginStair,marginCorr,fireDoorWidth:rawS.fireDoorWidth};
  }

  // Vertical transport — one or more independent lift banks (main passenger, basement jump lift, ...)
  const ctx={population:s.population,carPeople,bikePeople,lambdaTotal,bypassFraction};
  const bankResults = banks.map(b=>computeBank(b,ctx));

  const marginReception=((c*mu-lambda)/(c*mu))*100;
  const marginDensity= stable ? ((density-s.losTarget)/s.losTarget)*100 : -100;
  const marginCode= stable ? ((occupantLoadMax-Ltotal)/occupantLoadMax)*100 : -100;
  const marginEgress=egressMargin;

  const checks=[
    {name:'Reception / Turnstiles',margin:marginReception,detail:`${fmt(c*mu)} ppl/min capacity vs ${fmt(lambda,1)} ppl/min demand`},
    {name:'Lobby Density (LOS)',margin:marginDensity,detail: stable? `${fmt(density,1)} sf/person actual vs ${fmt(s.losTarget,1)} target`:'queue unstable'},
    {name:'Code Occupant Load',margin:marginCode,detail: stable? `${fmt(Ltotal)} at peak vs ${fmt(occupantLoadMax)} legal max`:'queue unstable'},
    {name:'Egress Width',margin:marginEgress,detail:`${fmt(s.availableEgressWidth)} in available vs ${fmt(requiredEgressWidth)} in required`},
  ];
  bankResults.forEach(br=>{
    checks.push({name:`${br.name} — HC5%`,margin:br.marginHC5Combined,detail:`HC5 ${fmt(br.hc5,1)}% · interval ${fmt(br.interval,1)}s`});
    checks.push({name:`${br.name} — Real-time Queue`,margin:br.marginRealtime,detail:`${fmt(br.bankCapacity,1)} ppl/min capacity vs ${fmt(br.lambdaBank,1)} ppl/min arriving`});
  });
  if(metricEgress){
    if(metricEgress.marginStair!=null) checks.push({name:'Staircase Width (metric)',margin:metricEgress.marginStair,detail:`${fmt(metricEgress.availStair)}mm available vs ${fmt(metricEgress.requiredStairWidth)}mm required`});
    if(metricEgress.marginCorr!=null) checks.push({name:'Corridor/Door Width (metric)',margin:metricEgress.marginCorr,detail:`${fmt(metricEgress.availCorr)}mm available vs ${fmt(metricEgress.requiredCorridorWidth)}mm required`});
  }
  checks.sort((x,y)=>x.margin-y.margin);

  return {carPeople,bikePeople,otherPeople,PHV,V15,lambda,lambdaTotal,bypassFraction,anyBypass,a,c,mu,rho,erl,Wq,W,Lservice,Llinger,Ltotal,stable,attendanceRate,designPopulation:rawS.population??9000,dayProfile:dp,
          density,occupantLoadMax,requiredEgressWidth,egressMargin,bankResults,metricEgress,
          marginReception,marginDensity,marginCode,marginEgress,checks};
}

/* ============================================================
   TAB 2 — CALCULATION (thumb rule)
============================================================ */
function buildDayProfileTab2(s){
  const population=s.population??9000;
  const peakHourPct=s.peakHourPct??70, sub15Pct=s.sub15Pct??30;
  const start=s.arrivalPeakTimeThumb??9.0, hoursToDep=s.hoursToDeparturePeakThumb??9.0;
  const PHV=population*(peakHourPct/100);
  const effPHF=100/(4*sub15Pct); // equivalent PHF implied by the busiest-15-min percentage
  const arrParams=computeTrapezoidParams(PHV,effPHF);
  const depPHF=clamp(effPHF*0.78,0.40,0.95);
  const depParams=computeTrapezoidParams(PHV,depPHF);
  const end=start+hoursToDep;
  const winStart=start-1.25, winEnd=end+1.25;
  const bins=[];
  for(let t=winStart;t<=winEnd+1e-6;t+=5/60){
    const relArr=(t-start)*60, relDep=(t-end)*60;
    bins.push({t, arrival:Math.max(trapezoidValueAt(relArr,arrParams),0), departure:Math.max(trapezoidValueAt(relDep,depParams),0)});
  }
  return {bins,start,end,PHV};
}

function computeTab2(rawS){
  const s=withGuides(rawS,T2_GROUPS);
  const attendanceRate = rawS.attendanceScenario==='day0' ? 100
    : rawS.attendanceScenario==='day1' ? (rawS.avgAttendancePct??75)
    : (rawS.peakAttendancePct??85);
  s.population = s.population*(attendanceRate/100);
  const designPopulation = rawS.population??9000;
  const PHV=s.population*(s.peakHourPct/100);
  const V15=PHV*(s.sub15Pct/100);
  const lambda=V15/15;
  const requiredArea=V15*s.densityTarget;
  const areaMargin=((s.lobbyArea-requiredArea)/s.lobbyArea)*100;
  const requiredLanes=Math.ceil(lambda/s.laneRate);
  const laneCapacity=s.actualLanes*s.laneRate;
  const laneMargin=((laneCapacity-lambda)/laneCapacity)*100;

  // Elevator ratio derived from floor count (→ RTT thumb-band) and HC5% target, rather than assumed flat.
  const N=Math.max(s.buildingFloors,2);
  let rttThumb;
  if(N<=6) rttThumb=75;
  else if(N<=15) rttThumb=110;
  else if(N<=30) rttThumb=155;
  else rttThumb=200;
  const CC_PRACTICAL=13*0.8; // standard 13-person car, 80% practical loading — fixed thumb-rule assumption
  const elevatorRatio=(100*CC_PRACTICAL*300)/(rttThumb*s.targetHC5Thumb);

  const actualMainLifts=s.actualPassengerLifts+s.actualFireLifts; // fire lifts count in normal operation
  const requiredLifts=Math.ceil(s.population/elevatorRatio);
  const liftMargin=((actualMainLifts-requiredLifts)/Math.max(actualMainLifts,1))*100;
  const liftsPerBank=actualMainLifts/Math.max(s.liftBankCount,1);
  const requiredPerBank=requiredLifts/Math.max(s.liftBankCount,1);

  const dayProfile=buildDayProfileTab2(s);

  return {PHV,V15,lambda,requiredArea,areaMargin,requiredLanes,laneCapacity,laneMargin,
          rttThumb,elevatorRatio,actualMainLifts,requiredLifts,liftMargin,liftsPerBank,requiredPerBank,dayProfile,attendanceRate,designPopulation};
}
