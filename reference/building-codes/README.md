# Building codes — upload here

Put the code documents that the tool must follow in this folder.
The tool does not read PDFs at run time. We copy the needed values
from these documents into `js/presets.js` and note the clause next
to each value.

## What to upload

| Document | Why the tool needs it |
|---|---|
| National Building Code of India (NBC 2016, or the 2026 edition when issued) — Part 4 *Fire and Life Safety* | Occupant load factor (m² per person) for each occupancy; egress width per person; travel distance |
| NBC Part 8, Section 5 *Lifts, escalators and moving walks* | Handling capacity, waiting-time targets, number of lifts |
| Any state or city amendment that applies to the project | Local changes to the values above |
| Client or landlord brief (optional) | Own targets: wait time, queue LOS, attendance |

PDF, Word or a scanned copy are all fine. Name files clearly, for
example `NBC-2016-Part4.pdf`.

## Values the tool uses now

Until the documents are here, the tool uses these built-in values.
They are marked **guide values** in the app.

| Value | Where it is in the code | Current value |
|---|---|---|
| Occupant load factor (office) | `js/presets.js` → `codeOLF` | 5–7 m² per person, by industry |
| Egress width per person | `js/app.js` → metric egress check | user input |
| Queue space per person | `js/answers.js` → `QUEUE_M2_PER_PERSON` | 1.25 m² (Fruin LOS C/D + 25% circulation) |
| Lift handling-capacity target | `js/presets.js` → `targetHC5` | 12–15 % in 5 min |

When a code document is uploaded, each value above is checked and
the clause reference is added in the code and in the Guide.
