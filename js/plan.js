/* ============================================================
   PLAN SIMULATION — load a floor plan (DXF, PDF or image), find
   or mark the entrance, turnstiles, lobby and lift banks, measure
   them, and run the morning simulation on the drawing itself.
   Coordinates are kept in drawing units with y pointing down;
   PLAN.mPerUnit converts them to metres.
============================================================ */
const PLAN_WALK_SPEED=1.2;   // m/s — typical commuter walking speed (Fruin)
const PLAN_DETOUR=1.15;      // walked path ÷ straight line
const PLAN_QUEUE_M2=1.0;     // m² per standing person in a queue (Fruin C/D); space sizing adds 25% circulation
const PLAN_DOT_R=0.24;       // m — drawn radius of one person
const PLAN_LIFT_DEPTH=3.5;   // m — default depth of the waiting zone in front of a lift bank
const PDFJS_URL='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
const PDFJS_WORKER='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
const DXF_UNITS={1:['inches',0.0254],2:['feet',0.3048],4:['millimetres',0.001],5:['centimetres',0.01],6:['metres',1]};

const PLAN={src:null, mPerUnit:null, unitsNote:'', markers:{entrance:null,gates:[],jump:null,lobby:null,banks:[]},
  detected:null, view:null, mode:'pan', pending:[], scaleDraft:null, sim:null, simToken:0, play:null, shown:false};

/* ---------- DXF reading ---------- */
function dxfGv(g,code){ for(const p of g) if(p[0]===code) return p[1]; return null; }
function dxfParse(text){
  const L=text.split(/\r\n|\r|\n/), P=[];
  for(let i=0;i+1<L.length;i+=2){ const c=parseInt(L[i],10); if(isNaN(c)){ i--; continue; } P.push([c,L[i+1].trim()]); }
  let i=0; const header={}, blocks={}, entities=[];
  const readEntities=(stop)=>{
    const out=[];
    while(i<P.length){
      const [c,v]=P[i];
      if(c===0 && (v===stop||v==='ENDSEC'||v==='EOF')) return out;
      if(c===0){ const e={type:v,g:[]}; i++; while(i<P.length&&P[i][0]!==0){ e.g.push(P[i]); i++; } out.push(e); continue; }
      i++;
    }
    return out;
  };
  while(i<P.length){
    const [c,v]=P[i];
    if(!(c===0&&v==='SECTION')){ i++; continue; }
    const name=P[i+1]?P[i+1][1]:''; i+=2;
    if(name==='HEADER'){
      while(i<P.length && !(P[i][0]===0&&P[i][1]==='ENDSEC')){
        if(P[i][0]===9){ const key=P[i][1]; i++; const vals=[]; while(i<P.length&&P[i][0]!==9&&P[i][0]!==0){ vals.push(P[i]); i++; } header[key]=vals; }
        else i++;
      }
    } else if(name==='BLOCKS'){
      while(i<P.length && !(P[i][0]===0&&P[i][1]==='ENDSEC')){
        if(P[i][0]===0&&P[i][1]==='BLOCK'){
          const b={g:[]}; i++;
          while(i<P.length&&P[i][0]!==0){ b.g.push(P[i]); i++; }
          b.name=dxfGv(b.g,2)||dxfGv(b.g,3)||''; b.bx=parseFloat(dxfGv(b.g,10))||0; b.by=parseFloat(dxfGv(b.g,20))||0;
          b.ents=readEntities('ENDBLK'); blocks[b.name]=b;
          if(i<P.length&&P[i][1]==='ENDBLK'){ i++; while(i<P.length&&P[i][0]!==0) i++; }
        } else i++;
      }
    } else if(name==='ENTITIES'){
      entities.push(...readEntities('ENDSEC'));
    } else {
      while(i<P.length && !(P[i][0]===0&&P[i][1]==='ENDSEC')) i++;
    }
  }
  return {header,blocks,entities};
}
// Flatten to world polylines / texts / top-level block references (y flipped to point down).
function dxfFlatten(dxf){
  const polys=[], texts=[], inserts=[];
  const mul=(m,n)=>[m[0]*n[0]+m[2]*n[1], m[1]*n[0]+m[3]*n[1], m[0]*n[2]+m[2]*n[3], m[1]*n[2]+m[3]*n[3], m[0]*n[4]+m[2]*n[5]+m[4], m[1]*n[4]+m[3]*n[5]+m[5]];
  const ap=(m,x,y)=>[m[0]*x+m[2]*y+m[4], m[1]*x+m[3]*y+m[5]];
  const localBox={};
  const walk=(ents,M,layerCtx,top,depth,out)=>{
    for(let k=0;k<ents.length;k++){
      const e=ents[k], g=e.g;
      let layer=dxfGv(g,8)||'0'; if(layer==='0'&&layerCtx) layer=layerCtx;
      const num=(c,d=0)=>{ const v=dxfGv(g,c); const f=v==null?NaN:parseFloat(v); return isNaN(f)?d:f; };
      const tag={layer,top};
      switch(e.type){
        case 'LINE': out.polys.push({...tag,pts:[ap(M,num(10),num(20)),ap(M,num(11),num(21))],closed:false}); break;
        case 'LWPOLYLINE': {
          const pts=[]; let x=null;
          for(const [c,v] of g){ if(c===10) x=parseFloat(v); else if(c===20&&x!=null){ pts.push(ap(M,x,parseFloat(v))); x=null; } }
          if(pts.length>1) out.polys.push({...tag,pts,closed:(num(70)&1)===1}); break;
        }
        case 'POLYLINE': {
          const pts=[], closed=(num(70)&1)===1; let j=k+1;
          while(j<ents.length&&ents[j].type==='VERTEX'){ const vg=ents[j].g; pts.push(ap(M,parseFloat(dxfGv(vg,10))||0,parseFloat(dxfGv(vg,20))||0)); j++; }
          if(j<ents.length&&ents[j].type==='SEQEND') j++;
          k=j-1; if(pts.length>1) out.polys.push({...tag,pts,closed}); break;
        }
        case 'CIRCLE': case 'ARC': {
          const cx=num(10),cy=num(20),r=num(40); let a0=0,a1=360;
          if(e.type==='ARC'){ a0=num(50); a1=num(51); if(a1<=a0) a1+=360; }
          const n=Math.max(8,Math.ceil((a1-a0)/12)), pts=[];
          for(let q=0;q<=n;q++){ const a=(a0+(a1-a0)*q/n)*Math.PI/180; pts.push(ap(M,cx+r*Math.cos(a),cy+r*Math.sin(a))); }
          out.polys.push({...tag,pts,closed:e.type==='CIRCLE',circle:true}); break;
        }
        case 'TEXT': case 'MTEXT': {
          let t=''; for(const [c,v] of g) if(c===1||c===3) t+=v;
          t=t.replace(/\\P/gi,' ').replace(/\\[A-Za-z][^;\\]*;/g,'').replace(/[{}]/g,'').replace(/\\~/g,' ').trim();
          const [x,y]=ap(M,num(10),num(20)); out.texts.push({...tag,text:t,x,y,h:Math.abs(num(40,1)*Math.hypot(M[0],M[1]))}); break;
        }
        case 'INSERT': {
          const name=dxfGv(g,2), b=dxf.blocks[name]; if(!b||depth>8) break;
          const sx=num(41,1), sy=num(42,1), rot=num(50,0)*Math.PI/180, c=Math.cos(rot), s=Math.sin(rot);
          let T=[sx*c,sx*s,-sy*s,sy*c,num(10),num(20)]; T=mul(T,[1,0,0,1,-b.bx,-b.by]);
          walk(b.ents,mul(M,T),layer,top||{name,layer},depth+1,out);
          if(!top){
            if(!localBox[name]){ const tmp={polys:[],texts:[]}; walk(b.ents,[1,0,0,1,-b.bx,-b.by],layer,{name},depth+1,tmp);
              let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity; for(const p of tmp.polys) for(const [px,py] of p.pts){ x0=Math.min(x0,px); y0=Math.min(y0,py); x1=Math.max(x1,px); y1=Math.max(y1,py); }
              localBox[name]=isFinite(x0)?[x0,y0,x1,y1]:null; }
            const lb=localBox[name];
            if(lb){ const W=mul(M,T); const [cx,cy]=ap(W,(lb[0]+lb[2])/2,(lb[1]+lb[3])/2);
              const ux=Math.hypot(W[0],W[1]), uy=Math.hypot(W[2],W[3]);
              inserts.push({name,layer,cx,cy,w:(lb[2]-lb[0])*ux,h:(lb[3]-lb[1])*uy,ang:Math.atan2(W[1],W[0])}); }
          }
          break;
        }
      }
    }
  };
  walk(dxf.entities,[1,0,0,1,0,0],null,null,0,{polys,texts});
  // flip y so the plan reads like the drawing on screen
  polys.forEach(p=>p.pts.forEach(pt=>{ pt[1]=-pt[1]; }));
  texts.forEach(t=>{ t.y=-t.y; });
  inserts.forEach(n=>{ n.cy=-n.cy; n.ang=-n.ang; });
  let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
  polys.forEach(p=>p.pts.forEach(([x,y])=>{ if(x<x0)x0=x; if(y<y0)y0=y; if(x>x1)x1=x; if(y>y1)y1=y; }));
  return {polys,texts,inserts,ext:isFinite(x0)?[x0,y0,x1,y1]:[0,0,1,1]};
}

