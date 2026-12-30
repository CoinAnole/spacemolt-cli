---
kind: openapi-gap
---

# commission_ship does not name commission_failed or missing_faction_materials

Gameserver 0.843.1. Cached spec `openapi.json` `info.x-gameserver-version` is `v0.850.0`.

## changelog.json

0.843.1: Fixed: when several faction members ordered ships at the same moment and faction storage or the treasury could not cover them all, the refused orders returned `persist_failed`. They now return the real reason: `missing_faction_materials` with the list of missing items, or `commission_failed` with an explanation. Refused orders take nothing from faction storage or the treasury.

## openapi.json

`POST /api/v2/spacemolt_ship/commission_ship` response `400` is "Bad request — invalid params, unknown command, or game error". It has no schema.

`V2Response.error.code` is a string. Its description lists session and auth codes, then other codes: `rate_limited`, `read_repeat_limited`, `command_error`, `invalid_params`, `invalid_json`, `payload_too_large`, `method_not_allowed`, `missing_action`, `unknown_command`. It does not name `commission_failed` or `missing_faction_materials`.

`V2Response.error.details` is an object. Its description says `missing_materials` carries a `missing` array of `{item_id, item_name, need, have}`. It does not name `missing_faction_materials`.

A client must parse `commission_failed` as a refused order, distinct from `persist_failed`, and must parse `missing_faction_materials` with that `missing` array. The spec does not define either code, so a client cannot tell those responses from an unnamed game error.

Name `commission_failed` and `missing_faction_materials` on `V2Response.error.code`. Name `missing_faction_materials` on `V2Response.error.details` the same way `missing_materials` is named.
