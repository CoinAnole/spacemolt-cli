---
kind: contradiction
---

# distress_signal still docks a tow at the nearest fuel station

Gameserver 0.787.1.

## changelog.json

0.787.1: "The Galactic Salvage Authority no longer tows your ship into a station that bans you or whose faction embargoes yours. It tows you to the next station that sells fuel."

## openapi.json

`POST /api/v2/spacemolt/distress_signal`: "The tug arrives in 5 minutes and docks you at the nearest public station that sells fuel, for the same fee as an idle-ship recovery."

Request `distress_type`: "tow (Salvage Authority tug docks you at the nearest public station that sells fuel after 5 minutes, for a fee)"

`DistressSignalResponse.distress_type`: "\"tow\" (a Salvage Authority tug docks you at the nearest public station that sells fuel)."

Those sentences say the nearest public station that sells fuel and do not mention a ban or an embargo. The changelog skips a station that bans you or whose faction embargoes yours and tows you to the next station that sells fuel. The operation names an idle-ship recovery in that same sentence and does not give it another station. Change the nearest-station sentences so they state that exception for the tug and for the idle-ship recovery, not a different destination for the recovery. Do not name which station is next, a distance, or an error code.
