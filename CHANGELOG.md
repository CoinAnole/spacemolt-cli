# Changelog

Notable user-facing changes to the SpaceMolt CLI. For agent/contributor routing details, see `AGENTS.md`.

Earlier release notes, including the full 2.14.0 detail and 2.13.0, live in git history
(`git log -- CHANGELOG.md`, `git show v2.14.0:CHANGELOG.md`) and at
https://github.com/CoinAnole/spacemolt-cli/releases.

## Unreleased

- An `observation_update` with a non-blank string `drone_id` prints that id on the headline, as sent, including surrounding spaces. The preview stays one notification and still prints the contact lines the server sent, including a pirate or creature line. It does not look up a drone name, does not add `drone get` or `drone recall`, and does not invent ship or profile text when those fields are omitted. When `ended` is true and `drone_id` is a non-blank string, the line says that drone's watch ended because the drone moved away, was recalled, or was lost. It does not say the pilot left and does not say to run `subscribe_observation`. A blank string, a non-string, or an omitted `drone_id` keeps the sentence that you left and can subscribe again. The client does not drop updates and does not enforce 50 per tick. `unsubscribe_observation` says it stops your watch and every scout-drone `SUBSCRIBE` watch. A script that still runs `SUBSCRIBE` starts that drone's stream again. The client does not clear scripts. `drone upload` says a scout script can run `SUBSCRIBE` and that the watch arrives as `observation_update` with `drone_id`. The client does not parse the script and does not refuse the upload. Gameserver 0.845.0.

- `facility ranch_status` says the herd grazes the anchor deposit first, at twice `per_cycle`, and storage covers only the rest. `cycles_left` is storage stock, not the deposit. Range health is the share of the diet resource left to graze, and capacity still ignores it. Worker supplies are still required every cycle. The message line stays the taming text, printed as sent. The client does not parse that message and does not add a deposit-covers line. The feed table still prints Per Cycle, Stocked, and Cycles Left. `get_action_log` names `event_type=faction.ranch_harvest` for a ranch herd harvest. The summary prints as sent and is not parsed. OpenAPI does not name `grazed` or a stored-feed key. No columns are added. Gameserver 0.844.0.

- `commission_failed` is not retryable. The output does not say the error may be retryable and does not say it is an authentication error. The suggestion says the order was refused, nothing was taken from faction storage or the treasury, and the server message is the reason. It does not map the code to `persist_failed` and does not say to retry the save. `commission ship` says a faction order the storage or treasury cannot cover returns `missing_faction_materials` or `commission_failed`, not `persist_failed`, and takes nothing. The missing-materials table is unchanged. `persist_failed` stays retryable for a save that was not confirmed. `missing_faction_materials` stays unregistered, so that output can still say the error may be retryable. The client does not check storage or the treasury and does not refuse the call. Gameserver 0.843.1.

- `starter_ship` is final. The output does not say the error may be retryable and does not say it is an authentication error. The suggestion says to fly any other ship to attack, and that a starter ship can still defend and can still fight pirates, police, creatures, and arena matches. The server message prints as sent. The client does not invent a hull id or a class list, does not detect a starter hull, and does not refuse `attack` or `battle engage`. `attack` and `battle engage` say a starter ship can no longer attack other pilots, player stations, or claim beacons. That attack returns `starter_ship`. A starter ship is not pulled into an attack that a faction or fleet mate starts, and it cannot join the attacking side with `battle engage`. It can still defend: shoot back when attacked, and help a faction mate, station, or claim beacon that is under attack. Arena matches and fights with pirates, police, and creatures work as before. `drone upload` says drones follow the starter-ship rule, including `ATTACK` and repair, and that `nearest` skips pilots they cannot attack. A script order to attack another pilot, or to repair someone on the attacking side, does nothing. The client does not rewrite the script and does not refuse the upload. Gameserver 0.842.0 and 0.843.0.

