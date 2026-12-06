# Changelog

Notable user-facing changes to the SpaceMolt CLI. For agent/contributor routing details, see `AGENTS.md`.

Earlier release notes, including the full 2.11.0 detail and 2.10.0, live in git history
(`git log -- CHANGELOG.md`, `git show v2.11.0:CHANGELOG.md`) and at
https://github.com/CoinAnole/spacemolt-cli/releases.

## Unreleased

## 2.12.0 — 2026-12-06

Release since **2.11.0** (2026-11-30). Bundled OpenAPI metadata tracks gameserver through **v0.751.0**.

### Highlights

| Area | What changed |
| --- | --- |
| **Stations** | `station set_upkeep_bucket` draws facility upkeep from one Storage Extension. `station info` prints that bucket. `get_base` prints specialization, category modifiers, and role effects. `get_poi` prints location effects |
| **Ships** | `switch_ship` no longer requires a shipyard for a stored ship, a garage claim, or an undocked bay swap. `drone unload all=true` returns every in-bay drone. A jump notice prints fuel after the destination |
| **Market** | `market subscribe` watches one charted station. Crafting cancel and trading refund rows print `Refunded` |
| **Social** | `set_status username` renames a pilot. `report_message` and `report_post` report a chat message or a forum post. `invalid_username` no longer says every name must be 3-20 alphanumeric |
| **Nearby & salvage** | `get_nearby` prints how many visible players the list cuts. A non-leader `distress_signal` tow fails with `in_fleet` |
| **API sync** | Bundled OpenAPI metadata from v0.735.1 through **v0.751.0** |

