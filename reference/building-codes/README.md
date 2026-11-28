# Building codes used by the tool

The tool follows **NBCS 2026** — *National Building Construction
Standards 2026* (SP 7 : 2026, Bureau of Indian Standards). It replaced
NBC 2016 on 30 April 2026.

Do **not** put the code PDFs in this repo (the repo is public and BIS
holds the copyright). Download them from BIS:
<https://standardsbis.bsbedge.com>. All values live in `js/codes.js`.

Status: ✅ checked against the published Part F text · ⚠️ from a
summary, clause number still to confirm.

## Part F — Fire and Life Safety

| Value | Clause | In the tool | Status |
|---|---|---|---|
| Business (Group E): 7.1 m²/person, net | Table 2 (vi), cl. 4.3 | occupant-load option | ✅ |
| Assembly, concentrated, no fixed seating: 0.65 m²/person, net | Table 2 (iv-a) | **default for the lobby** | ✅ |
| Assembly, less concentrated (pre-function / lounge): 1.40 m²/person, net | Table 2 (iv-b) | occupant-load option | ✅ |
| Assembly, dining with tables: 1.80 m²/person, net | Table 2 (iv-d) | reference only | ✅ |
| Stairways 10 mm/person; doors, corridors, ramps 6.5 mm/person | Table 3, cl. 4.4.2.3(c) | egress check | ✅ |
| Unit exit width 500 mm; half-unit 250 mm; < 250 mm not counted | cl. 4.4.2.3(b) | widths rounded up to 250 mm | ✅ |
| Exit door ≥ 1,000 mm (Assembly ≥ 2,000 mm), height ≥ 2,000 mm | cl. 4.4.2.4.1(b) | minimum corridor/door width | ✅ |
| Stair ≥ 1.50 m (Assembly ≥ 2.00 m; 1.50 m if < 150 persons) | cl. 4.4.2.4.3.2(e) | minimum stair width | ✅ |
| Lifts, escalators, turnstiles, revolving doors are not exits and give no egress width | cl. 4.2.2, 4.2.14 | note in answer 1 | ✅ |
| Turnstiles: a door of the required width within 3 m; release on alarm / power loss / manual | cl. 4.2.15, 4.2.16, 4.4.2.4.1(g)–(h) | note in answer 1 | ✅ |
| Revolving door: hinged door within 3 m; counted as 50 persons | cl. 4.4.2.4.1(e) | not used | ✅ |
| Upper-floor lifts end at exit discharge; basement lifts separate | cl. 2.27 Note 2 | note in answer 4 (why jump lifts) | ⚠️ |

## Subsection 5A — Lifts

| Value | Clause | In the tool | Status |
|---|---|---|---|
| Office HC5 12–15 % (prestige 15–17 %) | 5A — clause? | HC5 target, default 13 % | ⚠️ |
| Interval ≤ 30 s (25–35 s band) | 5A — clause? | interval rating | ⚠️ |
| Design population 8–12 m²/person net (10 typical) | 5A — clause? | not used yet | ⚠️ |
| 68 kg per person; 80 % loading | 5A / IS 14665 | car capacity | ⚠️ |
| Round trip time method, Table 5 | 5A, cl. 4.2.8 | RTT check | ⚠️ |

Note: in HC5 % = 300 × Q × N × 100 ÷ (T × P), **T is the round trip
time**, not the interval.

## Guide values (not in the code)

| Value | Source | In the tool |
|---|---|---|
| Queue space 1.25 m²/person | Fruin LOS C/D (1.0 m²) + 25 % circulation | answers 2, 3, 5 |
| Simulation wait ratings | Planning practice (CIBSE Guide D style) | Good / Marginal / Poor |
