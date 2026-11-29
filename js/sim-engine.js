/* ============================================================
   MORNING SIMULATION — Monte Carlo, event-exact, second-stepped
   ------------------------------------------------------------
   Every person is simulated individually through the morning:
     arrive (non-homogeneous Poisson, same demand curve as the
     Daily Traffic Profile) → reception queue (single FIFO line,
     c lanes, gamma-distributed service time) → walk to the lift
     lobby → lift queue → board a car (practical load limit) →
     the car is away for a load-dependent round trip time.
   Times are continuous (no rounding to the second), so results
   converge on Erlang C / lift capacity theory where those apply.
   The model covers the arrival (up-peak) period only.
============================================================ */
const SIM_RUNS=30;
const SIM_WHATIF_RUNS=15;
const SIM_WALK_SEC=30;     // reception exit (or basement arrival) → lift lobby
const SIM_DWELL_SEC=10;    // longest a car waits at the lobby for more passengers
const SIM_WARMUP_MIN=20;
const SIM_DRAIN_MAX_MIN=180;
const SERVICE_VARIABILITY={
  low:{label:'Low (CV 0.3) — card / face readers',cv:0.3},
  typical:{label:'Typical (CV 0.5) — mixed badge + visitor',cv:0.5},
  high:{label:'High (CV 0.8) — security screening',cv:0.8},
  random:{label:'Fully random (CV 1.0) — matches Erlang C',cv:1.0},
};

function simGaussian(rng){ let u=0; while(u===0) u=rng(); const v=rng(); return Math.sqrt(-2*Math.log(u))*Math.cos(2*Math.PI*v); }
function simPoisson(rng,mean){
  if(mean<=0) return 0;
  if(mean<30){ const L=Math.exp(-mean); let k=0,p=1; do{ k++; p*=rng(); }while(p>L); return k-1; }
  return Math.max(0,Math.round(mean+Math.sqrt(mean)*simGaussian(rng)));
}
function simGamma(rng,shape,scale){ // Marsaglia–Tsang
  if(shape<1){ const u=rng(); return simGamma(rng,shape+1,scale)*Math.pow(u,1/shape); }
  const d=shape-1/3, c=1/Math.sqrt(9*d);
  for(;;){
    let x,v; do{ x=simGaussian(rng); v=1+c*x; }while(v<=0);
    v=v*v*v; const u=rng();
    if(u<1-0.0331*x*x*x*x) return d*v*scale;
    if(Math.log(u)<0.5*x*x+d*(1-v+Math.log(v))) return d*v*scale;
  }
}
function simServiceSampler(rng,meanSec,cv){
  if(cv>=0.999) return ()=>-Math.log(1-rng())*meanSec;
  const k=1/(cv*cv), th=meanSec/k;
  return ()=>simGamma(rng,k,th);
}
// Round trip time as a function of the number of passengers on board — the CIBSE Guide D
// up-peak structure RTT = 2·H·tv + (S+1)·ts + 2·P·tp, with exact expected stops S(P) and
// highest reversal floor H(P), scaled so that RTT at 80% load equals the bank's RTT input.
function simRttCurve(bank){
  const CC=liftCarCap(bank);
  const f=(P)=>liftRtt(Object.assign({},bank,{floors:bank.floors??12}),P);
  const ref=f(CC*0.8), rttRef=Math.max(getBankRTT(bank),10);
  const cache=[];
  return (P)=>{ if(P<=0) return 0; if(cache[P]==null) cache[P]=rttRef*f(P)/ref; return cache[P]; };
}
function simMedian(a){ const b=a.slice().sort((x,y)=>x-y); return b.length?b[Math.floor(b.length/2)]:0; }
function simLoadFactor(s){ return clamp((s.simLoadFactor??80)/100,0.4,1); }
function simCV(s){ return (SERVICE_VARIABILITY[s.simServiceVar||'typical']||SERVICE_VARIABILITY.typical).cv; }

