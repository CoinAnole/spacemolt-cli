---
kind: contradiction
---

# treaty_view and TreatyInfo.history disagree on who sees history

Gameserver 0.785.0.

## openapi.json

`/api/v2/spacemolt_faction/treaty_view`: "Shows one treaty and its full text as formal prose (`rendered_text`). Parties and factions invited by an open amendment see every version (`history`) and the open `amendment`. Others see only public versions that took effect. Use treaty_diff to compare terms."

`TreatyInfo.history`: "Versions, oldest first. Present only on action=view. Parties and invitees see every version. Others see only versions that took effect."

The operation limits full `history` to parties and factions invited by an open amendment, and limits everyone else to public versions that took effect. The schema gives full `history` to parties and invitees, and limits everyone else to versions that took effect, without saying those versions are public. Make the two statements name the same audience. Do not leave both.
