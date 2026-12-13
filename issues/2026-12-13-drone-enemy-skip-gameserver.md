---
kind: contradiction
---

# Drone scripts skip defense-pact partners and fleet mates

Gameserver 0.776.1. `changelog.json` says combat drones no longer treat defense-pact partners or fleet mates as enemies. `enemy_nearby()` and `ATTACK "nearest"` both skip them.

`guides/drones.md`, under Combat-Relevant Functions, says that with no faction and no fleet, every undocked player is non-allied. Under Combat Drones, a drone with no faction and no fleet has no allies.

## docs/drones.md

False, under Conditions: "if you have no faction, `enemy_nearby()` treats every undocked player as an enemy. An unfactioned pilot's combat drone will pick fights with everyone."

A fleet mate is still skipped by `enemy_nearby()` and `ATTACK "nearest"` when the pilot has no faction. `guides/drones.md` already states the no-faction and no-fleet case. Do not say that no faction alone makes every undocked player an enemy.
