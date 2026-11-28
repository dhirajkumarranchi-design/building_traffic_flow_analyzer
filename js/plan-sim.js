/* ============================================================
   PLAN SIMULATION VIEW — the morning, played on the drawing.
   Every dot is one simulated person following their own timeline
   from the engine (arrival → [parking queue → jump lift →] walk
   → turnstile queue → gate → walk → lift-lobby queue → car).
   Live zone colours, hotspot pins, a parking-level gauge, a
   hover chart and the Design answers sit around the plan.
============================================================ */
const PSV={sim:null, ans:null, token:0, T:0, playing:false, raf:null, speed:60, win:null, trails:true, showReq:true,
  pos:null, seen:null, snap:true, frame:0, prep:null, lastReal:0};
const PS_COL={walk:'#3b5bdb', jump:'#e8913a', over:'#d64545', idle:'#9ca3af'};
const PS_WALK_ENTRY_MIN=8;

function planSimShellHTML(){
  return `
  <div class="psTiles" id="psTiles"></div>
  <div class="psStageRow">
    <div class="card psStageCard">
      <div class="planToolbar"><span id="planHint" class="planHint">${PLAN_HINTS[PLAN.mode]}</span>
        <label class="psToggle"><input type="checkbox" id="psReq" ${PSV.showReq?'checked':''}> Queue space needed</label>
        <label class="psToggle"><input type="checkbox" id="psTrails" ${PSV.trails?'checked':''}> Trails</label>
        <button type="button" class="planToolBtn" id="planZoomIn" aria-label="Zoom in">+</button><button type="button" class="planToolBtn" id="planZoomOut" aria-label="Zoom out">−</button><button type="button" class="planToolBtn" id="planFit">Fit</button></div>
      <div class="psStage" id="psStage">
        <svg id="planSvg" class="planSvg" preserveAspectRatio="xMidYMid meet"><g id="planBaseLayer"></g><g id="planZoneLayer"></g><g id="planReqLayer"></g><g id="planMarkLayer"></g><g id="planPinLayer"></g></svg>
        <canvas id="psCanvas"></canvas>
      </div>
      <div class="psPlayer" id="psPlayer"></div>
      <div class="psLegend">
        <span><i style="background:${PS_COL.walk}"></i>Walk-in / cab / shuttle</span>
        <span><i style="background:${PS_COL.jump}"></i>From the jump lifts</span>
        <span><i style="background:${PS_COL.over}"></i>Beyond the queue space</span>
        <span><i class="sq" style="border-color:#2f9e6a"></i>Queue space needed</span>
        <span class="muted">1 dot = 1 person · one representative morning</span>
      </div>
    </div>
    <aside class="psSide">
      <div class="card psGauge" id="psGauge"></div>
      <div class="card psHot"><h4>Congestion &amp; collision points</h4><ol id="psHotList"></ol></div>
    </aside>
  </div>
  <div class="card psChartCard"><div class="simChartTitle">Queues through the morning</div><div class="note" style="margin:-4px 0 10px">Typical morning (line) and 8 in 10 mornings (shading). Hover for a reading; the dashed line follows the animation.</div><div id="psChartWrap" class="psChartWrap"></div></div>
  <div class="card answersCard" id="psAnswers"></div>
  <details class="card psAssume"><summary>Assumptions and method</summary>
    <div class="psAssumeGrid">
      <div><h5>People</h5><p>Arrivals follow the Daily Traffic Profile of Tab 01 (shifts, attendance, staggering). Each dot is one simulated person; ${SIM_RUNS} mornings are run and the one with the median worst queue is animated.</p></div>
      <div><h5>Walking</h5><p>${PLAN_WALK_SPEED} m/s on a route ${Math.round((PLAN_DETOUR-1)*100)}% longer than the straight line. Jump-lift passengers leave the car together, about 0.6 s apart.</p></div>
      <div><h5>Queue space</h5><p>Fruin level of service C/D: 1.0 m² per standing person plus 25% for circulation = ${QUEUE_M2_PER_PERSON} m² per person. Queues larger than the drawn space spill into the nearest free floor (red).</p></div>
      <div><h5>Lifts</h5><p>Cars leave at the practical load (Tab 01, default 80%) or 10 s after the first person boards; the round trip shortens for lightly loaded cars (CIBSE Guide D). Down-peak and interfloor traffic are not included.</p></div>
    </div>
    ${PLANNING_NOTE_HTML}
  </details>`;
}

