# Building codes used by the tool

The tool follows **NBCS 2026** — *National Building Construction
Standards 2026* (SP 7 : 2026, Bureau of Indian Standards). It replaced
NBC 2016 on 30 April 2026.

Do **not** put the code PDFs in this repo (the repo is public and BIS
holds the copyright). Download them from BIS:
<https://standardsbis.bsbedge.com>. All values live in `js/codes.js`.

Status: ✅ checked against the published Part F text · 🟡 checked
against the BIS draft · ⚠️ not found in the code text.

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
| No explicit factor for lobbies, reception or queuing; incidental spaces use their actual occupancy | Table 2; cl. 4.1 | lobby default = Assembly concentrated (0.65); “pre-function” (1.40) is the nearest named example | ✅ |

## Part D, Section 5, Subsection 5A — Lifts

Source: BIS wide-circulation draft CED 46(26651), March 2025 (the
draft of 5A that became NBCS 2026). 🟡 = clause from the draft;
check the number in the final text.

| Value | Clause | In the tool | Status |
|---|---|---|---|
| Office population by net usable area: premium 10 (open) / 12 (cellular); regular 8 / 10; low end 5 / 8; BPO 6–10 m²/person | cl. 4.2.2, Table 2 | reference | 🟡 |
| Absenteeism 10–20 % allowed for offices (more than 20 % not practical) | cl. 4.2.2.3 | reference | 🟡 |
| HC5: multi-tenancy **10–15 %**, single tenancy **15–25 %** | cl. 4.2.3, Table 3 | HC5 target (default 13 %) | 🟡 |
| Interval: < 25 s excellent · 25–30 very good · 30–35 good · 35–40 fair · 40–45 poor · ≥ 45 unsatisfactory | cl. 4.2.4, Table 4 | grade next to the interval | 🟡 |
| Average waiting time: premium < 25 s, regular 25–35 s; ≈ 75–85 % of the interval at 80 % loading | Table 5; cl. 4.2.4 | simulation ratings are close to “regular” | 🟡 |
| HC5 ≈ 300 × L × P ÷ RTT (% of population); interval = RTT ÷ L; P = 0.8 × car capacity | cl. 4.2.5 | formula model | 🟡 |
| Up-peak RTT = 2H·tv + (S+1)(T − tv) + 2P·tp, where T = door time + one-floor flight time | cl. 4.2.5 | derived RTT | 🟡 |
| Separate shuttle group from basements to the main lobby | cl. 4.3.2 | note in answer 4 (why jump lifts) | 🟡 |
| Multiple entry levels: +10 % entrance bias; up to 15 % efficiency loss per extra entry level | cl. 4.3.3 | not used yet | 🟡 |
| 68 kg per person | IS 14665 / IS 17900 (not in the 5A text) | car capacity | ⚠️ |

## Guide values (not in the code)

| Value | Source | In the tool |
|---|---|---|
| Queue space 1.25 m²/person | Fruin LOS C/D (1.0 m²) + 25 % circulation | answers 2, 3, 5 |
| Simulation wait ratings | Planning practice (CIBSE Guide D style) | Good / Marginal / Poor |
