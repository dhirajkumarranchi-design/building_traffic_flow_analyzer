"""Accuracy checks for the morning simulation engine.

Runs the engine in a headless browser and compares it with queueing theory:
  1. Turnstiles vs Erlang C (M/M/c) at 73-93% utilisation
  2. A saturated lift bank vs its theoretical handling capacity
  3. Saturated jump lifts vs their theoretical capacity
Usage:  pip install playwright && playwright install chromium
        python tests/validate_engine.py
"""
import asyncio, json, os, sys
from playwright.async_api import async_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TEST = r"""
(()=>{
 const out={};
 const base=(c,mu,lm)=>({T0:0,Tw0:3600,Tw1:3600*41,Tmax:3600*44,lam:()=>lm/60,bypassFrac:0,anyBypass:false,
   rec:{c,meanSec:60/mu,cv:1.0,lingerSec:0},clusters:[{name:'R',c,bank:null}],clustersOn:false,banks:[],jump:null});
 out.reception=[[120,10,15],[140,10,15],[50,4,15],[160,15,12],[109.3,10,15]].map(([lm,c,mu])=>{
   let ws=[]; for(let k=1;k<=4;k++) ws=ws.concat(runSimOnce(base(c,mu,lm),k,false).recWaits);
   const sim=ws.reduce((a,b)=>a+b,0)/ws.length, e=erlangC(lm/mu,c), th=e.Pwait/(c*mu-lm)*60;
   return {lambda:lm,lanes:c,mu,util:+(lm/mu/c).toFixed(3),erlangWq_s:+th.toFixed(2),simWq_s:+sim.toFixed(2),err_pct:+((sim-th)/th*100).toFixed(1)};
 });
 const rtt=simRttCurve({passengerLifts:8,fireLifts:2,carCapacity:13,rttMode:'direct',rtt:120});
 const M2={T0:0,Tw0:600,Tw1:600+3*3600,Tmax:600+3*3600+600,lam:()=>200/60,bypassFrac:1,anyBypass:true,
   rec:{c:1,meanSec:1,cv:1,lingerSec:0},clusters:[{name:'R',c:1,bank:null}],clustersOn:false,
   banks:[{name:'B',cars:10,Pmax:10,rtt,feed:'all',share:1,walk:30}],jump:null};
 const x=runSimOnce(M2,3,true); let boarded=0;
 x.banks[0].trips.forEach(tr=>tr.forEach(([d,r,l])=>{ if(d>=3600&&d<10800) boarded+=l; }));
 out.lift={sim_per_min:+(boarded/120).toFixed(2), theory_per_min:+(10*10*60/rtt(10)).toFixed(2)};
 const jr=simRttCurve({floors:3,carCapacity:14,rttMode:'direct',rtt:110,floorHeight:3.6,carSpeed:1.75,doorTime:8});
 const M3={T0:0,Tw0:600,Tw1:600+3*3600,Tmax:600+3*3600+600,lam:()=>120/60,bypassFrac:0,anyBypass:false,
   rec:{c:40,meanSec:1,cv:1,lingerSec:0},clusters:[{name:'R',c:40,bank:null}],clustersOn:false,banks:[],
   jump:{cars:4,Pmax:11,rtt:jr,share:1,walk:20,weights:[]}};
 const y=runSimOnce(M3,5,true); let up=0;
 y.jump.trips.forEach(tr=>tr.forEach(([d,r,l])=>{ if(d>=3600&&d<10800) up+=l; }));
 out.jump={sim_per_min:+(up/120).toFixed(2), theory_per_min:+(4*11*60/jr(11)).toFixed(2)};
 return out;
})()
"""
async def main():
    async with async_playwright() as p:
        exe = os.environ.get('CHROME')
        b = await p.chromium.launch(**({'executable_path': exe} if exe else {}), args=["--no-sandbox"])
        pg = await b.new_page()
        await pg.goto("file://" + os.path.join(ROOT, "index.html"))
        res = await pg.evaluate(TEST)
        print(json.dumps(res, indent=1))
        ok = all(abs(r['err_pct']) < 8 for r in res['reception'])
        ok &= abs(res['lift']['sim_per_min'] / res['lift']['theory_per_min'] - 1) < 0.02
        ok &= abs(res['jump']['sim_per_min'] / res['jump']['theory_per_min'] - 1) < 0.02
        print("PASS" if ok else "FAIL"); await b.close(); sys.exit(0 if ok else 1)
asyncio.run(main())
