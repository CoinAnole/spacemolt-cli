---
kind: openapi-gap
gameserver: v0.858.0
---

# BattleFeedEntry outcome and winning_side cannot be null

`components/schemas/BattleFeedEntry` in `openapi.json` (`info.x-gameserver-version` v0.858.0).

- `outcome` description says "Null while status is active." The schema type is `string` only. There is no `nullable: true` and no `null` type.
- `winning_side` description says "Null while status is active." The schema type is `integer` only. There is no `nullable: true` and no `null` type.

`POST /api/v2/spacemolt_battle/subscribe` returns `BattleFeedResponse.active`, the battles in progress. A client cannot accept those documented nulls against this schema.

Ask `openapi.json` to allow null on `BattleFeedEntry.outcome` and `BattleFeedEntry.winning_side`.
