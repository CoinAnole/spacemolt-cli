---
kind: contradiction
---

# Turning a cloak off while docked stays docked

Gameserver 0.751.2. `changelog.json` says `cloak enable=false` while docked turns the cloak off and keeps you docked. Before that, it also undocked the ship. Turning the cloak on while docked still undocks you first.

`openapi.json` `POST /api/v2/spacemolt/cloak` says: "Engaging the cloak while docked undocks you first; turning it off while docked keeps you docked."

## docs/scanning.md

False, under Cloaking: "you must be undocked."

That requirement is not true. Engaging the cloak while docked undocks you first. Turning it off while docked keeps you docked. Do not say the pilot must be undocked.