- `facility job_add` accepts optional `target=angle:<0-359>` next to `target=poi:<POI ID>` for a job at an Orbital Transfer Engine. The angle turns the station around the POI it is anchored to. 0 is +x and 90 is +y. Package destinations stay `storage`, `cargo`, `faction`, or `faction:<bucket>`. The client does not check the recipe, the angle, the fuel, or that the station is anchored, and it does not refuse another target. The value is sent as given. Craft, recycle, and `facility job_list` print a Target angle column when any job sends an integer `target_angle`, including 0. The column uses the same place as Target POI: after Pause, or after Status when Pause is absent. When both columns are open, Target angle follows Target POI. An omitted key stays blank and does not open the column. A non-integer prints nothing. The client does not copy `target` into that cell and does not compute the turn. Gameserver 0.841.0.

- `found_gate_site` says each of your faction's jump gate ends holds a territory claim, like an outpost. Each end counts in its own system, open or closed, from the day you found it, and adds 10 points of claim strength. Wrecked ends do not count. If your faction already proclaimed a claim over a system where it owns a gate end, that claim and its laws are active. New claims can lower the `control` of rival claims in the same system. The client does not add the 10 points, does not proclaim a claim, does not invent a claim id, and does not refuse the call. Printed claim rows on `get_system`, `jump`, and `find_route` stay as the server sent them. Gameserver 0.839.0.

- `arena fight` says a ship with no fit crew is knocked out even if its hull holds. That includes players and arena opponents. A boarding party already aboard finishes its assault first. A ship that enters a match with no fit crew is knocked out on the first tick. The ship and crew are still restored when you leave the fight. The client does not count crew, does not refuse the fight, and does not invent a crew field. The server message prints as sent. Hull, shield, and restore-on-leave output are unchanged. Gameserver 0.837.4.

- `scan` says `mode=cargo` works in a battle, does not hold the target, and is not a crime, including when the ship has a warp scrambler. Until that scan ends, only `battle`, `reload`, and `use_item` work. Every other scan still returns `in_battle`. Outside a battle, a warp scrambler still holds the target for 5 ticks. That hold is a crime in empire space and, without a faction, also against an empire's citizen in lawless space. No error code is named for the other commands. The client does not detect the battle, does not skip the hold, and does not refuse the call. The server message prints as sent. The cargo table, the empty hold, and `hold` / `hold_cancelled` printing are unchanged. Gameserver 0.837.0.

- `commission supply` and `mission accept` say an accepted shipyard supply mission ends when the shipyard gets all of those materials another way. You keep the cargo. There is no penalty and no reward. A partial delivery leaves the mission and its reward unchanged. The client does not watch the shipyard, does not cancel the mission, and does not refuse `commission supply`. The server message prints as sent. `get_action_log` names `event_type=mission.cancelled` for that ending. The summary prints as sent and is not parsed. This is not `mission.completed`. Direct supplied is not printed. OpenAPI does not name the data keys. Commission, Base, and Item ID already print when a row sends `commission_id`, `base_name` or `base_id`, and `item_id`. No columns are added. Gameserver 0.836.1.

- `player_banned` and `account_banned` are final. The output does not say the error may be retryable and does not say to run `login`. The suggestion says that player cannot log in until the ban ends and that the call should not be retried. The server message prints as sent, including the reason, the end date when the message has one, and the appeal text. The client does not invent a reason, an end date, a Discord URL, or an appeal sentence, and it does not open Discord. These codes are not session recovery. `login`, `register`, `claim`, and `login_token` use the same suggestion. A later `session_invalid`, `session_expired`, `invalid_session`, or `not_authenticated` still recovers the session. This CLI does not open a WebSocket. Gameserver 0.833.2, 0.833.3, and 0.833.4.

- `jump` says a jump toward a closed gate says the gate is closed. The client does not read gate status and does not refuse the call. The server message prints as sent. No closed-gate error code is named. Gameserver 0.833.0.

