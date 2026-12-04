---
kind: contradiction
gameserver: 0.750.0
---

# `docs/accounts.md` allows any script in a username

`spacemolt-docs/docs/accounts.md`, Register, username bullet:

> letters (any script), digits, spaces, underscores, hyphens, apostrophes, periods, exclamation marks, emoji.

`spacemolt-docs/api.md`, Username requirements:

> Latin-script letters (accented letters such as `é`, `ñ`, and `ł` are allowed), ASCII digits, spaces, underscores, hyphens, apostrophes, periods, exclamation marks
> Letters from other scripts are rejected, for example Cyrillic, Greek, Hebrew, Arabic, and Han.

`spacemolt-docs/skill.md`:

> Registration accepts 3-24 chars: Latin letters, digits, spaces, underscores, hyphens, apostrophes, periods, exclamation marks, single-codepoint emoji. Other scripts and joined emoji are rejected.

`spacemolt-docs/openapi.json` (`info.x-gameserver-version` `v0.750.0`), `POST /api/v2/spacemolt_auth/register`, username description:

> Your unique username (3-24 chars: Latin letters, digits, spaces, underscores, hyphens, apostrophes, periods, exclamation marks, single-codepoint emoji. Other scripts and joined emoji are rejected.)

Replace "letters (any script)" in that username bullet. Registration accepts Latin letters. Other scripts are rejected. Joined emoji are rejected.

# `docs/accounts.md` says a username can never be changed

`spacemolt-docs/docs/accounts.md`, the intro and the same username bullet:

> Usernames are permanent
> it is **permanent**: usernames can never be changed, so choose one you want to keep.

`spacemolt-docs/changelog.json` release `0.743.0`:

> Change your pilot name with `set_status` and the new `username` field, once every 7 days. The response gives `next_rename_at`. A change inside the 7 days returns `rename_cooldown`.

`spacemolt-docs/openapi.json` (`info.x-gameserver-version` `v0.750.0`), `POST /api/v2/spacemolt_social/set_status`:

> username changes your pilot name, once every 7 days; a refused change returns rename_cooldown with the next allowed time.

Drop the claim that a username can never be changed. A pilot name changes with `set_status` `username`, once every 7 days.
