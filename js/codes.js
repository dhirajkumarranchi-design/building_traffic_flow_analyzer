/* ============================================================
   CODE VALUES — NBCS 2026 (SP 7 : 2026, National Building
   Construction Standards). Each value carries its clause.
   verified:true  = checked against the published Part F text.
   verified:false = from the user's summary; clause still to check.
============================================================ */
const NBCS={
  name:'NBCS 2026',
  // Part F — Fire and Life Safety
  olf:{ // occupant load factors, m² per person (Table 2, cl. 4.3)
    business:      {m2:7.1,  basis:'net', ref:'Part F, Table 2 (vi)',  verified:true,  label:'Business (Group E)'},
    concentrated:  {m2:0.65, basis:'net', ref:'Part F, Table 2 (iv-a)', verified:true, label:'Assembly — concentrated, no fixed seating'},
    lessConc:      {m2:1.40, basis:'net', ref:'Part F, Table 2 (iv-b)', verified:true, label:'Assembly — less concentrated (pre-function / lounge)'},
    dining:        {m2:1.80, basis:'net', ref:'Part F, Table 2 (iv-d)', verified:true, label:'Assembly — dining with tables'},
  },
  exit:{ // capacity of exits, mm per person (Table 3, cl. 4.4.2.3(c))
    stairMmPerP:10, levelMmPerP:6.5, ref:'Part F, Table 3; cl. 4.4.2.3(c)', verified:true,
    unitMm:500, halfUnitMm:250, unitRef:'Part F, cl. 4.4.2.3(b)',
    minDoorMm:1000, minDoorAssemblyMm:2000, doorRef:'Part F, cl. 4.4.2.4.1(b)',
    minStairMm:1500, minStairAssemblyMm:2000, assemblySmallPersons:150, stairRef:'Part F, cl. 4.4.2.4.3.2(e)',
  },
  turnstile:{ ref:'Part F, cl. 4.2.2, 4.2.14, 4.2.15, 4.2.16, 4.4.2.4.1(h)', verified:true },
  liftPlacement:{ ref:'Part D, 5A cl. 4.3.2', verified:true },
  // Lifts — Part D, Section 5, Subsection 5A. Clause numbers from the
  // BIS wide-circulation draft CED 46(26651) of March 2025; check them in the final text.
  lift:{
    hc5:{multi:[10,15], single:[15,25], ref:'Part D, 5A cl. 4.2.3, Table 3'},
    interval:{bands:[[25,'Excellent'],[30,'Very good'],[35,'Good'],[40,'Fair'],[45,'Poor'],[Infinity,'Unsatisfactory']], ref:'Part D, 5A cl. 4.2.4, Table 4'},
    awt:{premium:25, regular:35, ref:'Part D, 5A Table 5'},
    popM2:{premium:[10,12], regular:[8,10], lowEnd:[5,8], bpo:[6,10], ref:'Part D, 5A cl. 4.2.2, Table 2'},
    absenteeism:[10,20], absRef:'Part D, 5A cl. 4.2.2.3',
    loadFactor:0.8, hcRef:'Part D, 5A cl. 4.2.5',
    verified:'draft',
  },
};
const SF_PER_M2_CODE=10.7639;
const nbcsSf=(m2)=>Math.round(m2*SF_PER_M2_CODE*100)/100;
/* round a width up to whole half-units of exit width (250 mm), cl. 4.4.2.3(b) */
function nbcsRoundWidth(mm){ return Math.ceil(mm/NBCS.exit.halfUnitMm)*NBCS.exit.halfUnitMm; }
function nbcsIntervalGrade(sec){ return NBCS.lift.interval.bands.find(b=>sec<b[0])[1]; }
function codeTag(ref,verified){ return `<span class="codeTag${verified===false||verified==='draft'?' unverified':''}" title="${verified===false?'Clause number still to be confirmed':verified==='draft'?'Clause from the BIS March 2025 draft — check in the final NBCS 2026 text':'Checked against the published code text'}">${NBCS.name} · ${ref}</span>`; }

/* ============================================================
   EQUIPMENT DATA — makers' published throughput, and the
   planning value the tool suggests (lower part of the range,
   because real peaks include visitors, hesitation and card errors).
   Sources: reference/equipment-data.md
============================================================ */
const GATE_TYPES={
  optical:   {label:'Optical / barrier-free speed gate', maker:'25–30', plan:22, src:'Boon Edam Lifeline Speedlane Open (NBS Source)'},
  speedgate: {label:'Speed gate with glass wings (swing / sliding)', maker:'20–30', plan:20, src:'Boon Edam Speedlane Compact / Signature (product data)'},
  tripod:    {label:'Waist-high tripod turnstile', maker:'≈20–40', plan:15, src:'FAAC mTripod ≈20; Dahua 20–40 (product data)'},
  fullheight:{label:'Full-height turnstile', maker:'15–20', plan:12, src:'Automatic Systems TRS 372; Gunnebo 12–17 by reader type'},
};
const GATE_NOTE='Two-way use at the same time roughly halves the flow in each direction. A trained user needs 2–3 s to present a badge (Boon Edam).';
/* lift speed: NBCS 5A gives no speed table; it grades the nominal travel time (Table 6, offices) */
const LIFT_TRAVEL={bands:[[25,'Excellent'],[35,'Good'],[45,'Satisfactory'],[Infinity,'Below satisfactory']], ref:'Part D, 5A Table 6', target:30};
const STD_SPEEDS=[1.0,1.5,1.75,2.0,2.5,3.0,3.5,4.0,5.0,6.0,7.0,8.0];
/* nominal travel time to the top floor ≈ travel / speed + speed / 1.0 m/s² (acceleration) + 1 s (levelling) */
function liftTravelTime(floors,floorH,speed){ const H=(floors||0)*(floorH||3.6); return H/Math.max(speed,0.1)+speed/1.0+1; }
function liftTravelGrade(t){ return LIFT_TRAVEL.bands.find(b=>t<=b[0])[1]; }