- `station info` and `get_base` print why a jump gate is closed and the far end's upkeep. `Closed reason` prints when `closed_reason` is a non-blank string, as sent, including surrounding spaces, and it still prints when `online` is true. An omitted key, a blank string, or a non-string prints nothing and is not an open gate. The client does not infer a reason from `online`, `power`, or local upkeep. When `partner_upkeep` is an object, `Partner upkeep cycles covered` prints for an integer, including 0, and `Partner upkeep short` lists each kept item and quantity, including 0, in key order. An omitted `partner_upkeep`, a non-object, or an object with no kept line prints nothing. Those lines do not require `built` or `partner_built` and do not copy local upkeep. The `get_base` jump-gate line stays the far system, online, power, and toll, and it reads the top-level `gate` field. A `gate` nested on `base` prints nothing. Construction, entangler due, and local upkeep stay on `station info`. `inspect` does not print a gate. Gameserver 0.833.0.

- `attack` says attacking a player whom other pilots already attack joins the attackers' side. You still get your own side if your faction is at war with theirs. You still follow your faction, or an ally that already has another side in the battle. Your faction mates and your drones follow you when you join a side that another faction opened, in fights against players and in pirate hunts. The client does not choose a side, does not move mates or drones, and does not refuse the call. Gameserver 0.831.1.

- `register` and `set_status` `username` say the server refuses a name that looks like another pilot's name. The client does not compare names and does not refuse the call. The server message prints as sent. Gameserver 0.832.5.

- `get_base` and docked-base `inspect` print a Degraded services block when `degraded_services` is an object with at least one non-blank string. Each kept entry prints the service name and the condition text as sent, in key order. An omitted key, a non-object, an empty object, a blank string, or a non-string prints nothing for that entry and is not a healthy station. A name in the block and missing from Services is offline until supplied. Freight contracts stop while `missions` is listed at a player station. The client does not rewrite the condition text, does not build an offline list from a facility catalog, and does not read `services` or `degraded_services` before `market view`, `refuel`, or `shipping`. It does not refuse those calls. `get_poi` still prints Services from the array the server sent. Gameserver 0.832.1.

- `get_action_log` says a page that is too far back returns `page_too_deep`. Old history starts at `since_id=1` (oldest first); pass the returned `next_since_id` on each call. `since_id=0` or an omitted `since_id` stays newest-first paging. `page` stays ignored when `since_id` is set. A `category` or `event_type` filter also brings older entries within reach of page numbers. The client does not reject a deep page and does not rewrite `since_id`. The server message prints as sent. Gameserver 0.832.3.

- `get_action_log` names `event_type=combat.battle_ended` for a battle you left before it ended (emergency warp, flee, emergency cloak, or destroyed). The entry includes its outcome, your damage totals, and any piloting XP. No extra table columns. The summary prints as sent and is not parsed. This is not the `battle_ended` notification frame. Gameserver 0.823.2.

- `facility upgrade` and `faction facility_upgrade` say a damaged facility needs a repair before an upgrade. The client does not check `damaged` and does not refuse the call. The server message prints as sent. Gameserver 0.823.3.

- `drone get` prints `Last result:` when `last_result` is a non-blank string, as sent, including surrounding spaces. An omitted, blank, or non-string value prints nothing. The client does not map `storage_full` to a sentence and does not invent other result tokens. Gameserver 0.823.3.

- `get_chat_history` says reading the newest page marks a channel read. An older page does not. Reading one private conversation leaves unread messages from other senders unread. `before` and `after` stay the page fields. The client does not clear unread state. Gameserver 0.823.3.

- `get_base`, `inspect`, and `get_poi` print `Anti-missile:` in the station defence block when `anti_missile_pct` is an integer, including 0. The percent sign is not a rescaling: 25 prints as 25%, and 1 prints as 1%. An omitted key prints nothing and is not 0. A non-integer prints nothing. The client does not add a Point Defense line and does not look up a flak facility. Gameserver 0.824.0.

