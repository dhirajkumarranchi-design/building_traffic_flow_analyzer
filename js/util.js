/* ============================================================
   UTILITIES
============================================================ */
function fmt(n,d=0){ if(n==null||!isFinite(n)) return '—'; return n.toLocaleString(undefined,{minimumFractionDigits:d,maximumFractionDigits:d}); }
function clamp(v,a,b){ return Math.max(a,Math.min(b,v)); }
function mulberry32(seed){ return function(){ seed|=0; seed=seed+0x6D2B79F5|0; let t=Math.imul(seed^seed>>>15,1|seed); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; }; }
function factorial(n){ let r=1; for(let i=2;i<=n;i++) r*=i; return r; }
function erlangC(a,c){
  if(a<=0) return {Pwait:0,stable:true};
  if(a>=c) return {Pwait:1,stable:false};
  let sum=0;
  for(let k=0;k<c;k++){ sum += Math.pow(a,k)/factorial(k); }
  const lastTerm=(Math.pow(a,c)/factorial(c))*(c/(c-a));
  return {Pwait:lastTerm/(sum+lastTerm), stable:true};
}
function marginBand(pct){ if(pct<0) return 'red'; if(pct<15) return 'amber'; return 'green'; }
function marginLabel(pct){ if(pct<0) return 'FAILS AT PEAK'; if(pct<15) return 'TIGHT / MARGINAL'; return 'CLEAR'; }
function formatClock(t){
  let totalMin=Math.round(t*60);
  totalMin=((totalMin%1440)+1440)%1440;
  const hh=Math.floor(totalMin/60), mm=totalMin%60;
  return String(hh).padStart(2,'0')+':'+String(mm).padStart(2,'0');
}
function fmtDuration(h){
  const totalMin=Math.round(h*60);
  const hh=Math.floor(totalMin/60), mm=totalMin%60;
  return hh+'h '+String(mm).padStart(2,'0')+'m';
}

/* ============================================================
   SVG GAUGE
============================================================ */
function polarToCartesian(cx,cy,r,angleDeg){ const rad=angleDeg*Math.PI/180; return {x:cx+r*Math.cos(rad), y:cy-r*Math.sin(rad)}; }
function arcPath(cx,cy,r,startAngle,endAngle){
  const start=polarToCartesian(cx,cy,r,startAngle), end=polarToCartesian(cx,cy,r,endAngle);
  const largeArc=Math.abs(startAngle-endAngle)>180?1:0;
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${r} ${r} 0 ${largeArc} 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
}
function valueToAngle(v,max){ const vv=clamp(v,0,max); return 180-(vv/max)*180; }
function drawGauge(svgEl,{value,max,zones,unit='',decimals=0,sub=''}){
  const cx=110, cy=100, r=80, sw=10;
  let html='';
  html+=`<path d="${arcPath(cx,cy,r,180,0)}" stroke="#f0f1f4" stroke-width="${sw}" fill="none" stroke-linecap="round"/>`;
  let prevAngle=180;
  zones.forEach((z,i)=>{
    const angle=valueToAngle(z.to*max,max);
    // tiny gap between zones keeps the arc calm and readable
    const a0=i===0?prevAngle:prevAngle-1.2, a1=i===zones.length-1?angle:angle+1.2;
    html+=`<path d="${arcPath(cx,cy,r,a0,a1)}" stroke="${z.color}" stroke-width="${sw}" fill="none" stroke-linecap="${i===0||i===zones.length-1?'round':'butt'}" opacity="0.85"/>`;
    prevAngle=angle;
  });
  const na=valueToAngle(value,max);
  const tip=polarToCartesian(cx,cy,r-16,na);
  html+=`<line x1="${cx}" y1="${cy}" x2="${tip.x.toFixed(2)}" y2="${tip.y.toFixed(2)}" stroke="#111827" stroke-width="2.5" stroke-linecap="round"/>`;
  html+=`<circle cx="${cx}" cy="${cy}" r="5" fill="#111827"/>`;
  html+=`<text x="${cx}" y="${cy+34}" text-anchor="middle" class="gauge-value">${fmt(value,decimals)}${unit}</text>`;
  if(sub) html+=`<text x="${cx}" y="${cy+52}" text-anchor="middle" font-family="Inter,-apple-system,Segoe UI,sans-serif" font-size="11" fill="#9ca3af">${sub}</text>`;
  svgEl.setAttribute('viewBox','0 0 220 160');
  svgEl.innerHTML=html;
}

