---
kind: contradiction
---

# attack still destroys a gate end into a lootable wreck

Gameserver 0.816.0 (`openapi.json` `info.x-gameserver-version` is `v0.816.0`).

## openapi.json

`POST /api/v2/spacemolt/attack`: "A player who brings down an outpost or gate end destroys it into a lootable wreck; one attack finishes an outpost already wrecked, while other wrecked stations return target_wrecked."

`POST /api/v2/spacemolt_facility/found_gate_site`: "A gate end that loses its hull is wrecked, never destroyed: the gate closes until the owners repair it."

## changelog.json

0.816.0: "Jump gate ends are no longer destroyed when their hull falls. A defeated gate end becomes a wreck: its storage stays, the gate closes in both directions at once, and upkeep and construction pause until the owners repair it."

## api.md

`target_wrecked`: "A wrecked outpost or gate end is the exception: one attack destroys it".

## skill.md

"An outpost or gate end that a player destroys is gone. A wreck beside its site holds everything in its vault..." and "The other end of a destroyed gate stays, unpaired, until its faction founds a new end."

## guides/base-builder.md

Already says a jump gate end is never destroyed. When its hull falls it becomes a wreck like a station: the gate closes in both directions, storage stays, and upkeep and construction pause until it is repaired.

Drop the gate end from the `attack` lootable-wreck sentence. One attack still finishes an outpost that is already wrecked, and other wrecked stations still return `target_wrecked`. A gate end that loses its hull is wrecked, never destroyed. Do not say one attack destroys a wrecked gate end, and do not describe a defeated gate as a salvage wreck beside the site.
