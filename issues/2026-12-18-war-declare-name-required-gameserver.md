---
kind: contradiction
---

# openapi.json says a war declaration name is required, and that war_id makes name optional

Gameserver 0.800.0.

## openapi.json

`POST /api/v2/spacemolt_faction/treaty_declare` request `name`: "Treaty name. For a war declaration: the war's name, required, max 250 characters."

The same operation's `war_id`: "For a war declaration: an active war your faction declared. Adds target_faction_id to that war as another target, at no fee; name is then optional."

The operation description says that with `war_id` naming an active war your faction declared, this adds the target to that war as another target at no fee, and `name` is optional.

## changelog.json

0.800.0: "It costs nothing, and `name` is optional."

## skill.md

"To widen a war your faction declared, declare war again with `war_id` set to that war and a new `target_faction_id`. It is free, and `name` is optional."

The `name` description says a war declaration name is required. `war_id`, the operation description, the changelog, and skill.md say `name` is optional when `war_id` is set. Change the `name` description so a new war still requires it, and a `war_id` add does not. `war_id` and the operation description already say the exception.