/* ---------- geometry helpers ---------- */
const pv={
  sub:(a,b)=>[a[0]-b[0],a[1]-b[1]], add:(a,b)=>[a[0]+b[0],a[1]+b[1]], mul:(a,k)=>[a[0]*k,a[1]*k],
  len:(a)=>Math.hypot(a[0],a[1]), dot:(a,b)=>a[0]*b[0]+a[1]*b[1],
  unit:(a)=>{ const l=Math.hypot(a[0],a[1])||1; return [a[0]/l,a[1]/l]; }, perp:(a)=>[-a[1],a[0]],
};
function polyArea(pts){ let a=0; for(let i=0;i<pts.length;i++){ const [x1,y1]=pts[i], [x2,y2]=pts[(i+1)%pts.length]; a+=x1*y2-x2*y1; } return Math.abs(a)/2; }
function polyCentroid(pts){ let cx=0,cy=0,a=0; for(let i=0;i<pts.length;i++){ const [x1,y1]=pts[i],[x2,y2]=pts[(i+1)%pts.length]; const f=x1*y2-x2*y1; a+=f; cx+=(x1+x2)*f; cy+=(y1+y2)*f; } if(Math.abs(a)<1e-9) return pts[0]; return [cx/(3*a),cy/(3*a)]; }
function pointInPoly(p,pts){ let ins=false; for(let i=0,j=pts.length-1;i<pts.length;j=i++){ const [xi,yi]=pts[i],[xj,yj]=pts[j]; if(((yi>p[1])!==(yj>p[1])) && (p[0]<(xj-xi)*(p[1]-yi)/(yj-yi)+xi)) ins=!ins; } return ins; }
function distToSeg(p,a,b){ const ab=pv.sub(b,a), t=clamp(pv.dot(pv.sub(p,a),ab)/Math.max(pv.dot(ab,ab),1e-12),0,1); return pv.len(pv.sub(p,pv.add(a,pv.mul(ab,t)))); }
function median(a){ if(!a.length) return 0; const s=[...a].sort((x,y)=>x-y); return s[Math.floor(s.length/2)]; }
function principalAxis(pts){
  if(pts.length<2) return [1,0];
  const c=pts.reduce((s,p)=>[s[0]+p[0]/pts.length,s[1]+p[1]/pts.length],[0,0]);
  let sxx=0,syy=0,sxy=0; pts.forEach(p=>{ const dx=p[0]-c[0], dy=p[1]-c[1]; sxx+=dx*dx; syy+=dy*dy; sxy+=dx*dy; });
  const th=0.5*Math.atan2(2*sxy,sxx-syy); return [Math.cos(th),Math.sin(th)];
}
function clusterItems(items,thr){
  const parent=items.map((_,i)=>i), f=(i)=>parent[i]===i?i:(parent[i]=f(parent[i]));
  for(let i=0;i<items.length;i++) for(let j=i+1;j<items.length;j++) if(Math.hypot(items[i].cx-items[j].cx,items[i].cy-items[j].cy)<thr) parent[f(i)]=f(j);
  const groups={}; items.forEach((it,i)=>{ (groups[f(i)]=groups[f(i)]||[]).push(it); });
  return Object.values(groups);
}

/* ---------- automatic detection (DXF) ---------- */
const PLAN_RX={
  lift:/(lift|elev|\blft\b|\belv\b|passenger car)/i,
  notLift:/(lobby|text|anno|dim|hatch|tag)/i,
  gate:/(turnstile|speed.?gate|\bgates?\b|barrier|flap|tstile|tripod|access.?control)/i,
  lobby:/(lobby|reception|atrium|foyer|entrance.?hall)/i,
  entrance:/(main\s*entrance|entrance|entry)/i,
  jump:/(jump|shuttle|car.?park|parking|basement|\bp\.?e\.?\s*\d)/i,
};
function planDetect(fl,mPerUnit){
  const m=(u)=>u*mPerUnit, U=(meters)=>meters/mPerUnit, found={notes:[]};
  // footprint items: top-level block references, plus loose closed polylines (rectangles)
  const items=fl.inserts.map(n=>{ const q=Math.round(((n.ang*180/Math.PI)%180+180)%180/90)%2; return {name:n.name,layer:n.layer,cx:n.cx,cy:n.cy,wW:q?n.h:n.w,hW:q?n.w:n.h}; });
  fl.polys.forEach(p=>{ if(!p.closed||p.top||p.circle||p.pts.length<4||p.pts.length>6) return;
    let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity; p.pts.forEach(([x,y])=>{ x0=Math.min(x0,x); y0=Math.min(y0,y); x1=Math.max(x1,x); y1=Math.max(y1,y); });
    items.push({name:'',layer:p.layer,cx:(x0+x1)/2,cy:(y0+y1)/2,wW:x1-x0,hW:y1-y0}); });
  const dedupe=(arr)=>{ const out=[]; arr.forEach(it=>{ if(!out.some(o=>Math.hypot(o.cx-it.cx,o.cy-it.cy)<U(0.4))) out.push(it); }); return out; };
  const inR=(v,a,b)=>v>=a&&v<=b;
  const liftsAll=dedupe(items.filter(it=>(PLAN_RX.lift.test(it.name)||PLAN_RX.lift.test(it.layer)||PLAN_RX.jump.test(it.name)) && !PLAN_RX.notLift.test(it.layer+' '+it.name)
    && inR(m(it.wW),0.9,4.2) && inR(m(it.hW),0.9,4.2)));
  // jump (shuttle) lifts — parking ↔ ground floor — are told apart by their layer or block name
  const jumps=liftsAll.filter(it=>PLAN_RX.jump.test(it.name)||PLAN_RX.jump.test(it.layer));
  const lifts=liftsAll.filter(it=>!jumps.includes(it));
  const gates=dedupe(items.filter(it=>(PLAN_RX.gate.test(it.name)||PLAN_RX.gate.test(it.layer)) && m(Math.max(it.wW,it.hW))<3.5 && m(Math.min(it.wW,it.hW))>0.05));
  // lobby outline
  const closed=fl.polys.filter(p=>p.closed&&!p.top&&!p.circle&&p.pts.length>=3);
  let lobby=null;
  const onLayer=closed.filter(p=>PLAN_RX.lobby.test(p.layer)).map(p=>({p,a:polyArea(p.pts)*mPerUnit*mPerUnit})).filter(o=>o.a>20).sort((a,b)=>b.a-a.a);
  if(onLayer.length) lobby=onLayer[0].p.pts.map(q=>[q[0],q[1]]);
  else {
    const labels=fl.texts.filter(t=>PLAN_RX.lobby.test(t.text));
    const cands=closed.map(p=>({p,a:polyArea(p.pts)*mPerUnit*mPerUnit})).filter(o=>o.a>20&&o.a<20000&&labels.some(t=>pointInPoly([t.x,t.y],o.p.pts))).sort((a,b)=>a.a-b.a);
    if(cands.length) lobby=cands[0].p.pts.map(q=>[q[0],q[1]]);
  }
  if(lobby) found.lobby=lobby;
  // entrance label
  const ent=fl.texts.filter(t=>PLAN_RX.entrance.test(t.text)).sort((a,b)=>/main/i.test(b.text)-/main/i.test(a.text))[0];
  if(ent) found.entrance={x:ent.x+(ent.h||0)*ent.text.length*0.3,y:ent.y-(ent.h||0)*0.5};
  // turnstile line
  if(gates.length){
    const groups=clusterItems(gates,U(2.5)).filter(gr=>gr.length>=2||gates.length===1).sort((a,b)=>b.length-a.length);
    found.gates=groups.map(gr=>{
      const pts=gr.map(g=>[g.cx,g.cy]), ax=gr.length>1?principalAxis(pts):[1,0], c=pts.reduce((s,p)=>[s[0]+p[0]/pts.length,s[1]+p[1]/pts.length],[0,0]);
      const t=pts.map(p=>pv.dot(pv.sub(p,c),ax)), half=median(gr.map(g=>Math.abs(ax[0])*g.wW+Math.abs(ax[1])*g.hW))/2;
      const p1=pv.add(c,pv.mul(ax,Math.min(...t)-half)), p2=pv.add(c,pv.mul(ax,Math.max(...t)+half));
      const narrow=m(median(gr.map(g=>Math.abs(ax[0])*g.wW+Math.abs(ax[1])*g.hW)))<0.5;
      return {x1:p1[0],y1:p1[1],x2:p2[0],y2:p2[1],lanes:Math.max(1,narrow&&gr.length>=2?gr.length-1:gr.length),units:gr.length,narrow,bank:null};
    });
    const tl=found.gates.reduce((a,g)=>a+g.lanes,0);
    found.notes.push(found.gates.length>1?`${found.gates.length} turnstile clusters → ${tl} lanes`:`${found.gates[0].units} turnstile ${found.gates[0].narrow?'cabinets':'units'} → ${tl} lane${tl>1?'s':''}`);
  }
  // lift banks
  if(lifts.length){
    const size=median(lifts.map(l=>Math.max(l.wW,l.hW)));
    const groups=clusterItems(lifts,size*1.6);
    const target = found.gates ? [(found.gates[0].x1+found.gates[0].x2)/2,(found.gates[0].y1+found.gates[0].y2)/2] : found.entrance ? [found.entrance.x,found.entrance.y] : [(fl.ext[0]+fl.ext[2])/2,(fl.ext[1]+fl.ext[3])/2];
    const centers=groups.map(gr=>gr.reduce((s,l)=>[s[0]+l.cx/gr.length,s[1]+l.cy/gr.length],[0,0]));
    found.banks=groups.map((gr,gi)=>{
      const pts=gr.map(l=>[l.cx,l.cy]), c=centers[gi];
      let ax=gr.length>1?principalAxis(pts):(gr[0].wW>=gr[0].hW?[1,0]:[0,1]);
      const nrm=pv.perp(ax);
      const along=median(gr.map(l=>Math.abs(ax[0])*l.wW+Math.abs(ax[1])*l.hW)), deep=median(gr.map(l=>Math.abs(nrm[0])*l.wW+Math.abs(nrm[1])*l.hW));
      const t=pts.map(p=>pv.dot(pv.sub(p,c),ax));
      // which side do the doors open onto? prefer the side inside the lobby, then the side facing another bank, then the target
      const probe=(sg)=>pv.add(c,pv.mul(nrm,sg*(deep/2+U(1.5))));
      const score=(sg)=>{ let sc=0; const q=probe(sg);
        if(lobby&&pointInPoly(q,lobby)) sc+=2;
        centers.forEach((o,oi)=>{ if(oi!==gi && pv.len(pv.sub(o,c))<U(12) && pv.dot(pv.sub(o,c),nrm)*sg>0) sc+=1.5; });
        if(pv.dot(pv.sub(target,c),nrm)*sg>0) sc+=0.5; return sc; };
      const side=score(1)>=score(-1)?1:-1;
      const face=pv.add(c,pv.mul(nrm,side*deep/2));
      const p1=pv.add(face,pv.mul(ax,Math.min(...t)-along/2)), p2=pv.add(face,pv.mul(ax,Math.max(...t)+along/2));
      return {x1:p1[0],y1:p1[1],x2:p2[0],y2:p2[1],side,cars:gr.length,depth:PLAN_LIFT_DEPTH,carDepth:m(deep)};
    }).sort((a,b)=>(a.y1+a.y2)-(b.y1+b.y2)||(a.x1+a.x2)-(b.x1+b.x2));
    found.banks.forEach((b,i)=>{ b.name='Lift bank '+String.fromCharCode(65+i); });
    // facing banks: each gets half of the lift lobby between them as its waiting zone
    found.banks.forEach(b=>{
      const u=pv.unit([b.x2-b.x1,b.y2-b.y1]), n=pv.mul(pv.perp(u),b.side), mid=[(b.x1+b.x2)/2,(b.y1+b.y2)/2];
      found.banks.forEach(o=>{ if(o===b) return;
        const om=[(o.x1+o.x2)/2,(o.y1+o.y2)/2], d=pv.dot(pv.sub(om,mid),n)*mPerUnit;
        const ou=pv.unit([o.x2-o.x1,o.y2-o.y1]), on=pv.mul(pv.perp(ou),o.side);
        if(d>0.5 && d<12 && pv.dot(on,n)<-0.9 && Math.abs(pv.dot(pv.sub(om,mid),u))*mPerUnit<Math.max(pv.len(pv.sub([b.x2,b.y2],[b.x1,b.y1])),1)*mPerUnit) b.depth=Math.max(1.2,Math.round(d/2*10)/10);
      });
    });
    found.notes.push(`${lifts.length} lift car${lifts.length>1?'s':''} in ${found.banks.length} bank${found.banks.length>1?'s':''}`);
    // link each turnstile cluster to its nearest lift bank (only when there is one cluster per bank)
    if(found.gates && found.gates.length>1 && found.gates.length===found.banks.length){
      const free=new Set(found.banks.map((_,i)=>i));
      found.gates.forEach(g=>{ const gm=[(g.x1+g.x2)/2,(g.y1+g.y2)/2]; let best=null,bd=Infinity;
        free.forEach(i=>{ const b=found.banks[i], d=pv.len(pv.sub(gm,[(b.x1+b.x2)/2,(b.y1+b.y2)/2])); if(d<bd){ bd=d; best=i; } });
        g.bank=best; free.delete(best); });
    }
  }
  // jump-lift lobby: the door side of the jump-lift group, toward the lobby / turnstiles
  if(jumps.length){
    const c=jumps.reduce((s,l)=>[s[0]+l.cx/jumps.length,s[1]+l.cy/jumps.length],[0,0]);
    const tgt=found.gates?[(found.gates[0].x1+found.gates[0].x2)/2,(found.gates[0].y1+found.gates[0].y2)/2]:(lobby?polyCentroid(lobby):[(fl.ext[0]+fl.ext[2])/2,(fl.ext[1]+fl.ext[3])/2]);
    const d=pv.unit(pv.sub(tgt,c)), deep=median(jumps.map(l=>Math.max(l.wW,l.hW)));
    const door=pv.add(c,pv.mul(d,deep*0.8));
    found.jump={x:door[0],y:door[1],cars:jumps.length};
    found.notes.push(`${jumps.length} jump lift${jumps.length>1?'s':''}`);
  }
  if(found.lobby) found.notes.push(`lobby outline (${fmt(polyArea(found.lobby)*mPerUnit*mPerUnit,0)} m²)`);
  if(found.entrance) found.notes.push('entrance label');
  return found;
}