// Build the simulation model from the same computed results the rest of Tab 01 uses.
// Stages: [parking → jump lifts →] GF → turnstile cluster → walk → lift group → car.
const SIM_JUMP_UP_FRAC=0.45;   // share of a jump-lift round trip spent going up and unloading at GF
const SIM_JUMP_WALK_SEC=20;    // default walk, jump-lift lobby → turnstiles
function simBankShares(s,r){
  const banks=(s.liftBanks&&s.liftBanks.length)?s.liftBanks:[{name:'Main Passenger Bank'}];
  return banks.map(b=>{
    if(b.popMode==='carbike') return 0;
    if(b.popMode==='custom') return Math.min((b.customPop??1000)/Math.max(r.designPopulation*r.attendanceRate/100,1),1);
    return (b.popPct??100)/100;
  });
}
function simClustersOn(s){
  const banks=(s.liftBanks&&s.liftBanks.length)?s.liftBanks:[];
  return !!(s.gateClustersOn && banks.length>1 && Array.isArray(s.gateClusterLanes) && s.gateClusterLanes.length===banks.length);
}
function buildSimModel(s,r,overrides){
  overrides=overrides||{};
  const eff=withGuides(s,T1_GROUPS);
  const dp=r.dayProfile;
  const peaks=dp.shiftCurves.map(sc=>sc.start);
  const w0=Math.min(...peaks)-75/60, w1=Math.max(...peaks)+75/60;
  const Tw0=Math.round(w0*3600), Tw1=Math.round(w1*3600);
  const T0=Tw0-SIM_WARMUP_MIN*60, Tmax=Tw1+SIM_DRAIN_MAX_MIN*60;
  const bt=dp.bins.map(b=>b.t*3600), ba=dp.bins.map(b=>b.arrival/60);
  const step=bt.length>1?bt[1]-bt[0]:300;
  const lam=(sec)=>{
    if(sec<=bt[0]) return ba[0];
    const i=Math.min(Math.floor((sec-bt[0])/step),bt.length-2);
    const f=clamp((sec-bt[i])/step,0,1);
    return ba[i]+(ba[i+1]-ba[i])*f;
  };
  const banksRaw=(s.liftBanks&&s.liftBanks.length)?s.liftBanks:[{name:'Main Passenger Bank'}];
  const lf=simLoadFactor(s);
  const shares=simBankShares(s,r);
  const banks=banksRaw.map((b,i)=>{
    const extra=(overrides.extraLifts&&overrides.extraLifts[i])||0;
    const cars=Math.max((b.passengerLifts??8)+(b.fireLifts??2)+extra,1);
    const CC=liftCarCap(b);
    const walk=(overrides.walk&&overrides.walk[i]!=null)?overrides.walk[i]:(b.walkSec??SIM_WALK_SEC);
    return {name:b.name||('Bank '+(i+1)),cars,Pmax:Math.max(1,Math.floor(CC*lf+1e-9)),rtt:simRttCurve(b),feed:b.popMode==='carbike'?'carbike':'all',share:shares[i],walk,
      esc:b.doubleDeck?{rate:b.escRate??ESC_RATE_DEFAULT,ride:2*(b.mezzRise??4.5)/ESC_SPEED+2}:null};
  });
  // turnstile clusters: one shared line, or one cluster per lift bank
  const meanSec=60/Math.max(eff.serviceRate,0.1), cv=simCV(s);
  const xl=(k)=>(overrides.extraLanes&&(overrides.extraLanesAt??0)===k)?overrides.extraLanes:0;
  let clusters;
  if(simClustersOn(s)){
    clusters=banks.map((b,i)=>({name:'Turnstiles — '+b.name, c:Math.max(1,Math.round(s.gateClusterLanes[i]||1)+xl(i)), bank:i}));
  } else {
    clusters=[{name:'Reception / turnstiles', c:Math.max(1,Math.round(eff.lanes)+xl(0)), bank:null}];
  }
  // jump lifts (parking → GF)
  let jump=null;
  if(s.jumpEnabled){
    const cap=s.jumpCarCapacity??14;
    const jb={floors:Math.max(s.jumpFloors??3,2),carCapacity:cap,rttMode:'direct',rtt:s.jumpRtt??110,floorHeight:3.6,carSpeed:1.75,doorTime:8};
    const share=s.jumpSharePct!=null?clamp(s.jumpSharePct/100,0,1):r.bypassFraction;
    const w=Array.isArray(s.jumpBankWeights)&&s.jumpBankWeights.length===banks.length?s.jumpBankWeights.map(x=>Math.max(+x||0,0)):shares.slice();
    jump={cars:Math.max(1,(s.jumpCars??4)+(overrides.extraJump||0)),Pmax:Math.max(1,Math.floor(cap*lf+1e-9)),rtt:simRttCurve(jb),share,
      walk:(overrides.jumpWalk!=null?overrides.jumpWalk:(s.jumpWalkSec??SIM_JUMP_WALK_SEC)),weights:w};
  }
  return {T0,Tw0,Tw1,Tmax,lam,
    bypassFrac:r.bypassFraction, anyBypass:r.anyBypass,
    rec:{c:clusters.reduce((a,c)=>a+c.c,0), meanSec, cv, lingerSec:eff.lingerTime},
    clusters, clustersOn:clusters.length>1||clusters[0].bank!=null, banks, jump};
}