function planReady(){ const mk=PLAN.markers; return !!(PLAN.src&&PLAN.mPerUnit&&mk.gates.length&&mk.banks.length); }
function planWalkOverrides(){
  const ms=planMeasures(); if(!ms) return null;
  const banks=T1_STATE.liftBanks||[];
  const o={walk:banks.map((b,i)=>ms.banks[i]&&ms.banks[i].walk!=null?ms.banks[i].walk:null)};
  if(ms.jump&&T1_STATE.jumpEnabled) o.jumpWalk=ms.jump.walk;
  return o;
}
function planSimStop(){ PSV.playing=false; if(PSV.raf) cancelAnimationFrame(PSV.raf); PSV.raf=null; const b=document.getElementById('psPlay'); if(b) b.textContent='▶'; }
function planScheduleSim(){
  const token=++PSV.token; planSimStop();
  const ans=document.getElementById('psAnswers'); if(!ans) return;
  if(planReady()&&!t1Ready()){
    PSV.sim=null; PSV.prep=null; psClearCanvas();
    const pl=document.getElementById('psPlayer'); if(pl) pl.innerHTML='';
    ans.innerHTML=`<div class="callout amber">The plan is ready. The simulation also needs the project data (headcount, industry, shift, lifts). <button type="button" class="exportBtn" onclick="wizOpen('detailed')">Open guided setup</button> <button type="button" class="exportBtn secondary" onclick="planApply()">Apply plan values first</button></div>`;
    return;
  }
  if(!planReady()){
    PSV.sim=null; PSV.prep=null;
    ['psTiles','psGauge','psChartWrap'].forEach(id=>{ const e=document.getElementById(id); if(e) e.innerHTML=''; });
    const hl=document.getElementById('psHotList'); if(hl) hl.innerHTML='';
    const pl=document.getElementById('psPlayer'); if(pl) pl.innerHTML=`<div class="planEmpty">Mark at least one turnstile line and one lift bank${PLAN.mPerUnit?'':', and set the scale,'} to run the simulation on the plan.</div>`;
    ans.innerHTML=''; ['planZoneLayer','planReqLayer','planPinLayer'].forEach(id=>{ const e=document.getElementById(id); if(e) e.innerHTML=''; });
    psClearCanvas(); return;
  }
  ans.innerHTML=`<div class="answersHead"><h4>Design answers</h4><span class="byline">Running ${SIM_RUNS} simulated mornings…</span></div><div class="simLoading" style="height:120px"></div>`;
  setTimeout(()=>{
    if(token!==PSV.token) return;
    try{
      PSV.sim=simulateMorning(T1_STATE,planWalkOverrides(),SIM_RUNS,true);
      PSV.ans=designAnswers(T1_STATE,PSV.sim,planGeom());
    }catch(err){ ans.innerHTML=`<div class="callout red">The simulation could not run: ${escapeHtml(err.message)}</div>`; return; }
    if(token!==PSV.token) return;
    psPrepare(); psRenderStatic(); psSetWindow('15');
    psMismatchNote();
  },120);
}