/* ---------- loading ---------- */
function planSetSource(src){
  PLAN.src=src; PLAN.sim=null; PLAN.detected=null; PLAN.mode='pan'; PLAN.pending=[]; PLAN.scaleDraft=null;
  PLAN.markers={entrance:null,gates:[],jump:null,lobby:null,banks:[]};
  if(src.kind==='dxf'){
    const code=src.units;
    const w=Math.max(src.ext[2]-src.ext[0],src.ext[3]-src.ext[1]), guess=w>2000?4:w>200?5:6;
    if(DXF_UNITS[code] && w*DXF_UNITS[code][1]>=3 && w*DXF_UNITS[code][1]<=3000){ PLAN.mPerUnit=DXF_UNITS[code][1]; PLAN.unitsNote=`${DXF_UNITS[code][0]} (from the file)`; }
    else if(DXF_UNITS[code]){ PLAN.mPerUnit=DXF_UNITS[guess][1]; PLAN.unitsNote=`${DXF_UNITS[guess][0]} (assumed — the file says ${DXF_UNITS[code][0]}, which would make the plan ${fmt(w*DXF_UNITS[code][1],0)} m across; check below)`; }
    else { PLAN.mPerUnit=DXF_UNITS[guess][1]; PLAN.unitsNote=`${DXF_UNITS[guess][0]} (assumed — the file does not say; check below)`; }
    const det=planDetect(src.flat,PLAN.mPerUnit);
    PLAN.detected=det;
    if(det.entrance) PLAN.markers.entrance=det.entrance;
    if(det.gates) PLAN.markers.gates=det.gates;
    if(det.jump) PLAN.markers.jump=det.jump;
    if(det.lobby) PLAN.markers.lobby=det.lobby;
    if(det.banks) PLAN.markers.banks=det.banks.map(b=>({...b,sideFixed:true,depthFixed:true}));
  } else { PLAN.mPerUnit=null; PLAN.unitsNote=''; }
  if(PLAN.pendingRestore && PLAN.pendingRestore.name===src.name){
    const r=PLAN.pendingRestore; PLAN.pendingRestore=null;
    if(r.mPerUnit){ PLAN.mPerUnit=r.mPerUnit; PLAN.unitsNote=r.unitsNote; }
    if(r.markers) PLAN.markers=planMigrateMarkers(r.markers);
  }
  PLAN.lingerSpots=null; PLAN.pool=null;
  PLAN.view=null;
  planRenderAll(true);
}
function planLoadDXFText(text,name){
  const dxf=dxfParse(text);
  const flat=dxfFlatten(dxf);
  if(!flat.polys.length) throw new Error('No drawable lines found. Save the DXF as ASCII (not binary) from your CAD software.');
  const u=dxf.header['$INSUNITS']; const units=u&&u[0]?parseInt(u[0][1],10):0;
  planSetSource({kind:'dxf',name,text,flat,ext:flat.ext,units});
}
function planLoadImageURL(url,name,kind){
  return new Promise((res,rej)=>{ const im=new Image(); im.onload=()=>{ planSetSource({kind:kind||'image',name,href:url,ext:[0,0,im.naturalWidth,im.naturalHeight]}); res(); }; im.onerror=()=>rej(new Error('Could not read this image.')); im.src=url; });
}
function planLoadScript(src){ return new Promise((res,rej)=>{ const s=document.createElement('script'); s.src=src; s.onload=res; s.onerror=()=>rej(new Error('Could not load the PDF reader (needs an internet connection).')); document.head.appendChild(s); }); }
async function planLoadPDF(buf,name,pageNo){
  if(!window.pdfjsLib){ await planLoadScript(PDFJS_URL); window.pdfjsLib.GlobalWorkerOptions.workerSrc=PDFJS_WORKER; }
  const pdf=await window.pdfjsLib.getDocument({data:buf.slice(0)}).promise;
  const n=pdf.numPages, page=await pdf.getPage(clamp(pageNo||1,1,n));
  const vp0=page.getViewport({scale:1}), sc=Math.min(3600/Math.max(vp0.width,vp0.height),4), vp=page.getViewport({scale:sc});
  const cv=document.createElement('canvas'); cv.width=Math.round(vp.width); cv.height=Math.round(vp.height);
  const ctx=cv.getContext('2d'); ctx.fillStyle='#fff'; ctx.fillRect(0,0,cv.width,cv.height);
  await page.render({canvasContext:ctx,viewport:vp}).promise;
  await planLoadImageURL(cv.toDataURL('image/png'),name,'pdf');
  PLAN.src.pdf={buf,pages:n,page:clamp(pageNo||1,1,n)};
  planRenderAll(true);
}
async function planHandleFile(file){
  const note=(m,err)=>{ const el=document.getElementById('planLoadNote'); if(el){ el.textContent=m; el.style.color=err?'var(--red)':''; } };
  try{
    note('Reading '+file.name+'…');
    const ext=(file.name.split('.').pop()||'').toLowerCase();
    if(ext==='dwg') throw new Error('DWG is a closed format. In your CAD software use Save As / Export → DXF (ASCII), then load that file.');
    if(ext==='dxf') planLoadDXFText(await file.text(),file.name);
    else if(ext==='pdf') await planLoadPDF(await file.arrayBuffer(),file.name,1);
    else if(/^(png|jpe?g|gif|webp|bmp)$/.test(ext)) await planLoadImageURL(await new Promise((r,j)=>{ const fr=new FileReader(); fr.onload=()=>r(fr.result); fr.onerror=()=>j(new Error('Could not read the file.')); fr.readAsDataURL(file); }),file.name,'image');
    else throw new Error('Unsupported file type. Use DXF, PDF, PNG or JPG.');
  }catch(err){ note(err.message,true); }
}

