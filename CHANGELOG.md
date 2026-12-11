# Changelog

Notable user-facing changes to the SpaceMolt CLI. For agent/contributor routing details, see `AGENTS.md`.

Earlier release notes, including the full 2.12.0 detail and 2.11.0, live in git history
(`git log -- CHANGELOG.md`, `git show v2.12.0:CHANGELOG.md`) and at
https://github.com/CoinAnole/spacemolt-cli/releases.

## Unreleased

- `attack`, `battle engage`, and `hunt` help say only ships at that POI can attack, engage, or be pulled in. Engaging calls fleet, faction, and mutual allies undocked at that POI. A faction station joins only the battle at its own POI. It still needs working, loaded guns, and it still stays out of arena matches. A Bombardment Battery shells other POIs; that is artillery, not the station joining that battle. Arriving at the battle's POI joins you at once. The client does not move you and does not refuse the call. `invalid_target`, `target_docked`, `out_of_range`, and `own_faction_station` stay. On `attack` and `hunt`, that `invalid_target` suggestion says only ships at that POI can attack into a battle already running there, and a `get_battle_status` participant who is not at your POI still returns `invalid_target`. `dock` help says an armed faction station joins only the battle at its own POI where one of its members is fighting. It still needs working, loaded guns, and it still stays out of arena matches. Unarmed outposts and wrecked stations stay out. `battle stance` help still says flee auto-retreats to escape, and adds that a completed flee puts you at another POI in the system, the nearest with no hazard, battle, or mines if there is one. The client does not pick the POI (gameserver 0.767.0).
- `get_system` prints a Battles section when `active_battle` is a non-empty array of objects, in sent order. Each line prints `battle_id` and, when it is a non-blank string, `poi_id`. An omitted `poi_id` is a hidden POI. A missing key, an empty array, or a non-array prints nothing. It does not print participants or look up a name. `get_poi` prints `Active battle` the same way inspect does when `active_battle` is an object and `battle_id` is present. An absent key or a non-object omits the line. It does not print sides or participants. `get_map` adds a Battles column on the systems table when any row has a non-empty array of non-blank `battle_id` strings, joined in sent order, and prints those ids on a Battles line for one system. It omits the column and the line when every `battle_id` is absent or empty. It does not print `has_battle` in place of the ids (gameserver 0.767.0).
- `battle_started` still prints only the battle id, and adds `poi_id` as a detail when it is a non-blank string. `battle_alert` still prints the message, the id, and the sides, and adds that `poi_id` detail the same way. An omitted or blank `poi_id` prints nothing. It does not invent `poi_name` (gameserver 0.767.0).
- `faction_info` prints a Wars table when `wars` is a non-empty array of objects. Columns are Faction, Tag, Our kills, Their kills, and URL. Faction is `target_faction_name` and Tag is `target_faction_tag`. Our kills and Their kills print a finite number or bigint, including 0, and stay blank when that value is omitted or not a finite number or bigint. URL is `war_url` when it is a non-blank string, and blank when omitted. An omitted or empty `wars` prints nothing. The client does not build a war page URL and does not add a credits column (gameserver 0.766.0 and 0.766.1).
- `insurance view` adds a Payout now column. It prints `payout_now` when that value is a finite number or bigint, including 0, and leaves the cell blank otherwise. The client does not compute the lower of coverage and fitted value. `insurance quote` prints `Refund` when `quote.refund` is a finite number or bigint, including 0, and omits the line when the key is absent. An omitted key means the ship had no policy. `insurance buy` prints `Refunded` from `refunded` under the same rule and still prints the policy fields. A second purchase replaces the current policy and refunds the unused premium. `insurance quote` shows that refund. `insurance view` prints `payout_now` as sent. The client does not price the hull or the modules and does not read the market (gameserver 0.764.0).
- `location_update` prints the first line of `message` as the headline. A blank or omitted `message` says `Location updated`. Details are `poi_name`, `poi_id`, and `system_id` as sent. The client does not choose the POI, does not call `get_status`, and does not treat the notice as a fleet jump. It does not add a filter token; the coarse type stays `system` (gameserver 0.763.2).
- `shipping reclaim` help says that when the package was not insurable, the freight debt for opening it is the market value of its contents. The debt id stays `opened:<shipment_id>`. It still counts as a tier loss and toward the cooldown and `max_recent_defaults`. The client does not appraise the package and does not read the market (gameserver 0.762.0).
- `scan` help says the cargo-scan contest also subtracts cargo shielding, that the client does not compute it, and that reason `evaded` is printed as sent. On a cargo scan, table output prints `Scan power` when `scan_power` is sent, including 0. An omitted `scan_power` prints nothing, not 0. The client does not map `cargo_shielding_<n>` to a shielding number (gameserver 0.758.0).
- A single catalog facility entry prints `Player station only: yes` when `player_station_only` is true. An omitted key or any other value prints nothing, including no "no". It prints `Build materials` with the same quantity and name rules as a ship, and omits that line when `build_materials` is absent, empty, or not an array. The bill is not priced. The client does not decide that an empire or pirate station accepts the facility. A facilities list adds a Player station only column that prints yes only on rows that send true, and omits the column when none do (gameserver 0.761.0 and 0.761.1).
- A single catalog module entry prints `Rounds per item` when `rounds_per_item` is a finite number, including 0, and `Rounds per shot` when `rounds_per_shot` is a finite number, including 0. Each line is omitted when that key is absent. An omitted `rounds_per_item` means one item fills the magazine. An omitted `rounds_per_shot` means the weapon fires one round. The client does not print 1 for an omitted key and does not compute how many items fill the magazine. Listed damage stays the sent value. `catalog` help states those two omission rules (gameserver 0.763.0).
- `player_died` still prints `Destroyed by {killer_name}!` when `killer_name` is sent, including when `cause` is `hazard` and that name is the hazard. When `cause` is `hazard` and `killer_name` is omitted or blank, the headline says it was a hazard and that no killer name was sent. It does not print "unknown", does not invent "a mine", and does not name a player. `self_destruct`, `police`, and a sent killer name on other causes stay as they are (gameserver 0.763.1).
- `get_battle_log` prints a Kills table when a tick's `kills` has object entries. Columns are Tick, Victim, and Killer. Tick uses the same fallback as the tick table. Victim is `victim_username` when it is a non-blank string, otherwise `victim_id`. Killer is `killer_username` as sent, and a blank killer stays blank. Cause is added only when a row sends a non-blank `cause` string, printed as sent. The table does not substitute "destroyed by a mine" or "unknown", and it does not look up `killer_id`. That `cause` is not read as the player-died cause list. A non-object is skipped. The table is omitted when no tick has a kill object. The tick Kills or KOs count is unchanged (gameserver 0.763.1).
- `get_battle_log` prints a Guns table when a snapshot module sends `status`. Columns are Tick, Station, Gun, and Status. Tick uses the same fallback as the tick table. Station is the snapshot `username` when it is a non-blank string, otherwise `player_id`. Gun is `name` as sent. Status is the sent token. The tokens are `ready`, `out_of_reach`, `no_ammo`, `unmaintained`, `damaged`, and `offline`. The table is omitted when no module sends `status`. A ship module that omits `status` is not given one. Cooldown is not printed as `out_of_reach`. The cell is the token, not a sentence. Help names the six tokens and says ship modules omit status (gameserver 0.757.0).
- `dismantle_outpost` help says a station founded with `found_station` also comes down while you are docked there. Its Station Core returns to cargo, and the founding fee is not refunded. Visitors' stored items and the goods in their sell orders do not block that removal: they move to those visitors' storage at the nearest empire station, and buy-order credits return to their wallets. A personnel reserve does not block removal; its crew and marines are lost. `station_not_empty` names whatever else is left. Dismantling frees the station slot. Help still packs an outpost into an Outpost Kit, and at a jump gate end both ends come down with no Outpost Kit. The client does not check ManageBases, does not move visitor goods, and does not write the undock location (gameserver 0.759.0).
- `battle stance` help says a starter hull can be plundered and cannot be captured, and that `intent=capture` or an omitted intent is refused at once. Capture stays the default for other hulls. Plunder still targets only players. The client does not read `capture_policy`, does not detect a starter hull, and does not refuse the call. The server message prints as sent (gameserver 0.760.0).
- `cloak` help says engaging the cloak while docked undocks you first, and turning it off while docked keeps you docked. The reported strength is 0 when the cloak is off. An off cloak does not hide you from scans. Help still says you can toggle it mid-jump, mid-travel, and during a Pathfinder drift, and that a battle drops an active cloak. The client does not undock, does not refuse a docked call, and does not treat 0 as omitted. Notification previews and the scalar action dump are unchanged (gameserver 0.751.2 and 0.751.3).
- `jettison` and `storage jettison` help say a docked jettison destroys the cargo, makes no container and no conversion, recovers nothing, and leaves you docked. Undock first to drop a container. Help still describes the POI container, the conversion ratios, and the mid-flight void. The client does not check the dock, does not undock, and does not refuse the call. The server message prints as sent (gameserver 0.752.0).
- `get_empire_info` prints `mine bounty` on Bounties after the customs-evasion bounty when that one prints, and in the same list when it does not. The credits use the same text as customs evasion, including 0, when `bounty_mine` is a finite number or bigint. On Reputation it prints `mine -N` the same way when `rep_penalty_mine` is a finite number or bigint, including 0. A missing key, a string, or a non-finite number prints nothing and is not 0. It does not print a plus. Hold and plunder stay unprinted. The crime id is not printed. Help says the mine bounty is credits for a `mine_policed_space` crime and the reputation figure is reputation lost (gameserver 0.755.0).
- `use_item` still uses a cargo consumable in battle and mid-flight, including `boarding_locked` on `emergency_warp_device`. The same `id` also accepts the module instance id of a fitted mine launcher or mine clearer. That call places mines at your POI, or clears one mine you can see there, and it is undocked and out of combat only. `get_poi` lists the mines your ship can see. The client does not check the dock, the battle, the fitted module, or the magazine, and it does not refuse the call. An exact cached item id or name still resolves. Any other value is sent unchanged, including when fuzzy ids are on. Human output keeps the scalar dump. `clear_outcome` prints `recovered`, `failed`, `safe_detonation`, or `detonated` as sent, and an omitted key prints nothing. `mine_place` prints `quantity_used` and `quantity_remaining` when sent, including 0. `mine_clear` prints `quantity_used` 0 when the server sends 0. `placer` prints only when sent (gameserver 0.755.0).
- `get_poi` prints Mines after location effects and before the station when `mines` is a non-empty array of objects. Columns are Type, Tier, Count, and Yours. Type is `mine_type` as sent. Tier, Count, and Yours print finite integers, including 0. An omitted key is blank, so an omitted `yours` is not 0. An omitted or empty `mines` prints nothing. Inspect, `get_base`, `get_system`, and `get_nearby` do not print this table. The client does not decide visibility (gameserver 0.755.0).
- `get_battle_log` prints a Mines count on a tick row when that tick's `mines` has object entries. An omitted or empty array adds no count, and the column is omitted when every tick has none. Mine `damage` is not added to the Attacks damage total. After Attacks, a Mines table lists those objects. Columns are Tick, Target, Type, Damage, Damage type, and Destroyed. Tick uses the same fallback as the tick table. Target uses the Attacks combatant label, or `target_id` when no snapshot names that id. Type is `mine_type` as sent. Damage prints a finite integer or bigint, including 0. Damage type prints a non-blank string. Destroyed prints yes or no when it is boolean, and stays blank when omitted. A non-object is skipped. Help names the Mines table and says an omitted `mines` means none detonated that tick (gameserver 0.755.0).
- `get_action_log` prints mine columns for `combat.mine_placed`, `combat.mine_clear`, and `combat.mine_lost`. Mines prints `mines` on placed and lost rows when it is a finite integer or bigint, including 0. Module prints `module_instance_id` on placed rows when it is a non-blank string. Rounds prints `rounds_remaining` on placed rows when it is a finite integer or bigint, including 0. Outcome prints `outcome` on clear rows as sent, and the customs-inspection Outcome cell stays as sent. Placer prints `placer_id` on clear rows when it is a non-blank string. Damage prints `damage` on clear rows when it is a finite integer or bigint, including 0. That Damage cell is not the Credits column and not the battle-log damage total. Reason prints `reason` on lost rows as sent. POI prints `poi_id` on these three events and on `combat.customs_inspection`, as sent. Other events do not gain these cells. An omitted key stays blank, and a column is omitted when no qualifying row sends a printable value. Item ID and Quantity stay the existing columns. Outcome and reason are not mapped to a sentence. A missing `poi_id` is not treated as an empire sweeper. The client does not look up `placer_id` or `module_instance_id`, and the summary is not parsed (gameserver 0.755.0).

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

Full notes: https://github.com/CoinAnole/spacemolt-cli/releases/tag/v2.12.0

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
