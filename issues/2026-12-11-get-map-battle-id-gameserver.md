---
kind: openapi-gap
---

# get_map battle_id list

Gameserver 0.767.0. `changelog.json` says the map `battle_id` is now a list.

`openapi.json` `MapDataSystem.battle_id` is an array of strings: "IDs of every battle running in the system, one per POI, largest first. Omitted when there is none." No operation returns `MapData`.

`POST /api/v2/spacemolt/get_map` returns `GetMapCommandResponse`: `GetMapResponse` or `MapSystemInfo`. `GetMapResponse.systems` items are `MapSystemInfo`. Neither schema names `battle_id`. `MapSystemInfo` sets `additionalProperties` to false.

A client of `get_map` cannot parse the battle id list on a system row or on the single-system view. Name `battle_id` on `MapSystemInfo` as that array of strings, omitted when there is none.