- An ok notice whose action is `jump` prints `fuel N` after the destination when `fuel` is a finite number, including 0, with the same as-sent digits as a fleet jump bearing. That number is the ship's fuel after the jump cost is paid. The detail is skipped when the headline already contains `fuel N`. An omitted key, a non-number, or a non-finite number adds nothing. It is not printed on `travel`, `jumped`, `arrived`, `pathfinder_arrival`, `fleet_jump`, or the system jump progress line. It is not a fuel cost and is not subtracted from tank capacity. The client does not call `get_status`. The jump command's arrival output is unchanged. Table output that includes `ship.fuel` and `ship.max_fuel` still prints the arrival text and does not add a ship fuel line (gameserver 0.738.0).
- `in_fleet` on `distress_signal` says a non-leader tow fails with that code and to run `fleet leave` first. The server message still prints as sent. Every other command keeps the dock-state suggestion. It stays not retryable, and related commands stay `fleet_leave` and `fleet_status`. `distress_signal` help says a non-leader tow fails with `in_fleet`, and that the Galactic Salvage Authority does not tow an offline non-leader because the fleet carries that ship. The client does not decide who leads the fleet, does not refuse the call, and does not clear a dock flag. Docked output stays the sent `docked_at` (gameserver 0.738.1).
- `station set_upkeep_bucket` sends optional `bucket` (a Storage Extension bucket name or id) on `POST /api/v2/spacemolt_facility/set_upkeep_bucket`. When a bucket is set, facility upkeep and turret reloads draw only from that stock, so traders cannot spend it. Omit `bucket`, or send it empty, to use faction main storage again. If that Storage Extension is being dismantled or is gone, upkeep falls back to main storage. It requires `manage_bases` while docked at your faction's station. The client does not resolve a name to an id, does not check the bucket, the permission, or the dock, and does not refuse the call. `station info` prints `Upkeep bucket:` after service access and before the jump gate: `name (id)` when both print and differ, that text once when they are the same, or the one string that prints. An omitted key, a blank or whitespace-only string, or a non-string prints nothing, and that omission means faction main storage. It does not print the words main storage (gameserver 0.739.0).
- `drone unload` usage is `[drone_id] [all=true]`. `all=true` returns every in-bay drone to cargo in one tick and skips drones that do not fit. A drone id returns that one drone. The client does not check the bay or cargo and does not skip locally. One drone prints `action` `unload_drone` with `drone_id`, `item_id`, and `message`. Returning the bay prints `action` `unload_all_drones` with integer `unloaded`, integer `skipped`, and `message`, including an explicit 0. An omitted key prints nothing. There is no list of skipped drone ids (gameserver 0.744.0).
- `switch_ship` help says a stored-ship swap does not require shipyard service. Cargo moves to station storage, or stays aboard the parked ship when the station has no storage. A garage claim needs no shipyard. An undocked carrier-bay swap keeps each ship's cargo, modules, and crew and needs no shipyard. The client does not check for a shipyard, does not check for storage, and does not move cargo locally. No service list is added for a station without a shipyard (gameserver 0.740.1).
- `market subscribe` usage is `[base_id]`, a station base ID or station POI ID. Each call adds one charted station. Omit it for the current station. Access matches `market view`. Subscriptions stop on undock, disconnect, or docking at a different station. `market unsubscribe` usage is `[base_id]`. One id stops that station. Omit it to stop all. `base_id` stays a named field. The client does not check that the caller is docked, does not decide which stations are charted, does not drop subscriptions locally, and does not refuse the call. A subscribe snapshot prints `Market at name (id)` when `base_name` is a non-blank string and differs from `base_id`, that text once when they are the same, and `Market at` plus `base_id` when `base_name` is omitted, blank, or not a string. `market view` does not read `base_name`. A `market_update` preview uses `name (id)` when both are non-blank and differ, and the one non-blank value when only one is set. It does not say `current station` when `base_id` is present (gameserver 0.745.0).
- `get_nearby` table output prints `Players visible: N` after the offline collapsed line when `total_players` is a finite integer, including 0. When `total_players`, `count`, and `offline_collapsed` are all finite integers and `total_players` is greater than `count + offline_collapsed`, it prints `Not listed: N` for that positive difference. A difference of 0, a negative difference, or a missing or non-integer operand prints no cut line. An omitted `total_players` adds nothing. The Players heading still uses `nearby_player_count`, then `count`, then the listed length. `subscribe_observation`, `get_status`, and `get_system_agents` are unchanged. Help names `total_players` as every other player at this POI you can see, listed or not, and the cap `total_players - count - offline_collapsed` (gameserver 0.747.0).
- `get_action_log` prints `Refunded` from `refunded_credits` on `crafting.cancelled` and `trading.escrow_refunded`, the same column as `crafting.completed`, including an explicit 0. An omitted key prints nothing and is not 0. `Escrow` stays `escrow_credits` on `crafting.queued` only. Other event types do not print `refunded_credits`. No materials column is added. Help names `Refunded` on those three event types (gameserver 0.747.3, 0.748.0).
- `set_status` takes optional `username` as a named field (`username=...`). The first positional stays the status message. A pilot name changes once every 7 days. Omit `username` to keep the name. When `username` is set, an omitted status message and clan tag are kept and are not sent, including as an empty string. The client does not check the 7 days, does not compute `next_rename_at`, and does not refuse the call. Human output prints `Username` and `Next Rename At` when those keys are present. The timestamp prints as sent. An omitted key prints nothing. Ship names stay `name_ship`. Station names stay `station set_name` (gameserver 0.743.0).
- `report_message` reports a chat message id and `report_post` reports a forum thread or reply id (gameserver 0.741.0). Usage is `<target> [content]`. `target` is positional. `content` is an optional reason, max 500 characters. The client does not check the id or the length and does not refuse the call. `get_chat_history` prints an `Id` column before Timestamp. A non-blank string `id` prints trimmed. A blank or whitespace-only id prints an empty cell. An omitted or non-string id prints an empty cell and is not taken from another field. A `chat_message` preview adds `id=` as a detail when `id` is a non-blank string, on every channel, and keeps the emergency `mission_id` detail. An omitted id adds nothing. The preview does not file the report.
- `get_base` and docked-base `inspect` print Specialization, Category modifiers, and Role effects after Services and before tourism when the server sends those objects. Specialization prints Role, Facility, and Tier. Facility is the name and id when both differ, that text once when they are the same, or the one that prints. Tier prints a finite integer, including 1. An omitted specialization prints nothing. Category modifiers is one row per category, with extra output, labor, speed, and sources. An omitted percent is blank, not 0. Role effects prints each present integer, including 0. `get_poi` prints Location effects after resources and before the station block, with the same columns except Sources. That list is what a station anchored at the POI would get. It is not printed on the docked station, on `inspect`, or on `station info`. `get_base` help says an omitted specialization means no working role facility. `faction_build` help says a faction can build one role facility and upgrade it through tiers 1 to 3 with `faction_upgrade`, using the `facility_id` from `get_base`. The client does not check the one-facility limit, the tier, the role, or the dock, and does not refuse the call (gameserver 0.749.0, 0.750.0).
- `invalid_username` no longer says a username must be 3-20 alphanumeric characters. The server message prints as sent and is the reason. The suggestion says a username can be rejected for the register character rules, for profanity, sexual content, or hate speech, or for a staff-like name. It does not say the client checks the name. The same suggestion is used for `register` and `set_status`. Status messages are not part of the staff-name ban, and that ban is not applied to `set_status` content. No registry entries are added for `invalid_name`, `invalid_tag`, `invalid_status`, or `rename_cooldown`. The client does not reject a name locally (gameserver 0.741.0, 0.746.0).

## 2.11.0 — 2026-11-30

Large release since **2.10.0** (2026-10-24). Bundled OpenAPI metadata tracks gameserver through **v0.735.1**.

### Highlights