/* ---------- sample plan (generated as DXF text, so it goes through the same reader) ---------- */
function planSampleDXF(){
  const o=[]; const P=(...a)=>o.push(...a.map(String));
  const lwp=(pts,layer,closed)=>{ P(0,'LWPOLYLINE',8,layer,90,pts.length,70,closed?1:0); pts.forEach(([x,y])=>P(10,x,20,y)); };
  const line=(a,b,layer)=>P(0,'LINE',8,layer,10,a[0],20,a[1],11,b[0],21,b[1]);
  const ins=(name,x,y,layer,rot)=>P(0,'INSERT',8,layer,2,name,10,x,20,y,50,rot||0);
  P(0,'SECTION',2,'HEADER',9,'$INSUNITS',70,4,0,'ENDSEC');
  P(0,'SECTION',2,'BLOCKS');
  P(0,'BLOCK',8,'0',2,'LIFT_CAR',70,0,10,0,20,0); lwp([[0,0],[2200,0],[2200,2400],[0,2400]],'0',true); line([0,0],[2200,2400],'0'); line([2200,0],[0,2400],'0'); P(0,'ENDBLK');
  P(0,'BLOCK',8,'0',2,'JUMP_LIFT',70,0,10,0,20,0); lwp([[0,0],[2000,0],[2000,2200],[0,2200]],'0',true); line([0,0],[2000,2200],'0'); line([2000,0],[0,2200],'0'); P(0,'ENDBLK');
  P(0,'BLOCK',8,'0',2,'SPEED_GATE',70,0,10,0,20,0); lwp([[-150,0],[150,0],[150,1500],[-150,1500]],'0',true); P(0,'ENDBLK');
  P(0,'ENDSEC',0,'SECTION',2,'ENTITIES');
  const lobby=[[0,0],[36000,0],[36000,16000],[12000,16000],[12000,18400],[24000,18400],[24000,22000],[9000,22000],[9000,16000],[0,16000]];
  for(let i=0;i<lobby.length;i++){ const a=lobby[i], b=lobby[(i+1)%lobby.length];
    if(a[1]===0&&b[1]===0){ line(a,[16000,0],'A-WALL'); line([20000,0],b,'A-WALL'); } else line(a,b,'A-WALL'); }
  lwp(lobby,'A-AREA-LOBBY',true);
  line([12000,22000],[12000,24600],'A-WALL'); line([12000,24600],[22000,24600],'A-WALL');
  for(let i=0;i<4;i++){ const x=12500+i*2300; ins('LIFT_CAR',x,16000,'A-LIFT',0); ins('LIFT_CAR',x+2200,24400,'A-LIFT',180); }
  for(let i=0;i<7;i++) ins('SPEED_GATE',15000+i*1000,8000,'A-SECURITY-TURNSTILE',0);
  // jump lifts from the basement car park, on the east wall
  ins('JUMP_LIFT',33600,9000,'A-LIFT-JUMP',0); ins('JUMP_LIFT',33600,11400,'A-LIFT-JUMP',0);
  P(0,'TEXT',8,'A-ANNO',10,30200,20,13900,40,350,1,'JUMP LIFTS (B1-B3)');
  lwp([[26000,4000],[32000,4000],[32000,5200],[26000,5200]],'A-FURN',true);
  for(let x=6000;x<36000;x+=8000) for(const y of [4000,12000]) P(0,'CIRCLE',8,'S-COLS',10,x,20,y,40,400);
  P(0,'ARC',8,'A-DOOR',10,16000,20,0,40,2000,50,0,51,90); P(0,'ARC',8,'A-DOOR',10,20000,20,0,40,2000,50,90,51,180);
  P(0,'TEXT',8,'A-ANNO',10,16300,20,1000,40,500,1,'MAIN ENTRANCE');
  P(0,'TEXT',8,'A-ANNO',10,27000,20,5800,40,400,1,'RECEPTION');
  P(0,'TEXT',8,'A-ANNO',10,15500,20,20300,40,400,1,'LIFT LOBBY');
  P(0,'ENDSEC',0,'EOF');
  return o.join('\n');
}

/* ---------- markers: migration from older sessions ---------- */
function planMigrateMarkers(m){
  m=m||{};
  const out={entrance:m.entrance||null, gates:Array.isArray(m.gates)?m.gates:(m.gate?[{...m.gate,bank:null}]:[]), jump:m.jump||null, lobby:m.lobby||null, banks:m.banks||[]};
  return out;
}

/* ---------- geometry of the marked items ---------- */
// Distance (drawing units) from p along unit vector d to the lobby outline, or null.
function planRay(p,d,poly){
  if(!poly||poly.length<3) return null;
  let best=null;
  for(let i=0;i<poly.length;i++){
    const a=poly[i], b=poly[(i+1)%poly.length], e=pv.sub(b,a), den=d[0]*e[1]-d[1]*e[0];
    if(Math.abs(den)<1e-12) continue;
    const w=pv.sub(a,p), t=(w[0]*e[1]-w[1]*e[0])/den, u=(w[0]*d[1]-w[1]*d[0])/den;
    if(t>1e-9&&u>=0&&u<=1&&(best==null||t<best)) best=t;
  }
  return best;
}
function planBankGeom(b){
  const p1=[b.x1,b.y1], p2=[b.x2,b.y2], u=pv.unit(pv.sub(p2,p1)), n=pv.mul(pv.perp(u),b.side||1);
  const L=pv.len(pv.sub(p2,p1)), d=(b.depth||PLAN_LIFT_DEPTH)/PLAN.mPerUnit;
  const mid=pv.add(p1,pv.mul(u,L/2)), zoneC=pv.add(mid,pv.mul(n,d/2));
  return {p1,p2,u,n,L,d,mid,zoneC};
}
// Turnstile line: n points to the queue side (toward the entrance); depthM = free floor in front of it.
function planGateGeom(g){
  const p1=[g.x1,g.y1], p2=[g.x2,g.y2], u=pv.unit(pv.sub(p2,p1)), L=pv.len(pv.sub(p2,p1)), mid=pv.add(p1,pv.mul(u,L/2));
  let n=pv.perp(u);
  const E=PLAN.markers.entrance;
  if(E && pv.dot(pv.sub([E.x,E.y],mid),n)<0) n=pv.mul(n,-1);
  let depthM=8;
  const k=PLAN.mPerUnit||1;
  const ray=planRay(mid,n,PLAN.markers.lobby);
  if(ray!=null) depthM=ray*k-0.5;
  if(E){ const toE=pv.dot(pv.sub([E.x,E.y],mid),n)*k-1; depthM=Math.min(depthM,toE>1?toE:depthM); }
  depthM=clamp(depthM,1.5,20);
  return {p1,p2,u,n,L,mid,depthM};
}
function planGateForBank(i){
  const mk=PLAN.markers;
  let g=mk.gates.find(x=>x.bank===i);
  if(!g&&mk.gates.length){ const bm=planBankGeom(mk.banks[i]).zoneC; g=mk.gates.reduce((a,b)=>pv.len(pv.sub(planGateGeom(b).mid,bm))<pv.len(pv.sub(planGateGeom(a).mid,bm))?b:a); }
  return g||null;
}
function planMeasures(){
  const mk=PLAN.markers, k=PLAN.mPerUnit; if(!k) return null;
  const out={gates:[], lanes:null, lobbyM2:mk.lobby&&mk.lobby.length>=3?polyArea(mk.lobby)*k*k:null, banks:[], entryWalk:null, jump:null};
  mk.gates.forEach(g=>{ const gg=planGateGeom(g); out.gates.push({widthM:gg.L*k, depthM:gg.depthM, lanes:g.lanes, bank:g.bank, mid:gg.mid}); });
  if(out.gates.length) out.lanes=out.gates.reduce((a,g)=>a+g.lanes,0);
  if(mk.entrance&&out.gates.length){
    const E=[mk.entrance.x,mk.entrance.y], d=Math.min(...out.gates.map(g=>pv.len(pv.sub(E,g.mid))))*k;
    out.entryDistM=d; out.entryWalk=d*PLAN_DETOUR/PLAN_WALK_SPEED;
  }
  mk.banks.forEach((b,i)=>{
    const bg=planBankGeom(b), g=planGateForBank(i);
    const dist=g?pv.len(pv.sub(bg.zoneC,planGateGeom(g).mid))*k:null;
    out.banks.push({name:b.name,cars:b.cars,widthM:bg.L*k,depthM:b.depth||PLAN_LIFT_DEPTH,distM:dist,walk:dist!=null?Math.round(dist*PLAN_DETOUR/PLAN_WALK_SPEED):null});
  });
  if(mk.jump&&out.gates.length){
    const J=[mk.jump.x,mk.jump.y];
    let gi=0; out.gates.forEach((g,i)=>{ if(pv.len(pv.sub(J,g.mid))<pv.len(pv.sub(J,out.gates[gi].mid))) gi=i; });
    const d=pv.len(pv.sub(J,out.gates[gi].mid))*k;
    let nb=null, bd=Infinity; mk.banks.forEach((b,i)=>{ const dd=pv.len(pv.sub(J,planBankGeom(b).zoneC)); if(dd<bd){ bd=dd; nb=i; } });
    out.jump={cars:mk.jump.cars||4, walk:Math.round(d*PLAN_DETOUR/PLAN_WALK_SPEED), distM:d, nearestBank:nb};
  }
  return out;
}
// Geometry handed to the Design answers, indexed like the model's clusters and banks.
function planGeom(){
  const ms=planMeasures(); if(!ms||!ms.gates.length) return null;
  const s=T1_STATE, gw=[], gd=[];
  if(simClustersOn(s)){
    (s.liftBanks||[]).forEach((_,i)=>{ const g=ms.gates.find(x=>x.bank===i)||null; gw.push(g?g.widthM:null); gd.push(g?g.depthM:null); });
  } else {
    gw.push(ms.gates.reduce((a,g)=>a+g.widthM,0));
    gd.push(ms.gates.reduce((a,g)=>a+g.depthM*g.widthM,0)/Math.max(gw[0],1e-9));
  }
  return {gateWidthM:gw, gateDepthM:gd, bankWidthM:ms.banks.map(b=>b.widthM), bankDepthM:ms.banks.map(b=>b.depthM), lobbyM2:ms.lobbyM2};
}

