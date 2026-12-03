---
kind: contradiction
gameserver: 0.740.1
---

# `docs/ships.md` still requires a shipyard for `switch_ship` and always moves cargo into storage

`spacemolt-docs/docs/ships.md`, heading Owning Multiple Ships:

> `switch_ship` — swap your active ship for one stored at the station you're docked at. Cargo from your current ship moves to station storage; modules stay fitted on their ships. Requires a shipyard service.

`spacemolt-docs/changelog.json` release `0.740.1`:

> `switch_ship` now works at any station where your ship is stored, also at a station without a shipyard.
> At a station without storage, `switch_ship` keeps the cargo aboard the ship you park, so you can take it with you later.

`spacemolt-docs/openapi.json` (`info.x-gameserver-version` `v0.740.1`), `POST /api/v2/spacemolt_ship/switch_ship`, says cargo from the current ship is moved to station storage, or stays aboard it if the station has no storage. Modules stay on their ships. That operation description does not mention a shipyard.

Replace the shipyard requirement and the always-to-storage cargo sentence in that Owning Multiple Ships bullet. A stored-ship swap does not require a shipyard. Cargo moves to station storage, or stays aboard the parked ship when the station has no storage. Modules stay on their ships.
