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
  liftPlacement:{ ref:'Part F, cl. 2.27 Note 2', verified:false },
  // Lifts — Subsection 5A (clause numbers not yet confirmed)
  lift:{ hc5Min:12, hc5Max:15, intervalMax:30, designM2PerP:10, kgPerP:68, ref:'Subsection 5A', verified:false },
};
const SF_PER_M2_CODE=10.7639;
const nbcsSf=(m2)=>Math.round(m2*SF_PER_M2_CODE*100)/100;
/* round a width up to whole half-units of exit width (250 mm), cl. 4.4.2.3(b) */
function nbcsRoundWidth(mm){ return Math.ceil(mm/NBCS.exit.halfUnitMm)*NBCS.exit.halfUnitMm; }
function codeTag(ref,verified){ return `<span class="codeTag${verified===false?' unverified':''}" title="${verified===false?'Clause number still to be confirmed':'Checked against the published code text'}">${NBCS.name} · ${ref}</span>`; }
