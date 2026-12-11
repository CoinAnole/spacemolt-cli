---
kind: openapi-gap
---

# Installed modules omit fixed

Gameserver 0.769.0. `changelog.json` says some modules are built into their hull (`fixed: true`).

`openapi.json` `Module.fixed` is a boolean: "True when the module is built into its hull: it cannot be uninstalled and never drops into a wreck. Omitted otherwise."

`POST /api/v2/spacemolt/get_ship` returns `structuredContent` as `V2GameState`. `V2GameState.modules` items are `V2Module`. `V2Module` does not name `fixed`, and `additionalProperties` is false.

A client of `get_ship` cannot parse whether an installed module is built into the hull. Name `fixed` on `V2Module` as that boolean, omitted otherwise.
