/* ============================================================
   MORNING SIMULATION — visuals
   Live view (animated representative morning), queue and wait
   timelines with 10–90% bands, per-resource verdicts and
   automatic what-ifs.
============================================================ */
const SIM_COLORS=['#3b5bdb','#e8913a','#8b6fd6','#2f9e6a','#d64545'];
const SIM_NS='http://www.w3.org/2000/svg';

function drawSimLines(svgEl,{minutes,series,width=null,height=220,yFmt=v=>fmt(v,0),playheadId=null,yTitle='',timeAxis=false}){
  width=width||Math.max(Math.round(svgEl.getBoundingClientRect?svgEl.getBoundingClientRect().width:0),320)||620;
  const pad={l:46,r:12,t:12,b:26}, iw=width-pad.l-pad.r, ih=height-pad.t-pad.b;
  const n=minutes.length; if(!n){ svgEl.innerHTML=''; return; }
  let yMax=0; series.forEach(sr=>sr.p90.forEach(v=>{ if(v!=null&&v>yMax) yMax=v; }));
  yMax=Math.max(yMax*1.12,1);
  const nice=(v)=>{ const p=Math.pow(10,Math.floor(Math.log10(v))); const f=v/p; return (f<=1?1:f<=2?2:f<=5?5:10)*p; };
  const TIME_STEPS=[5,10,15,30,60,120,180,300,600,900,1200,1800,3600];
  const stepY=timeAxis ? (TIME_STEPS.find(v=>v>=yMax/4)||3600) : nice(yMax/4);
  yMax=Math.ceil(yMax/stepY)*stepY;
  const x=(i)=>pad.l+(n<=1?0:i/(n-1))*iw, y=(v)=>pad.t+ih-(v/yMax)*ih;
  const font='font-family="Inter,-apple-system,Segoe UI,sans-serif"';
  let h='';
  for(let v=0;v<=yMax+1e-9;v+=stepY){
    h+=`<line x1="${pad.l}" x2="${width-pad.r}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}" stroke="#f0f1f4"/>`;
    h+=`<text x="${pad.l-6}" y="${(y(v)+3).toFixed(1)}" font-size="9.5" text-anchor="end" fill="#9ca3af" ${font}>${yFmt(v)}</text>`;
  }
  const t0=minutes[0];
  const firstTick=Math.ceil(t0/1800)*1800;
  for(let t=firstTick;t<=minutes[n-1];t+=1800){
    const i=(t-t0)/60;
    h+=`<text x="${x(i).toFixed(1)}" y="${height-8}" font-size="9.5" text-anchor="middle" fill="#9ca3af" ${font}>${fmtClockSec(t)}</text>`;
  }
  series.forEach(sr=>{
    let band='', top=[], bot=[];
    for(let i=0;i<n;i++){ if(sr.p90[i]!=null){ top.push(`${x(i).toFixed(1)},${y(sr.p90[i]).toFixed(1)}`); bot.unshift(`${x(i).toFixed(1)},${y(sr.p10[i]).toFixed(1)}`); } }
    if(top.length>1) band=`<polygon points="${top.join(' ')} ${bot.join(' ')}" fill="${sr.color}" opacity="0.13"/>`;
    let d='', pen=false;
    for(let i=0;i<n;i++){ const v=sr.p50[i]; if(v==null){ pen=false; continue; } d+=(pen?'L':'M')+x(i).toFixed(1)+' '+y(v).toFixed(1)+' '; pen=true; }
    h+=band+`<path d="${d}" stroke="${sr.color}" stroke-width="2" fill="none" stroke-linejoin="round"/>`;
  });
  h+=`<line x1="${pad.l}" x2="${width-pad.r}" y1="${pad.t+ih}" y2="${pad.t+ih}" stroke="#e5e7eb"/>`;
  if(yTitle) h+=`<text x="${pad.l}" y="${pad.t-2}" font-size="9.5" fill="#9ca3af" ${font}>${yTitle}</text>`;
  if(playheadId) h+=`<line id="${playheadId}" class="simPlayhead" x1="-10" x2="-10" y1="${pad.t}" y2="${pad.t+ih}" stroke="#111827" stroke-width="1" stroke-dasharray="3 3" data-x0="${pad.l}" data-iw="${iw}" data-n="${n}" data-t0="${t0}"/>`;
  svgEl.setAttribute('viewBox',`0 0 ${width} ${height}`);
  svgEl.innerHTML=h;
}
function moveSimPlayheads(sec){
  document.querySelectorAll('.simPlayhead').forEach(l=>{
    const x0=+l.dataset.x0, iw=+l.dataset.iw, n=+l.dataset.n, t0=+l.dataset.t0;
    const xi=x0+((sec-t0)/60)/Math.max(n-1,1)*iw;
    l.setAttribute('x1',xi); l.setAttribute('x2',xi);
  });
}

