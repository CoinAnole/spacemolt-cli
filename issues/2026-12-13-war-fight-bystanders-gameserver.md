---
kind: contradiction
---

# A war fight does not pull in bystanders

Gameserver 0.772.2. `changelog.json` says your fleet, faction and allies are no longer pulled automatically into a war fight they are not part of. Gameserver 0.775.0 says a defense pact calls only ships whose default stance is not flee.

`docs/police.md`, under Declared War: Legal Violence, already says fleet, faction and allies are never pulled automatically into a war fight they are not part of.

## docs/combat.md

False, under Ways to Start a Fight: "Every battle calls in each side's faction and defense-pact partners." The next sentences say that when you enter a battle, your fleet, your faction, and your defense-pact defenders undocked at the battle's POI join on your side, and "This applies to every kind of battle," including "You attack a pilot" and "You join with `battle(action="engage")`."

A war fight does not automatically pull fleet, faction, or allies who are not part of that war. Keep the rule that defense-pact defenders whose default stance is flee are not called. `docs/police.md` already states the war-fight exception.

## openapi.json

False, `POST /api/v2/spacemolt_battle/engage`: "Engaging calls your fleet, your faction, and factions your faction grants a defense pact (ships whose default stance is not flee) undocked at the POI to your side."

Same change. Keep the defense-pact stance rule. Do not say engaging makes that call for fleet, faction, or allies who are not part of that war.
