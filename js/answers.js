/* ============================================================
   DESIGN ANSWERS — the five questions a designer asks, answered
   directly from the simulation (and from the plan when loaded).
     1. Are the turnstiles / speed gates enough?
     2. How much queuing space is needed at peak?
     3. Is the current area enough?
     4. Where is the bottleneck? Are the jump lifts enough?
     5. Up to where should queuing space be provided?
   Queue space uses Fruin LOS C/D: 1.0 m² per standing person
   plus 25% for circulation = 1.25 m² per queuing person.
============================================================ */
const ANSWER_MAX_DEPTH_M=20;
const QUEUE_M2_PER_PERSON=1.25;
const LANE_WIDTH_M=0.9;          // typical speed-gate lane incl. cabinet, used when no plan is loaded
const CAR_FRONTAGE_M=2.3;        // typical lift door + wall module, used when no plan is loaded
const SF_PER_M2=10.7639;
const ANSWER_CACHE=new Map();

function fmtArea(m2){ return `${fmt(m2,0)} m² <span class="muted">(${fmt(m2*SF_PER_M2,0)} sf)</span>`; }
function sevRank(g){ return g==='red'?2:g==='amber'?1:0; }

// Fewest lanes (per cluster) that still rate "Good" — searched with the simulation itself.
function minLanesForGood(s,res){
  const base=res.lanes, k=res.idx;
  const ok=(lanes)=>simGrade(simulateMorning(s,{extraLanes:lanes-base,extraLanesAt:k},8,false).res.gates[k])==='green';
  let lo=0, hi=base;
  if(!ok(hi)){ // need more
    let step=1; while(hi<base+40 && !ok(hi)){ lo=hi; hi=Math.min(base+40,hi+step); step*=2; }
    if(!ok(hi)) return null;
  }
  while(hi-lo>1){ const mid=(lo+hi)>>1; if(mid<1){ lo=mid; continue; } if(ok(mid)) hi=mid; else lo=mid; }
  return Math.max(hi,1);
}
// Fewest jump lifts that rate "Good".
function jumpLiftsForGood(s,res){
  const base=res.cars;
  const ok=(cars)=>simGrade(simulateMorning(s,{extraJump:cars-base},8,false).res.jump)==='green';
  if(ok(base)){ let lo=0, hi=base; while(hi-lo>1){ const mid=(lo+hi)>>1; if(mid>=1&&ok(mid)) hi=mid; else lo=mid; } return Math.max(hi,1); }
  let hi=base+1; while(hi<base+20 && !ok(hi)) hi++;
  return ok(hi)?hi:null;
}
// Peak 15-minute arrival rate (people/min) from the demand curve.
function peak15Rate(M){
  let best=0;
  for(let t=M.Tw0;t<M.Tw1;t+=60){ let sum=0; for(let k=0;k<15;k++) sum+=M.lam(t+k*60+30)*60; best=Math.max(best,sum/15); }
  return best;
}