// Heap of [time, id] pairs ordered by time.
function SimHeap(){ this.a=[]; }
SimHeap.prototype.push=function(t,id){ const a=this.a; a.push([t,id]); let i=a.length-1; while(i>0){ const p=(i-1)>>1; if(a[p][0]<=a[i][0]) break; [a[p],a[i]]=[a[i],a[p]]; i=p; } };
SimHeap.prototype.peekT=function(){ return this.a[0][0]; };
SimHeap.prototype.pop=function(){ const a=this.a, top=a[0], last=a.pop(); if(a.length){ a[0]=last; let i=0; for(;;){ const l=2*i+1, r=l+1; let m=i; if(l<a.length&&a[l][0]<a[m][0]) m=l; if(r<a.length&&a[r][0]<a[m][0]) m=r; if(m===i) break; [a[m],a[i]]=[a[i],a[m]]; i=m; } } return top; };
SimHeap.prototype.size=function(){ return this.a.length; };

// One morning. Every person is tracked; with record=true their full timeline is kept for the animation.
function runSimOnce(M,seed,record){
  const rng=mulberry32(seed*7919+17);
  const svc=simServiceSampler(rng,M.rec.meanSec,M.rec.cv);
  const n=M.Tmax-M.T0+2;
  const idx=(tm)=>Math.min(Math.max(Math.floor(tm)-M.T0,0),n-1);
  // person timeline (typed arrays grow by push into plain arrays — cheap enough at these sizes)
  const P={o:[],tA:[],tJ:[],tGF:[],tQ:[],c:[],ln:[],tG0:[],tG1:[],b:[],tL:[],tB:[],car:[]};
  const newPerson=(o,tA)=>{ const id=P.o.length; P.o.push(o); P.tA.push(tA); P.tJ.push(-1); P.tGF.push(o===0?tA:-1); P.tQ.push(-1); P.ln.push(-1); P.c.push(-1); P.tG0.push(-1); P.tG1.push(-1); P.b.push(-1); P.tL.push(-1); P.tB.push(-1); P.car.push(-1); return id; };
  const dGone=new Int32Array(n);
  const CL=M.clusters.map(c=>({cfg:c, lanes:new Float64Array(c.c).fill(-1e12), fifo:[], fh:0, heap:new SimHeap(),
    dArr:new Int32Array(n), dStart:new Int32Array(n), dEnd:new Int32Array(n), waits:[], waitAt:[]}));
  const banks=M.banks.map(b=>({cfg:b, heap:new SimHeap(), q:[], qh:0, dWS:record?new Int32Array(n):null, dWE:record?new Int32Array(n):null,
    cars:Array.from({length:b.cars},()=>({avail:M.T0, loading:false, loadStart:0, load:0, lastBoard:0, ids:[]})),
    qlen:new Int32Array(n), waits:[], waitAt:[], trips:record?Array.from({length:b.cars},()=>[]):null}));
  const J=M.jump?{cfg:M.jump, q:[], qh:0, cars:Array.from({length:M.jump.cars},()=>({avail:M.T0, loading:false, loadStart:0, load:0, lastBoard:0, ids:[]})),
    qlen:new Int32Array(n), waits:[], waitAt:[], trips:record?Array.from({length:M.jump.cars},()=>[]):null}:null;
  const shareSum=M.banks.reduce((a,b)=>a+(b.feed==='carbike'?0:b.share),0);
  const pickBank=(weights)=>{ let tot=0; for(const w of weights) tot+=w; if(tot<=0) return -1; let u=rng()*tot; for(let i=0;i<weights.length;i++){ u-=weights[i]; if(u<0) return i; } return weights.length-1; };
  const shareW=M.banks.map(b=>b.feed==='carbike'?0:b.share);
  const join=(bk,bi,tm,id)=>{ let tj=tm+bk.cfg.walk;
    if(bk.cfg.esc&&rng()<0.5){ const st=Math.max(tj,bk.escFree||0); bk.escFree=st+60/bk.cfg.esc.rate; bk.escWaitMax=Math.max(bk.escWaitMax||0,st-tj); tj=st+bk.cfg.esc.ride; }
    bk.heap.push(tj,id); if(id>=0){ P.b[id]=bi; P.tL[id]=tj; } if(bk.dWS){ bk.dWS[idx(tm)]++; bk.dWE[idx(tj)]++; } };
  // After the turnstiles: shared line → each share-based bank used with probability = its share (as before);
  // clusters → the person's bank was chosen when they picked the cluster.
  const route=(tm,id)=>{
    if(M.clustersOn){ let bi=P.b[id]; if(bi<0){ bi=pickBank(shareW); P.b[id]=bi; } if(bi>=0) join(banks[bi],bi,tm,id); return; }
    let first=true;
    banks.forEach((bk,bi)=>{ if(bk.cfg.feed!=='carbike' && rng()<bk.cfg.share){ join(bk,bi,tm,first?id:-1); first=false; } });
  };
  const toCluster=(id,tm,jumped)=>{
    let ci=0;
    if(M.clustersOn){ const bi=pickBank(jumped&&M.jump?M.jump.weights:shareW); P.b[id]=bi; ci=Math.max(0,M.clusters.findIndex(c=>c.bank===bi)); }
    const cl=CL[ci]; P.c[id]=ci; P.tQ[id]=tm;
    if(jumped) cl.heap.push(tm,id); else cl.fifo.push(id);
    cl.dArr[idx(tm)]++;
  };
  // shared car-loading logic for jump lifts and lift banks
  const loadCars=(G,P_max,rttFn,t1,onBoard,onDepart)=>{
    for(;;){
      let car=G.cars.find(c=>c.loading);
      if(!car){
        if(G.qh>=G.q.length) break;
        let best=null; for(const c of G.cars) if(!best||c.avail<best.avail) best=c;
        const openAt=Math.max(best.avail,G.q[G.qh][0]);
        if(openAt>=t1) break;
        car=best; car.loading=true; car.loadStart=openAt; car.load=0; car.lastBoard=openAt; car.ids=[];
      }
      while(car.load<P_max && G.qh<G.q.length){
        const [tj,id]=G.q[G.qh];
        if(tj>=t1 || tj>car.loadStart+SIM_DWELL_SEC) break;
        const tb=Math.max(tj,car.loadStart);
        onBoard(tj,tb,id,G.cars.indexOf(car));
        car.load++; car.lastBoard=tb; car.ids.push(id); G.qh++;
      }
      let depart=null;
      if(car.load>=P_max) depart=car.lastBoard;
      else if(car.loadStart+SIM_DWELL_SEC<t1) depart=car.loadStart+SIM_DWELL_SEC;
      if(depart==null) break;
      const rtt=rttFn(car.load);
      if(G.trips) G.trips[G.cars.indexOf(car)].push([depart,rtt,car.load]);
      onDepart(depart,rtt,car.ids);
      car.avail=depart+rtt; car.loading=false; car.load=0; car.ids=[];
    }
  };
  let endT=M.Tmax;
  for(let t=M.T0;t<M.Tmax;t++){
    const t1=t+1;
    // 1 · arrivals in [t, t+1)
    if(t<M.Tw1){
      const k=simPoisson(rng,M.lam(t));
      for(let j=0;j<k;j++){
        const ta=t+rng(), cb=rng()<M.bypassFrac;
        if(M.jump && rng()<M.jump.share){ const id=newPerson(1,ta); J.q.push([ta,id]); continue; }
        const byp=cb&&M.anyBypass, id=newPerson(0,ta);
        if(!byp) toCluster(id,ta,false);
        else route(ta,id);
        if(cb) banks.forEach((bk,bi)=>{ if(bk.cfg.feed==='carbike') join(bk,bi,ta,-1); });
      }
    }
    // 2 · jump lifts at the parking levels
    if(J){
      loadCars(J,J.cfg.Pmax,J.cfg.rtt,t1,
        (tj,tb,id)=>{ P.tJ[id]=tb; if(tj>=M.Tw0){ J.waits.push(tb-tj); J.waitAt.push(tj); } },
        (depart,rtt,ids)=>{ const gf=depart+rtt*SIM_JUMP_UP_FRAC; ids.forEach((id,k)=>{ P.tGF[id]=gf+k*0.6; toCluster(id,gf+k*0.6+J.cfg.walk+rng()*4,true); }); });
      J.qlen[t-M.T0]=J.q.length-J.qh;
    }
    // 3 · turnstile clusters — exact FIFO multi-lane service (walk-ins in order, jump-lift arrivals by time)
    for(const cl of CL){
      for(;;){
        let id=-1, ta=Infinity, fromHeap=false;
        if(cl.fh<cl.fifo.length){ const f=cl.fifo[cl.fh]; ta=P.tA[f]; id=f; }
        if(cl.heap.size() && cl.heap.peekT()<ta){ ta=cl.heap.peekT(); id=cl.heap.a[0][1]; fromHeap=true; }
        if(id<0 || ta>=t1) break;
        let li=0; for(let i=1;i<cl.lanes.length;i++) if(cl.lanes[i]<cl.lanes[li]) li=i;
        if(cl.lanes[li]>=t1) break;
        if(fromHeap) cl.heap.pop(); else cl.fh++;
        const start=Math.max(cl.lanes[li],ta), end=start+svc();
        cl.lanes[li]=end;
        P.tG0[id]=start; P.tG1[id]=end; P.ln[id]=li;
        cl.dStart[idx(start)]++; cl.dEnd[idx(end)]++; dGone[idx(end+M.rec.lingerSec)]++;
        if(ta>=M.Tw0){ cl.waits.push(start-ta); cl.waitAt.push(ta); }
        route(end,id);
      }
    }
    // 4 · lift banks
    banks.forEach((bk,bi)=>{
      while(bk.heap.size() && bk.heap.peekT()<t1) bk.q.push(bk.heap.pop());
      loadCars(bk,bk.cfg.Pmax,bk.cfg.rtt,t1,
        (tj,tb,id,ci)=>{ if(tj>=M.Tw0){ bk.waits.push(tb-tj); bk.waitAt.push(tj); } if(id>=0){ P.tB[id]=tb; P.car[id]=ci; } },
        ()=>{});
      bk.qlen[t-M.T0]=bk.q.length-bk.qh;
    });
    // 5 · stop once arrivals are over and every queue has drained
    if(t>=M.Tw1 && (!J||(J.qh>=J.q.length&&!J.cars.some(c=>c.loading))) && CL.every(cl=>cl.fh>=cl.fifo.length&&!cl.heap.size())
       && banks.every(bk=>bk.qh>=bk.q.length && !bk.heap.size() && !bk.cars.some(c=>c.loading))){
      let lastLane=0; for(const cl of CL) for(const v of cl.lanes) lastLane=Math.max(lastLane,v);
      if(lastLane<t1){ endT=t1; break; }
    }
  }
  const nUsed=endT-M.T0+1;
  const recQ=new Int32Array(nUsed), inSvc=new Int32Array(nUsed), linger=new Int32Array(nUsed), arrCum=record?new Int32Array(nUsed):null;
  const clusters=CL.map(cl=>{
    const q=new Int32Array(nUsed), s2=new Int32Array(nUsed); let a=0,b=0,c=0;
    for(let i=0;i<nUsed;i++){ a+=cl.dArr[i]; b+=cl.dStart[i]; c+=cl.dEnd[i]; q[i]=a-b; s2[i]=b-c; recQ[i]+=q[i]; inSvc[i]+=s2[i]; if(arrCum) arrCum[i]+=a; }
    return {q, inSvc:s2, waits:cl.waits, waitAt:cl.waitAt, ends:null};
  });
  { let cE=0,cG=0; for(let i=0;i<nUsed;i++){ for(const cl of CL) cE+=cl.dEnd[i]; cG+=dGone[i]; linger[i]=cE-cG; } }
  const walkers=(bk)=>{ if(!bk.dWS) return null; const w=new Int32Array(nUsed); let a=0; for(let i=0;i<nUsed;i++){ a+=bk.dWS[i]-bk.dWE[i]; w[i]=a; } return w; };
  let allWaits=[], allAt=[]; if(clusters.length===1){ allWaits=clusters[0].waits; allAt=clusters[0].waitAt; } else clusters.forEach(c=>{ for(let i=0;i<c.waits.length;i++){ allWaits.push(c.waits[i]); allAt.push(c.waitAt[i]); } });
  return {endT, recQ, inSvc, linger, arrCum, recWaits:allWaits, recWaitAt:allAt, clusters,
    jump:J?{qlen:J.qlen.subarray(0,nUsed), waits:J.waits, waitAt:J.waitAt, trips:J.trips}:null,
    banks:banks.map(bk=>({qlen:bk.qlen.subarray(0,nUsed), waits:bk.waits, waitAt:bk.waitAt, trips:bk.trips, walkers:walkers(bk), escWait:bk.escWaitMax||0})),
    persons:record?P:null};
}