/* ---------- geometry prepared once per simulation ---------- */
function psPrepare(){
  const sim=PSV.sim, M=sim.M, mk=PLAN.markers, k=PLAN.mPerUnit, sp=Math.sqrt(PLAN_QUEUE_M2)/k;
  const clustersOn=M.clustersOn && M.clusters[0].bank!=null;
  // turnstile clusters (model) → plan gate lines
  const clusters=M.clusters.map((c,ci)=>{
    let lines = clustersOn ? mk.gates.filter(g=>g.bank===c.bank) : mk.gates.slice();
    if(!lines.length) lines=mk.gates.slice(0,1);
    const geoms=lines.map(planGateGeom);
    const totalL=geoms.reduce((a,g)=>a+g.L,0)||1;
    const lanePt=(li)=>{ let f=(li+0.5)/c.c*totalL; for(const g of geoms){ if(f<=g.L) return pv.add(g.p1,pv.mul(g.u,f)); f-=g.L; } const g=geoms[geoms.length-1]; return g.p2; };
    const slots=[];
    const maxRows=Math.max(1,Math.floor(Math.min(...geoms.map(g=>g.depthM))/Math.sqrt(PLAN_QUEUE_M2)));
    for(let r=0;r<maxRows;r++) geoms.forEach(g=>{ const per=Math.max(1,Math.floor(g.L/sp)), off=(g.L-(per-1)*sp)/2; for(let col=0;col<per;col++) slots.push(pv.add(pv.add(g.p1,pv.mul(g.u,off+col*sp)),pv.mul(g.n,sp*(r+0.6)))); });
    const g0=geoms.reduce((a,b)=>b.L>a.L?b:a);
    const approach=pv.add(g0.mid,pv.mul(g0.n,Math.min(g0.depthM,6)/k));
    const zoneC=pv.add(g0.mid,pv.mul(g0.n,Math.min(g0.depthM,4)/k/2));
    return {name:c.name,lanes:c.c,geoms,lanePt,slots,cap:slots.length,approach,zoneC,n:g0.n,u:g0.u};
  });
  const banks=mk.banks.map((b,i)=>{
    const bg=planBankGeom(b), per=Math.max(1,Math.floor(bg.L/sp)), rows=Math.max(1,Math.floor((b.depth||PLAN_LIFT_DEPTH)/Math.sqrt(PLAN_QUEUE_M2)));
    const off=(bg.L-(per-1)*sp)/2, slots=[];
    for(let r=0;r<rows;r++) for(let col=0;col<per;col++) slots.push(pv.add(pv.add(bg.p1,pv.mul(bg.u,off+col*sp)),pv.mul(bg.n,sp*(r+0.6))));
    const cars=(M.banks[i]||{cars:b.cars}).cars, cw=bg.L/cars, cd=Math.max(b.carDepth||2.2,1.4)/k;
    const carDoor=(c)=>pv.add(bg.p1,pv.mul(bg.u,cw*(c+0.5)));
    return {bg,slots,cap:slots.length,cars,cw,cd,carDoor,entry:pv.add(bg.zoneC,[0,0])};
  });
  const E=mk.entrance?[mk.entrance.x,mk.entrance.y]:pv.add(clusters[0].approach,pv.mul(clusters[0].n,8/k));
  const Jd=mk.jump?[mk.jump.x,mk.jump.y]:null;
  const ms=planMeasures();
  const entryWalk=Math.max(PS_WALK_ENTRY_MIN,ms.entryWalk||0);
  // free floor for overflow (inside the lobby, outside the zones)
  const poly=mk.lobby&&mk.lobby.length>=3?mk.lobby:null;
  let [x0,y0,x1,y1]=poly?[Math.min(...poly.map(p=>p[0])),Math.min(...poly.map(p=>p[1])),Math.max(...poly.map(p=>p[0])),Math.max(...poly.map(p=>p[1]))]:PLAN.src.ext;
  const zones=[];
  clusters.forEach(c=>c.geoms.forEach(g=>zones.push({o:g.p1,u:g.u,n:g.n,L:g.L,d:g.depthM/k})));
  banks.forEach((b,i)=>{ zones.push({o:b.bg.p1,u:b.bg.u,n:b.bg.n,L:b.bg.L,d:b.bg.d}); zones.push({o:b.bg.p1,u:b.bg.u,n:pv.mul(b.bg.n,-1),L:b.bg.L,d:b.cd+0.3/k}); });
  const pool=[];
  for(let y=y0+sp/2;y<y1&&pool.length<8000;y+=sp) for(let x=x0+sp/2;x<x1;x+=sp){
    const p=[x,y]; if(poly&&!pointInPoly(p,poly)) continue;
    if(zones.some(z=>{ const r=pv.sub(p,z.o), a=pv.dot(r,z.u), d=pv.dot(r,z.n); return a>-0.3/k&&a<z.L+0.3/k&&d>-0.3/k&&d<z.d+0.3/k; })) continue;
    pool.push(p);
  }
  const orderFrom=(c)=>pool.map((p,i)=>[i,pv.len(pv.sub(p,c))]).sort((a,b)=>a[1]-b[1]).map(x=>x[0]);
  clusters.forEach(c=>{ c.over=orderFrom(c.approach); });
  banks.forEach(b=>{ b.over=orderFrom(b.bg.zoneC); });
  // spots where people who use no lift go after the gates
  const rng=mulberry32(5), spots=[];
  for(let t=0;t<3000&&spots.length<300&&pool.length;t++){ const p=pool[Math.floor(rng()*pool.length)]; if(pv.dot(pv.sub(p,clusters[0].geoms[0].mid),clusters[0].n)<0) spots.push(p); }
  // hotspots
  const hot=[];
  clusters.forEach((c,ci)=>hot.push({kind:'gate',i:ci,pt:c.zoneC,title:'Turnstile queue'+(clusters.length>1?' — '+c.name.replace('Turnstiles — ',''):''),desc:'People waiting to badge in. Fills from the gate line toward the entrance.'}));
  banks.forEach((b,i)=>hot.push({kind:'bank',i,pt:b.bg.zoneC,title:'Lift lobby — '+(mk.banks[i].name),desc:'People waiting for a car. A queue deeper than the lobby spills back toward the gates.'}));
  if(Jd&&M.jump){
    hot.push({kind:'surge',pt:Jd,title:'Jump-lift doorway surge',desc:'Each jump-lift car empties in one burst through a single door into the lobby.'});
    const ci=clusters.reduce((a,c,i)=>pv.len(pv.sub(c.approach,Jd))<pv.len(pv.sub(clusters[a].approach,Jd))?i:a,0);
    hot.push({kind:'merge',i:ci,pt:clusters[ci].approach,title:'Where the two flows meet',desc:'Walk-in arrivals and jump-lift arrivals converge on the same turnstiles here.'});
  }
  if(M.jump) hot.push({kind:'parking',title:'Parking-level backlog (off the plan)',desc:'People waiting for a jump lift at the parking levels. It never shows on the ground-floor drawing.'});
  const N=sim.rep.persons.o.length;
  PSV.prep={clusters,banks,E,Jd,entryWalk,pool,spots,hot};
  PSV.pos=new Float32Array(N*2); PSV.seen=new Uint8Array(N); PSV.snap=true;
  // peak windows from the demand curve
  const best=(mins)=>{ let bt=M.Tw0, bv=-1; for(let t=M.Tw0;t<M.Tw1-mins*60;t+=30){ let s=0; for(let q=0;q<mins*60;q+=20) s+=M.lam(t+q); if(s>bv){ bv=s; bt=t; } } return bt; };
  PSV.windows={'5':[best(5),best(5)+300],'15':[best(15),best(15)+900],'all':[M.Tw0,sim.displayEnd]};
}