/* ---------- apply to the Tab 01 model ---------- */
function planApplyPreview(){
  const ms=planMeasures(); if(!ms) return [];
  const s=T1_STATE, eff=withGuides(s,T1_GROUPS), rows=[];
  if(ms.lanes!=null) rows.push(['Turnstile lanes',fmt(eff.lanes),fmt(ms.lanes)+(ms.gates.length>1?` in ${ms.gates.length} clusters`:'')]);
  if(ms.lobbyM2!=null) rows.push(['Lobby area',fmt(eff.lobbyArea)+' sf',fmt(Math.round(ms.lobbyM2*SF_PER_M2/10)*10)+' sf ('+fmt(ms.lobbyM2,0)+' m²)']);
  const pctBanks=(s.liftBanks||[]).filter(b=>!b.popMode||b.popMode==='pct');
  ms.banks.forEach((b,i)=>{
    const cur=pctBanks[i], fire=cur?Math.min(cur.fireLifts??2,b.cars):0;
    rows.push([escapeHtml(b.name), cur?`${escapeHtml(cur.name)}: ${fmt((cur.passengerLifts??8)+(cur.fireLifts??2))} lifts`:'—',
      `${b.cars} lifts${fire?` (${b.cars-fire} + ${fire} fire)`:''}${b.walk!=null?`, ${b.walk} s walk`:''}`]);
  });
  if(pctBanks.length>ms.banks.length && ms.banks.length) pctBanks.slice(ms.banks.length).forEach(b=>rows.push([escapeHtml(b.name),'in the model','removed (not on the plan)']));
  if(ms.jump) rows.push(['Jump lifts',s.jumpEnabled?`${s.jumpCars} cars`:'off',`${ms.jump.cars} cars, ${ms.jump.walk} s walk to the turnstiles${ms.banks[ms.jump.nearestBank]?', then mostly '+escapeHtml(ms.banks[ms.jump.nearestBank].name):''}`]);
  return rows;
}
function planApply(){
  const ms=planMeasures(); if(!ms) return;
  const s=T1_STATE;
  if(ms.lanes!=null) s.lanes=ms.lanes;
  if(ms.lobbyM2!=null) s.lobbyArea=Math.round(ms.lobbyM2*SF_PER_M2/10)*10;
  if(ms.banks.length){
    const all=s.liftBanks||[], pct=all.filter(b=>!b.popMode||b.popMode==='pct'), others=all.filter(b=>b.popMode&&b.popMode!=='pct');
    const tmpl=pct[0]||{passengerLifts:8,fireLifts:2,carCapacity:13,rttMode:'direct',rtt:120,floors:12,floorHeight:3.6,carSpeed:2.0,doorTime:8,popMode:'pct',popPct:100,customPop:1000,bypassReception:false,targetHC5:13};
    s.liftBanks=[...ms.banks.map((b,i)=>{ const base={...(pct[i]||tmpl)}, fire=Math.min(base.fireLifts??2,b.cars);
      return {...base,name:b.name,passengerLifts:b.cars-fire,fireLifts:fire,popMode:'pct',popPct:Math.round(1000/ms.banks.length)/10,walkSec:b.walk}; }),...others];
  }
  // one turnstile cluster per lift bank, when the plan shows that
  const linked=ms.gates.length>1 && ms.gates.length===ms.banks.length && ms.gates.every(g=>g.bank!=null);
  s.gateClustersOn=linked;
  s.gateClusterLanes=linked?ms.banks.map((_,i)=>(ms.gates.find(g=>g.bank===i)||{lanes:1}).lanes):[];
  if(ms.jump){
    s.jumpEnabled=true; s.jumpCars=ms.jump.cars; s.jumpWalkSec=ms.jump.walk;
    s.jumpBankWeights=ms.banks.length>1&&ms.jump.nearestBank!=null?ms.banks.map((_,i)=>i===ms.jump.nearestBank?1:0):null;
  }
  s.planApplied={name:PLAN.src?PLAN.src.name:'',at:new Date().toISOString()};
  refreshTab1Panel(); renderTab1();
  planRenderAll(false);
  const el=document.getElementById('planApplyNote'); if(el) el.textContent='Applied. Tab 01 now uses the plan values.';
}

