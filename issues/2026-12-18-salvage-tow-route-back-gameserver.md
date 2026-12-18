---
kind: contradiction
---

# openapi.json says a Salvage Authority tow docks at the nearest fuel station

Gameserver 0.799.1.

## openapi.json

`POST /api/v2/spacemolt/distress_signal` description: "The tug arrives in 5 minutes and docks you at the nearest public station that sells fuel, for the same fee as an idle-ship recovery."

Request `distress_type`: "tow (Salvage Authority tug docks you at the nearest public station that sells fuel after 5 minutes, for a fee)".

`DistressSignalResponse.distress_type`: "\"tow\" (a Salvage Authority tug docks you at the nearest public station that sells fuel)".

## changelog.json

0.799.1: "Fixed: a Salvage Authority tow from the frontier could dock you at a station inside the same pocket when the only gate out was offline, so you paid the Pathfinder fee and stayed stranded. Tows now dock you only at a station with a route back to the lanes."

Those three sentences still describe the old destination. Change them so a tow docks only at a station with a route back to the lanes. A pocket station whose only gate is offline is not a destination.