/* ---------- static parts: tiles, player, chart, answers, zones ---------- */
function psRenderStatic(){
  const sim=PSV.sim, M=sim.M, ans=PSV.ans, R=sim.res;
  const p15=peak15Rate(M), gateCap=M.rec.c*60/M.rec.meanSec;
  const worstBank=R.banks.reduce((a,b)=>sevRank(simGrade(b))>sevRank(simGrade(a))||(sevRank(simGrade(b))===sevRank(simGrade(a))&&b.mean.p50>a.mean.p50)?b:a);
  const gfNeed=ans.zones.filter(z=>!z.offPlan).reduce((a,z)=>a+z.m2,0);
  const tile=(l,v,sub,cls)=>`<div class="stat ${cls||''}"><span class="label">${l}</span><span class="value">${v}</span><span class="sub">${sub}</span></div>`;
  const gatePct=p15*(M.jump?1:1)/gateCap*100;
  let t=tile('Peak 15-min arrivals',fmt(p15,0)+'<small>/min</small>','everyone entering the building','')
    +tile('Turnstiles busy',fmt(gatePct,0)+'%',`${fmt(M.rec.c)} lanes · ${fmt(gateCap,0)}/min capacity`,gatePct<70?'good':gatePct<90?'warn':'crit');
  if(R.jump){ const cap=R.jump.cars*R.jump.Pmax*60/M.jump.rtt(R.jump.Pmax), dem=p15*M.jump.share, u=dem/cap*100;
    t+=tile('Jump lifts busy',fmt(u,0)+'%',`${fmt(dem,0)} vs ${fmt(cap,0)}/min · ${R.jump.cars} cars`,u<70?'good':u<100?'warn':'crit')
     +tile('Parking backlog',fmt(R.jump.peak.p50,0),`clears by ${fmtClockSec(R.jump.clearAt)}`,simGrade(R.jump)==='green'?'good':simGrade(R.jump)==='amber'?'warn':'crit'); }
  t+=tile('Slowest lift bank',fmtWait(worstBank.mean.p50),`${escapeHtml(worstBank.name)} · average wait, busiest hour`,{green:'good',amber:'warn',red:'crit'}[simGrade(worstBank)])
    +tile('Queue space needed',fmt(gfNeed,0)+'<small> m²</small>','ground floor, at 1.25 m² per person','');
  document.getElementById('psTiles').innerHTML=t;
  const pl=document.getElementById('psPlayer');
  pl.innerHTML=`<button type="button" class="simPlayBtn" id="psPlay" aria-label="Play">▶</button>
    <span class="planClock" id="psClock">--:--</span>
    <input type="range" id="psScrub" min="${M.Tw0}" max="${sim.displayEnd}" step="1" value="${M.Tw0}">
    <div class="psWin"><button type="button" data-win="5">Busiest 5 min</button><button type="button" data-win="15">Busiest 15 min</button><button type="button" data-win="all">Whole morning</button></div>
    <select id="psSpeed" aria-label="Speed"><option value="5">×5</option><option value="15">×15</option><option value="60">×60</option><option value="180">×180</option></select>`;
  document.getElementById('psPlay').addEventListener('click',()=>{ if(PSV.playing) planSimStop(); else psPlay(); });
  document.getElementById('psScrub').addEventListener('input',e=>{ planSimStop(); PSV.T=+e.target.value; PSV.snap=true; psDraw(); });
  document.getElementById('psSpeed').addEventListener('change',e=>{ PSV.speed=+e.target.value; });
  pl.querySelectorAll('[data-win]').forEach(b=>b.addEventListener('click',()=>{ psSetWindow(b.dataset.win); psPlay(); }));
  const rq=document.getElementById('psReq'); if(rq){ rq.checked=PSV.showReq; rq.onchange=()=>{ PSV.showReq=rq.checked; psDrawReq(); }; }
  const tr=document.getElementById('psTrails'); if(tr){ tr.checked=PSV.trails; tr.onchange=()=>{ PSV.trails=tr.checked; psDraw(); }; }
  psRenderChart();
  document.getElementById('psAnswers').innerHTML=designAnswersHTML(ans);
  psDrawReq();
}
function psSetWindow(w){
  const win=PSV.windows[w]; if(!win) return;
  PSV.win={key:w,a:Math.max(PSV.sim.M.Tw0,win[0]-(w==='all'?0:120)),b:win[1]+(w==='all'?0:120)};
  PSV.T=PSV.win.a; PSV.snap=true;
  PSV.speed = w==='5'?5:w==='15'?15:60;
  const sp=document.getElementById('psSpeed'); if(sp) sp.value=String(PSV.speed);
  document.querySelectorAll('.psWin [data-win]').forEach(b=>b.classList.toggle('on',b.dataset.win===w));
  psRenderChart();
  psDraw();
}
function psDrawReq(){ const g=document.getElementById('planReqLayer'); if(g) g.innerHTML=PSV.showReq&&PSV.ans?planRequiredSVG(PSV.ans.zones):''; }
function psRenderChart(){
  const wrap=document.getElementById('psChartWrap'); if(!wrap||!PSV.sim) return;
  const sim=PSV.sim;
  const series=sim.resources.map((res,i)=>({name:res.name,color:res.kind==='jump'?'#e8913a':SIM_COLORS[i%SIM_COLORS.length],p10:res.queue.p10,p50:res.queue.p50,p90:res.queue.p90}));
  wrap.innerHTML=`<div class="chartLegend">${series.map(s=>`<span><i style="background:${s.color}"></i>${escapeHtml(s.name)}</span>`).join('')}</div><div class="psChartBox"><svg id="psChart" class="simChart"></svg><div class="psTip" id="psTip"></div></div>`;
  const svg=document.getElementById('psChart');
  drawSimLines(svg,{minutes:sim.minutes,series,height:220,yTitle:'people waiting',playheadId:'psPH'});
  // shade the selected window
  const ph=document.getElementById('psPH');
  if(ph&&PSV.win&&PSV.win.key!=='all'){
    const x0=+ph.dataset.x0, iw=+ph.dataset.iw, n=+ph.dataset.n, t0=+ph.dataset.t0, X=(t)=>x0+((t-t0)/60)/Math.max(n-1,1)*iw;
    const r=document.createElementNS(SIM_NS,'rect'); r.setAttribute('x',X(PSV.windows[PSV.win.key][0])); r.setAttribute('width',Math.max(2,X(PSV.windows[PSV.win.key][1])-X(PSV.windows[PSV.win.key][0])));
    r.setAttribute('y',12); r.setAttribute('height',220-38); r.setAttribute('fill','#3b5bdb'); r.setAttribute('opacity','0.07'); svg.insertBefore(r,svg.firstChild);
  }
  const tip=document.getElementById('psTip');
  svg.addEventListener('mousemove',e=>{
    if(!ph) return;
    const rect=svg.getBoundingClientRect(), vb=svg.viewBox.baseVal, x=(e.clientX-rect.left)/rect.width*vb.width;
    const x0=+ph.dataset.x0, iw=+ph.dataset.iw, n=+ph.dataset.n;
    const i=clamp(Math.round((x-x0)/iw*(n-1)),0,n-1);
    tip.style.opacity=1; tip.style.left=((x0+i/Math.max(n-1,1)*iw)/vb.width*100)+'%';
    tip.innerHTML=`<b>${fmtClockSec(sim.minutes[i])}</b>`+series.map(s=>`<br><span style="color:${s.color}">●</span> ${escapeHtml(s.name.replace('Turnstiles — ','Gates · '))}: <b>${fmt(s.p50[i]||0,0)}</b>`).join('');
  });
  svg.addEventListener('mouseleave',()=>{ tip.style.opacity=0; });
  svg.addEventListener('click',e=>{ const rect=svg.getBoundingClientRect(), vb=svg.viewBox.baseVal, x=(e.clientX-rect.left)/rect.width*vb.width;
    const x0=+ph.dataset.x0, iw=+ph.dataset.iw, n=+ph.dataset.n; PSV.T=sim.minutes[clamp(Math.round((x-x0)/iw*(n-1)),0,n-1)]; PSV.snap=true; psDraw(); });
}

