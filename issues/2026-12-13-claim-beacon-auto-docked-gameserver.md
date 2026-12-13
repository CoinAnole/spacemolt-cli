---
kind: contradiction
---

# deploy_claim_beacon auto_docked says the command requires a dock

Gameserver 0.782.0.

## openapi.json

`/api/v2/spacemolt_facility/deploy_claim_beacon` requires an undocked ship: "Requires manage_bases and an undocked ship at a fixed, charted POI in a claimable system."

False, `DeployClaimBeaconResponse.auto_docked`: "because the command requires being docked."

`auto_undocked` on the same schema already says the command requires being undocked. Drop the docked requirement from `auto_docked` on this response.
