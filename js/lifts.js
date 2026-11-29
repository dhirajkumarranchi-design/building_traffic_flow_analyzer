/* ============================================================
   LIFT ROUND TRIP TIME — one method for the formula model and
   the simulation.

   Up-peak RTT (NBCS 2026 Part D 5A cl. 4.2.5, CIBSE Guide D):
     RTT = 2·H·tv + (S+1)·(T − tv) + 2·P·tp
     H  highest reversal floor     S  probable stops
     tv time per floor at rated speed
     T  door open + door close + one-floor flight + start delay
     tp passenger transfer time (1.2 s)

   Lift type  → speed range, acceleration, jerk, start delay
   Door       → open / close times (Elevate defaults, CIBSE-based)
   Control    → destination control: each trip serves one sector
                of the floors (approximate)
   Double-deck→ two decks stop at a floor pair; the upper deck
                loads at a mezzanine reached by escalator (approximate)
============================================================ */
const LIFT_TYPES={
  hydraulic:{label:'Hydraulic',                     vmin:0.4, vmax:1.0,  a:0.5, j:0.8, start:1.0, note:'Low-rise, about 2–6 floors'},
  mrl:      {label:'MRL traction (no machine room)', vmin:1.0, vmax:3.0,  a:0.8, j:1.0, start:0.5, note:'Low to mid-rise, up to about 100 m travel'},
  traction: {label:'Traction with machine room',     vmin:1.0, vmax:4.0,  a:1.0, j:1.2, start:0.5, note:'Mid- to high-rise'},
  gearless: {label:'High-speed gearless traction',   vmin:4.0, vmax:10.0, a:1.2, j:1.5, start:0.5, note:'High-rise and super-tall'},
};
const LIFT_TYPE_DEFAULT='traction';
const DOOR_WIDTHS=[800,900,1000,1100,1200];
const DOOR_SIDE_FACTOR=1.3; // side-opening doors: about 30% slower (planning assumption — confirm with maker)
const LIFT_TP=1.2;
const DD_EFFICIENCY=0.85; // double-deck: unequal deck loads and extra dwell (planning allowance)
const ESC_RATE_DEFAULT=75;        // people/min: 75% of 6,000 p/h (1,000 mm step, 0.5 m/s)
const ESC_SPEED=0.5;

function liftType(b){ return LIFT_TYPES[b.liftType]||LIFT_TYPES[LIFT_TYPE_DEFAULT]; }
function liftDoorTimes(b){
  const w=b.doorWidth||1100;
  // centre-opening: 800 mm 1.5 / 2.0 s, 1,100 mm 1.8 / 2.9 s (Elevate automatic door selection); linear between
  let to=1.5+(w-800)*0.001, tc=2.0+(w-800)*0.003;
  if(b.doorType==='side'){ to*=DOOR_SIDE_FACTOR; tc*=DOOR_SIDE_FACTOR; }
  return {to,tc};
}
/* flight time over distance d with rated speed v, acceleration a and jerk j (Peters, "Lift Performance Time") */
function liftFlight(d,v,a,j){
  if(d<=0) return 0;
  if(d>=v*v/a+v*a/j) return d/v+v/a+a/j;          // reaches rated speed
  if(d>=2*a*a*a/(j*j)) return a/j+Math.sqrt((a/j)*(a/j)+4*d/a); // reaches full acceleration only
  return Math.cbrt(32*d/j);                         // jerk-limited all the way
}
function liftUnits(b){ const N=Math.max(b.floors??12,2); return b.doubleDeck?{n:Math.ceil(N/2),h:2*(b.floorHeight??3.6)}:{n:N,h:b.floorHeight??3.6}; }
/* time per stop T = doors + one-step flight + start delay. A typed "time per stop" overrides it. */
function liftStopTime(b){
  if(b.doorTime!=null) return b.doorTime;
  const t=liftType(b), d=liftDoorTimes(b), u=liftUnits(b), v=b.carSpeed??liftSpeedFor(b.floors,b.floorHeight,b.liftType);
  return d.to+d.tc+liftFlight(u.h,v,t.a,t.j)+t.start;
}
function liftHn(n,P){ let H=n; for(let i=1;i<n;i++) H-=Math.pow(i/n,P); return H; }
function liftSn(n,P){ return n*(1-Math.pow(1-1/n,P)); }
function liftCarCap(b){ return (b.carCapacity??13)*(b.doubleDeck?2:1); }
function liftSectors(b,n){ if(b.control!=='dcs') return 1; const L=(b.passengerLifts??8)+(b.fireLifts??0); return clamp(Math.round(L/3),1,Math.max(1,Math.floor(n/2))); /* one sector per ~3 cars (conservative) */ }
/* RTT for a car carrying P passengers (both decks together for a double-deck car) */
function liftRtt(b,P){
  const u=liftUnits(b), v=Math.max(b.carSpeed??liftSpeedFor(b.floors,b.floorHeight,b.liftType),0.1);
  const tv=u.h/v, T=liftStopTime(b);
  const transfer=b.doubleDeck?2*(P/2)*LIFT_TP:2*P*LIFT_TP;
  const k=liftSectors(b,u.n), base=Math.floor(u.n/k);
  let rtt=0, a=0;
  for(let i=0;i<k;i++){
    const m=base+(i<u.n%k?1:0);
    const H=a+liftHn(m,P), S=liftSn(m,P);
    rtt+=(m/u.n)*(2*H*tv+(S+1)*Math.max(T-tv,0)+transfer);
    a+=m;
  }
  return b.doubleDeck?rtt/DD_EFFICIENCY:rtt;
}
function liftSpeedWarning(b){
  if(b.carSpeed==null||!b.liftType) return '';
  const t=LIFT_TYPES[b.liftType]; if(!t) return '';
  if(b.carSpeed<t.vmin||b.carSpeed>t.vmax) return `${t.label} lifts usually run at ${t.vmin}–${t.vmax} m/s.`;
  return '';
}
function liftSummary(b){
  const parts=[liftType(b).label];
  parts.push(`${b.doorType==='side'?'side':'centre'}-opening ${b.doorWidth||1100} mm doors`);
  if(b.control==='dcs') parts.push('destination control (approx.)');
  if(b.doubleDeck) parts.push('double-deck (approx.)');
  return parts.join(' · ');
}