// geom (optional, from the plan): {gateWidthM:[per cluster], gateDepthM:[per cluster], bankWidthM:[per bank], bankDepthM:[per bank], lobbyM2}
function designAnswers(s,sim,geom){
  const key=simCacheKey(s,{geom},sim.runs)+'A';
  if(ANSWER_CACHE.has(key)) return ANSWER_CACHE.get(key);
  geom=geom||{};
  const r=computeTab1(s), eff=withGuides(s,T1_GROUPS), M=sim.M, G=sim.res.gates, B=sim.res.banks, Jr=sim.res.jump;
  const A=[];
  const banksRaw=(s.liftBanks&&s.liftBanks.length)?s.liftBanks:[{}];

  // Q1 — turnstiles
  {
    const rows=G.map((g,k)=>{ const grade=simGrade(g), need=minLanesForGood(s,g); return {g,grade,need}; });
    const worst=rows.reduce((a,b)=>sevRank(b.grade)>sevRank(a.grade)?b:a);
    const okAll=rows.every(x=>x.grade==='green');
    const lam=peak15Rate(M)*(M.jump?1:(r.anyBypass?1-r.bypassFraction:1));
    const cap=M.rec.c*(60/M.rec.meanSec);
    const util=lam/cap*100;
    const head = okAll ? `Yes — ${fmt(M.rec.c)} lane${M.rec.c>1?'s are':' is'} enough` : `No — ${escapeHtml(worst.g.name)} is short`;
    const detail = rows.map(x=>`${G.length>1?escapeHtml(x.g.name.replace('Turnstiles — ',''))+': ':''}${x.g.lanes} lanes, 95% wait under ${fmtWait(x.g.p95.p50)}, minimum for “Good”: <b>${x.need??'more than +40'} lane${x.need===1?'':'s'}</b>`).join('<br>')
      + `<br><span class="muted">Peak 15-min demand ${fmt(lam,0)} people/min against ${fmt(cap,0)}/min capacity (${fmt(util,0)}% busy).</span>`;
    const codeNote=`<div class="codeNote"><b>Code:</b> turnstiles do not count as exit width; a hinged door of the required width must be within 3 m of them; they must open on fire alarm, power loss or manual release. ${codeTag(NBCS.turnstile.ref)}</div>`;
    A.push({n:1,q:'Are the turnstiles / speed gates enough for this crowd?',head,detail:detail+codeNote,grade:worst.grade});
  }
  // Q2 — queue space needed (design = 8-in-10 worst morning)
  const zones=[];
  G.forEach((g,k)=>zones.push({where:G.length>1?`In front of ${g.name.replace('Turnstiles — ','')} turnstiles`:'In front of the turnstiles',people:g.peak.p90,res:g,kind:'gate',k}));
  B.forEach((b,i)=>{ const lb=(s.liftBanks||[])[i]||{};
    if(lb.doubleDeck){ zones.push({where:`${b.name} lower-deck lobby (ground)`,people:b.peak.p90/2,res:b,kind:'bank',k:i});
      zones.push({where:`${b.name} upper-deck lobby (mezzanine)`,people:b.peak.p90/2,res:b,kind:'mezz',k:i,offPlan:true}); }
    else zones.push({where:`${b.name} lift lobby`,people:b.peak.p90,res:b,kind:'bank',k:i}); });
  if(Jr) zones.push({where:'Jump-lift lobbies at the parking levels',people:Jr.peak.p90,res:Jr,kind:'jump',k:0,offPlan:true});
  zones.forEach(z=>{ z.m2=z.people*QUEUE_M2_PER_PERSON; });
  const gfNeed=zones.filter(z=>!z.offPlan).reduce((a,z)=>a+z.m2,0);
  {
    const detail=zones.map(z=>`${escapeHtml(z.where)}: <b>${fmt(z.people,0)} people → ${fmtArea(z.m2)}</b>`).join('<br>')
      +`<br><span class="muted">Peak queue on a busy morning (8 in 10 mornings are lower) × 1.25 m² per person (Fruin C/D 1.0 m² + 25% circulation).</span>`;
    A.push({n:2,q:'How much space is needed to hold the waiting queue at peak?',head:`About ${fmt(gfNeed,0)} m² on the ground floor${zones.some(z=>z.kind==='mezz')?`, plus ${fmt(zones.filter(z=>z.kind==='mezz').reduce((a,z)=>a+z.m2,0),0)} m² at the mezzanine`:''}${Jr?`, plus ${fmt(zones.find(z=>z.kind==='jump').m2,0)} m² at the parking levels`:''}`,detail,grade:null});
  }
  // Q3 — is the current area enough?
  {
    const lobbyM2=geom.lobbyM2!=null?geom.lobbyM2:(eff.lobbyArea/SF_PER_M2);
    const peopleInLobby=sim.lobby.p90;
    const losM2=(s.losTarget??LOS_SELECT_DEFAULT)/SF_PER_M2;
    const lobbyNeed=Math.max(peopleInLobby*losM2, gfNeed);
    const ok=lobbyNeed<=lobbyM2;
    let zoneLines='';
    if(geom.gateWidthM||geom.bankWidthM){
      zones.filter(z=>!z.offPlan).forEach(z=>{
        const avail = z.kind==='gate' ? (geom.gateWidthM&&geom.gateWidthM[z.k]!=null ? geom.gateWidthM[z.k]*geom.gateDepthM[z.k] : null)
                                      : (geom.bankWidthM&&geom.bankWidthM[z.k]!=null ? geom.bankWidthM[z.k]*geom.bankDepthM[z.k] : null);
        if(avail==null) return;
        z.avail=avail; z.fits=z.m2<=avail;
        zoneLines+=`<br>${escapeHtml(z.where)}: needs ${fmt(z.m2,0)} m², has ${fmt(avail,0)} m² — ${z.fits?'<span class="okTxt">fits</span>':`<span class="badTxt">short by ${fmt(z.m2-avail,0)} m²</span>`}`;
      });
    }
    const zonesShort=zones.some(z=>z.fits===false);
    const grade=!ok?'red':zonesShort?'amber':'green';
    const head = !ok ? `No — the lobby is short by about ${fmt(lobbyNeed-lobbyM2,0)} m²` : zonesShort ? 'Overall yes, but some queue zones are too small' : 'Yes — the lobby has enough area';
    const detail=`Lobby ${fmtArea(lobbyM2)}${geom.lobbyM2!=null?' (measured on the plan)':''}. At peak about ${fmt(peopleInLobby,0)} people are in the lobby; at your LOS target that needs ${fmt(peopleInLobby*losM2,0)} m², and the queues need ${fmt(gfNeed,0)} m².`+zoneLines
      +(geom.gateWidthM?'':`<br><span class="muted">Load a plan in Plan simulation to check each queue zone against the space actually drawn.</span>`);
    A.push({n:3,q:'Is the current area sufficient?',head,detail,grade});
  }
  // Q4 — bottleneck and jump lifts
  {
    const all=[...G,...B,...(Jr?[Jr]:[])];
    const worst=all.reduce((a,b)=>{ const d=sevRank(simGrade(b))-sevRank(simGrade(a)); if(d) return d>0?b:a; return (b.mean.p50>a.mean.p50)?b:a; });
    const wg=simGrade(worst);
    let head = wg==='green' ? 'No bottleneck — every stage rates “Good”' : `The bottleneck is ${escapeHtml(worst.name)}`;
    let detail = all.map(x=>`${escapeHtml(x.name)}: <span class="badge ${simGrade(x)}">${{green:'Good',amber:'Marginal',red:'Poor'}[simGrade(x)]}</span> avg wait ${fmtWait(x.mean.p50)}, longest queue ${fmt(x.peak.p50,0)}`).join('<br>');
    if(Jr){
      const cap=Jr.cars*Jr.Pmax*60/M.jump.rtt(Jr.Pmax), dem=peak15Rate(M)*M.jump.share, need=jumpLiftsForGood(s,Jr);
      const clearMin=Math.max(0,(Jr.clearAt-M.Tw0)/60);
      detail+=`<br><b>Jump lifts:</b> peak demand ${fmt(dem,0)} people/min vs capacity ${fmt(cap,0)}/min (${fmt(dem/cap*100,0)}% busy). Up to ${fmt(Jr.peak.p50,0)} people wait at the parking levels; backlog clears by ${fmtClockSec(Jr.clearAt)}. ${need!=null?`<b>${need} jump lift${need>1?'s':''}</b> needed for “Good” (now ${Jr.cars}).`:'More than +20 jump lifts would be needed — consider ramps / escalators or a second core.'}`;
      if(wg==='green') head+=' — and the jump lifts keep up';
      else if(worst.kind==='jump') head+=' — the jump lifts cannot keep up';
    } else {
      detail+=`<br><span class="muted">Jump lifts are not modelled. Turn them on under “Jump lifts &amp; turnstile clusters” if parking connects by shuttle lifts.</span>`;
    }
    (s.liftBanks||[]).forEach((lb,i)=>{ const br=B[i]; if(!br) return;
      if(lb.doubleDeck&&br.escWait!=null) detail+=`<br>${escapeHtml(br.name)} escalator to the upper-deck lobby: longest wait ${fmtWait(br.escWait)} (${fmt(lb.escRate??ESC_RATE_DEFAULT,0)} people/min).`;
      if(lb.doubleDeck||lb.control==='dcs') detail+=`<br><span class="muted">${escapeHtml(br.name)}: ${lb.doubleDeck?'double-deck':''}${lb.doubleDeck&&lb.control==='dcs'?' + ':''}${lb.control==='dcs'?'destination control':''} is an approximate planning model — confirm with the lift maker's simulation.</span>`; });
    if(Jr) detail+=`<div class="codeNote"><b>Why jump lifts:</b> the code recommends a separate shuttle group from the basements to the main lobby, so that the main lift groups keep their capacity. ${codeTag(NBCS.liftPlacement.ref,'draft')}</div>`;
    A.push({n:4,q:'Where is the bottleneck? Are the jump lifts enough?',head,detail,grade:wg});
  }
  // Q5 — how far the queue reaches
  {
    const lines=[]; let worstG=null;
    zones.filter(z=>!z.offPlan).forEach(z=>{
      let width, measured=false, depthAvail=null;
      if(z.kind==='gate'){ if(geom.gateWidthM&&geom.gateWidthM[z.k]!=null){ width=geom.gateWidthM[z.k]; measured=true; depthAvail=geom.gateDepthM[z.k]; } else width=Math.max(z.res.lanes*LANE_WIDTH_M,1.8); }
      else { if(geom.bankWidthM&&geom.bankWidthM[z.k]!=null){ width=geom.bankWidthM[z.k]; measured=true; depthAvail=geom.bankDepthM[z.k]; } else width=Math.max(z.res.cars*CAR_FRONTAGE_M,2.3); }
      const depth=z.m2/width;
      z.depthM=depth; z.widthM=width;
      const over=depthAvail!=null&&depth>depthAvail;
      if(over) worstG='amber';
      if(depth>ANSWER_MAX_DEPTH_M){ worstG='red'; lines.push(`${escapeHtml(z.where)}: <b>more than ${ANSWER_MAX_DEPTH_M} m</b> deep (${fmt(depth,0)} m across ${fmt(width,1)} m) — <span class="badTxt">not practical; reduce the queue first (see answer 4)</span>`); return; }
      lines.push(`${escapeHtml(z.where)}: <b>${fmt(depth,1)} m</b> deep across ${fmt(width,1)} m${measured?'':' (estimated width)'}${depthAvail!=null?` — space drawn: ${fmt(depthAvail,1)} m${over?' <span class="badTxt">(too shallow)</span>':''}`:''}`);
    });
    const g0=zones.filter(z=>z.kind==='gate').reduce((a,b)=>b.depthM>a.depthM?b:a);
    const head=`Provide queuing space up to ${fmt(g0.depthM,1)} m in front of the turnstile line`;
    const detail=lines.join('<br>')+`<br><span class="muted">${geom.gateWidthM?'Shown as dimensioned zones on the plan.':'Load a plan to see these zones drawn and dimensioned on your drawing.'}</span>`;
    A.push({n:5,q:'Up to where should queuing space be provided?',head,detail,grade:worstG});
  }
  const out={answers:A,zones};
  if(ANSWER_CACHE.size>12) ANSWER_CACHE.delete(ANSWER_CACHE.keys().next().value);
  ANSWER_CACHE.set(key,out);
  return out;
}
function designAnswersHTML(da){
  return `<div class="answersHead"><h4>Design answers</h4><span class="byline">From ${SIM_RUNS} simulated mornings · planning-level, see the note below</span></div>
    <div class="answers">${da.answers.map(a=>`
      <div class="answer">
        <div class="answerNum ${a.grade||'info'}">${a.n}</div>
        <div class="answerBody">
          <div class="answerQ">${a.q}</div>
          <div class="answerHead">${a.head}</div>
          <div class="answerDetail">${a.detail}</div>
        </div>
      </div>`).join('')}</div>
    ${PLANNING_NOTE_HTML}`;
}
const PLANNING_NOTE_HTML=`<p class="planningNote"><b>Planning tool.</b> These results give a fair, early-stage idea. They are not as precise as professional pedestrian and lift simulation software (for example Elevate, MassMotion, Pathfinder or Legion) and do not replace a certified traffic study or the code consultant’s review. Confirm before design freeze.</p>`;

// Plan geometry for the answers, when a plan is loaded and matches the model.
function planGeomForAnswers(){
  if(typeof PLAN==='undefined'||!PLAN.src||!PLAN.mPerUnit) return null;
  try{ return planGeom(); }catch(e){ return null; }
}
