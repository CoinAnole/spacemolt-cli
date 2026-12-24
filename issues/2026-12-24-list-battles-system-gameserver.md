---
kind: openapi-gap
---

# GET /api/battles does not define system

Gameserver 0.825.0. Cached spec `openapi.json` `info.x-gameserver-version` is `v0.830.0`.

## changelog.json

0.825.0: The public battle list at `/api/battles` accepts a `system` parameter. Give a system id or a system name in any letter case, and the list shows only battles fought in that system. It combines with the status, category, participant search, station and captured filters. An unknown system returns the error "invalid system".

## openapi.json

No path is `/api/battles`. Battle paths are under `/api/v2/spacemolt_battle/`. None of them is this public list.

A client must send the `system` query parameter on that list. The spec does not define the operation or that parameter, so a client cannot send `system` from the spec.

Name `GET /api/battles` and its `system` query parameter.
