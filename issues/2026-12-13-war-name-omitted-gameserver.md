---
kind: contradiction
---

# Old wars have a name in the faction war list

Gameserver 0.780.0. `changelog.json` says wars declared before wars had names now have one, shown in your faction's war list and on the war pages.

## openapi.json

False, `FactionWarInfo.name`: "The declarer's name for the war. Omitted for wars declared before names."

`FactionInfoResponse.wars` is that war list. A war declared before names is not omitted from `name`. Keep `counter_name` omitted until the target declares war back.