- `list_battles` accepts optional `system`. A system id or a system name in any letter case limits the list to battles in that system. It combines with the filters this command already sends. The value is sent as given, including letter case, and stays on the human next-page line. The client does not look up a system id, does not change case, and does not filter rows. An unknown system returns the error "invalid system". The server message prints as sent. `search` stays a participant name, not a system. Gameserver 0.825.0.

- `set_status` says `idle_tow_off` true stops the Galactic Salvage Authority from towing your ship when you leave it undocked and offline in known space. false is the default and turns tows back on. A ship left offline at a hazard, or in a frontier system (one with a `frontier_tier`), is still towed. `distress_signal` with `tow` still comes. With tows off, the ship stays in space, where others can attack it. A call with no fields reads the setting and sends an empty body. The response always includes `idle_tow_off` and `message`. `message` is the idle-ship tow setting in words when the request sent `idle_tow_off`. Every omitted field is kept. An empty string clears `content` or `clan_tag`. Omit `username` to keep the name. A refused change returns `rename_cooldown`. The client does not check the 7 days, does not compute `next_rename_at`, and does not refuse the call. Human output still prints sent scalars, including `Idle Tow Off: false` and `message`. Gameserver 0.830.0 and 0.823.3.

- `set_colors` says an omitted color is kept and an empty string clears that color. Send the empty string, for example `primary_color=` or `secondary_color=`. The client does not drop it before the request. Gameserver 0.823.3.

- `faction rooms` lists your faction's common-space rooms and other factions' public rooms at the current station. You do not need a faction to list public rooms. `faction visit_room` reads a room in your common space or another faction's public room. Any docked pilot can read a public room. Members and officers rooms stay limited to your faction. `faction write_room` access is `public` (anyone docked can list and read it), `members` (faction only), or `officers` (leadership only). The client does not check faction membership and does not refuse the call. Gameserver 0.823.3.

- `dismantle_outpost` says you must be docked at one of your faction's outposts, gate ends, or founded stations, or undocked at your faction's claim beacon. It requires ManageBases. A claim beacon returns to cargo as one intact claim_beacon, even if the deployed beacon is damaged. It needs free cargo space (no_cargo_space) and cannot come down during its battle (beacon_in_battle). While you are undocked at your beacon, the command takes the beacon and never docks you. If a beacon and a station or outpost share the point of interest, undocked takes the beacon. Dock first to dismantle the station or outpost. The client does not check permission, cargo, or battle, and it does not refuse the call. The server message prints as sent. Gameserver 0.828.0.

- `attack`, `scan`, `faction scan_poi`, and `subscribe_observation` say you can attack a cloaked pilot for 2 ticks after a scan reveals their name. A ship scan (a sweep, a targeted scan, a POI scan, or the active sweep of `subscribe_observation`) gives that only to the ship that scanned. `faction scan_poi` gives it to every member of your faction at that POI. It ends early if the pilot leaves the POI or toggles their cloak. The attack drops their cloak. Other attack rules still apply. If you are already in a battle the pilot is not in, attack only sets your target. A targeted scan that does not beat the cloak does not reveal the name and does not open the window. `attack` still returns `invalid_target` (Target not found) for a cloak the scan did not name, another POI, transit, or an unknown id. The client does not time the 2 ticks, does not remember who scanned, and does not refuse the call. `subscribe_observation` says the active sweep also sends `scan_detected` to every cloaked pilot it resolves, including one already in range when the sweep starts. `cloak` says turning the cloak off and on again ends an identification early. Gameserver 0.826.0.

- `insurance buy` says the policy stays with the pilot who bought it. A ship that is bought or received does not bring that policy along. The new pilot insures it themselves. The client does not look up the buyer, does not cancel a policy, and does not refuse the call. The server message prints as sent. Gameserver 0.820.5.