/* ============================================================
   SELF-CONTAINED SVG/DIV CHARTS (no external chart library)
============================================================ */
function drawDualAreaChart(svgEl,{bins,width=620,height=250}){
  const pad={l:40,r:12,t:14,b:26};
  const innerW=width-pad.l-pad.r, innerH=height-pad.t-pad.b;
  const ts=bins.map(b=>b.t);
  const tMin=Math.min(...ts), tMax=Math.max(...ts);
  const maxV=Math.max(...bins.map(b=>Math.max(b.arrival,b.departure)))*1.15||1;
  const xScale=t=>pad.l+((t-tMin)/(tMax-tMin))*innerW;
  const yScale=v=>pad.t+innerH-(v/maxV)*innerH;
  const linePath=key=>bins.map((b,i)=>(i===0?'M':'L')+xScale(b.t).toFixed(1)+' '+yScale(b[key]).toFixed(1)).join(' ');
  const closeBase=path=>path+` L ${xScale(ts[ts.length-1]).toFixed(1)} ${(pad.t+innerH).toFixed(1)} L ${xScale(ts[0]).toFixed(1)} ${(pad.t+innerH).toFixed(1)} Z`;
  const overlapLine=bins.map((b,i)=>(i===0?'M':'L')+xScale(b.t).toFixed(1)+' '+yScale(Math.min(b.arrival,b.departure)).toFixed(1)).join(' ');

  let grid='';
  for(let i=0;i<=4;i++){
    const gy=pad.t+innerH-(i/4)*innerH, gv=(i/4)*maxV;
    grid+=`<line x1="${pad.l}" y1="${gy.toFixed(1)}" x2="${width-pad.r}" y2="${gy.toFixed(1)}" stroke="#f0f1f4" stroke-width="1"/>`;
    grid+=`<text x="${pad.l-6}" y="${(gy+3).toFixed(1)}" font-size="9" text-anchor="end" fill="#9ca3af" font-family="Inter,-apple-system,Segoe UI,sans-serif">${gv.toFixed(0)}</text>`;
  }
  const rangeHours=tMax-tMin;
  const tickStep = rangeHours>10?2:(rangeHours>4?1:0.5);
  let xticks='';
  const firstTick=Math.ceil(tMin/tickStep)*tickStep;
  for(let t=firstTick;t<=tMax+1e-6;t+=tickStep){
    const xx=xScale(t);
    xticks+=`<text x="${xx.toFixed(1)}" y="${height-6}" font-size="9" text-anchor="middle" fill="#9ca3af" font-family="Inter,-apple-system,Segoe UI,sans-serif">${formatClock(t)}</text>`;
  }
  svgEl.setAttribute('viewBox',`0 0 ${width} ${height}`);
  svgEl.innerHTML=`${grid}
    <path d="${closeBase(linePath('arrival'))}" fill="#3b5bdb" opacity="0.10"/>
    <path d="${closeBase(linePath('departure'))}" fill="#e8913a" opacity="0.12"/>
    <path d="${closeBase(overlapLine)}" fill="#8b6fd6" opacity="0.35"/>
    <path d="${linePath('arrival')}" stroke="#3b5bdb" stroke-width="2" fill="none" stroke-linejoin="round"/>
    <path d="${linePath('departure')}" stroke="#e8913a" stroke-width="2" fill="none" stroke-linejoin="round"/>
    <line x1="${pad.l}" y1="${(pad.t+innerH).toFixed(1)}" x2="${width-pad.r}" y2="${(pad.t+innerH).toFixed(1)}" stroke="#e5e7eb" stroke-width="1"/>
    ${xticks}`;
}
function drawMarginChart(container,items){
  container.innerHTML='';
  const maxAbs=Math.max(40,...items.map(i=>Math.abs(i.margin)));
  items.forEach(it=>{
    const band=marginBand(it.margin);
    const color=band==='red'?'#d64545':band==='amber'?'#c27a1a':'#2f9e6a';
    const pct=clamp(Math.abs(it.margin)/maxAbs*50,0,50);
    const row=document.createElement('div');
    row.className='marginRow';
    const barStyle= it.margin>=0 ? `left:50%;width:${pct}%;background:${color};` : `right:50%;width:${pct}%;background:${color};`;
    row.innerHTML=`<div class="lbl">${it.name}</div>
      <div class="marginRowTrack"><div class="marginRowZero"></div><div class="marginRowBar" style="${barStyle}"></div></div>
      <div class="marginRowVal" style="color:${color}">${it.margin>=0?'+':''}${fmt(it.margin,1)}%</div>`;
    container.appendChild(row);
  });
}
function drawSimpleVBars(container,{labels,values,color,height=110}){
  container.innerHTML='';
  const wrap=document.createElement('div');
  wrap.className='vbarWrap'; wrap.style.height=height+'px';
  const maxV=Math.max(...values);
  values.forEach((v,i)=>{
    const col=document.createElement('div'); col.className='vbarCol'; col.style.height='100%';
    const bar=document.createElement('div'); bar.className='vbarBar';
    bar.style.background=color; bar.style.height=(v/maxV*82)+'%';
    bar.style.animationDelay=(i*90)+'ms';
    const lab=document.createElement('div'); lab.className='vbarLab'; lab.textContent=labels[i];
    col.appendChild(bar); col.appendChild(lab);
    wrap.appendChild(col);
  });
  container.appendChild(wrap);
}