/* ---------- playback ---------- */
function psPlay(){
  if(!PSV.sim) return;
  if(PSV.win&&PSV.T>=PSV.win.b-1){ PSV.T=PSV.win.a; PSV.snap=true; }
  PSV.playing=true; const b=document.getElementById('psPlay'); if(b) b.textContent='❚❚';
  PSV.lastReal=performance.now();
  const tick=(now)=>{
    if(!PSV.playing) return;
    const dt=Math.min((now-PSV.lastReal)/1000,0.1); PSV.lastReal=now;
    PSV.T+=dt*PSV.speed;
    const end=PSV.win?PSV.win.b:PSV.sim.displayEnd;
    if(PSV.T>=end){ PSV.T=end; psDraw(); planSimStop(); return; }
    psDraw(dt);
    PSV.raf=requestAnimationFrame(tick);
  };
  PSV.raf=requestAnimationFrame(tick);
}
function planSimRedraw(){ if(PSV.sim&&PSV.prep) { PSV.snap=true; psDraw(); } }
function psClearCanvas(){ const c=document.getElementById('psCanvas'); if(c){ const x=c.getContext('2d'); x.clearRect(0,0,c.width,c.height); } }

/* ---------- one frame ---------- */
function psDraw(dtReal){
  const sim=PSV.sim, prep=PSV.prep; if(!sim||!prep||!sim.rep||!sim.rep.persons) return;
  const T=PSV.T, M=sim.M, P=sim.rep.persons, N=P.o.length, k=PLAN.mPerUnit;
  const canvas=document.getElementById('psCanvas'), svg=document.getElementById('planSvg'); if(!canvas||!svg) return;
  const dpr=Math.min(window.devicePixelRatio||1,2), cr=canvas.getBoundingClientRect();
  if(canvas.width!==Math.round(cr.width*dpr)||canvas.height!==Math.round(cr.height*dpr)){ canvas.width=Math.round(cr.width*dpr); canvas.height=Math.round(cr.height*dpr); }
  const m=svg.getScreenCTM(); if(!m) return;
  const TX=(x,y)=>[((m.a*x+m.c*y+m.e)-cr.left)*dpr,((m.b*x+m.d*y+m.f)-cr.top)*dpr];
  const scale=Math.hypot(m.a,m.b)*dpr;
  const ctx=canvas.getContext('2d'); ctx.clearRect(0,0,canvas.width,canvas.height);
  const r=Math.max(2.1,PLAN_DOT_R/k*scale);
  const ease=PSV.snap?1:Math.min(1,0.18*(dtReal?dtReal*60:1));
  const qC=prep.clusters.map(()=>[]), qB=prep.banks.map(()=>[]);
  const walkers=[], targets=[];
  const lerp=(a,b,f)=>[a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f];
  const jitter=(id,amp)=>{ const h=Math.sin(id*12.9898)*43758.5453; const f=h-Math.floor(h); const h2=Math.sin(id*78.233)*12345.678; return [(f-0.5)*amp,((h2-Math.floor(h2))-0.5)*amp]; };
  let surge=0, mergeN=0;
  const mergeHot=prep.hot.find(h=>h.kind==='merge');
  for(let id=0;id<N;id++){
    const o=P.o[id], tQ=P.tQ[id], tG0=P.tG0[id], tG1=P.tG1[id], tL=P.tL[id], tB=P.tB[id], b=P.b[id], c=P.c[id];
    if(tQ<0) continue;
    const start = o===1 ? P.tGF[id] : tQ-prep.entryWalk;
    if(T<start) continue;
    const endT = tB>0 ? tB+1.2 : (b<0&&tG1>0 ? tG1+25 : (tL>0&&tB<0 ? Infinity : tG1>0 ? tG1+1 : Infinity));
    if(T>endT) continue;
    const cl=prep.clusters[c]||prep.clusters[0], col=o===1?PS_COL.jump:PS_COL.walk;
    if(T<tQ){ // walking to the turnstiles
      const from=o===1?(prep.Jd||prep.E):pv.add(prep.E,jitter(id,2/k));
      const to=pv.add(cl.approach,jitter(id+7,1.5/k)), f=(T-start)/Math.max(tQ-start,0.1);
      const p=lerp(from,to,f); walkers.push({id,p,prev:lerp(from,to,Math.max(0,f-Math.min(0.18,4/Math.max(tQ-start,1)))),col});
      if(o===1&&T-start<10) surge++;
      if(mergeHot && pv.len(pv.sub(p,mergeHot.pt))*k<5) mergeN++;
      continue;
    }
    if(tG0<0||T<tG0){ qC[c<0?0:c].push(id); continue; }
    if(T<tG1){ targets.push({id,t:cl.lanePt(Math.max(0,P.ln[id])),col}); continue; }
    if(b<0){ const sp=prep.spots[id%Math.max(prep.spots.length,1)]||cl.zoneC; const from=pv.add(cl.lanePt(Math.max(0,P.ln[id])),pv.mul(cl.n,-0.8/k)); const f=Math.min(1,(T-tG1)/20); walkers.push({id,p:lerp(from,sp,f),prev:lerp(from,sp,Math.max(0,f-0.15)),col:PS_COL.idle}); continue; }
    const bk=prep.banks[b]; if(!bk) continue;
    if(T<tL){ const from=pv.add(cl.lanePt(Math.max(0,P.ln[id])),pv.mul(cl.n,-0.8/k)), to=pv.add(bk.entry,jitter(id,1.2/k)), f=(T-tG1)/Math.max(tL-tG1,0.1);
      walkers.push({id,p:lerp(from,to,f),prev:lerp(from,to,Math.max(0,f-Math.min(0.18,4/Math.max(tL-tG1,1)))),col}); continue; }
    if(tB<0||T<tB){ qB[b].push(id); continue; }
    targets.push({id,t:bk.carDoor(Math.max(0,P.car[id])),col,fade:(T-tB)/1.2});
  }
  // queue slots: first the drawn zone, then the nearest free floor (red)
  const used=new Uint8Array(prep.pool.length);
  const place=(ids,key,zone,tArr)=>{
    ids.sort((a,b)=>P[tArr][a]-P[tArr][b]);
    let o=0;
    ids.forEach((id,i)=>{
      if(i<zone.cap) targets.push({id,t:zone.slots[i],col:P.o[id]===1?PS_COL.jump:PS_COL.walk});
      else { while(o<zone.over.length&&used[zone.over[o]]) o++; if(o<zone.over.length){ used[zone.over[o]]=1; targets.push({id,t:prep.pool[zone.over[o]],col:PS_COL.over}); o++; } }
    });
  };
  qC.forEach((ids,ci)=>place(ids,'c'+ci,prep.clusters[ci],'tQ'));
  qB.forEach((ids,bi)=>place(ids,'b'+bi,prep.banks[bi],'tL'));
  // draw: trails, walkers, settled people
  const pos=PSV.pos, seen=PSV.seen;
  if(PSV.trails){
    ctx.lineCap='round'; ctx.lineWidth=Math.max(1.2,r*0.9);
    walkers.forEach(w=>{ const a=TX(...w.prev), b=TX(...w.p); ctx.strokeStyle=w.col+'40'; ctx.beginPath(); ctx.moveTo(a[0],a[1]); ctx.lineTo(b[0],b[1]); ctx.stroke(); });
  }
  const paths={};
  const dot=(x,y,col,alpha)=>{ const key=col+(alpha<1?'|'+alpha.toFixed(1):''); (paths[key]=paths[key]||new Path2D()).moveTo(x+r,y); paths[key].arc(x,y,r,0,Math.PI*2); };
  walkers.forEach(w=>{ pos[w.id*2]=w.p[0]; pos[w.id*2+1]=w.p[1]; seen[w.id]=1; const s=TX(...w.p); dot(s[0],s[1],w.col,1); });
  targets.forEach(t=>{
    const i=t.id*2;
    if(!seen[t.id]||PSV.snap){ pos[i]=t.t[0]; pos[i+1]=t.t[1]; seen[t.id]=1; }
    else { pos[i]+=(t.t[0]-pos[i])*ease; pos[i+1]+=(t.t[1]-pos[i+1])*ease; }
    const s=TX(pos[i],pos[i+1]); dot(s[0],s[1],t.col,t.fade!=null?Math.max(0.15,1-t.fade):1);
  });
  // lift cars
  prep.banks.forEach((bk,bi)=>{
    const trips=(sim.rep.banks[bi]||{}).trips||[];
    for(let cI=0;cI<bk.cars;cI++){
      const st=simCarState(trips[cI]||[],T);
      const base=pv.add(pv.add(bk.bg.p1,pv.mul(bk.bg.u,bk.cw*(cI+0.08))),pv.mul(bk.bg.n,-bk.cd*0.95));
      const q=[base,pv.add(base,pv.mul(bk.bg.u,bk.cw*0.84)),pv.add(pv.add(base,pv.mul(bk.bg.u,bk.cw*0.84)),pv.mul(bk.bg.n,bk.cd*0.9)),pv.add(base,pv.mul(bk.bg.n,bk.cd*0.9))].map(p=>TX(...p));
      ctx.beginPath(); q.forEach((p,j)=>j?ctx.lineTo(p[0],p[1]):ctx.moveTo(p[0],p[1])); ctx.closePath();
      ctx.fillStyle=st.h===0?'#ffffff':'#eceae6'; ctx.fill(); ctx.lineWidth=1.5*dpr; ctx.strokeStyle=st.h===0?'#e8913a':'#c9c4bc'; ctx.stroke();
      if(st.h>0){ const f=1-st.h; const qq=[pv.add(base,pv.mul(bk.bg.n,bk.cd*0.9*f)),pv.add(pv.add(base,pv.mul(bk.bg.u,bk.cw*0.84)),pv.mul(bk.bg.n,bk.cd*0.9*f)),pv.add(pv.add(base,pv.mul(bk.bg.u,bk.cw*0.84)),pv.mul(bk.bg.n,bk.cd*0.9)),pv.add(base,pv.mul(bk.bg.n,bk.cd*0.9))].map(p=>TX(...p));
        ctx.beginPath(); qq.forEach((p,j)=>j?ctx.lineTo(p[0],p[1]):ctx.moveTo(p[0],p[1])); ctx.closePath(); ctx.fillStyle=st.up?'rgba(232,145,58,.55)':'rgba(156,163,175,.5)'; ctx.fill(); }
    }
  });
  Object.entries(paths).forEach(([key,path])=>{ const [col,al]=key.split('|'); ctx.globalAlpha=al?+al:1; ctx.fillStyle=col; ctx.fill(path); ctx.globalAlpha=1; ctx.lineWidth=Math.max(0.6,r*0.18); ctx.strokeStyle='rgba(0,0,0,.28)'; ctx.stroke(path); });
  PSV.snap=false;
  // HUD (zones, pins, side panel) — every few frames
  PSV.frame++;
  if(PSV.frame%4===0||!dtReal) psHud(T,qC.map(a=>a.length),qB.map(a=>a.length),surge,mergeN);
  const clk=document.getElementById('psClock'); if(clk) clk.textContent=fmtClockSec(T);
  const sc=document.getElementById('psScrub'); if(sc&&document.activeElement!==sc) sc.value=T;
  moveSimPlayheads(T);
}
function psLevel(v,cap){ const r=v/Math.max(cap,1); return r<0.6?'good':r<1?'warn':'crit'; }
function psHud(T,qc,qb,surge,mergeN){
  const sim=PSV.sim, prep=PSV.prep, M=sim.M, k=PLAN.mPerUnit, rep=sim.rep;
  const i=clamp(Math.floor(T)-M.T0,0,rep.recQ.length-1);
  const lv={good:'#2f9e6a',warn:'#c27a1a',crit:'#d64545'};
  // live zone fills
  let z='';
  prep.clusters.forEach((c,ci)=>{ const L=psLevel(qc[ci],c.cap); c.geoms.forEach(g=>{ const d=Math.min(g.depthM,Math.max(1.2,(qc[ci]/Math.max(c.cap,1))*g.depthM))/k;
    const q=[g.p1,g.p2,pv.add(g.p2,pv.mul(g.n,d)),pv.add(g.p1,pv.mul(g.n,d))]; z+=`<polygon points="${q.map(p=>p.join(',')).join(' ')}" fill="${lv[L]}" fill-opacity="${qc[ci]?Math.min(0.32,0.1+qc[ci]/Math.max(c.cap,1)*0.2):0.05}"/>`; }); });
  prep.banks.forEach((b,bi)=>{ const L=psLevel(qb[bi],b.cap), bg=b.bg; const q=[bg.p1,bg.p2,pv.add(bg.p2,pv.mul(bg.n,bg.d)),pv.add(bg.p1,pv.mul(bg.n,bg.d))];
    z+=`<polygon points="${q.map(p=>p.join(',')).join(' ')}" fill="${lv[L]}" fill-opacity="${qb[bi]?Math.min(0.34,0.1+qb[bi]/Math.max(b.cap,1)*0.2):0.05}"/>`; });
  document.getElementById('planZoneLayer').innerHTML=z;
  // hotspots
  const jumpNow=rep.jump?rep.jump.qlen[Math.min(i,rep.jump.qlen.length-1)]:0;
  const metrics=prep.hot.map(h=>{
    if(h.kind==='gate') return {lvl:psLevel(qc[h.i],prep.clusters[h.i].cap), txt:`Waiting now: <b>${qc[h.i]}</b> · space for ${prep.clusters[h.i].cap}`};
    if(h.kind==='bank') return {lvl:psLevel(qb[h.i],prep.banks[h.i].cap), txt:`Waiting now: <b>${qb[h.i]}</b> · space for ${prep.banks[h.i].cap}`};
    if(h.kind==='surge'){ const P=sim.M.jump.Pmax; return {lvl:surge>P*0.8?'crit':surge>P*0.4?'warn':'good', txt:`Coming out now: <b>${surge}</b> people`}; }
    if(h.kind==='merge') return {lvl:mergeN>12?'crit':mergeN>5?'warn':'good', txt:`Within 5 m now: <b>${mergeN}</b> people walking`};
    if(h.kind==='parking') return {lvl:jumpNow>sim.M.jump.Pmax*sim.M.jump.cars?'crit':jumpNow>sim.M.jump.Pmax?'warn':'good', txt:`Waiting now: <b>${jumpNow}</b> people`};
    return {lvl:'good',txt:''};
  });
  const R=PLAN.view?PLAN.view.w*0.012:planU(0.8);
  let pins='';
  prep.hot.forEach((h,hi)=>{ if(!h.pt) return; const c=lv[metrics[hi].lvl];
    pins+=`<g><title>${escapeHtml(h.title)}</title><circle cx="${h.pt[0]}" cy="${h.pt[1]}" r="${R}" fill="${c}" stroke="#fff" stroke-width="${R*0.18}"/><text x="${h.pt[0]}" y="${h.pt[1]}" font-size="${R*1.05}" text-anchor="middle" dominant-baseline="central" fill="#fff" font-weight="700" font-family="Inter,Segoe UI,sans-serif">${hi+1}</text></g>`; });
  document.getElementById('planPinLayer').innerHTML=pins;
  const list=document.getElementById('psHotList');
  if(list){
    if(list.children.length!==prep.hot.length) list.innerHTML=prep.hot.map((h,hi)=>`<li class="hsItem"><span class="hsNum">${h.pt?hi+1:'P'}</span><div><div class="hsTitle">${escapeHtml(h.title)}</div><div class="hsDesc">${h.desc}</div><div class="hsMetric"></div></div></li>`).join('');
    [...list.children].forEach((li,hi)=>{ li.querySelector('.hsNum').style.background=lv[metrics[hi].lvl]; li.querySelector('.hsMetric').innerHTML=metrics[hi].txt; });
  }
  // parking gauge
  const g=document.getElementById('psGauge');
  if(g){
    if(rep.jump){
      let pk=1; for(let q=0;q<rep.jump.qlen.length;q++) if(rep.jump.qlen[q]>pk) pk=rep.jump.qlen[q];
      const lvl=metrics[prep.hot.findIndex(h=>h.kind==='parking')]?.lvl||'good';
      const Jr=sim.res.jump, cap=Jr.cars*Jr.Pmax*60/sim.M.jump.rtt(Jr.Pmax);
      g.innerHTML=`<h4>Parking-level backlog</h4><p class="note">People waiting for a jump lift at the parking levels — off this drawing.</p>
        <div class="gaugeRow2"><div class="gaugeBar"><div class="gaugeFill" style="height:${jumpNow/pk*100}%;background:${lv[lvl]}"></div></div>
        <div><div class="gaugeBig">${jumpNow}</div><div class="note">waiting for ${Jr.cars} jump lifts (≈ ${fmt(cap,0)}/min)</div><div class="note">Peak ${fmt(Jr.peak.p50,0)} · clears by ${fmtClockSec(Jr.clearAt)}</div></div></div>`;
    } else g.innerHTML=`<h4>Parking-level backlog</h4><p class="note">Jump lifts are not modelled. Mark them on the plan (or turn them on in Tab 01) if parking connects to the ground floor by shuttle lifts.</p>`;
  }
}