/* ---------- drawing the plan and markers ---------- */
function planBaseSVG(){
  const src=PLAN.src; if(!src) return '';
  if(src.kind!=='dxf') return `<image href="${src.href}" x="0" y="0" width="${src.ext[2]}" height="${src.ext[3]}" opacity="0.9"/>`;
  const k=PLAN.mPerUnit||0.001, dec=k>=0.1?3:k>=0.01?2:0;
  let d='', dt='';
  for(const p of src.flat.polys){ d+='M'+p.pts.map(q=>q[0].toFixed(dec)+' '+q[1].toFixed(dec)).join('L')+(p.closed?'Z':''); }
  for(const t of src.flat.texts){ if(!t.text) continue; dt+=`<text x="${t.x.toFixed(dec)}" y="${t.y.toFixed(dec)}" font-size="${(t.h||0.3/k).toFixed(dec)}" fill="#a8a29e" font-family="Inter,Segoe UI,sans-serif">${escapeHtml(t.text)}</text>`; }
  const e=src.ext, pad=(e[2]-e[0])*0.5;
  return `<rect x="${e[0]-pad}" y="${e[1]-pad}" width="${e[2]-e[0]+2*pad}" height="${e[3]-e[1]+2*pad}" fill="#faf7f0"/>`
    +(PLAN.markers.lobby&&PLAN.markers.lobby.length>=3?`<polygon points="${PLAN.markers.lobby.map(p=>p.join(',')).join(' ')}" fill="#ffffff"/>`:'')
    +`<path d="${d}" fill="none" stroke="#8b8680" stroke-width="1.1" vector-effect="non-scaling-stroke"/>${dt}`;
}
function planU(m){ const k=PLAN.mPerUnit; return k?m/k:(PLAN.src.ext[2]-PLAN.src.ext[0])*m/60; }
function planMarksSVG(){
  const mk=PLAN.markers, k=PLAN.mPerUnit; if(!PLAN.src) return '';
  const U=planU, sw='vector-effect="non-scaling-stroke"', font='font-family="Inter,Segoe UI,sans-serif"';
  let h='';
  if(mk.lobby&&mk.lobby.length>=2) h+=`<polygon points="${mk.lobby.map(p=>p.join(',')).join(' ')}" fill="none" stroke="#3b5bdb" stroke-opacity="0.35" stroke-dasharray="6 4" stroke-width="1.2" ${sw}/>`;
  mk.gates.forEach((g,gi)=>{
    const gg=planGateGeom(g);
    h+=`<line x1="${gg.p1[0]}" y1="${gg.p1[1]}" x2="${gg.p2[0]}" y2="${gg.p2[1]}" stroke="#1e3a8a" stroke-width="4" stroke-linecap="round" ${sw}/>`;
    for(let i=1;i<g.lanes;i++){ const p=pv.add(gg.p1,pv.mul(gg.u,gg.L*i/g.lanes)), a=pv.add(p,pv.mul(gg.n,U(0.6))), b=pv.add(p,pv.mul(gg.n,-U(0.6)));
      h+=`<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="#1e3a8a" stroke-width="1.6" ${sw}/>`; }
    if(mk.gates.length>1){ const lp=pv.add(gg.mid,pv.mul(gg.n,-U(1.4))); h+=`<text x="${lp[0]}" y="${lp[1]}" font-size="${U(0.7)}" text-anchor="middle" dominant-baseline="central" fill="#1e3a8a" ${font}>Gates ${gi+1}${g.bank!=null&&mk.banks[g.bank]?' → '+escapeHtml(mk.banks[g.bank].name):''}</text>`; }
  });
  mk.banks.forEach(b=>{
    const bg=planBankGeom(b);
    h+=`<line x1="${b.x1}" y1="${b.y1}" x2="${b.x2}" y2="${b.y2}" stroke="#c2410c" stroke-width="4" stroke-linecap="round" ${sw}/>`;
    const lp=pv.add(bg.mid,pv.mul(bg.n,-((b.carDepth||2.4)+1.1)/(k||1)));
    h+=`<text x="${lp[0]}" y="${lp[1]}" font-size="${U(0.85)}" text-anchor="middle" dominant-baseline="central" fill="#9a3412" font-weight="600" ${font}>${escapeHtml(b.name)}</text>`;
  });
  if(mk.jump){ const r=U(0.9); h+=`<rect x="${mk.jump.x-r}" y="${mk.jump.y-r}" width="${2*r}" height="${2*r}" rx="${r*0.3}" fill="#e8913a"/><text x="${mk.jump.x}" y="${mk.jump.y-r*1.8}" font-size="${U(0.8)}" text-anchor="middle" fill="#9a3412" font-weight="600" ${font}>Jump lifts</text>`; }
  if(mk.entrance){ const r=U(0.7); h+=`<circle cx="${mk.entrance.x}" cy="${mk.entrance.y}" r="${r}" fill="#111827"/><text x="${mk.entrance.x}" y="${mk.entrance.y-r*1.8}" font-size="${U(0.85)}" text-anchor="middle" fill="#111827" font-weight="600" ${font}>Entrance</text>`; }
  PLAN.pending.forEach((p,i)=>{ h+=`<circle cx="${p[0]}" cy="${p[1]}" r="${U(0.35)}" fill="#d64545"/>`; if(i>0){ const a=PLAN.pending[i-1]; h+=`<line x1="${a[0]}" y1="${a[1]}" x2="${p[0]}" y2="${p[1]}" stroke="#d64545" stroke-width="2" ${sw}/>`; } });
  if(PLAN.scaleDraft&&PLAN.scaleDraft.length===2){ const [a,b]=PLAN.scaleDraft; h+=`<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="#d64545" stroke-width="2" stroke-dasharray="4 3" ${sw}/>`; }
  return h;
}
// Required queue space (Design answer 5), drawn as dimensioned zones in front of each gate cluster and lift bank.
function planRequiredSVG(zones){
  if(!zones||!PLAN.mPerUnit) return '';
  const mk=PLAN.markers, s=T1_STATE, U=planU, sw='vector-effect="non-scaling-stroke"', font='font-family="Inter,Segoe UI,sans-serif"';
  let h='';
  const rect=(p1,u,n,L,depthM,availM,label)=>{
    const shown=Math.min(depthM,ANSWER_MAX_DEPTH_M), d=U(shown), over=availM!=null&&depthM>availM;
    const q=[p1,pv.add(p1,pv.mul(u,L)),pv.add(pv.add(p1,pv.mul(u,L)),pv.mul(n,d)),pv.add(p1,pv.mul(n,d))];
    const col=over?'#d64545':'#2f9e6a';
    h+=`<polygon points="${q.map(p=>p.map(v=>v.toFixed(2)).join(',')).join(' ')}" fill="${col}" fill-opacity="0.05" stroke="${col}" stroke-width="1.6" stroke-dasharray="7 4" ${sw}/>`;
    // dimension line along the depth
    const a=pv.add(pv.add(p1,pv.mul(u,L)),pv.mul(u,U(0.8))), b=pv.add(a,pv.mul(n,d)), t=U(0.25), tick=pv.mul(u,t);
    h+=`<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="${col}" stroke-width="1.2" ${sw}/>`;
    [a,b].forEach(p=>{ h+=`<line x1="${p[0]-tick[0]}" y1="${p[1]-tick[1]}" x2="${p[0]+tick[0]}" y2="${p[1]+tick[1]}" stroke="${col}" stroke-width="1.2" ${sw}/>`; });
    const lp=pv.add(pv.add(a,pv.mul(n,d/2)),pv.mul(u,U(0.5)));
    h+=`<text x="${lp[0]}" y="${lp[1]}" font-size="${U(0.75)}" fill="${col}" font-weight="600" dominant-baseline="central" ${font}>${depthM>ANSWER_MAX_DEPTH_M?'&gt; '+ANSWER_MAX_DEPTH_M+' m — not practical':fmt(depthM,1)+' m'}${label&&depthM<=ANSWER_MAX_DEPTH_M?' '+label:''}</text>`;
  };
  zones.forEach(z=>{
    if(z.offPlan||z.depthM==null) return;
    if(z.kind==='gate'){
      const gates = simClustersOn(s) ? mk.gates.filter(g=>g.bank===z.k) : mk.gates;
      if(!gates.length) return;
      const totalW=gates.reduce((a,g)=>a+planGateGeom(g).L*PLAN.mPerUnit,0);
      gates.forEach(g=>{ const gg=planGateGeom(g); rect(gg.p1,gg.u,gg.n,gg.L,z.m2*(gg.L*PLAN.mPerUnit/totalW)/(gg.L*PLAN.mPerUnit),gg.depthM,'queue'); });
    } else if(z.kind==='bank' && mk.banks[z.k]){
      const b=mk.banks[z.k], bg=planBankGeom(b);
      rect(bg.p1,bg.u,bg.n,bg.L,z.m2/(bg.L*PLAN.mPerUnit),b.depth||PLAN_LIFT_DEPTH,'');
    }
  });
  return h;
}
function planFitView(){
  const e=PLAN.src.ext, w=e[2]-e[0], h=e[3]-e[1], pad=Math.max(w,h)*0.04;
  PLAN.view={x:e[0]-pad,y:e[1]-pad,w:w+2*pad,h:h+2*pad};
}
function planApplyView(){
  const svg=document.getElementById('planSvg'); if(!svg||!PLAN.view) return;
  svg.setAttribute('viewBox',`${PLAN.view.x} ${PLAN.view.y} ${PLAN.view.w} ${PLAN.view.h}`);
  if(typeof planSimRedraw==='function') planSimRedraw();
}
function planClientToWorld(evt){
  const svg=document.getElementById('planSvg'), pt=svg.createSVGPoint(); pt.x=evt.clientX; pt.y=evt.clientY;
  const w=pt.matrixTransform(svg.getScreenCTM().inverse()); return [w.x,w.y];
}

/* ---------- marking tools ---------- */
const PLAN_HINTS={
  pan:'Drag to move · scroll to zoom',
  scale:'Click two points a known distance apart (for example the two ends of a dimension line).',
  entrance:'Click the main entrance.',
  gate:'Click both ends of a turnstile line (one line per cluster).',
  bank:'Click both ends of the row of lift doors, on the side people wait.',
  jump:'Click where people come out of the jump lifts on the ground floor.',
  lobby:'Click the corners of the lobby. Click the first point again (or press Finish) to close it.',
};
function planSetMode(mode){
  PLAN.mode=mode; PLAN.pending=[]; if(mode!=='scale') PLAN.scaleDraft=null;
  const h=document.getElementById('planHint'); if(h) h.textContent=PLAN_HINTS[mode]||'';
  const svg=document.getElementById('planSvg'); if(svg) svg.style.cursor=mode==='pan'?'grab':'crosshair';
  planDrawMarks(); planRenderPanel();
}
function planOnClick(p){
  const m=PLAN.mode, mk=PLAN.markers, k=PLAN.mPerUnit;
  if(m==='scale'){ PLAN.scaleDraft=(PLAN.scaleDraft&&PLAN.scaleDraft.length<2)?[...PLAN.scaleDraft,p]:[p]; planDrawMarks(); if(PLAN.scaleDraft.length===2){ planRenderPanel(); const el=document.getElementById('planScaleM'); if(el) el.focus(); } return; }
  if(m==='entrance'){ mk.entrance={x:p[0],y:p[1]}; planSetMode('pan'); planChanged(); return; }
  if(m==='jump'){ mk.jump={x:p[0],y:p[1],cars:(mk.jump&&mk.jump.cars)||T1_STATE.jumpCars||4}; planSetMode('pan'); planChanged(); return; }
  if(m==='gate'||m==='bank'){
    PLAN.pending.push(p);
    if(PLAN.pending.length===2){
      const [a,b]=PLAN.pending, Lm=k?pv.len(pv.sub(b,a))*k:null;
      if(m==='gate') mk.gates.push({x1:a[0],y1:a[1],x2:b[0],y2:b[1],lanes:Lm?Math.max(1,Math.round(Lm/0.9)):4,bank:null});
      else mk.banks.push({x1:a[0],y1:a[1],x2:b[0],y2:b[1],cars:Lm?Math.max(1,Math.round(Lm/2.3)):4,depth:PLAN_LIFT_DEPTH,side:1,name:'Lift bank '+String.fromCharCode(65+mk.banks.length)});
      planSetMode('pan'); planChanged(); return;
    }
    planDrawMarks(); return;
  }
  if(m==='lobby'){
    if(PLAN.pending.length>=3){ const f=PLAN.pending[0], tol=(PLAN.view?PLAN.view.w:1)*0.012; if(pv.len(pv.sub(p,f))<tol){ planFinishLobby(); return; } }
    PLAN.pending.push(p); planDrawMarks(); return;
  }
}
function planFinishLobby(){ if(PLAN.pending.length>=3){ PLAN.markers.lobby=PLAN.pending.slice(); } planSetMode('pan'); planChanged(); planRenderAll(false); }
function planSetScale(){
  const el=document.getElementById('planScaleM'), v=parseFloat(el&&el.value);
  if(!PLAN.scaleDraft||PLAN.scaleDraft.length<2||!(v>0)) return;
  const du=pv.len(pv.sub(PLAN.scaleDraft[1],PLAN.scaleDraft[0])); if(du<=0) return;
  PLAN.mPerUnit=v/du; PLAN.unitsNote=`set by measurement: ${fmt(v,2)} m`; PLAN.scaleDraft=null;
  planSetMode('pan'); planChanged();
}
// Door side and waiting depth for banks not set by hand: the side whose floor is inside the lobby,
// then the side facing another bank, then the turnstiles. Depth = half the gap to a facing bank,
// else the free floor to the lobby outline (capped), else 3.5 m.
function planAutoBanks(){
  const mk=PLAN.markers, k=PLAN.mPerUnit; if(!k) return;
  const target=mk.gates.length?planGateGeom(mk.gates[0]).mid:(mk.entrance?[mk.entrance.x,mk.entrance.y]:null);
  mk.banks.forEach(b=>{
    if(b.sideFixed) return;
    const p1=[b.x1,b.y1], p2=[b.x2,b.y2], u=pv.unit(pv.sub(p2,p1)), n0=pv.perp(u), mid=pv.add(p1,pv.mul(pv.sub(p2,p1),0.5));
    const score=(sg)=>{ let sc=0;
      const front=pv.add(mid,pv.mul(n0,sg*1.5/k));
      if(mk.lobby&&mk.lobby.length>=3&&pointInPoly(front,mk.lobby)) sc+=1;
      mk.banks.forEach(o=>{ if(o===b) return; const om=[(o.x1+o.x2)/2,(o.y1+o.y2)/2], d=pv.dot(pv.sub(om,mid),n0)*sg*k; if(d>0.5&&d<12) sc+=1.5; });
      if(target && pv.dot(pv.sub(target,mid),n0)*sg>0) sc+=0.5;
      return sc; };
    b.side=score(1)>=score(-1)?1:-1;
  });
  mk.banks.forEach(b=>{
    if(b.depthFixed) return;
    const u=pv.unit([b.x2-b.x1,b.y2-b.y1]), n=pv.mul(pv.perp(u),b.side), mid=[(b.x1+b.x2)/2,(b.y1+b.y2)/2];
    let depth=null;
    mk.banks.forEach(o=>{ if(o===b) return; const om=[(o.x1+o.x2)/2,(o.y1+o.y2)/2], d=pv.dot(pv.sub(om,mid),n)*k, on=pv.mul(pv.perp(pv.unit([o.x2-o.x1,o.y2-o.y1])),o.side);
      if(d>0.5&&d<12&&pv.dot(on,n)<-0.9) depth=Math.min(depth??Infinity,Math.max(1.2,Math.round(d/2*10)/10)); });
    if(depth==null){ const ray=planRay(mid,n,mk.lobby); depth=ray!=null?clamp(Math.round(ray*k*10)/10,1.2,8):PLAN_LIFT_DEPTH; }
    b.depth=depth;
  });
  // link turnstile lines to banks when there is one per bank and none is linked yet
  if(mk.gates.length>1 && mk.gates.length===mk.banks.length && mk.gates.every(g=>g.bank==null)){
    const free=new Set(mk.banks.map((_,i)=>i));
    mk.gates.forEach(g=>{ const gm=planGateGeom(g).mid; let best=null,bd=Infinity; free.forEach(i=>{ const d=pv.len(pv.sub(gm,planBankGeom(mk.banks[i]).zoneC)); if(d<bd){ bd=d; best=i; } }); g.bank=best; free.delete(best); });
  }
}
function planChanged(){ planAutoBanks(); planDrawMarks(); planRenderPanel(); planScheduleSim(); }

