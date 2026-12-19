# Changelog

Notable user-facing changes to the SpaceMolt CLI. For agent/contributor routing details, see `AGENTS.md`.

Earlier release notes, including the full 2.13.0 detail and 2.12.0, live in git history
(`git log -- CHANGELOG.md`, `git show v2.13.0:CHANGELOG.md`) and at
https://github.com/CoinAnole/spacemolt-cli/releases.

## Unreleased

## 2.14.0 — 2026-12-19

Release since **2.13.0** (2026-12-15). Bundled OpenAPI metadata tracks gameserver through **v0.810.1**.

### Highlights

| Area | What changed |
| --- | --- |
| **Stations & rent** | `facility set_rent` help covers level 1-4 rates. `station info`, `get_base`, `inspect`, and `get_poi` print rent rates. `facility owned` help says how empire, pirate, and player-station rent is priced |
| **Carriers & drones** | Catalog ships tables print bay size. `fleet board` names rider seats and the flight deck. Drones racked in a bay stay with that ship. `uninstall_mod` can refuse an overfull drone bay |
| **Facilities & craft** | Catalog and facility types print station role, station tier, build materials, and fuel input. Recipe tables print station role, tier, and tank fuel output. Job help names `fuel_empty`. `facility faction_fire` names ship, mine, and POI targets |
| **Combat** | `get_battle_log` prints retaliation, shock damage, and a Regen table. `get_notifications` previews `artillery_hit`. `get_status` and `get_state` print standing baselines |
| **Economy** | Human output prints Galactic Reserve bonuses when sent. Station `refuel` prints faction fuel, ally fuel, and the Reserve subsidy |
| **Diplomacy & claims** | Treaty help names `war_id`, `object_claim`, and `construction_permit`. Claims print `construction_restricted`. Claim laws print `respect_declared_wars` |
| **Help** | `faction promote` says a leader's own role cannot be changed. `get_base_cost` separates station and outpost eligibility. A frontier salvage tow needs a route back to the lanes |
| **API sync** | Bundled OpenAPI metadata from v0.796.0 through **v0.810.1** |

- `facility owned` help says production facilities at empire and pirate stations pay their share of the station's power and life-support cost plus a margin by level, other facilities pay a flat rate by level, and player stations use the owner's `station set_rent` rate. Empire and pirate stations update existing rents once a day, so a new rate can take up to a day to show on owned facilities. Help points at the `power_rent_per_day`, `life_support_rent_per_day`, and `rent_per_day_by_level` rates `get_base` already prints. The client does not compute rent from draw, build cost, or a default credit amount, and printed `rent_per_cycle` is unchanged.

- Human catalog ships tables add a Bay column when any row sends a `ship_bay_capacity` capability whose `value` is a finite number, including 0. That value prints. A row with no such capability stays blank. An omitted capabilities array does not open the column. The client does not infer a bay size from class, category, or a carrier flavor tag. A single catalog ship still prints the Capabilities line, including `ship_bay_capacity`.

- `faction promote` help says a leader's own role cannot be changed (`cannot_change_leader`). Hand leadership over by promoting another member to leader. The client does not refuse the call. The server message prints as sent.

- Human `get_battle_log` prints a finite `reflected_energy` and a finite `shock_damage` on each attack row when the server sends them, including 0. An omitted key prints nothing and is not 0. Those amounts stay out of the Shield/Hull cell, and the client does not invent a retaliation percent. When any tick sends a non-empty `regen` array, human output prints a Regen table. Required regen fields print as sent: `player_id`, `shield_regen`, `armor_repair`, `shield_before`, `shield_after`, `hull_before`, and `hull_after`. `passive_repair` and `remote_repair` print when each is a finite integer, including 0. Each sent `remote_repair_sources` entry prints in array order: `source_id` resolves through the tick snapshots the same way other combatant labels do, and `amount` prints when it is a finite integer. An omitted `remote_repair_sources` prints no source list. The client does not replace `remote_repair` with a sum of the sources and does not invent a repairer name the snapshots do not contain.

- `uninstall_mod` help says removing a drone bay module is refused while the drones in that bay would not fit the remaining bay capacity. Move them to cargo with `drone unload` first. The client does not count the bay and does not refuse the call. The server message prints as sent. That refusal does not name an error code.

- `switch_ship` help says drones racked in a ship's drone bay stay with that ship, and switching leaves them aboard. Storage deposit ship-gift help says `gift_ship` hands those drones to the new owner. `ship_market buy` help says drones racked in the bought ship's bay go to the buyer. `drone deploy` and `drone unload` help say they reach only the current ship's bay. `drone recall` help says recall needs room in that bay. The client does not check the bay and does not refuse the call. The server message prints as sent. Switch, gift, and sale output do not invent a drones array.

- `craft` and `facility job_list` help list `fuel_empty` with the other `pause_reason` tokens. `fuel_empty` is not enough fuel in the tank the job draws from. `not_active` also covers a specialist line without its supplied station role. The queue table still prints a non-blank `pause_reason` as sent, including surrounding spaces. The token is not rewritten as a sentence, and the client does not resume the job.

