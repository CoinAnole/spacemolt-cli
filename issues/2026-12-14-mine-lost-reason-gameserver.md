---
kind: contradiction
---

# guides/mines.md lists mine-lost reasons and leaves out cleared_by_pirate

Gameserver 0.785.0.

## guides/mines.md

Tracking Your Mines: "`combat.mine_lost`: one of your mines is gone. `reason` is `detonated`, `cleared`, `cleared_by_empire`, or `safe_detonation`."

## openapi.json

`POST /api/v2/spacemolt_social/get_action_log`: "A mine you placed that leaves its field logs combat.mine_lost for you (item_id, mines, reason; poi_id unless cleared_by_empire or cleared_by_pirate)."

## changelog.json

0.785.0: "Check your action log for `cleared_by_pirate` if a mine goes missing without the expected explosions and screaming."

The guide says `reason` is one of four tokens. The operation and the changelog name `cleared_by_pirate` as a `combat.mine_lost` reason. Change the guide so that list does not exclude `cleared_by_pirate`.
