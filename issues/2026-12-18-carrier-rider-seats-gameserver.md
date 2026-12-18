---
kind: contradiction
---

# Deadheading pages still require a passenger berth and refuse a flight-deck landing

Gameserver 0.805.0.

## skill.md

Fleets & deadheading: "puts you in a passenger berth" and "the carrier must have a free berth."

Board in space: "Both are refused in battle, with an aggression timer, in transit, or while towing."

## guides/fuel.md

"the carrier must have a **free passenger berth** (a liner-class hull or a ship fitted with passenger cabins)."

## guides/passenger-lines.md

"For now, load the NPC manifest before boarding player riders: a later NPC load does not yet subtract existing riders and can overbook the intended shared capacity."

The same page repeats that until later loading accounts for riders.

## openapi.json

`POST /api/v2/spacemolt_fleet/board`: the carrier needs a free seat (passenger berths, plus one rider seat per bay slot on a carrier hull). Undocked `board` is refused in battle or with an aggression timer, except: "On a flight deck (Iron Fleet, Iron Tide), a member of the carrier's fleet can also board (land) during a battle or with an aggression timer".

`POST /api/v2/spacemolt_ship/switch_ship`: "A flight deck (Iron Fleet, Iron Tide) launches even during a battle: the fighter joins the carrier's side and stays in its fleet."

## changelog.json

0.805.0: a faction-mate with no ship can `fleet board` a carrier without a passenger cabin module. A pilot with no bay seat takes a berth, and `load_passenger`, passenger transfers, rescue missions, and `berths.free` count it. Iron Fleet and Iron Tide can land during a battle or with an aggression timer. `docs/ships.md` states the same flight-deck landing.

Those three pages still describe the old berth check, the old overbook, and a blanket battle refusal. A carrier seat is a passenger berth or one rider seat per bay slot, and a ship-less faction-mate can board without a passenger cabin. Flight-deck landing is not refused in battle or with an aggression timer. A flight-deck `switch_ship` launches during a battle. NPC loading counts a rider who has no bay seat.