function simPct(arr,p){ if(!arr.length) return 0; const a=Float64Array.from(arr).sort(); const i=(a.length-1)*p, lo=Math.floor(i), hi=Math.ceil(i); return a[lo]+(a[hi]-a[lo])*(i-lo); }
function simBand(vals){ const v=vals.filter(x=>x!=null&&isFinite(x)); return v.length?{p10:simPct(v,0.1),p50:simPct(v,0.5),p90:simPct(v,0.9)}:{p10:null,p50:null,p90:null}; }

// Summarise one resource (reception or a lift bank) for one run.
function simResourceRun(M,run,qSeries,waits,waitAt,threshold,displayEnd){
  const from=M.Tw0-M.T0, to=Math.min(displayEnd-M.T0,qSeries.length-1);
  let peak=0, peakAt=M.Tw0, bStart=null, bEnd=null, bMin=0;
  for(let i=from;i<=to;i++){ const q=qSeries[i]; if(q>peak){ peak=q; peakAt=i+M.T0; } }
  // Backlog: minutes in which the queue averages more than one car-load (lifts) or one person per lane (reception).
  for(let m=from;m+60<=to+1;m+=60){
    let sum=0; for(let k=m;k<m+60;k++) sum+=qSeries[k];
    if(sum/60>threshold){ if(bStart==null) bStart=m+M.T0; bEnd=m+60+M.T0; bMin++; }
  }
  // Wait statistics are taken over the busiest hour at this resource (most people joining
  // the queue in any 60-minute window) — the basis lift and queue standards use — so quiet
  // shoulders before and after the peak do not dilute them.
  let hStart=M.Tw0;
  if(waitAt.length){
    const nm=Math.ceil((displayEnd-M.Tw0)/60)+1, cnt=new Int32Array(nm);
    for(const ta of waitAt){ const m=Math.floor((ta-M.Tw0)/60); if(m>=0&&m<nm) cnt[m]++; }
    let best=-1, run=0;
    for(let m=0;m<nm;m++){ run+=cnt[m]; if(m>=60) run-=cnt[m-60]; if(run>best){ best=run; hStart=M.Tw0+Math.max(m-59,0)*60; } }
  }
  const hw=[]; for(let k=0;k<waits.length;k++){ const ta=waitAt[k]; if(ta>=hStart && ta<hStart+3600) hw.push(waits[k]); }
  const mean=hw.length?hw.reduce((x,y)=>x+y,0)/hw.length:0;
  const over60=hw.length?hw.filter(w=>w>60).length/hw.length:0;
  return {peak, peakAt, mean, p95:simPct(hw,0.95), over60, bStart, bEnd, bMin, count:hw.length, hourStart:hStart};
}
function simMinuteSeries(M,qSeries,displayEnd){
  const out=[];
  for(let m=M.Tw0;m<displayEnd;m+=60){
    let sum=0,c=0; for(let t=m;t<m+60;t++){ const i=t-M.T0; if(i<qSeries.length){ sum+=qSeries[i]; c++; } }
    out.push(c?sum/c:0);
  }
  return out;
}
function simWaitByMinute(M,waits,waitAt,displayEnd){
  const nm=Math.ceil((displayEnd-M.Tw0)/60), sum=new Float64Array(nm), cnt=new Int32Array(nm);
  for(let i=0;i<waits.length;i++){ const m=Math.floor((waitAt[i]-M.Tw0)/60); if(m>=0&&m<nm){ sum[m]+=waits[i]; cnt[m]++; } }
  return Array.from(sum,(v,i)=>cnt[i]>=3?v/cnt[i]:null);
}