/* ---------- live view: one representative morning, animated ---------- */
function simCarState(trips,sec){
  for(let i=trips.length-1;i>=0;i--){
    const [d,rtt,load]=trips[i];
    if(sec>=d && sec<d+rtt){ const ph=(sec-d)/rtt; return {h:ph<0.5?ph*2:2-ph*2, load:ph<0.5?Math.round(load*(1-ph*2)):0, up:ph<0.5}; }
    if(d<=sec) break;
  }
  return {h:0,load:0,up:false};
}
/* ---------- the card ---------- */
let SIM_TOKEN=0, SIM_PLAY=null;
function simPlaceholderHTML(){
  return `<div class="card simCard" id="simCard"><div class="simHead"><h4>Morning peak simulation</h4><span class="byline">Running ${SIM_RUNS} simulated mornings…</span></div><div class="simLoading"></div></div>`;
}
function scheduleSimRender(){
  const token=++SIM_TOKEN;
  if(SIM_PLAY){ cancelAnimationFrame(SIM_PLAY.raf); SIM_PLAY=null; }
  if(SIM_CACHE.has(simCacheKey(T1_STATE,null,SIM_RUNS)+'R')){ renderSimCard(token); return; }
  setTimeout(()=>{ if(token!==SIM_TOKEN) return; renderSimCard(token); },220);
}
function simControlsHTML(s){
  const lf=s.simLoadFactor??80, sv=s.simServiceVar||'typical';
  return `<div class="simControls">
    <label>Turnstile variability<select id="simServiceVar">${Object.entries(SERVICE_VARIABILITY).map(([k,v])=>`<option value="${k}" ${k===sv?'selected':''}>${v.label}</option>`).join('')}</select></label>
    <label>Practical car loading<select id="simLoadFactor">${[60,70,80,90,100].map(v=>`<option value="${v}" ${v===lf?'selected':''}>${v}% of rated capacity${v===80?' (standard)':''}</option>`).join('')}</select></label>
  </div>`;
}
function simTileHTML(res,i){
  const g=simGrade(res);
  const verdict={green:'Good',amber:'Marginal',red:'Poor'}[g];
  const color=i===0?SIM_COLORS[0]:SIM_COLORS[i%SIM_COLORS.length];
  const key = res.kind==='reception'
    ? `<div class="simBig">${fmtWait(res.p95.p50)}</div><div class="simSmall">95% wait less than this in the busiest hour (${fmtClockSec(res.hourStart)}–${fmtClockSec(res.hourStart+3600)})</div>`
    : `<div class="simBig">${fmtWait(res.mean.p50)}</div><div class="simSmall">average wait in the busiest hour (${fmtClockSec(res.hourStart)}–${fmtClockSec(res.hourStart+3600)})</div>`;
  const backlog = res.backlog.start!=null
    ? `${fmtClockSec(res.backlog.start)} – ${fmtClockSec(res.backlog.end)} <span class="muted">(${Math.round(res.backlog.minutes)} min)</span>`
    : `<span class="muted">none</span>`;
  return `<div class="simTile">
    <div class="simTileHead"><span class="simSwatch" style="background:${color}"></span><b>${escapeHtml(res.name)}</b><span class="badge ${g}">${verdict}</span></div>
    ${key}
    <table class="simMini">
      <tr><td>Longest queue</td><td>${fmt(res.peak.p50,0)} people <span class="muted">(${fmt(res.peak.p10,0)}–${fmt(res.peak.p90,0)})</span></td></tr>
      <tr><td>${res.kind==='reception'?'Average wait':'95% wait under'}</td><td>${res.kind==='reception'?fmtWait(res.mean.p50):fmtWait(res.p95.p50)}</td></tr>
      <tr><td>Waiting over 1 min</td><td>${fmt(res.over60.p50*100,0)}% of people</td></tr>
      <tr><td>Backlog window</td><td>${backlog}</td></tr>
    </table>
  </div>`;
}
function renderSimCard(token){
  const card=document.getElementById('simCard'); if(!card) return;
  const s=T1_STATE;
  let sim;
  try{ sim=simulateMorning(s,null,SIM_RUNS,true); }
  catch(err){ card.innerHTML=`<div class="simHead"><h4>Morning peak simulation</h4></div><div class="callout red">The simulation could not run with these inputs: ${escapeHtml(err.message)}</div>`; return; }
  if(token!==SIM_TOKEN) return;
  const M=sim.M;
  const series=sim.resources.map((res,i)=>({name:res.name,color:SIM_COLORS[i%SIM_COLORS.length],p10:res.queue.p10,p50:res.queue.p50,p90:res.queue.p90}));
  const wseries=sim.resources.map((res,i)=>({name:res.name,color:SIM_COLORS[i%SIM_COLORS.length],p10:res.wait.p10,p50:res.wait.p50,p90:res.wait.p90}));
  const legend=`<div class="chartLegend">${sim.resources.map((res,i)=>`<span><i style="background:${SIM_COLORS[i%SIM_COLORS.length]}"></i>${escapeHtml(res.name)}</span>`).join('')}<span class="muted">Line = typical morning · shading = 8 in 10 mornings</span></div>`;
  const peakRes=sim.resources.reduce((a,b)=>(simGrade(b)==='red'&&simGrade(a)!=='red')||(b.peak.p50>a.peak.p50&&simGrade(b)===simGrade(a))?b:a);
  const startSec=Math.round(peakRes.peakAt||M.Tw0);
  card.innerHTML=`
    <div class="simHead"><h4>Morning peak simulation</h4><span class="byline">${SIM_RUNS} simulated mornings · every person tracked second by second</span></div>
    ${simControlsHTML(s)}
    <div class="simWatch">To watch people move, load your floor plan in <a href="#" onclick="document.querySelector('.tabbtn[data-tab=plan]').click();return false;">Plan simulation</a>.</div>
    <div class="simTiles">${sim.resources.map(simTileHTML).join('')}</div>
    ${legend}
    <div class="simCharts">
      <div><div class="simChartTitle">How many people are queuing</div><svg id="simQueueSvg" class="simChart"></svg></div>
      <div><div class="simChartTitle">How long people wait, by the time they join the queue</div><svg id="simWaitSvg" class="simChart"></svg></div>
    </div>
    <div id="simWhatIf" class="simWhatIf"><div class="muted">Testing what would help…</div></div>
    <p class="note simNote">Each morning draws random arrivals from the Daily Traffic Profile above, random turnstile service times (variability: ${escapeHtml(SERVICE_VARIABILITY[s.simServiceVar||'typical'].label.split(' — ')[0])}), and dispatches lifts with a load-dependent round trip (cars leave when ${fmt(simLoadFactor(s)*100,0)}% full or after ${SIM_DWELL_SEC} s). Covers the arrival period only. See Guide section 14 for method and accuracy.</p>`;

  drawSimLines(document.getElementById('simQueueSvg'),{minutes:sim.minutes,series,height:210,yTitle:'people',playheadId:'simPH1'});
  drawSimLines(document.getElementById('simWaitSvg'),{minutes:sim.minutes,series:wseries,height:210,timeAxis:true,yFmt:v=>v>=60?fmt(v/60,v%60?1:0)+' min':fmt(v,0)+' s',yTitle:'wait',playheadId:'simPH2'});

  moveSimPlayheads(startSec);
  document.getElementById('simServiceVar').addEventListener('change',e=>{ T1_STATE.simServiceVar=e.target.value; scheduleSimRender(); });
  document.getElementById('simLoadFactor').addEventListener('change',e=>{ T1_STATE.simLoadFactor=+e.target.value; scheduleSimRender(); });

  // what-ifs run after the main view is on screen
  setTimeout(()=>{ if(token!==SIM_TOKEN) return; renderSimWhatIf(sim,token);
    const ac=document.getElementById('answersCard');
    if(ac){ try{ ac.innerHTML=designAnswersHTML(designAnswers(T1_STATE,sim,planGeomForAnswers())); }catch(e){ ac.innerHTML='<div class="callout red">Design answers could not be computed: '+escapeHtml(e.message)+'</div>'; } }
  },30);
}
function simWhatIfs(sim){
  const s=T1_STATE, out=[];
  const banks=(s.liftBanks&&s.liftBanks.length)?s.liftBanks:[{}];
  sim.resources.forEach((res,i)=>{
    const g=simGrade(res); if(g==='green') return;
    const ov = res.kind==='reception' ? (k)=>({extraLanes:k,extraLanesAt:res.idx})
             : res.kind==='jump' ? (k)=>({extraJump:k})
             : (k)=>({extraLifts:banks.map((_,bi)=>bi===res.idx?k:0)});
    const metric = res.kind==='reception' ? (x)=>x.p95.p50 : (x)=>x.mean.p50;
    const one=simulateMorning(s,ov(1),SIM_WHATIF_RUNS,false).resources[i];
    // Smallest addition that reaches "Good": doubling + bisection with 8 runs, then confirmed with more runs.
    const okAt=(k,runs)=>simGrade(simulateMorning(s,ov(k),runs,false).resources[i])==='green';
    const cap=40;
    let lo=0, hi=1;
    while(hi<cap && !okAt(hi,8)){ lo=hi; hi=Math.min(hi*2,cap); }
    let need=null;
    if(okAt(hi,8)){
      while(hi-lo>1){ const mid=(lo+hi)>>1; if(okAt(mid,8)) hi=mid; else lo=mid; }
      while(hi<=cap && !okAt(hi,SIM_WHATIF_RUNS)) hi++;
      if(hi<=cap) need={k:hi, res:simulateMorning(s,ov(hi),SIM_WHATIF_RUNS,false).resources[i]};
    }
    const unit=res.kind==='reception'?'lane':res.kind==='jump'?'jump lift':'lift';
    const where=res.kind==='lift'?' to '+res.name:res.kind==='reception'&&sim.res.gates.length>1?' to '+res.name.replace('Turnstiles — ',''):'';
    const base=res.kind==='reception'?res.lanes:res.cars;
    out.push({res, kind:res.kind, label:res.kind==='reception'?'95% wait':'average wait',
      one:{change:'Add 1 '+unit+where, before:metric(res), after:metric(one), grade:simGrade(one), peakBefore:res.peak.p50, peakAfter:one.peak.p50},
      need: need ? {change:'To reach “Good”: '+(base+need.k)+' '+unit+'s'+(res.kind==='lift'?' in '+res.name:'')+' (+'+need.k+')', after:metric(need.res), peakAfter:need.res.peak.p50}
                 : {change:'Adding '+unit+'s alone does not reach “Good” (tested up to +'+cap+')'}});
  });
  return out;
}
function renderSimWhatIf(sim,token){
  const el=document.getElementById('simWhatIf'); if(!el) return;
  let items;
  try{ items=simWhatIfs(sim); }catch(e){ el.innerHTML=''; return; }
  if(token!==SIM_TOKEN) return;
  if(!items.length){ el.innerHTML=`<div class="simWhatIfRow"><span class="badge green">Good</span> Every queue clears quickly in a typical morning — no change needed.</div>`; return; }
  el.innerHTML=`<div class="simChartTitle">What would help</div>`+items.map(it=>`
    <div class="simWhatIfRow">
      <b>${escapeHtml(it.one.change)}</b>
      <span>${it.label} ${fmtWait(it.one.before)} → <b>${fmtWait(it.one.after)}</b> · longest queue ${fmt(it.one.peakBefore,0)} → ${fmt(it.one.peakAfter,0)}</span>
      <span class="badge ${it.one.grade}">${{green:'Good',amber:'Marginal',red:'Still poor'}[it.one.grade]}</span>
    </div>
    <div class="simWhatIfRow">
      <b>${escapeHtml(it.need.change)}</b>
      ${it.need.after!=null?`<span>${it.label} <b>${fmtWait(it.need.after)}</b> · longest queue ${fmt(it.need.peakAfter,0)}</span><span class="badge green">Good</span>`:''}
    </div>`).join('')+(items.some(it=>it.kind==='lift')?`<p class="note" style="margin-top:8px">Added lifts use the same car size and round trip time. A much larger bank may need splitting into low-rise and high-rise zones — confirm with a lift consultant.</p>`:'')+(items.length>1?`<p class="note" style="margin-top:4px">Each change is tested on its own. Fixing reception sends people to the lifts sooner, so re-check the lifts after changing lanes.</p>`:'');
}