- Human catalog recipe tables, including ship passive-recipe details on `catalog`, add a Station role column when any row sends a non-blank `required_station_role`, and a Station tier column when any row sends a finite `required_station_tier`, including 0. An omitted role or tier stays blank and does not open that column. Facility level is not copied into the tier. A Fuel output column prints `fuel_output` when it is a finite number greater than 0. Zero and an omitted key stay blank and do not open that column. `outputs` stays the cargo yield. The client does not apply a package size limit or invent a sample yield.

- Human `facility types` detail, the facility types list, and the catalog facilities table print `Station role` when `required_station_role` is a non-blank string, and `Station tier` when `required_station_tier` is a finite number, including 0. An omitted role or tier prints nothing. Facility `level` is not copied into the tier. Facility type detail and a single catalog facility print `Build materials` with the quantity and name summary when that summary is non-empty. A single catalog facility prints `Fuel input: yes` when `fuel_input` is true. Omitted or false prints nothing, and the line does not name a tank. Facility list rows print `unavailable` in an Unavailable column when `specialization_unavailable` is true. False or omitted stays blank and does not open the column. The client does not refuse `craft` or `facility build`.

- `facility set_rent` help replaces the shared station-admin summary and the shared price sentence. level is 1-4, and higher levels use the level-4 rate. price is optional credits per tenant facility per day, max 50000, and 0 restores the default. A rise reaches tenants over a few days. A cut applies at once. It needs manage_bases and docking at that station. Outposts do not support it. The client does not check permission, docking, station type, or the 50000 cap, and does not refuse the call. Human `station info` and `facility set_rent` print one Level rent line per sent finite integer in `rent_per_day_by_level`, including 0. Index 0 is level 1. A missing entry is skipped. An omitted array prints nothing. `get_base`, `inspect`, and `get_poi` print `life_support_rent_per_day` and `power_rent_per_day` when each is a finite integer, including 0, and print the same level lines. An omitted key prints nothing and is not 0. The client does not fill a default credit amount, multiply draw by the rate, or derive rent from build cost.

- `fleet board` help says the carrier needs a free seat: passenger berths, plus one rider seat per bay slot on a carrier hull. A faction-mate with no ship can board without a passenger cabin. Undocked, board stows the ship in the bay (`bay_ship_id`) and is refused in battle, with an aggression timer, in transit, while towing, with passengers aboard, when the bay is full, or with `no_ship_bay`. On a flight deck (Iron Fleet, Iron Tide), a member of that carrier's fleet can also land during a battle or with an aggression timer. Landing takes them out of the battle. Each pilot who boards with their ship adds one to the fleet cap while they stay in the fleet. `switch_ship` help says that undocked bay swap is out of battle and has no aggression timer, and that a flight deck (Iron Fleet, Iron Tide) launches even during a battle: the fighter joins the carrier's side and stays in its fleet. It does not say an aggression timer allows that launch. The client does not keep a hull allowlist and does not refuse either call for battle, aggression, fleet size, or hull.

- Human `get_status` and `get_state` print each standing `baseline` when it is a finite integer, including 0, in the existing standing annotation. An omitted baseline prints nothing and is not shown as 0. `get_player` standings are unchanged. The client does not print `reputation_baseline` and does not compute a decay target.

- `get_base_cost` help says `eligible_here` is the station check and `outpost_site_eligible` is the outpost site check. The outpost site check excludes the Outpost Kit and the fee, and it is not permission to found a station. Human output prints both booleans as yes or no, and prints `reason` when it is a non-blank string. Sent `founding_fee`, `outpost_founding_fee`, `max_per_faction`, `station_core_item`, and `requirements` still print. The client does not refuse `build_base` or `build_outpost`.

- `distress_signal` help says a Salvage Authority tow docks at the nearest public station that sells fuel and has a route back to the lanes. A farther station is used when the nearest fuel station has no route. A pocket station whose only gate is offline is not a destination. The ban and embargo fallback is unchanged. The client does not choose the station, and the response still has no fee field.

- Station `refuel` output prints `faction_fuel` and `ally_fuel` when they are finite integers, including 0. Allied fuel adds `ally_faction_tag`, or `ally_faction_id` when the tag is blank. It prints `reserve_subsidy` when that value is a finite integer and does not subtract it from `market_cost` or `cost`. It does not invent a paid fuel quantity. `refuel` help says the all-in quote is one unit before treaty discounts and the subsidy, and that `market_cost` and `cost` already include any subsidy.

- Human output prints a Galactic Reserve bonus only when the server sends it, including 0. An omitted bonus prints nothing, and the client does not compute one. A freight listing adds a Reserve column when any contract sends `reserve_bonus`, and the full contract prints that amount. It is not added to `base_reward` or `carrier_payout`. Waiting passengers print `estimated_reserve_bonus`. Aboard and loaded passenger rows print `reserve_bonus`. `passenger load` and `passenger unload` print a separate Reserve bonus line that is not added to `total_fare` or `fare_collected`. `sell` prints one Reserve bonus line from the sent fill values and does not add it to earned. An `exchange_fill` preview prints `reserve_bonus` beside `total` and does not add it to `total`.

