/* ============================================================
   GUIDE DIAGRAMS — the hero flow (with the five question pins),
   the simulation sketch and the plan sketch.
============================================================ */
function gPin(x,y,n){ return `<g><circle cx="${x}" cy="${y}" r="11" fill="#1a1a1a"/><text x="${x}" y="${y+4}" text-anchor="middle" font-size="12" font-weight="700" fill="#fff">${n}</text></g>`; }
function gDots(pts,col){ return pts.map(([x,y])=>`<circle cx="${x}" cy="${y}" r="3.6" fill="${col}"/>`).join(''); }
const G_BLUE='#3b5bdb', G_ORANGE='#e8913a', G_GREEN='#2f9e6a';
function guideHeroSVG(){
  const walk=[[34,150],[52,143],[70,156],[88,148],[106,140],[118,158]];
  const q=[];for(let r=0;r<4;r++)for(let c=0;c<5;c++) q.push([170+c*7.5,112+r*24+(c%2)*6]);
  const jump=[[150,214],[160,206],[172,212],[184,204]];
  const lq=[];for(let r=0;r<3;r++)for(let c=0;c<6;c++) lq.push([452+c*12,128+r*16]);
  return `<svg viewBox="0 0 580 300" class="gHeroSvg" role="img" aria-label="Flow from entrance and car park through turnstiles and lobby to the lifts">
  <rect x="0" y="0" width="580" height="300" rx="14" fill="#faf7f0"/>
  <g font-family="Inter,Segoe UI,sans-serif" font-size="11" fill="#6b6459">
    <rect x="12" y="122" width="10" height="56" fill="#c9c4bc"/><text x="12" y="196">Entrance</text>
    <rect x="60" y="232" width="140" height="56" rx="8" fill="#efe9de"/><text x="88" y="276">Car park (B1–B3)</text>
    <rect x="132" y="196" width="26" height="36" fill="#fbe7d3" stroke="${G_ORANGE}" stroke-width="1.5"/><text x="145" y="250" text-anchor="middle" fill="${G_ORANGE}" font-weight="600">Jump</text><text x="145" y="262" text-anchor="middle" fill="${G_ORANGE}" font-weight="600">lifts</text>
    <rect x="162" y="100" width="44" height="104" fill="${G_GREEN}" fill-opacity=".1" stroke="${G_GREEN}" stroke-dasharray="4 3"/>
    <g stroke="#1a1a1a" stroke-width="3">${[108,128,148,168,188].map(y=>`<line x1="212" y1="${y}" x2="212" y2="${y+12}"/>`).join('')}</g>
    <text x="184" y="56" text-anchor="middle" fill="#1a1a1a" font-weight="600">Turnstiles</text><line x1="196" y1="60" x2="210" y2="104" stroke="#1a1a1a" stroke-width=".8"/>
    <rect x="222" y="64" width="210" height="172" rx="6" fill="#fff" stroke="#e5e1d8"/><text x="327" y="226" text-anchor="middle">Lobby</text>
    <rect x="440" y="64" width="128" height="172" rx="6" fill="#fff" stroke="#e5e1d8"/>
    ${[0,1,2,3].map(i=>`<rect x="${446+i*30}" y="72" width="26" height="24" rx="2" fill="#eceae6" stroke="#c9c4bc"/>`).join('')}
    ${[0,1,2,3].map(i=>`<rect x="${446+i*30}" y="204" width="26" height="24" rx="2" fill="#eceae6" stroke="#c9c4bc"/>`).join('')}
    <rect x="446" y="118" width="116" height="62" fill="#c27a1a" fill-opacity=".1" stroke="#c27a1a" stroke-dasharray="4 3"/>
    <text x="504" y="196" text-anchor="middle">Lift lobby</text>
    <path d="M128 150 H158" stroke="#c9c4bc" stroke-width="1.5" marker-end="url(#gA)"/>
    <path d="M145 196 V180 Q145 172 156 170" fill="none" stroke="${G_ORANGE}" stroke-width="1.5" marker-end="url(#gA2)"/>
    <path d="M232 150 H436" stroke="#c9c4bc" stroke-width="1.5" stroke-dasharray="2 4" marker-end="url(#gA)"/>
    <line x1="162" y1="214" x2="206" y2="214" stroke="#1a1a1a" stroke-width="1"/><text x="184" y="228" text-anchor="middle" fill="#1a1a1a" font-size="10">depth?</text>
  </g>
  <defs><marker id="gA" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L8 4L0 8z" fill="#c9c4bc"/></marker>
    <marker id="gA2" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L8 4L0 8z" fill="${G_ORANGE}"/></marker></defs>
  ${gDots(walk,G_BLUE)}${gDots(q.slice(0,14),G_BLUE)}${gDots(q.slice(14),G_ORANGE)}${gDots(jump,G_ORANGE)}${gDots(lq.slice(0,12),G_BLUE)}${gDots(lq.slice(12),G_ORANGE)}
  ${gDots([[262,130],[300,166],[340,140],[380,158]],G_BLUE)}
  ${gPin(232,112,1)}${gPin(184,248-6,5)}${gPin(150,112,2)}${gPin(327,96,3)}${gPin(504,108,4)}${gPin(118,214,4)}
  </svg>`;
}
function guideSimSVG(){
  const pts=[0,1,3,7,14,26,40,52,58,55,44,30,18,9,4,1,0].map((v,i)=>[20+i*15,110-v*1.4]);
  const band=pts.map(([x,y])=>[x,y-10]).concat(pts.slice().reverse().map(([x,y])=>[x,Math.min(110,y+10)]));
  return `<svg viewBox="0 0 280 130" width="100%" role="img" aria-label="Queue length over the morning">
    <polygon points="${band.map(p=>p.join(',')).join(' ')}" fill="${G_BLUE}" opacity=".12"/>
    <polyline points="${pts.map(p=>p.join(',')).join(' ')}" fill="none" stroke="${G_BLUE}" stroke-width="2.2"/>
    <line x1="20" y1="110" x2="262" y2="110" stroke="#c9c4bc"/><line x1="140" y1="16" x2="140" y2="110" stroke="#1a1a1a" stroke-dasharray="3 3"/>
    <g font-family="Inter,sans-serif" font-size="10" fill="#6b6459"><text x="20" y="124">08:00</text><text x="236" y="124">10:00</text><text x="146" y="26">busiest 15 min</text><text x="200" y="70">line = typical</text><text x="200" y="82">band = 8 in 10</text></g></svg>`;
}
function guidePlanSVG(){
  const d=[];for(let i=0;i<22;i++) d.push([40+((i*37)%170),40+((i*53)%60)]);
  return `<svg viewBox="0 0 280 130" width="100%" role="img" aria-label="Simulated people on a floor plan">
    <rect x="10" y="10" width="260" height="110" rx="10" fill="#faf7f0"/>
    <rect x="24" y="24" width="200" height="90" fill="#fff" stroke="#c9c4bc"/>
    ${[0,1,2,3].map(i=>`<rect x="${232}" y="${26+i*22}" width="26" height="18" fill="#eceae6" stroke="#c9c4bc"/>`).join('')}
    <rect x="186" y="30" width="40" height="80" fill="#c27a1a" fill-opacity=".14" stroke="#c27a1a" stroke-dasharray="4 3"/>
    <g stroke="#1a1a1a" stroke-width="2.5">${[40,56,72,88].map(y=>`<line x1="110" y1="${y}" x2="110" y2="${y+9}"/>`).join('')}</g>
    ${gDots(d.slice(0,14).map(([x,y])=>[x*0.55+40,y+6]),G_BLUE)}${gDots(d.slice(14).map(([x,y])=>[x*0.3+150,y+6]),G_ORANGE)}
    ${gDots([[196,46],[206,58],[198,74],[212,88]],'#d64545')}
    ${gPin(110,30,1)}${gPin(206,22,4)}</svg>`;
}
const GT='font-family="Inter,Segoe UI,sans-serif"';
function guideQueueSVG(){
  return `<svg viewBox="0 0 300 150" width="100%" role="img" aria-label="Arrivals against turnstile capacity">
   <g ${GT} font-size="11" fill="#4b463e">
    <text x="10" y="18" font-weight="600" fill="#1a1a1a">Arrivals λ</text><text x="182" y="18" font-weight="600" fill="#1a1a1a">Lanes c × rate μ</text>
    ${gDots([[18,40],[34,34],[30,52],[48,44],[60,38],[56,58],[74,48],[88,42],[84,60],[100,50]],G_BLUE)}
    <path d="M110 48 H170" stroke="#c9c4bc" stroke-width="1.5" marker-end="url(#gA)"/>
    <g stroke="#1a1a1a" stroke-width="3">${[28,40,52,64].map(y=>`<line x1="190" y1="${y}" x2="190" y2="${y+7}"/>`).join('')}</g>
    <path d="M196 48 H250" stroke="#c9c4bc" stroke-width="1.5" marker-end="url(#gA)"/><text x="256" y="52">Lobby</text>
    <rect x="10" y="84" width="130" height="54" rx="8" fill="#e8f5ee"/><text x="20" y="104" fill="${G_GREEN}" font-weight="600">λ below c·μ</text><text x="20" y="122">short queue, clears</text>
    <rect x="156" y="84" width="134" height="54" rx="8" fill="#fdecec"/><text x="166" y="104" fill="#d64545" font-weight="600">λ above c·μ</text><text x="166" y="122">queue keeps growing</text>
   </g><defs><marker id="gA" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L8 4L0 8z" fill="#c9c4bc"/></marker></defs></svg>`;
}
function guideEgressSVG(){
  return `<svg viewBox="0 0 300 150" width="100%" role="img" aria-label="Occupant load and exit width">
   <g ${GT} font-size="11" fill="#4b463e">
    <rect x="10" y="14" width="86" height="60" rx="6" fill="#fff" stroke="#c9c4bc"/><text x="53" y="38" text-anchor="middle" font-weight="600" fill="#1a1a1a">Lobby</text><text x="53" y="56" text-anchor="middle">600 m²</text>
    <text x="104" y="48">÷ 0.65 m²</text>
    <rect x="160" y="14" width="66" height="60" rx="6" fill="#eef2ff"/><text x="193" y="40" text-anchor="middle" font-weight="600" fill="${G_BLUE}">923</text><text x="193" y="56" text-anchor="middle">people</text>
    <text x="10" y="102" font-weight="600" fill="#1a1a1a">Exit width</text>
    <text x="10" y="120">Stairs: 923 × 10 mm = 9.25 m</text><text x="10" y="138">Doors, corridors: 923 × 6.5 mm = 6.0 m</text>
    <rect x="236" y="92" width="56" height="50" rx="6" fill="#fdf3e3"/><text x="264" y="112" text-anchor="middle" font-size="10" fill="#7a5b1f">Turnstiles</text><text x="264" y="126" text-anchor="middle" font-size="10" fill="#7a5b1f">count 0</text>
   </g></svg>`;
}
function guideLiftSVG(){
  return `<svg viewBox="0 0 300 150" width="100%" role="img" aria-label="Lift handling capacity and interval">
   <g ${GT} font-size="11" fill="#4b463e">
    ${[0,1,2,3].map(i=>`<rect x="${14+i*30}" y="16" width="24" height="70" rx="3" fill="#fff" stroke="#c9c4bc"/><rect x="${17+i*30}" y="${20+((i*23)%46)}" width="18" height="18" rx="2" fill="${i===0?G_ORANGE:'#eceae6'}"/>`).join('')}
    <text x="14" y="104">4 cars, round trip 120 s</text>
    <text x="150" y="30" font-weight="600" fill="#1a1a1a">Interval = RTT ÷ cars</text><text x="150" y="46">120 ÷ 4 = <tspan font-weight="600" fill="${G_GREEN}">30 s</tspan> (good)</text>
    <text x="150" y="72" font-weight="600" fill="#1a1a1a">HC5 = 300 × cars × P ÷ RTT</text><text x="150" y="88">= 300 × 4 × 10.4 ÷ 120 = 104</text><text x="150" y="104">people in 5 min</text>
    <rect x="10" y="116" width="282" height="26" rx="6" fill="#eef2ff"/><text x="20" y="133">NBCS 5A: 10–15% of the population (multi-tenant)</text>
   </g></svg>`;
}
function buildGuide(){
  const put=(id,svg)=>{ const e=document.getElementById(id); if(e&&e.closest('.gCard')) e.innerHTML=svg; };
  put('queueDiagram',guideQueueSVG()); put('egressDiagram',guideEgressSVG()); put('liftDiagram',guideLiftSVG());
  const h=document.querySelector('.gHeroFig'); if(h) h.innerHTML=guideHeroSVG();
  const c=document.querySelectorAll('.gSimSvg'); if(c[0]) c[0].innerHTML=guideSimSVG(); if(c[1]) c[1].innerHTML=guidePlanSVG();
  const n=document.getElementById('guideNote'); if(n&&typeof PLANNING_NOTE_HTML!=='undefined') n.outerHTML=PLANNING_NOTE_HTML;
}