/* the simulation uses Tab 01 inputs; warn when the drawing says otherwise */
function psMismatchNote(){
  const ans=document.getElementById('psAnswers'); if(!ans) return;
  const mk=PLAN.markers, banks=T1_STATE.liftBanks||[], msgs=[];
  if(mk.banks.length!==banks.length) msgs.push(`the plan has ${mk.banks.length} lift bank${mk.banks.length>1?'s':''}, Tab 01 has ${banks.length}`);
  else mk.banks.forEach((b,i)=>{ const n=(banks[i].passengerLifts||0)+(banks[i].fireLifts||0); if(n&&n!==b.cars) msgs.push(`${escapeHtml(b.name)}: ${b.cars} cars on the plan, ${n} in Tab 01`); });
  const lanes=mk.gates.reduce((a,g)=>a+(g.lanes||0),0);
  const t1Lanes=PSV.sim?PSV.sim.M.rec.c:T1_STATE.lanes;
  if(lanes&&lanes!==t1Lanes) msgs.push(`${lanes} turnstile lanes on the plan, ${t1Lanes} in Tab 01`);
  if(mk.jump&&!T1_STATE.jumpEnabled) msgs.push('jump lifts are on the plan but off in Tab 01');
  if(!msgs.length) return;
  ans.insertAdjacentHTML('afterbegin',`<div class="callout amber psMismatch"><b>The plan and Tab 01 do not match:</b> ${msgs.join('; ')}. The simulation uses Tab 01. <button type="button" class="exportBtn" onclick="planApply()">Apply plan values</button></div>`);
}
