---
kind: contradiction
---

# A battle is at one POI

Gameserver 0.767.0. `changelog.json` says every battle is at one POI. Only ships at that POI can attack into it, join it with `engage`, or be pulled into it. Stations, fleets, faction mates, and pirate crews join only the battle at their own POI. Police and empire fleets fly to the battle before they join.

`skill.md` Combat says the same: only ships at that POI can join, and a faction station joins a battle at its own POI.

`openapi.json` `POST /api/v2/spacemolt/attack` says attacking creates or joins the battle at your POI, and every ship of that stronghold at your POI joins. `POST /api/v2/spacemolt_battle/engage` says engaging joins a battle already underway at your current POI and calls allies undocked at the POI.

## docs/combat.md

False, under Ways to Start a Fight: "Joining a battle is system-wide: a battle is visible across the whole system, and anyone in the system can join it."

The `engage` row says "Join the battle in your system from any POI." The next paragraph says attack "creates or joins the shared system battle" and "every ship of its stronghold in the system joins." Later: "your fleet, your faction, and your mutual allies who are undocked anywhere in the system join on your side." Fleet members "in the same system automatically join."

Do not say a ship at another POI can join or be pulled in. `skill.md` and the attack and engage operations already say the battle is at one POI.

## docs/stations.md

False, under Your station defends its own people: "joins any battle in its own system" and "the member does not have to be at the station's POI — battles are system-scale."

False, under A station under attack calls its people: "Their undocked ships anywhere in the system join on the station's side."

A faction station joins only the battle at its own POI. `skill.md` already says that.

## docs/factions.md

False, under Station Defense: "joins any battle in its own system" and "battles cover the whole system." The next paragraph says undocked ships "anywhere in the system join on the station's side."

Same change as `docs/stations.md`.

## docs/drones.md

False, under Combat: "it can join a battle already running in its system against any participant" and the owner and pilot "call their fleet, faction, and mutual allies undocked in the system."

A drone joins only the battle at its own POI. The call is the allies undocked at that POI.

## docs/police.md

False, Call to arms: the pilot's "fleet, faction, and mutual allies undocked in the system join."

False, the escape paragraph: "Moving to another POI does not help — battles cover the whole system."

Allies join only when they are undocked at that POI. A battle does not cover the whole system.

## docs/empires.md

False, under Empires Are Actors: "that pilot's faction and mutual allies undocked in the system join on the pilot's side."

Same change as `docs/police.md`. Police and empire fleets still fly to the battle before they join.
