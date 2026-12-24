---
kind: contradiction
---

# set_colors rejects the empty string that clears a color

Gameserver 0.823.3. Cached spec `openapi.json` `info.x-gameserver-version` is `v0.830.0`.

## changelog.json

0.823.3: "`set_status` and `set_colors` now keep each field that you do not send. Send an empty string to clear one."

## docs/accounts.md

Identity: "Send only the fields you want to change. An omitted field keeps its value, and an empty string clears it."

That paragraph covers the status message, the clan tag, and `set_colors`.

## openapi.json

`POST /api/v2/spacemolt_social/set_colors` description: "Colors must be valid hex codes."

`primary_color` and `secondary_color` each set `pattern` to `^#[0-9A-Fa-f]{6}$`. An empty string does not match. The field descriptions do not say that an empty string clears the color.

Those statements disagree. A client that validates the pattern cannot send the empty string that clears a color.

Allow an empty string on `primary_color` and `secondary_color`, and do not say that every color must be a hex code. Say what `docs/accounts.md` already says: an omitted color is kept, and an empty string clears it.