/* ============================================================
   DOT-DENSITY ILLUSTRATION
============================================================ */
function renderDotBox(container,{sfPerPerson,boxSf=100,seed=7,maxDots=110,heightPx=100,animate=false}){
  container.innerHTML='';
  const box=document.createElement('div');
  box.className='dotbox';
  box.style.height=heightPx+'px';
  let n = Math.max(1, Math.round(boxSf/Math.max(sfPerPerson,0.4)));
  n=Math.min(n,maxDots);
  const rand=mulberry32(seed);
  for(let i=0;i<n;i++){
    const dot=document.createElement('span');
    dot.className='dot'+(animate?' dotAnim':'');
    if(animate) dot.style.animationDelay=(i*14)+'ms';
    dot.style.left=(4+rand()*92)+'%';
    dot.style.top=(6+rand()*88)+'%';
    box.appendChild(dot);
  }
  container.appendChild(box);
}

/* ============================================================
   LOS REFERENCE TABLE
============================================================ */
const LOS_LEVELS=[
  {code:'A',min:13,illus:15,desc:'Free circulation, no interference between pedestrians'},
  {code:'B',min:10,illus:11.5,desc:'Adequate space, occasional minor conflicts'},
  {code:'C',min:7, illus:8.5, desc:'Comfortable standing, circulation restricted'},
  {code:'D',min:3, illus:5,   desc:'Limited flow, personal space compromised'},
  {code:'E',min:2, illus:2.5, desc:'Touching distance, shuffling movement only'},
  {code:'F',min:0, illus:1.5, desc:'Crowd-crush risk, virtually immobile'},
];