/* ---------- report section ---------- */
function buildSimReportSection(num,s,format){
  const onPlan=(typeof planReady==='function')&&planReady();
  const sim=simulateMorning(s,onPlan?planWalkOverrides():null,SIM_RUNS,false);
  let answers='';
  try{
    const A=designAnswers(s,sim,onPlan?planGeom():null);
    const col={green:'#2f9e6a',amber:'#c27a1a',red:'#d64545',info:'#3b5bdb'};
    answers=`<h3>Design answers${onPlan?' (measured on the floor plan)':''}</h3><table class="rptTable"><tr><th style="width:4%">#</th><th style="width:30%">Question</th><th>Answer</th></tr>${A.answers.map(a=>`<tr><td><b style="color:${col[a.grade]||'#111'}">${a.n}</b></td><td>${escapeHtml(a.q)}</td><td><b>${a.head}</b><div style="font-size:10.5px;color:#374151;margin-top:3px">${a.detail}</div></td></tr>`).join('')}</table>`;
  }catch(e){}
  const rows=sim.resources.map(res=>{
    const g=simGrade(res);
    return `<tr><td>${escapeHtml(res.name)}</td><td>${fmt(res.peak.p50,0)} (${fmt(res.peak.p10,0)}–${fmt(res.peak.p90,0)})</td><td>${fmtWait(res.mean.p50)}</td><td>${fmtWait(res.p95.p50)}</td><td>${fmt(res.over60.p50*100,0)}%</td><td>${res.backlog.start!=null?fmtClockSec(res.backlog.start)+'–'+fmtClockSec(res.backlog.end)+' ('+Math.round(res.backlog.minutes)+' min)':'none'}</td><td><span class="rptBadge ${g}">${{green:'GOOD',amber:'MARGINAL',red:'POOR'}[g]}</span></td></tr>`;
  }).join('');
  const series=sim.resources.map((res,i)=>({name:res.name,color:SIM_COLORS[i%SIM_COLORS.length],p10:res.queue.p10,p50:res.queue.p50,p90:res.queue.p90}));
  const chart = format==='pdf' ? `<div style="margin:6px 0 4px">${embedSvgChart(drawSimLines,{minutes:sim.minutes,series,width:640,height:190,yTitle:'people queuing'})}</div><p style="font-size:10.5px;color:#6b7280">${sim.resources.map((r,i)=>`<span style="color:${SIM_COLORS[i%SIM_COLORS.length]}">■</span> ${escapeHtml(r.name)}`).join(' &nbsp; ')} — line: typical morning; shading: 8 in 10 mornings.</p>` : '';
  let what='';
  try{ const items=simWhatIfs(sim); what=items.length?`<p><b>What would help:</b> ${items.map(it=>`${escapeHtml(it.one.change)} — ${it.label} ${fmtWait(it.one.before)} → ${fmtWait(it.one.after)}. ${escapeHtml(it.need.change)}${it.need.after!=null?' — '+it.label+' '+fmtWait(it.need.after):''}.`).join(' ')}</p>`:''; }catch(e){}
  return `<h2>${num}. Morning Peak Simulation</h2>
    <p>${SIM_RUNS} simulated mornings, every person tracked through reception and the lift banks second by second (${escapeHtml(SERVICE_VARIABILITY[s.simServiceVar||'typical'].label)} turnstile variability; cars depart at ${fmt(simLoadFactor(s)*100,0)}% load or after ${SIM_DWELL_SEC} s). Waits are measured over each resource\u2019s busiest hour. Values are the typical morning, with the 8-in-10 range in brackets.</p>
    ${chart}
    <table class="rptTable"><tr><th>Resource</th><th>Longest queue (people)</th><th>Average wait (busiest hour)</th><th>95% wait under</th><th>Waiting &gt; 1 min</th><th>Backlog window</th><th>Rating</th></tr>${rows}</table>
    ${what}
    ${answers}
    <p style="font-size:10.5px;color:#6b7280">Ratings: reception on the 95th-percentile wait (≤1 min good, ≤2 min marginal); lifts on average waiting time and 95th-percentile wait (good: ≤30 s and ≤90 s; marginal: ≤60 s and ≤3 min), all over the busiest hour. Arrival period only; down-peak, interfloor and lunch traffic are not simulated.</p>
    <p style="font-size:10.5px;background:#fdf3e3;padding:8px 10px;border-radius:6px;color:#5b4a2a">${PLANNING_NOTE_HTML.replace(/<\/?p[^>]*>/g,'')}</p>`;
}