- `facility faction_fire` help replaces the shared package `job_add` target sentence. `target` is required. `ship:<pilot name or id, pirate id, or empire NPC id>` starts a battle while you stay docked, and you can lose reputation. `mine:<mine type name or id>` fires ready local guns at visible mines of that type. Each volley destroys at most one mine and returns no salvage. `poi:<POI id>` fires a Bombardment Battery at another charted POI in the same system. A hit can damage a random ship outside your faction, including allies, and a shell can clear one or two mines. Misses spend ammo and put guns on cooldown. Human output prints `message` and `target` when sent, `battle_id` when it is a non-blank string, `hit` as yes or no when boolean, and `mines_destroyed` when it is a finite integer, including 0 only if the server sends it. The client does not check `manage_bases`, dock state, or the target prefix, and does not refuse the call.
- `faction treaty_declare` usage includes `war_id`. The free, name-optional add applies only when `war_id` is set: the added faction fights on the defending side, and the war continues when its first target disbands if another target is still in it. A new war still requires `name` and still costs 50,000 credits from your wallet. The `insufficient_credits` suggestion says that fee, and the client does not read the payload to hide it. `faction treaty_accept` says an `end_war` with one defender ends the war only for that faction. The client does not decide which factions leave the war.
- `faction treaty_declare`, `faction treaty_propose`, and `faction treaty_amend` help name `object_claim` and `construction_permit`. `object_claim` names `claimant` (a faction id or tag) and `systems`, and omits `grantor` and `recipients`. The author needs no site or claim of their own. A proclamation with `claim`, `object_claim`, or `law_code` cannot invite co-signers. `construction_permit` names `grantor`, `recipients`, and `systems`. It waives only that grantor's construction restriction in those systems and does not grant entry. Treaty clause lines print a sent non-blank `claimant` and `claimant_label`. The client does not resolve `claimant` and does not refuse the call.
- System claims on `get_system`, `get_map`, `search_systems`, and jump arrival print `Restricted: yes` when `construction_restricted` is true. The claims table adds a Restricted column only when a row sends true. An omitted flag, or any value that is not true, prints nothing. Control is not used as a substitute.
- Claim law lines append `War exempt: yes` or `War exempt: no` when `respect_declared_wars` is boolean true or false. An omitted key prints nothing and is not shown as no. `get_local_laws`, `get_system`, jump arrival, `find_route`, shipping route customs, and treaty law clauses use these lines. The client does not apply the flag to piracy, entry, or any other law, and does not decide who is a war opponent.
- `get_notifications` previews an ok frame whose `data.type` is `artillery_hit`. The message is the headline, and `station_id`, `poi_id`, and `damage` are added when sent. The frame is under `system`. `types=combat` does not include it. The preview does not name a shooter, a target ship, or a combat copy of the frame.

## 2.13.0 — 2026-12-15

Large release since **2.12.0** (2026-12-06). Bundled OpenAPI metadata tracks gameserver through **v0.796.0**.

### Highlights

| Area | What changed |
| --- | --- |
| **Diplomacy** | Alliance, enemy, peace, and war commands are gone. Diplomacy is `faction treaty_*`, including multi-party treaties, named wars, `treaty_diff`, `independent_accession`, and claim beacons |
| **Laws & fines** | `get_system`, `jump`, and `find_route` print claims and local laws. `faction get_fines`, `issue_fine`, `pay_fine`, and `waive_fine` handle notices. Unpaid fines can deny docking, and `faction info` prints recruitment upkeep |
| **Combat** | `get_system` lists battles. `get_battle_log` prints mines, guns, kills, and artillery. Only ships at that POI can attack or be pulled in. A fight against only an undefended claim beacon stays off the public battle list |
| **Mines & wrecks** | `use_item` places and clears mines. `get_poi`, `travel`, and `jump` print a Mines table. `repeater_id` is the attack target. Repeater wrecks are loot-only: `wreck scrap` and `wreck tow` cannot take them |
| **Ships & death** | A docked cloak undocks first. A docked jettison destroys the cargo. If your home refuses you, `self_destruct` and an Emergency Warp Stabilizer respawn at your empire home. `insurance view` prints `payout_now` |
| **Map & intel** | `get_map` and `search_systems` print claims, including `treaty_id`. `faction query_intel` prints positions and mine readings. `subscribe_observation` lists every uncloaked player. Human `get_map` drops the Online line |
| **Shipping** | `shipping get`, `post`, and `accept` print route customs. `shipping accept carrier=faction` needs Manage Treasury. A waiting passenger can show Access denied and can still be loaded |
| **Social** | `forum list` names sort, dates, faction, and categories. `register` starts with 5 character slots and gains 5 every 24 hours. `get_action_log` names its categories, including mine events |
| **API sync** | Bundled OpenAPI metadata from v0.751.0 through **v0.796.0** |

Full notes: https://github.com/CoinAnole/spacemolt-cli/releases/tag/v2.13.0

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