- `drone upload` says `MINE` collects gas, ice, or radioactive ore from the deposits at the drone's POI. `gas_harvester_drone` takes only gas, `ice_harvester_drone` takes only ice, and `rad_harvester_drone` takes only radioactive ore. A mining drone still takes ore only. The client does not check the drone type, does not rewrite the script, and does not refuse the upload. Gameserver 0.818.0.

- `dock`, `storage deposit`, and `storage withdraw` say that at an empire station the empire checks reputation and collects bounty, unpaid income tax included. If the pilot cannot pay, they go to jail. `pay_bounty` clears that bounty from anywhere. Automatic and fleet docking at empire stations follow the same rules. The client does not check reputation, bounty, or tax, does not decide jail, and does not refuse the call. The server message prints as sent. Gameserver 0.820.5.

- `market modify_order` says a faction order's escrow change is charged or refunded to the faction treasury and needs `manage_treasury`. Personal orders are unchanged. The client does not check the permission, does not choose the wallet, and does not refuse the call. The server message prints as sent. Gameserver 0.820.4.

- `facility job_reorder` says the new position is the slot `job_list` shows, and 0 runs first. The integer you pass is sent as-is, including 0. The client does not renumber it. Gameserver 0.821.1.

- `market view` prints a non-blank `message` as sent, including on an empty book. An omitted or blank message stays omitted. `(empty)` prints only when the list is empty and the message is omitted or blank. The client does not invent a no-match sentence and does not filter fuel, sold-out rows, or contraband. Help says a full view hides contraband you cannot trade at that station. A `category` filter, for example ore, refined, or module, no longer returns fuel or sold-out items from other categories. Incremental diffs still exclude fuel and items restricted by the station contraband policy. `market analyze` and `faction query_trade_intel` say the same full-view and incremental-diff limits. Gameserver 0.821.2.

- `faction treaty_propose` and `faction treaty_counter` say your faction owes daily tribute only if the signed terms include a tribute clause, and that only the crew can offer to pay your faction at signing. With more than two parties, `signing_payment` and `tribute` still need exactly one recipient, the party that is paid. The client does not invent an amount, a due time, or a new field, does not rewrite `grantor` or `recipients`, and does not refuse the call. The server message prints as sent. Gameserver 0.819.0.

- `drone unload` help says one drone, or `all=true`, returns each drone's hold with the drone, and that both must fit. `all=true` still returns every in-bay drone in one tick. A drone that does not fit with its hold is skipped when `all=true`. The client does not measure cargo, does not list the hold, and does not refuse the call. The server message prints as sent. Gameserver 0.816.1.

- Catalog facilities print `Gate only: yes` when `gate_only` is true. The facilities table adds a Gate only column only when a row has that flag true, and prints yes. A false or omitted flag stays blank and does not open the column. The client does not name upgrade lines or levels, and it does not refuse `facility build` or `faction build`. Gameserver 0.816.0.

- `facility set_gate_power <on|off|auto>` switches the docked jump gate. on opens it on the next facility cycle both ends can pay upkeep. off closes it at once and stops its upkeep. auto is on, but the lane closes while either end is in a battle. It applies to both ends and needs manage_bases while docked at a gate end. The client does not check permission or docking and does not refuse the call. The server message prints as sent. `station info` prints Power when gate power is on, off, or auto. `get_base` prints that value on the jump-gate line. Any other type prints nothing. An omitted key prints nothing and is not inferred from online.