/* ---------- panel ---------- */
function planStepHTML(n,title,done,body){
  return `<div class="planStep ${done?'done':''}"><div class="planStepHead"><span class="planStepNum">${done?'✓':n}</span><b>${title}</b></div><div class="planStepBody">${body}</div></div>`;
}
function planRenderPanel(){
  const el=document.getElementById('planPanel'); if(!el) return;
  const src=PLAN.src, mk=PLAN.markers, k=PLAN.mPerUnit, ms=planMeasures();
  const modeBtn=(mode,label,done)=>`<button type="button" class="planToolBtn ${PLAN.mode===mode?'on':''}" data-plan-mode="${mode}">${PLAN.mode===mode?'Cancel':(done?'Redo':label)}</button>`;
  let html='';
  html+=planStepHTML(1,'Load a plan',!!src,`
    <label class="planFile"><input type="file" id="planFile" accept=".dxf,.pdf,.png,.jpg,.jpeg,.webp,.dwg">Choose DXF, PDF or image</label>
    <button type="button" class="resetBtn secondary" id="planSample">Use the sample plan</button>
    <div class="note" id="planLoadNote">${src?`Loaded <b>${escapeHtml(src.name)}</b>${src.pdf&&src.pdf.pages>1?` — page ${src.pdf.page} of ${src.pdf.pages}`:''}.`:'DXF works best: layers and blocks are read, and lifts, jump lifts and turnstiles are found automatically. For DWG, export to DXF (ASCII) first.'}</div>
    ${src&&src.pdf&&src.pdf.pages>1?`<div class="fieldRow" style="margin-top:6px"><select id="planPdfPage">${Array.from({length:src.pdf.pages},(_,i)=>`<option value="${i+1}" ${i+1===src.pdf.page?'selected':''}>Page ${i+1}</option>`).join('')}</select></div>`:''}`);
  if(src){
    const det=PLAN.detected;
    html+=planStepHTML(2,'Set the scale',!!k,
      (src.kind==='dxf'?`<div class="note">Drawing units: <b>${escapeHtml(PLAN.unitsNote)}</b></div>
        <div class="fieldRow" style="margin-top:6px"><select id="planUnits">${Object.entries(DXF_UNITS).map(([c,[nm,f]])=>`<option value="${c}" ${Math.abs(f-(k||0))<1e-12?'selected':''}>${nm[0].toUpperCase()+nm.slice(1)}</option>`).join('')}</select></div>`:'')
      +(src.kind!=='dxf'||PLAN.mode==='scale'?`<div class="note" style="margin-top:6px">${k?`Scale: 1 m = ${fmt(1/k,1)} px (${escapeHtml(PLAN.unitsNote)}).`:'Images and PDFs have no scale. Measure one known distance on the plan.'}</div>
        <div style="margin-top:6px">${modeBtn('scale','Measure a distance',!!k)}</div>
        ${PLAN.scaleDraft&&PLAN.scaleDraft.length===2?`<div class="fieldRow" style="margin-top:8px"><input type="number" id="planScaleM" min="0.1" step="0.1" placeholder="metres" style="width:100px"><span class="unit">m between the points</span><button type="button" class="planToolBtn on" id="planScaleSet">Set</button></div>`:''}`:''));
    const bankOpts=(sel)=>`<option value="">no lift bank</option>`+mk.banks.map((b,i)=>`<option value="${i}" ${sel===i?'selected':''}>${escapeHtml(b.name)}</option>`).join('');
    html+=planStepHTML(3,'Find or mark the route',!!(mk.gates.length&&mk.banks.length),`
      ${det&&det.notes.length?`<div class="callout green planFound">Found on the drawing: ${det.notes.join(' · ')}. Check them on the plan.</div>`:(src.kind==='dxf'?`<div class="callout amber planFound">Nothing recognised. Name layers or blocks with words like LIFT, JUMP LIFT, TURNSTILE, SPEED GATE, LOBBY — or mark them below.</div>`:'')}
      <div class="planRow"><span>Main entrance</span><span class="${mk.entrance?'ok':'todo'}">${mk.entrance?'marked':'—'}</span>${modeBtn('entrance','Mark',!!mk.entrance)}</div>
      <div class="planRow"><span>Turnstile lines</span><span class="${mk.gates.length?'ok':'todo'}">${mk.gates.length||'—'}</span>${PLAN.mode==='gate'?modeBtn('gate','Add'):`<button type="button" class="planToolBtn" data-plan-mode="gate">Add</button>`}</div>
      ${mk.gates.map((g,i)=>`<div class="planBank"><div class="planBankRow"><b>Gates ${i+1}</b><span class="muted">${fmt(ms?ms.gates[i].widthM:0,1)} m wide</span></div>
        <div class="planBankRow"><label>Lanes <input type="number" min="1" max="40" value="${g.lanes}" data-plan-gate="${i}" data-k="lanes"></label>
          ${mk.banks.length>1?`<label>Leads to <select data-plan-gate="${i}" data-k="bank">${bankOpts(g.bank)}</select></label>`:''}</div>
        <div class="planBankRow"><button type="button" class="planToolBtn" data-plan-gdel="${i}">Remove</button></div></div>`).join('')}
      <div class="planRow"><span>Lift banks</span><span class="${mk.banks.length?'ok':'todo'}">${mk.banks.length||'—'}</span>${PLAN.mode==='bank'?modeBtn('bank','Add'):`<button type="button" class="planToolBtn" data-plan-mode="bank">Add</button>`}</div>
      ${mk.banks.map((b,i)=>`<div class="planBank">
        <input type="text" value="${escapeHtml(b.name)}" data-plan-bank="${i}" data-k="name" class="bankName">
        <div class="planBankRow"><label>Cars <input type="number" min="1" max="24" value="${b.cars}" data-plan-bank="${i}" data-k="cars"></label>
          <label>Waiting depth <input type="number" min="1" max="10" step="0.1" value="${b.depth||PLAN_LIFT_DEPTH}" data-plan-bank="${i}" data-k="depth"> m</label></div>
        <div class="planBankRow"><button type="button" class="planToolBtn" data-plan-flip="${i}">Flip side</button><button type="button" class="planToolBtn" data-plan-del="${i}">Remove</button></div>
      </div>`).join('')}
      <div class="planRow"><span>Jump lifts <span class="muted">(if parking)</span></span><span class="${mk.jump?'ok':'todo'}">${mk.jump?mk.jump.cars+' cars':'—'}</span>${modeBtn('jump','Mark',!!mk.jump)}</div>
      ${mk.jump?`<div class="planSub"><label>Cars <input type="number" min="1" max="20" value="${mk.jump.cars}" data-plan-jump="cars"></label> <button type="button" class="planToolBtn" id="planJumpDel">Remove</button></div>`:''}
      <div class="planRow"><span>Lobby outline <span class="muted">(recommended)</span></span><span class="${mk.lobby?'ok':'todo'}">${mk.lobby?fmt(ms&&ms.lobbyM2||0,0)+' m²':'—'}</span>${modeBtn('lobby','Draw',!!mk.lobby)}</div>
      ${PLAN.mode==='lobby'?`<div class="planSub"><button type="button" class="planToolBtn on" id="planLobbyDone">Finish outline (${PLAN.pending.length} points)</button></div>`:''}`);
    if(ms){
      const rows=planApplyPreview();
      html+=planStepHTML(4,'Use the plan in the model',!!(T1_STATE.planApplied&&T1_STATE.planApplied.name===src.name),`
        <table class="calcTable planPreview"><tr><th></th><th>Model now</th><th>From the plan</th></tr>${rows.map(r=>`<tr><td>${r[0]}</td><td>${r[1]}</td><td>${r[2]}</td></tr>`).join('')}</table>
        <button type="button" class="resetBtn" id="planApply" ${rows.length?'':'disabled'}>Apply plan values to Tab 01</button>
        <div class="note" id="planApplyNote">Car size, round trip time and floors are not on a floor plan — they stay as set in Tab 01.</div>`);
    }
  }
  el.innerHTML=html;
  const f=document.getElementById('planFile'); if(f) f.addEventListener('change',e=>{ const file=e.target.files[0]; if(file) planHandleFile(file); e.target.value=''; });
  const sb=document.getElementById('planSample'); if(sb) sb.addEventListener('click',()=>{ planLoadDXFText(planSampleDXF(),'Sample lobby.dxf');
    const n=document.getElementById('planLoadNote'); if(n) n.innerHTML='Loaded the <b>sample plan</b>: 8 lifts in two facing banks, 6 turnstile lanes and 2 jump lifts from the car park. Press <b>Apply plan values</b> to run it with these.'; });
  const pg=document.getElementById('planPdfPage'); if(pg) pg.addEventListener('change',()=>planLoadPDF(PLAN.src.pdf.buf,PLAN.src.name,+pg.value));
  const un=document.getElementById('planUnits'); if(un) un.addEventListener('change',()=>{ PLAN.mPerUnit=DXF_UNITS[un.value][1]; PLAN.unitsNote=DXF_UNITS[un.value][0]+' (chosen)'; planChanged(); planRenderAll(false); });
  el.querySelectorAll('[data-plan-mode]').forEach(b=>b.addEventListener('click',()=>planSetMode(PLAN.mode===b.dataset.planMode?'pan':b.dataset.planMode)));
  const ss=document.getElementById('planScaleSet'); if(ss) ss.addEventListener('click',planSetScale);
  const sm=document.getElementById('planScaleM'); if(sm) sm.addEventListener('keydown',e=>{ if(e.key==='Enter') planSetScale(); });
  const ld=document.getElementById('planLobbyDone'); if(ld) ld.addEventListener('click',planFinishLobby);
  el.querySelectorAll('[data-plan-gate]').forEach(inp=>inp.addEventListener('change',()=>{ const g=PLAN.markers.gates[+inp.dataset.planGate];
    if(inp.dataset.k==='lanes') g.lanes=Math.max(1,Math.round(+inp.value||1)); else g.bank=inp.value===''?null:+inp.value; planChanged(); }));
  el.querySelectorAll('[data-plan-gdel]').forEach(b=>b.addEventListener('click',()=>{ PLAN.markers.gates.splice(+b.dataset.planGdel,1); planChanged(); }));
  el.querySelectorAll('[data-plan-bank]').forEach(inp=>inp.addEventListener('change',()=>{ const b=PLAN.markers.banks[+inp.dataset.planBank], key=inp.dataset.k;
    if(key==='name') b.name=inp.value||b.name; else if(key==='cars') b.cars=Math.max(1,Math.round(+inp.value||1)); else { b.depth=clamp(+inp.value||PLAN_LIFT_DEPTH,0.5,15); b.depthFixed=true; }
    planChanged(); }));
  el.querySelectorAll('[data-plan-flip]').forEach(b=>b.addEventListener('click',()=>{ const bk=PLAN.markers.banks[+b.dataset.planFlip]; bk.side=-(bk.side||1); bk.sideFixed=true; bk.depthFixed=false; planChanged(); }));
  el.querySelectorAll('[data-plan-del]').forEach(b=>b.addEventListener('click',()=>{ const i=+b.dataset.planDel; PLAN.markers.banks.splice(i,1); PLAN.markers.gates.forEach(g=>{ if(g.bank===i) g.bank=null; else if(g.bank>i) g.bank--; }); planChanged(); }));
  const jc=el.querySelector('[data-plan-jump]'); if(jc) jc.addEventListener('change',()=>{ PLAN.markers.jump.cars=Math.max(1,Math.round(+jc.value||1)); planChanged(); });
  const jd=document.getElementById('planJumpDel'); if(jd) jd.addEventListener('click',()=>{ PLAN.markers.jump=null; planChanged(); });
  const ap=document.getElementById('planApply'); if(ap) ap.addEventListener('click',planApply);
}
function planDrawMarks(){ const g=document.getElementById('planMarkLayer'); if(g) g.innerHTML=planMarksSVG(); }