/* ============================================================
   DOCUMENTATION: static illustrations
============================================================ */
function buildDocIllustrations(){
  // LOS cards
  const losRow=document.getElementById('losIllustration');
  losRow.innerHTML='';
  LOS_LEVELS.forEach((lv,i)=>{
    const card=document.createElement('div');
    card.className='losCard';
    card.innerHTML=`<div class="code">LOS ${lv.code}</div><div class="sfp">≥ ${lv.min} sf/person</div>`;
    const boxHolder=document.createElement('div');
    card.appendChild(boxHolder);
    const desc=document.createElement('div');
    desc.className='desc';
    desc.textContent=lv.desc;
    card.appendChild(desc);
    losRow.appendChild(card);
    renderDotBox(boxHolder,{sfPerPerson:lv.illus, boxSf:100, seed:20+i, heightPx:78, animate:true});
  });

  // PHF illustration: two small bar charts, high PHF vs low PHF, same total volume
  const phfDiv=document.getElementById('phfIllustration');
  const wrap=document.createElement('div');
  wrap.style.display='grid'; wrap.style.gridTemplateColumns='1fr 1fr'; wrap.style.gap='16px'; wrap.style.maxWidth='760px';
  const w1=document.createElement('div'); w1.innerHTML='<div class="note" style="margin-bottom:4px">PHF ≈ 0.90 (even)</div>';
  const b1=document.createElement('div'); w1.appendChild(b1);
  const w2=document.createElement('div'); w2.innerHTML='<div class="note" style="margin-bottom:4px">PHF ≈ 0.60 (bursty)</div>';
  const b2=document.createElement('div'); w2.appendChild(b2);
  wrap.appendChild(w1); wrap.appendChild(w2);
  phfDiv.appendChild(wrap);
  const binLabels=['0-15','15-30','30-45','45-60'];
  const even=[24,26,25,25], bursty=[12,44,30,14]; // both sum ~100
  drawSimpleVBars(b1,{labels:binLabels,values:even,color:'#3b5bdb'});
  drawSimpleVBars(b2,{labels:binLabels,values:bursty,color:'#c27a1a'});

  // Queue diagram
  const q=document.getElementById('queueDiagram');
  q.innerHTML=`<svg class="diagram flowSvg" viewBox="0 0 800 160">
    <defs><marker id="arrow" markerWidth="10" markerHeight="10" refX="8" refY="3" orient="auto"><path d="M0,0 L8,3 L0,6 z" fill="#111827"/></marker></defs>
    <text x="40" y="30" font-size="12" fill="#6b7280">λ (arrival rate)</text>
    <line x1="20" y1="80" x2="130" y2="80" stroke="#111827" stroke-width="2" marker-end="url(#arrow)"/>
    <rect x="140" y="50" width="110" height="60" fill="#e3eaf6" stroke="#3b5bdb" stroke-width="1.5"/>
    <text x="195" y="75" font-size="12" text-anchor="middle" fill="#111827">Queue</text>
    <text x="195" y="92" font-size="10" text-anchor="middle" fill="#6b7280">Wq</text>
    <line x1="250" y1="80" x2="320" y2="80" stroke="#111827" stroke-width="2" marker-end="url(#arrow)"/>
    <rect x="330" y="40" width="150" height="80" fill="#e9f7ef" stroke="#2f9e6a" stroke-width="1.5"/>
    <text x="405" y="70" font-size="12" text-anchor="middle" fill="#111827">Servers (c, μ)</text>
    <text x="405" y="88" font-size="10" text-anchor="middle" fill="#6b7280">Reception / turnstiles</text>
    <text x="405" y="104" font-size="10" text-anchor="middle" fill="#6b7280">service rate μ each</text>
    <line x1="480" y1="80" x2="560" y2="80" stroke="#111827" stroke-width="2" marker-end="url(#arrow)"/>
    <rect x="570" y="50" width="150" height="60" fill="#fdf4e6" stroke="#c27a1a" stroke-width="1.5"/>
    <text x="645" y="72" font-size="12" text-anchor="middle" fill="#111827">Linger / wait</text>
    <text x="645" y="90" font-size="10" text-anchor="middle" fill="#6b7280">for lift or escort</text>
    <line x1="720" y1="80" x2="780" y2="80" stroke="#111827" stroke-width="2" marker-end="url(#arrow)"/>
    <text x="740" y="30" font-size="12" fill="#6b7280">exits lobby</text>
    <text x="405" y="145" font-size="11" text-anchor="middle" fill="#111827" font-weight="700">L (people in lobby at any instant) = λ × [Wq + 1/μ + linger time]</text>
    <circle r="5" fill="#3b5bdb"><animateMotion path="M20,80 L780,80" dur="6s" begin="0s" repeatCount="indefinite"/></circle>
    <circle r="5" fill="#3b5bdb" opacity="0.7"><animateMotion path="M20,80 L780,80" dur="6s" begin="1.5s" repeatCount="indefinite"/></circle>
    <circle r="5" fill="#3b5bdb" opacity="0.5"><animateMotion path="M20,80 L780,80" dur="6s" begin="3s" repeatCount="indefinite"/></circle>
    <circle r="5" fill="#3b5bdb" opacity="0.3"><animateMotion path="M20,80 L780,80" dur="6s" begin="4.5s" repeatCount="indefinite"/></circle>
  </svg>`;

  // Egress diagram
  const e=document.getElementById('egressDiagram');
  e.innerHTML=`<svg class="diagram flowSvg" viewBox="0 0 760 130">
    <rect x="20" y="20" width="200" height="90" fill="#f7f8fa" stroke="#e5e7eb"/>
    <text x="120" y="65" font-size="12" text-anchor="middle" fill="#111827">Lobby</text>
    <text x="120" y="82" font-size="10" text-anchor="middle" fill="#6b7280">Occupant Load = Area ÷ OLF</text>
    <line x1="220" y1="45" x2="300" y2="45" stroke="#111827" stroke-width="10"/>
    <line x1="220" y1="85" x2="300" y2="85" stroke="#111827" stroke-width="10"/>
    <text x="260" y="35" font-size="10" text-anchor="middle" fill="#6b7280">exit doors</text>
    <text x="360" y="45" font-size="11" fill="#111827">clear width (in) ≥</text>
    <text x="360" y="85" font-size="11" fill="#111827">Occupant Load × factor</text>
    <rect x="580" y="20" width="160" height="90" fill="#fdeeee" stroke="#d64545"/>
    <text x="660" y="60" font-size="11" text-anchor="middle" fill="#111827">If available &lt;</text>
    <text x="660" y="76" font-size="11" text-anchor="middle" fill="#111827">required → FAIL</text>
    <text x="660" y="92" font-size="10" text-anchor="middle" fill="#6b7280">code violation</text>
    <circle r="4.5" fill="#111827"><animateMotion path="M150,45 L340,45" dur="2.6s" begin="0s" repeatCount="indefinite"/></circle>
    <circle r="4.5" fill="#111827" opacity="0.6"><animateMotion path="M150,45 L340,45" dur="2.6s" begin="0.9s" repeatCount="indefinite"/></circle>
    <circle r="4.5" fill="#111827"><animateMotion path="M150,85 L340,85" dur="2.6s" begin="0.45s" repeatCount="indefinite"/></circle>
    <circle r="4.5" fill="#111827" opacity="0.6"><animateMotion path="M150,85 L340,85" dur="2.6s" begin="1.35s" repeatCount="indefinite"/></circle>
  </svg>`;

  // Lift diagram
  const l=document.getElementById('liftDiagram');
  l.innerHTML=`<svg class="diagram flowSvg" viewBox="0 0 760 150">
    <rect x="30" y="20" width="30" height="110" fill="#e3eaf6" stroke="#3b5bdb"/>
    <rect x="66" y="20" width="30" height="110" fill="#e3eaf6" stroke="#3b5bdb"/>
    <rect x="102" y="20" width="30" height="110" fill="#e3eaf6" stroke="#3b5bdb"/>
    <rect x="38" y="90" width="14" height="30" fill="#3b5bdb" class="liftCar1"/>
    <rect x="74" y="50" width="14" height="30" fill="#3b5bdb" class="liftCar2"/>
    <rect x="110" y="30" width="14" height="30" fill="#3b5bdb" class="liftCar3"/>
    <text x="80" y="145" font-size="10" text-anchor="middle" fill="#6b7280">lift bank (L cars)</text>
    <path d="M170,60 C 230,20 300,20 350,60" stroke="#111827" stroke-width="1.5" fill="none" marker-end="url(#arrow)"/>
    <path d="M350,70 C 300,110 230,110 170,70" stroke="#111827" stroke-width="1.5" fill="none" stroke-dasharray="3,3"/>
    <text x="260" y="20" font-size="10" text-anchor="middle" fill="#6b7280">round trip time (RTT)</text>
    <rect x="380" y="30" width="340" height="90" fill="#f7f8fa" stroke="#e5e7eb"/>
    <text x="550" y="55" font-size="12" text-anchor="middle" fill="#111827" font-weight="700">HC5% = 100·L·CC·300 ÷ (RTT·Pop)</text>
    <text x="550" y="78" font-size="11" text-anchor="middle" fill="#111827">Interval = RTT ÷ L</text>
    <text x="550" y="100" font-size="10" text-anchor="middle" fill="#6b7280">NBCS 2026 (5A): HC5 10–15% multi-tenant, 15–25% single · interval < 30 s very good</text>
  </svg>`;
}
