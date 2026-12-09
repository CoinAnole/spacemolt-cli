---
kind: contradiction
---

# Docked jettison destroys the cargo

Gameserver 0.752.0. `changelog.json` says you can `jettison` cargo while docked, the items are destroyed, nothing is recovered, and you stay docked. Before that, a docked jettison undocked the ship and dropped a container. Undock first to drop a container.

`openapi.json` `POST /api/v2/spacemolt/jettison` and `POST /api/v2/spacemolt_storage/jettison` say: "Docked, jettison destroys the cargo outright: no container, no conversion, nothing to recover, and you stay docked."

## docs/storage.md

False, under Ship Cargo: "You must be undocked." The commands table says "Dump cargo into a lootable container in space (undocked)."

That requirement is not true. A docked jettison destroys the cargo, makes no container and no conversion, and leaves you docked. Do not say the pilot must be undocked.

## guides/packages.md

False, Common Mistakes: "Only a **mid-flight** jettison (in transit, no POI) destroys it. Jettison at a POI and it drops into a junk container anyone there can loot — you've given it away, not deleted it."

The summary repeats that a mid-flight jettison destroys a package while a jettison at a POI leaves it lootable.

Docked, including at a station POI, jettison destroys the cargo. There is no container and no conversion. Do not say only a mid-flight jettison destroys it.