/* ---------- page assembly ---------- */
function planRenderAll(newSource){
  const main=document.getElementById('planMain'); if(!main) return;
  if(!PLAN.src){
    if(typeof planSimStop==='function') planSimStop();
    main.innerHTML=`<div class="card planIntro"><h4>Load a floor plan to watch the morning on it</h4>
      <p class="lead">The animation runs on your own ground-floor plan: people walk in, queue at the turnstiles, come up the jump lifts and wait for the lifts — and the tool shows where queues form and how much space they need.</p>
      <ol class="planIntroList"><li><b>DXF</b> (best): lifts, jump lifts, turnstiles, the lobby and the entrance are found from layer and block names.</li><li><b>PDF or image</b>: set the scale once, then mark the route with a few clicks.</li><li>No file at hand? Use the <b>sample plan</b> in the panel.</li></ol>
      <p class="note">Without a plan, Tab 01 still gives every number, chart and design answer — the animation needs a drawing to be meaningful.</p></div>`;
    planRenderPanel(); return;
  }
  if(newSource||!document.getElementById('planSvg')){
    main.innerHTML=planSimShellHTML();
    planFitView();
    planWireCanvas();
  }
  document.getElementById('planBaseLayer').innerHTML=planBaseSVG();
  planApplyView(); planDrawMarks(); planRenderPanel(); planScheduleSim();
}
function planWireCanvas(){
  const svg=document.getElementById('planSvg');
  let drag=null, moved=false;
  svg.addEventListener('pointerdown',e=>{ drag={x:e.clientX,y:e.clientY,v:{...PLAN.view}}; moved=false; svg.setPointerCapture(e.pointerId); if(PLAN.mode==='pan') svg.style.cursor='grabbing'; });
  svg.addEventListener('pointermove',e=>{ if(!drag) return; const dx=e.clientX-drag.x, dy=e.clientY-drag.y; if(Math.hypot(dx,dy)>4) moved=true;
    if(moved){ const r=svg.getBoundingClientRect(), s=Math.max(drag.v.w/r.width,drag.v.h/r.height); PLAN.view.x=drag.v.x-dx*s; PLAN.view.y=drag.v.y-dy*s; planApplyView(); } });
  svg.addEventListener('pointerup',e=>{ if(drag&&!moved&&PLAN.mode!=='pan') planOnClick(planClientToWorld(e)); drag=null; if(PLAN.mode==='pan') svg.style.cursor='grab'; });
  svg.addEventListener('wheel',e=>{ e.preventDefault(); const p=planClientToWorld(e), f=e.deltaY>0?1.15:1/1.15, v=PLAN.view;
    v.x=p[0]-(p[0]-v.x)*f; v.y=p[1]-(p[1]-v.y)*f; v.w*=f; v.h*=f; planApplyView(); },{passive:false});
  const zoom=(f)=>{ const v=PLAN.view, cx=v.x+v.w/2, cy=v.y+v.h/2; v.w*=f; v.h*=f; v.x=cx-v.w/2; v.y=cy-v.h/2; planApplyView(); };
  document.getElementById('planZoomIn').addEventListener('click',()=>zoom(1/1.3));
  document.getElementById('planZoomOut').addEventListener('click',()=>zoom(1.3));
  document.getElementById('planFit').addEventListener('click',()=>{ planFitView(); planApplyView(); });
  svg.style.cursor='grab';
  window.addEventListener('resize',()=>{ if(typeof planSimRedraw==='function') planSimRedraw(); });
}
function planOnShow(){
  if(!PLAN.shown){ PLAN.shown=true; planRenderAll(true); return; }
  if(PLAN.src) planScheduleSim();
}
document.addEventListener('keydown',e=>{ if(e.key==='Escape'&&PLAN.mode!=='pan') planSetMode('pan'); });

/* ---------- session support ---------- */
function planSerialize(){
  if(!PLAN.src) return null;
  const src=PLAN.src, MAX=6*1024*1024;
  const data = src.kind==='dxf' ? src.text : (src.kind==='image' ? src.href : null);
  const keep = data && data.length<MAX;
  return {kind:src.kind,name:src.name,data:keep?data:null,mPerUnit:PLAN.mPerUnit,unitsNote:PLAN.unitsNote,markers:PLAN.markers,omitted:!keep};
}
function planRestore(p){
  if(!p){ return; }
  try{
    if(p.data && p.kind==='dxf') planLoadDXFText(p.data,p.name);
    else if(p.data && p.kind==='image'){ planLoadImageURL(p.data,p.name,'image').then(()=>{ PLAN.mPerUnit=p.mPerUnit; PLAN.unitsNote=p.unitsNote; PLAN.markers=planMigrateMarkers(p.markers); planRenderAll(false); }); return; }
    else { PLAN.pendingRestore=p; setSessionNote('Session loaded. Re-open the plan file ('+(p.name||'plan')+') in the Plan simulation tab — it was too large to keep in the session.'); return; }
    PLAN.mPerUnit=p.mPerUnit; PLAN.unitsNote=p.unitsNote; PLAN.markers=planMigrateMarkers(p.markers); planRenderAll(false);
  }catch(e){}
}
