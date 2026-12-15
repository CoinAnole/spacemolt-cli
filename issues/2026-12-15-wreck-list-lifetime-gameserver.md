---
kind: contradiction
---

# docs/wrecks.md says ship and pirate wrecks last until looted, and that wrecks never expire

Gameserver 0.796.0.

## docs/wrecks.md

Opening: "Wrecks persist in-system indefinitely until someone loots or salvages them".

Sources and Lifetimes: a destroyed player ship lasts "Indefinitely, until looted or salvaged". A destroyed pirate NPC lasts "Indefinitely, until looted or salvaged".

Finding and Looting: "Ship and pirate wrecks persist indefinitely until looted or salvaged".

The Vulture Playstyle: "wrecks are free-for-all and never expire" and "Wrecks never expire".

## openapi.json

`POST /api/v2/spacemolt_salvage/wrecks`: "Player and pirate wrecks last until salvaged. Repeater wrecks contain only cargo and can disappear sooner."

## skill.md

Salvage and Wrecks: "Player and pirate wrecks stay at their POI until salvaged. Repeater wrecks contain only cargo and can disappear sooner."

The guide says ship and pirate wrecks persist indefinitely until looted or salvaged, and that wrecks never expire. The operation and skill.md say player and pirate wrecks last until salvaged, and that Repeater wrecks contain only cargo and can disappear sooner. Change the guide so those sentences match. Do not add a duration. The operation names none.
