# Equipment data used for suggestions

The tool suggests these values only when a field is empty. Your own
value (from the gate maker or the lift consultant) always replaces it.
All values are in `js/codes.js`.

## Turnstiles and speed gates — flow per lane, one direction

| Gate type | Makers state (people/min) | Tool suggests | Sources |
|---|---|---|---|
| Optical / barrier-free speed gate | 25–30 | **22** | Boon Edam Lifeline Speedlane Open — NBS Source: <https://source.thenbs.com/en/gb/product/boon-edam-lifeline-speedlane-open-optical-turnstile/tLjpeHVfSdko8QjteaAw7T/9c2NRgWcpStdVkw7afLVbu> |
| Speed gate with glass wings (swing / sliding) | 20–30 | **20** | Boon Edam Speedlane Compact and Signature Speedlane brochures (20–30 users/min); NBS Source, Signature Speedlane Edge (25–30) |
| Waist-high tripod turnstile | ≈ 20 (FAAC); 20–40 (Dahua) | **15** | FAAC mTripod — NBS Source; Dahua ASGG5XXT product page |
| Full-height turnstile | 15–20; 12 / 15 / 17 for insertion / swipe / proximity readers | **12** | Automatic Systems TRS 372 (bimobject); Gunnebo full-height turnstile (ArchiExpo) |

Why the tool suggests less than the makers' figures:

- Boon Edam: a trained user needs **2–3 s** to present a badge, so a
  claim above 35 people/min needs checking
  (<https://blog.boonedam.com/en-us/do-the-math-why-calculating-throughput-is-essential-to-entrance-roi>).
- Makers' figures assume an instant access-control response and one
  direction only (Gunnebo SlimStile data sheet).
- Two-way traffic at the same time cuts the flow per direction to about
  half (Security Magazine: waist-high 30 → 12–15; full-height 18 → 7–9).
- In factories, practice is about **10 people/min** per turnstile
  (Turnstar).

## Lift speed

NBCS 2026 Part D, 5A (BIS draft CED 46(26651), March 2025) has **no
table of speed against floors**. It grades the nominal **travel time**
for offices (Table 6): excellent 15–25 s, good > 25–35 s, satisfactory
> 35–45 s.

The tool suggests the **smallest standard speed** that keeps the travel
time to the top floor at or below **30 s** (the middle of "good"):

travel time ≈ (floors × floor height) ÷ speed + speed ÷ 1.0 m/s² + 1 s

| Floors served (3.6 m) | Suggested speed |
|---|---|
| 6 | 1.0 m/s |
| 12 | 1.75 m/s |
| 20 | 3.0 m/s |
| 30 | 5.0 m/s |

The results show the travel time and its Table 6 grade for each bank.

## Lift timing values that are not in the code

| Value | Tool value | Source |
|---|---|---|
| Passenger transfer time | 1.2 s per passenger | CIBSE Guide D practice (5A defines it but gives no number) |
| Door time + one-floor flight per stop | 8 s suggested | Typical practice; enter the lift maker's value |
| Floor height | 3.6 m suggested | Typical office floor |