const SIM_CACHE=new Map();
function simCacheKey(s,overrides,runs){ return JSON.stringify([s,overrides||{},runs]); }
function simulateMorning(s,overrides,runs,record){
  runs=runs||SIM_RUNS;
  const key=simCacheKey(s,overrides,runs)+(record?'R':'');
  if(SIM_CACHE.has(key)) return SIM_CACHE.get(key);
  const r=computeTab1(s);
  const M=buildSimModel(s,r,overrides);
  const results=[];
  for(let k=0;k<runs;k++) results.push(runSimOnce(M,k+1,false));
  const displayEnd=Math.min(Math.max(M.Tw1,...results.map(x=>x.endT)),M.Tmax);
  const minutes=[]; for(let m=M.Tw0;m<displayEnd;m+=60) minutes.push(m);
  const resources=[];
  const mk=(name,kind,getQ,getW,getWA,threshold,extra)=>{
    const perRun=results.map(x=>simResourceRun(M,x,getQ(x),getW(x),getWA(x),threshold,displayEnd));
    const qMin=results.map(x=>simMinuteSeries(M,getQ(x),displayEnd));
    const wMin=results.map(x=>simWaitByMinute(M,getW(x),getWA(x),displayEnd));
    const band=(rows)=>{ const out={p10:[],p50:[],p90:[]}; for(let i=0;i<minutes.length;i++){ const b=simBand(rows.map(rw=>rw[i])); out.p10.push(b.p10); out.p50.push(b.p50); out.p90.push(b.p90); } return out; };
    const withBacklog=perRun.filter(p=>p.bStart!=null);
    const backlog = withBacklog.length>=runs/2 ? {start:simPct(withBacklog.map(p=>p.bStart),0.5), end:simPct(withBacklog.map(p=>p.bEnd),0.5), minutes:simPct(perRun.map(p=>p.bMin),0.5), share:withBacklog.length/runs} : {start:null,end:null,minutes:0,share:withBacklog.length/runs};
    const res=Object.assign({name,kind,threshold,
      peak:simBand(perRun.map(p=>p.peak)), mean:simBand(perRun.map(p=>p.mean)), p95:simBand(perRun.map(p=>p.p95)), over60:simBand(perRun.map(p=>p.over60)),
      peakAt:simPct(perRun.map(p=>p.peakAt),0.5), hourStart:simPct(perRun.map(p=>p.hourStart),0.5), backlog, queue:band(qMin), wait:band(wMin),
      clearAt:simPct(results.map(x=>{ const q=getQ(x); let last=M.Tw0; for(let i=M.Tw0-M.T0;i<q.length;i++) if(q[i]>threshold) last=i+M.T0; return last; }),0.5)},extra||{});
    resources.push(res); return res;
  };
  const gates=M.clusters.map((c,k)=>mk(c.name,'reception',x=>x.clusters[k].q,x=>x.clusters[k].waits,x=>x.clusters[k].waitAt,c.c,{lanes:c.c,idx:k,bank:c.bank}));
  const banks=M.banks.map((b,i)=>mk(b.name,'lift',x=>x.banks[i].qlen,x=>x.banks[i].waits,x=>x.banks[i].waitAt,b.Pmax,{cars:b.cars,Pmax:b.Pmax,idx:i,esc:b.esc,escWait:b.esc?simMedian(results.map(x=>x.banks[i].escWait)):null}));
  const jump=M.jump?mk('Jump lifts (parking levels)','jump',x=>x.jump.qlen,x=>x.jump.waits,x=>x.jump.waitAt,M.jump.Pmax,{cars:M.jump.cars,Pmax:M.jump.Pmax,share:M.jump.share}):null;
  // Representative morning for the animation: the run whose worst queue is the median one.
  let rep=null;
  if(record){
    const mx=(a)=>{ let m=0; for(let i=0;i<a.length;i++) if(a[i]>m) m=a[i]; return m; };
    const worst=(x)=>Math.max(...x.clusters.map(c=>mx(c.q)),...x.banks.map(b=>mx(b.qlen)),x.jump?mx(x.jump.qlen):0);
    const order=results.map((x,i)=>({i,pk:worst(x)})).sort((a,b)=>a.pk-b.pk);
    rep=runSimOnce(M,order[Math.floor(order.length/2)].i+1,true);
  }
  const out={M,runs,minutes,displayEnd,resources,res:{gates,banks,jump},rep,lobby:simBand(results.map(x=>{ let pk=0; for(let i=M.Tw0-M.T0;i<x.recQ.length;i++){ const v=x.recQ[i]+x.inSvc[i]+x.linger[i]; if(v>pk) pk=v; } return pk; }))};
  if(SIM_CACHE.size>12) SIM_CACHE.delete(SIM_CACHE.keys().next().value);
  SIM_CACHE.set(key,out);
  return out;
}
// Grade (busiest hour): reception on the 95th-percentile wait; lifts on average waiting time (CIBSE-style
// up-peak AWT) plus a 95th-percentile guard so a long tail of waiting people cannot rate as good.
function simGrade(res){
  if(res.kind==='reception'){ const w=res.p95.p50; return w<=60?'green':w<=120?'amber':'red'; }
  // lifts and jump lifts
  const a=res.mean.p50, w95=res.p95.p50;
  return (a<=30&&w95<=90)?'green':(a<=60&&w95<=180)?'amber':'red';
}
function fmtWait(sec){
  if(sec==null||!isFinite(sec)) return '—';
  if(sec<60) return Math.round(sec)+' s';
  const m=Math.floor(sec/60), s2=Math.round(sec-m*60);
  return m+'m '+String(s2).padStart(2,'0')+'s';
}
function fmtClockSec(sec){ return formatClock(sec/3600); }