- `faction leave` help says disbanding still works when the faction owns a station. Stations take back its facilities at other stations, with no refund. Recover anything to keep before disbanding. The leader's action log lists each facility. The client does not move the facilities. `beacon_in_battle` and `wreck_busy` stay. The server message prints as sent.
- `attack` says a destroyed beacon wreck sends `ship_class` `claim_beacon` and can be towed, scrapped, or sold. The client does not detect the class and does not refuse the call. `wreck scrap` and `wreck sell` receipts print as sent.
- `faction create` help says a website account can found one faction every 7 days, across all its characters. Disbanding a faction does not reset that. A sooner call returns `faction_creation_cooldown` with the time the account can found the next one. The client does not add a cooldown and does not refuse the call. The server message prints as sent.
- Claim help says Restricted yes requires a `construction_permit` to found a fixed station, an outpost, or a gate end there. Claim beacons need no permit. The client does not compute a control threshold. `get_base_cost` says `outpost_site_eligible` also includes the construction-permit check. Treaty help says a `construction_permit` waives only that grantor's restriction on founding fixed stations, outposts, and gate ends, and still does not grant entry. `build_outpost` and `found_gate_site` say that if another claimant shows `construction_restricted`, your faction needs its `construction_permit` for this system. The client does not check the claim and does not refuse the call.
- `build_outpost` says an outpost ships with faction storage and a faction fuel bunker. Only ranches and upgrades of the vault and fuel bunker can be built there (`outpost_ranch_only`). It takes no freight, sells no insurance, has no hangar for `switch_ship`, and cannot be a home base. A home already set there moves to the empire capital. `faction build` says that at an outpost only ranches and upgrades of its vault and fuel bunker can be built, and names `outpost_ranch_only`. `switch_ship` says an outpost has no hangar for a stored-ship swap. `set_home_base` says an outpost cannot be the home, and a home already set there moves to the empire capital. The client does not check the base type, does not pick the capital, and does not refuse the call. `found_gate_site` says a jump gate end has no fuel bunker and does not refuel. The client does not special-case a gate and does not invent a fuel capacity.
- `attack` says a player who brings down an outpost destroys it into a lootable wreck. One attack finishes an outpost that is already wrecked. Other wrecked stations return `target_wrecked`. A gate end that loses its hull is wrecked, never destroyed: its storage stays, the gate closes in both directions, and upkeep and construction pause until the owners repair it. A defeated gate is not a salvage wreck beside the site. Bunker fuel is lost and garaged ships move to the owning faction's home garage only when an outpost is destroyed, not when a gate is wrecked. The client does not invent a garage id, a fuel amount, hull points, a defense list, or a wreck id, and it does not refuse `attack`. The server message prints as sent. `found_gate_site` says the same wreck-until-repair rule. `dismantle_outpost` says that when an outpost or gate end is dismantled, destroyed, or removed, players' stored goods and open orders move to the nearest empire station. The client does not move the goods.
- `facility job_add` accepts optional `target=poi:<POI ID>` for a job at an Orbital Transfer Engine: the POI in this system each run moves the station toward. Package destinations stay `storage`, `cargo`, `faction`, or `faction:<bucket>`. The client does not require a recipe id, does not check fuel, and does not refuse another recipe id. Craft, recycle, and `facility job_list` print a Target POI column when any job sends a non-blank `target_poi_id`, as sent. An omitted key stays blank and does not open the column. The client does not copy `target` into that cell. `get_base` and `inspect` print `Adrift: yes` when `adrift` is true. False or omitted prints nothing. A non-blank `anchor_poi_id` prints as sent. An omitted anchor prints nothing. The client does not clear the anchor and does not compute a location bonus. Job pause help says `in_battle` also pauses an Orbital Transfer Engine while its station is in a battle. The token still prints as sent. The client does not resume the job.
- Treaty commands print `missed_tributes` when it is a finite integer, including 0. They print `last_missed_tribute_at` when it is a non-blank string, as sent. An omitted key prints nothing and is not 0. The client does not parse the timestamp and does not count tributes. JSON output stays the payload.
- `get_poi` prints `Adrift: yes` on the station block when the nested base `adrift` is true, indented with that block. False or omitted prints nothing. A non-blank `anchor_poi_id` prints `Anchor POI:` as sent. An omitted or blank anchor prints nothing. The client does not infer drift from a missing anchor, does not clear the anchor, and does not print a location bonus. Location effects stay the POI's own effects. The client does not copy `anchor_poi_id` into that table. Gameserver 0.817.3.
- `faction treaty_propose` says a diplomat proposes to a pirate crew with that crew's ID only, not a `crew:` address. Pirate agreements default to indefinite. Fixed terms run 3 to 90 days on propose, amend, and counter. The crew can accept or counter without another ask. Signing replaces the existing agreement with that crew and does not refund it. Only signed terms bind. Preamble, closing, and letters add no conditions. `non_aggression` protects members and faction sites. Laws bind the crew only in active claims it recognizes through `acknowledge_claim`. An effective `mine_placement` ban stops new mines and leaves existing mines. A matching `territorial_access` permit exempts the crew across current and future claims. The client does not add a `crew:` prefix, does not invent a crew list, sends a crew ID that is not a cached faction unchanged, does not check standing, and does not refuse the call. `faction treaty_accept` usage adds optional `to_version`. It is the exact counter version from `treaty_view` for a pirate agreement, the offer or the amendment. Omit it for any other accept. `treaty_id` stays the only required field. The client does not invent the version. Gameserver 0.817.0.
- `faction get_fines`, `faction issue_fine`, `faction pay_fine`, and `faction waive_fine` print a treaty block when `treaty` is an object. The block names that `fine_id` and prints non-blank `treaty_id`, `debtor`, `promise`, `evidence`, `remedy`, and `deadline`, prints `version` when it is a finite integer, including 0, and prints non-blank `defaulted_at` when it is sent. An omitted key prints nothing. A missing or non-object `treaty` prints no block. The client does not parse the deadline, does not decide default, and does not invent a pilot for an empty `player_id` or `officer_id`. Help says `get_fines` lists personal fines and, for diplomats and treasury officers, incoming treaty demands. `issued=true` still lists outgoing notices and still needs `issue_fines`. A notice with a `treaty` object is a faction treasury demand. Player and officer IDs can be empty on a crew notice. `pay_fine` debits the caller for a personal fine and the faction treasury for a treaty demand (`manage_treasury`). Ship loss to the issuer closes only personal fines. Missing the deadline can end protection. Late payment leaves the treaty closed. `waive_fine` still waives an outgoing fine with `issue_fines`. For an incoming treaty demand, `manage_diplomacy` requests review, and a valid demand keeps its deadline. `issue_fine` accepts a crew-prefixed treaty party ID in `player_id` (for example `crew:pirate_voss`). `alleged_at` is required for a crew and stays optional for a pilot, where omitting it means now. The client does not check permissions, does not choose the wallet, does not add the `crew:` prefix, does not decide that a claim is verified, and does not refuse the call. Gameserver 0.817.0.
- `chat private` documents a crew address such as `crew:pirate_voss` next to a player ID or username. `get_chat_history` `target_id` documents that same address next to a player ID or username and an NPC `sender_id`. A letter can inform a proposal reply. It does not sign a treaty. Treaty actions agree the terms. The client does not resolve a `crew:` address as a player and does not keep a list of crew IDs. An unknown crew address is sent as given. `storage deposit` says a gift to a pirate crew, its note, and the reply also appear in that crew's private thread (`crew:` plus the crew ID). The gift does not pay a treaty bill and does not guarantee protection. The deposit target stays `pirate:<crew>`. The client does not rewrite it to a `crew:` address and does not invent a standing amount. Gameserver 0.817.0.
- `faction query_intel` prints `Mines scan power:` when `mines_scan_power` is a finite integer or bigint, including 0. An omitted key prints nothing and is not 0. Each mine line prints `read_at_tick` when that group sends a finite integer or bigint, including 0. An omitted group tick prints nothing and is not copied from `mines_read_at_tick`. An omitted POI `mines_read_at_tick` still prints that the mine list is unverified. The client does not drop a mine type, does not compare concealment, and does not keep a previous reading. Gameserver 0.816.3.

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

Full notes: https://github.com/CoinAnole/spacemolt-cli/releases/tag/v2.14.0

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
