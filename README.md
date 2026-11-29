# Building Traffic Flow Analyser

A browser tool for the morning peak in an office building: turnstiles,
lift lobbies, jump lifts and queue space. Live site:
<https://dhirajkumarranchi-design.github.io/building_traffic_flow_analyzer/>

> **Planning-level tool.** It gives a fair, early-stage idea. It is not
> as precise as professional software (Elevate, MassMotion, Pathfinder,
> Legion) and does not replace a certified traffic study.

## The five questions it answers

1. Are the turnstiles / speed gates enough for this crowd?
2. How much space is needed to hold the queue at peak?
3. Is the current area enough?
4. Where is the bottleneck? Are the jump lifts enough?
5. Up to where should the queue area go on the plan?

## How it works

The app starts empty. A 6-step setup asks for the project, the method
(Quick check or Detailed), the plan, the people and the building.
No result shows until the required data is in; every other empty field
shows a suggested value that is used only when you accept it.

## Folders

```
index.html              the app shell (open it in a browser — no build step)
css/app.css             all styles
js/                     classic scripts, loaded in this order:
  util.js               formatting, maths helpers
  lifts.js              lift round trip time: types, doors, destination control, double-deck
  codes.js              NBCS 2026 values with clause numbers
  presets.js            industries, shifts, default inputs
  model.js              formula model (Tab 01)
  report.js             PDF / Word reports
  session.js            save / load .json sessions
  insights.js           plain-language insights
  sim-engine.js         Monte Carlo discrete-event engine (30 mornings)
  sim-ui.js             simulation card, what-if tests
  answers.js            the five design answers + queue sizing
  plan.js               DXF / PDF / image plan: detect, mark, measure
  plan-sim.js           animated simulation on the plan
  demo.js               demo project + guided tour
  wizard.js             start screen, 6-step setup, readiness rules
  guide.js              diagrams for the Guide tab
  tab1.js, tab2.js      Parametric model and Thumb rule tabs
  app.js                inputs panel, tab wiring
assets/sample-plans/    test plans (DXF, PDF, PNG)
reference/building-codes/  NBCS 2026 values used, with clauses
reference/equipment-data.md  gate throughput and lift speed sources
tests/                  engine validation (Erlang C, lift throughput)
```

## Run the tests

```
CHROME=/path/to/chrome python3 tests/validate_engine.py
```