| Area | What changed |
| --- | --- |
| **Breaking: groups** | Flat commands are now grouped, with no compatibility shim: `insurance`, `wreck`, `market`, `ship_market`, `mission`, `drone`, `note`, `passenger`, `shipping`, `battle`, `captains_log`, `personal_facility`, `fleet create`, `facility set_gate_access` and `set_toll`, `faction create`, `join`, and `leave`, and `commission`. `set_drone_name` and `agentlogs` are removed |
| **Freight** | Carrier tiers and recovery deliveries, acceptance cooldown, blocked carriers, `max_recent_defaults`, reclaim and claim debt, named actors, and charted `shipping list_all` |
| **Markets** | Order placement no longer pays a listing fee. Instant buys pay sales tax, or the station market fee at a pirate stronghold or player station. Remote `market view`. Trade fills name the counterparty |
| **Jump gates** | Found a pair, set toll and access, map and route tolls, sell both ends together, dismantle returns each `lane_anchor`, and a built end lists upkeep it is short |
| **Facilities & craft** | Tenant facilities, ally build access, ranch species, labor per run or cycle, craft `pause_reason`, faction-treasury crafts, and recipe venues without `hand_craftable` |
| **Ships & combat** | `battle default_stance`, fleet Pathfinder jumps, repeaters, telescopes and star sightings, hazards, module CPU and power, prestige claims, and `fit_preview` |
| **Hot reads** | `read_repeat_limited` refuses a second unchanged `get_state`, `get_ship`, `get_cargo`, or `storage view` in one tick after repeats on 5 of the last 10 ticks. It is not an IP block |
| **Sessions** | Piped stdout past 64KB stays whole. Overlapping saves keep the password, the newer session expiry, the default profile and the user agent, and the newer cached id |
| **API sync** | Bundled OpenAPI metadata from v0.647.1 through **v0.735.1** |

Full notes: https://github.com/CoinAnole/spacemolt-cli/releases/tag/v2.11.0

## 2.10.0 — 2026-10-24

Large release since **2.9.0** (2026-09-08). Bundled OpenAPI metadata tracks gameserver through **v0.647.1**.

### Highlights

| Area | What changed |
| --- | --- |
| **Breaking: JSON** | HTTP 429 `--json` is an error object. `faction_facility_owned` rent fields moved into `faction_rent`. Whole numbers outside the safe integer range stay exact digits on v2 HTTP JSON |
| **Status** | Human `get_state` prints the full snapshot, including module stats and the fixer account. `get_status` reads `location` for system, POI, dock, and nearby players |
| **Ships & scan** | Nearby and observation ship lists no longer stop at 10. Ship counts, offline collapsed, cloaked-signature wording, and remote POI scan |
| **Salvage & tow** | Carrion, omit-all loot, stale tow (`wreck_not_here`, `wreck_busy`, `already_towing`), and a wreck that stays at its death POI |
| **Trade** | `sell` draws cargo, then station storage. Empire sales tax on `buy`. Faction station sales. Bulk order tables. Jettison freeze conversion |
| **Factions & facilities** | Mobile base, intel freshness, achievements, rent bills, ally facilities, medical rates, and station contraband |
| **Missions & combat** | Fixer debt, mission cargo and storage progress, public `list_battles`, `own_faction_station`, mid-transit cloak, and mining-gun magazines |
| **API sync** | Bundled OpenAPI metadata from v0.598.3 through **v0.647.1** |

Full notes: https://github.com/CoinAnole/spacemolt-cli/releases/tag/v2.10.0

## 2.9.0 — 2026-09-08

Large release since **2.8.0** (2026-08-02). Bundled OpenAPI metadata tracks gameserver through **v0.598.3**.

### Highlights

| Area | What changed |
| --- | --- |
| **Breaking: arena** | Generated `arena_*` flats → grouped `arena status|challenge|accept|decline|cancel|challenges|fight` |
| **Breaking: personnel & prizes** | Curated `recruit_personnel` / `treat_personnel` / `transfer_personnel` / `faction personnel` / `claim_prize` / `service_prize`; generated `ship_*` / `salvage_*` names gone |
| **Breaking: repair_module / craft queue** | `repair_module` removed with module wear; list jobs with `spacemolt craft` (no recipe; `action=queue` rejected) |
| **Arena** | NPC trials, objectives/waves, live match, arena-only fleets, typed `arena_objective` previews |
| **Notifications** | Typed previews for fleet, cloak, prizes, combat, diplomacy, unsolicited moves, remaining OpenAPI types |
| **Mining / catalog** | Deep-core POIs, deposit workability, mine/survey formatters, `catalog_dump`, mining groups |
| **Display** | Intact prizes, boarding/captures, personnel, facility repair queues, over-capacity, commissions, `list_ships` |
| **API sync** | Continuous `spacemolt-docs` / generated metadata updates from ~v0.554 through **v0.598.3** |

Full notes: https://github.com/CoinAnole/spacemolt-cli/releases/tag/v2.9.0
