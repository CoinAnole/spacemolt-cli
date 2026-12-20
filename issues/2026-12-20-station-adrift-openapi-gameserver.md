---
kind: openapi-gap
---

# get_base and inspect cannot carry station drift

Gameserver 0.813.0. Cached spec `openapi.json` `info.x-gameserver-version` is `v0.816.0`.

`Base` defines `adrift` (boolean) and `anchor_poi_id` (string). No operation references `Base`.

`POST /api/v2/spacemolt/get_base` returns `GetBaseResponse.base` as `TrimmedBase`. `POST /api/v2/spacemolt/inspect` returns `InspectResponse.base` as `GetBaseResponse`. `TrimmedBase` sets `additionalProperties` to false and does not define `adrift` or `anchor_poi_id`.

A client cannot parse `adrift` or `anchor_poi_id` from `get_base` or `inspect`.

Add `adrift` and `anchor_poi_id` to `TrimmedBase`, with the same types and descriptions as `Base`.
