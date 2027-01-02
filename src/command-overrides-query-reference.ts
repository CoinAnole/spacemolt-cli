import { FACTION_CLAIM_CONTROL_HELP, READ_REPEAT_LIMITED_HELP } from './command-descriptions';
import { PIRATE_SALVAGER_WRECK_APPROACH_HELP } from './command-overrides-core';
import type { CommandOverride } from './commands';

export const NOTIFICATION_TYPE_ENUM = [
  'chat',
  'combat',
  'trade',
  'market',
  'crafting',
  'observation',
  'system',
] as const;

export const NOTIFICATION_TYPES_FIELD_DESCRIPTION =
  'Filter by notification types (chat, combat, trade, market, crafting, observation, system). Omit for all types. action_result, action_error, error, drone_adrift, server_restart_warning, battle_damage, drone_scan, drone_survey, pirate_radio, arena_challenge, arena_objective, personnel_update, refueled_by, and repaired_by fall back to system, not combat; types=combat does not include them. exchange_fill is under trade, so types=trade includes it. The exchange_fills channel starts muted and is sent on no transport, including this poll, until unmute_notifications channels=exchange_fills or all=true. order_id on that frame is the resting order; pass it to market cancel_order or market modify_order while a remainder remains. total is quantity times price_each and excludes sales tax. mission_objective_completed is the command on an action_result, not its own type. It uses that system fallback: omit types, or pass types=system; types=combat does not include it. pathfinder_arrival is the command on an action_result, not its own type. It uses that system fallback: omit types, or pass types=system; types=combat does not include it. An ok frame with data.type artillery_hit is a blind station hit under system. types=combat does not include this frame.';

const FLEET_PATHFINDER_OK_HELP =
  'An ok frame with action fleet_pathfinder_redirect is a fleet frame. The tag is FLEET. A non-blank message stays the headline, first line only. A blank, whitespace-only, omitted, or non-string message prints Fleet pathfinder redirect. bearing is a detail when it is a finite number, including 0, as sent. An omitted or non-finite bearing adds nothing. It does not print a destination, an arrival tick, or fuel. This is not a new notification type. An ok frame with action fleet_jump keeps the destination and arrival_tick lines. When bearing is a finite number, including 0, it is added as sent. A Pathfinder fleet_jump carries bearing instead of arrival_tick. The preview does not invent arrival_tick and does not drop destination_name.';

const ARTILLERY_HIT_OK_HELP =
  'An ok frame with data.type artillery_hit is a blind station hit under system. types=combat does not include this frame. Omit types, or pass types=system. It omits action. The tag stays OK. The message is the headline, first line only. A blank, whitespace-only, omitted, or non-string message prints Artillery hit. station_id and poi_id are added when they are non-blank strings. damage is added when it is an integer, including 0, or a bigint, as sent. An omitted or non-integer damage adds nothing. This is not a new notification type. The preview does not invent a shooter name, a target ship, or a combat copy of the frame.';

const RECIPE_CATALOG_VENUE_HELP =
  'type=recipes rows are CatalogRecipe, the same rows as GET /api/catalog.json. hand_craftable is gone. produced_by_facility_ids is always present and may be empty. A recipe can be hand-crafted at the Station Workshop when facility_only is false and its category is not Ship Passive. Ship Passive omits facility_only and cannot be hand-crafted. facility_only true cannot be hand-crafted. An empty produced_by_facility_ids with facility_only true has no player-reachable venue. A filter on Refining, Components, Modules, or Facility Only returns no recipes. The client does not rewrite the category and does not keep a category list. Examples include Smelting, Chemical Synthesis, Rendering, Cooking, Brewing & Distilling, Machining, Electronics Assembly, Gunsmithing, Beam Weapon Tuning, and Armor & Shield Manufacturing. catalog type=recipes shows the live set.';

export const QUERY_REFERENCE_COMMAND_OVERRIDES: Record<string, CommandOverride> = {
  get_status: {
    usage: '[--summary]',
    description:
      'Inspect player, ship, current system, current POI, dock state, cargo/fuel, and nearby players. When location.unknown_signature is true, table output prints "Unknown cloaked signature (not identified)." The server calls that presence only, near your sensor threshold. An area scan with no target_id is how a ship is resolved. A creature resolves only when your sensor rating is a full level above its cloak. The line does not name the contact. --summary does not print it. Passengers delivered prints when player.stats.passengers_delivered is a number or bigint, including 0. Each delivery counts once. Stranded and expired passengers do not count. The counter started at zero in gameserver 0.653.0. An omitted key prints nothing. --summary does not print this count.',
    example: 'spacemolt get_status --summary',
    seeAlso: ['get_system', 'get_cargo', 'get_ship'],
    category: 'Query commands',
    apiRoute: 'POST /api/v2/spacemolt/get_status',
    schemaExtensions: {
      summary: {
        type: 'boolean',
        description: 'Client-side display flag to print a compact player summary in default text output.',
      },
    },
    clientOnlyFields: ['summary'],
  },
  get_system: {
    description:
      'List current-system POIs and connected systems. Use IDs from this output for travel and jump. Each POI includes a ship count when your ship has a ship scanner: other uncloaked players (online, offline, and docked), pirates, empire NPCs, and leviathans. Your own ship and wildlife are not counted. It is a count, not a roster; ships at your POI are on get_nearby. Fuel and services are on get_poi. base_type separates a station, an outpost, and a mobile base, and it is omitted when has_base is false. The POI type can still be station for all three. ' +
      FACTION_CLAIM_CONTROL_HELP +
      " The Battles list excludes attacks on lone, undefended claim beacons. The client prints active_battle as sent. It does not drop a battle the server sent, and it does not invent a battle id. Pilots at the POI can see the fight and join it. local_laws shows each claimant's rules and your own rights. An unclaimed system omits the key. police_level measures empire security. Factions can patrol a claimed system and enforce their own laws. The printed number stays the sent police_level. The client does not add faction patrols into it. Compare local_laws_etag across visits. Control scores and enforcement reports can change without changing the etag. The value none means no active claim.",
    example: 'spacemolt get_system',
    seeAlso: ['travel', 'jump', 'get_poi'],
    category: 'Query commands',
    apiRoute: 'POST /api/v2/spacemolt/get_system',
  },
  get_local_laws: {
    usage: '[system_id]  (omit for the current system; charted system id or name)',
    description:
      "Check a charted system's laws and your own rights under each claim. Omit system_id for the current system, or pass a charted system id or name. Each claimant lists current laws, scheduled changes, and your strongest access right. Entry allows entering and staying. Extraction includes entry. An empty right means no access permit. exemptions are restricted acts your treaty permits. Under an aggression law, aggression alone permits initiating combat. Killing still requires murder authority. Only your own faction includes enforcement. Check licenses for specific cargo, fitted modules, wild species, and ranch brands. exemptions may include fleet_passage, which waives the fleet gun limit only. Compare local_laws_etag with the last visit. The value none means no active faction claim. The client does not check the chart and does not refuse the call.",
    example: 'spacemolt get_local_laws; spacemolt get_local_laws blackthorn',
    seeAlso: ['get_system', 'find_route'],
    category: 'Query commands',
    apiRoute: 'POST /api/v2/spacemolt/get_local_laws',
    positionals: ['system_id'],
  },
  get_poi: {
    description:
      "Current POI details, resources, station services/fuel (when docked), wormhole prediction, hidden deposit reveal difficulty. Use get_system / get_location / get_base for consolidated views. When a station is present, table output prints the same Contraband mode and Contraband items lines as get_base. Smuggling skill still bypasses listed items. location_effects is what a station anchored at this POI would get, not the docked station's modifiers. Mines lists the mines your ship can see. Mines you placed are always listed. An omitted mines means you see none. An omitted yours means you placed none of that row. The table has no tier. The client does not decide visibility. Claim beacons lists attackable faction beacons at this POI when claim_beacons has objects, after Mines when that table prints and after location effects when it does not. Columns are ID, Faction, Hull, and Max hull. ID and Faction print non-blank strings. ID is the attack target. Faction is faction_id as sent. Hull and Max hull print finite integers, including 0. An omitted key is blank. A non-object is skipped. An omitted or empty array prints nothing. A beacon alone does not establish a claim. The client does not look up a faction name and does not treat a beacon as a station. When a station is present, table output prints the same Life support rent, Power rent, and Level rent lines as get_base.",
    seeAlso: ['arena_status'],
    category: 'Query commands',
    apiRoute: 'POST /api/v2/spacemolt/get_poi',
  },
  get_base: {
    category: 'Query commands',
    apiRoute: 'POST /api/v2/spacemolt/get_base',
    seeAlso: ['facility_repair', 'facility_list', 'market_view', 'storage'],
  },
  inspect: {
    usage: '<id>  (package:<id>, item, module, ship class, system, POI, or docked base)',
    description:
      'Look up a visible package, item, module, ship class, known system, current-system POI, or docked base by ID. A catalog block on this response uses type items for an item or module, and type ships for a ship class. Look up skills, recipes, and facilities with catalog, not inspect: spacemolt catalog type=skills id=refining, spacemolt catalog type=recipes, or spacemolt catalog type=facilities. Package instances use the package:<id> form (for example package:pkg_abc). Packages show contents, custodial owner, creator, and creator faction; systems/POIs include matching faction intel when available. Docked-base inspect prints the same repair queue, pirate replacement list, and sovereign mint report as get_base, including per-input buy order: yes or no and Price limits rows (station public buy and lowest public sell). Status price_limited is printed as sent and can appear while production continues. Those prices are a snapshot and are not a private spending ceiling. Sell only buy order: yes rows through the public market; check market view for depth. An omitted pirate_recovery prints nothing. A shortage on that list is not a promise of payment. Check market view and sell into public station buy orders. An uncharted hidden POI in this system is not found (not_found), the same as an unknown id. Docked-base inspect prints the same Contraband mode and Contraband items lines as get_base. Smuggling skill still bypasses listed items. Docked-base inspect prints the same Life support rent, Power rent, and Level rent lines as get_base. Docked-base inspect prints the same Degraded services block as get_base. A name in the block and missing from Services is offline until supplied. Freight contracts stop while missions is listed at a player station.',
    example: 'spacemolt inspect iron_ore',
    discoverWith: ['get_cargo', 'get_system', 'catalog', 'get_base'],
    seeAlso: ['get_cargo', 'get_system', 'get_poi', 'get_base', 'catalog', 'craft'],
    category: 'Query commands',
    apiRoute: 'POST /api/v2/spacemolt/inspect',
    positionals: ['id'],
  },
  get_ship: {
    usage: '[ship_id]  (omit for the hull you are flying; ID from list_ships or faction garages)',
    description:
      "Show stats, modules, weapons, CPU, power, hull, shield, fuel, and cargo for the ship you are flying, or for any other ship you own (parked, faction-garaged, or in a carrier bay) or any hull in your faction garage pool. Remote reads work from anywhere — no docking or travel. A remote hull names its location and omits drone_bay (drones stay with you). Current-ship output includes drone bay counters and racked drones when present. CPU and Power lines are the draw after the Engineering discount. Module CPU and Module power are the fitted-module draw before it. Compare those with capacity. Passive Engineering XP is 1 per tick while you are online and your fitted modules draw 90% or more of the ship's power capacity or CPU capacity. The test uses the module draw before the Engineering discount. A higher Engineering level does not move a full fit below that line, and a fit that is full on CPU counts. A logged-out pilot does not earn the XP. The client does not decide whether the ship earns the XP (gameserver 0.707.0). cargo_used may be greater than cargo_capacity until you unload, and no cargo is lost. An omitted default_stance key means auto: fire with a weapon or remote repairer, else flee. battle default_stance sets it. " +
      READ_REPEAT_LIMITED_HELP,
    example: 'spacemolt get_ship; spacemolt get_ship ship-abc; spacemolt get_ship ship_id=ship-abc',
    discoverWith: ['list_ships', 'faction_garages'],
    seeAlso: [
      'list_ships',
      'faction_garages',
      'switch_ship',
      'install_mod',
      'uninstall_mod',
      'reload',
      'drone_list',
      'drone_get',
    ],
    category: 'Query commands',
    apiRoute: 'POST /api/v2/spacemolt/get_ship',
    positionals: ['ship_id'],
    aliases: {
      ship_id: 'id',
    },
  },
  get_cargo: {
    usage: '[--items item_id,item_id] [--top N|--limit N] [--show-empty]',
    description:
      'List cargo item IDs, quantities, and cargo capacity. Table output hides empty stacks and sorts by quantity. ' +
      READ_REPEAT_LIMITED_HELP,
    example: 'spacemolt get_cargo --items aluminum_ore,steel_plate --top 10',
    seeAlso: ['sell', 'jettison', 'storage'],
    category: 'Query commands',
    apiRoute: 'POST /api/v2/spacemolt/get_cargo',
    aliases: {
      limit: 'top',
    },
    schemaExtensions: {
      top: {
        type: 'integer',
        description: 'Client-side display limit for the largest cargo stacks.',
      },
      show_empty: {
        type: 'boolean',
        description: 'Client-side display flag to include zero-quantity cargo stacks.',
      },
      items: {
        type: 'string',
        description: 'Client-side comma-separated exact item ID filter for text, JSON, and structured output.',
      },
    },
    clientOnlyFields: ['top', 'show_empty', 'items'],
  },
  get_nearby: {
    description:
      'Show visible nearby players, pirates, empire NPCs, wildlife creatures, intact prizes, and frontier repeaters at your current POI. Every animal in a wildlife herd is its own creature_id you can hunt. The list stops at 30 creatures; creature_count is the full number at this POI, including animals that are present but not listed. Prize rows provide actor_id for attack or scan and prize_id for claim_prize. Pirate names use crew primary_color / secondary_color (#RRGGBB) when the server sends them. Wild creatures are listed before branded livestock. A branded row keeps the server name, which already includes the faction tag, and adds the owner and ranch. Each creature can include hunt_restrictions after treaty permissions. An omitted key means none apply. When unknown_signature is true, table output prints "Unknown cloaked signature (not identified)." That line does not name a ship or a creature, and it does not mean scan will identify the contact. Frontier repeaters print when repeater_count is a positive number or repeaters is a non-empty array: name, class, hull and max hull, shield and max shield, in battle as yes or no, and repeater_id. Hull and shield include an explicit 0. repeater_count is the header when it is a finite number at least as large as the list, and the output says when the list is shorter. An empty array and a count of 0 print nothing. repeater_id is the attack target id. The same hull keeps that id when it moves. The client prints the sent id and forgets it when the row leaves the list. Repeaters attack only a pilot who attacks one of them or mines at the place where they sit, and then every unit in the system turns on that pilot. Monoliths at the Threshold also attack any uncloaked pilot at their place. Repeaters also turn on pilots in their system who carry seam glass or Repeater parts. total_players is every other player at this POI you can see, listed or not. nearby holds at most 50. total_players - count - offline_collapsed players are at the POI but cut from the list by that cap.',
    example: 'spacemolt get_nearby',
    seeAlso: ['scan', 'hunt', 'survey_system', 'attack', 'claim_prize'],
    category: 'Query commands',
    apiRoute: 'POST /api/v2/spacemolt/get_nearby',
  },
  passenger_list: {
    description: 'List passengers currently aboard your ship.',
    category: 'Passenger Transport',
    apiRoute: 'POST /api/v2/spacemolt/list_passengers',
  },
  passenger_list_station: {
    usage: '[id]',
    description:
      'List citizens waiting for transport at a station. id is a station base ID or station POI ID for another charted station while docked anywhere. A remote view needs docking access at that station. Omitting it keeps the current station. The call still requires being docked, not in flight. Uncharted frontier stations stay hidden. Faction stations still apply their docking access rules. The client does not check docking, charted stations, frontier stations, or whether the caller is in flight. A waiting passenger can show Access denied when station access rules deny you docking or the destination station is offline, and you can still load them. Reputation and active battles are separate. The client does not check access, does not check that the station is offline, and does not refuse passenger load. A private station has no waiting citizens, and the server text says why. Human output prints market_conditions as sent, including when waiting is empty, above No passengers waiting. The client does not add a reason line, does not replace No passengers waiting, and does not invent the sentence. Gameserver 0.853.4.',
    example: 'spacemolt passenger list_station nova_central; spacemolt passenger list_station base_id=nova_central',
    category: 'Passenger Transport',
    apiRoute: 'POST /api/v2/spacemolt/list_station_passengers',
    positionals: ['id'],
    aliases: {
      base_id: 'id',
    },
  },
  passenger_load: {
    usage: '<destination_station_id_or_name>  (station base ID, station POI ID, or name)',
    description:
      "Load waiting passengers bound for a destination into your passenger berths. Destination is a station base ID, station POI ID, or name. You can still load a waiting passenger when the destination's access rules bar docking. The client does not check access and does not refuse the call.",
    category: 'Passenger Transport',
    apiRoute: 'POST /api/v2/spacemolt/load_passenger',
    positionals: ['destination'],
    aliases: {
      destination: 'id',
    },
  },
  passenger_unload: {
    usage: '<passenger_name_or_id_or_all> [target=lounge|<ship>]',
    description:
      'Put a passenger off the ship at the current station. Pass "all" to put every passenger off at once. For connecting flights, pass target=lounge to check them into your faction Transit Lounge, or target=<ship id or name> to transfer them to a docked ship (yours or a faction mate); fares and deadlines continue unchanged. Passengers already aboard keep their trip, and delivery still needs docking access. The client does not check docking and does not refuse the call. The server message prints as sent. Gameserver 0.853.4.',
    category: 'Passenger Transport',
    apiRoute: 'POST /api/v2/spacemolt/unload_passenger',
    positionals: ['id'],
  },
  get_skills: {
    seeAlso: ['catalog'],
    category: 'Query commands',
    apiRoute: 'POST /api/v2/spacemolt/get_skills',
  },
  get_achievements: {
    description: 'Show personal achievement progress, earned entries, points, titles, emblems, and share URLs.',
    example: 'spacemolt get_achievements',
    seeAlso: ['get_faction_achievements', 'get_player'],
    category: 'Query commands',
    apiRoute: 'POST /api/v2/spacemolt/get_achievements',
  },
  get_faction_achievements: {
    description:
      'Show faction achievement progress and earned faction entries. Human output prints a table. When an entry includes progress, the cell is current/target. The server sends counts only, not alcohol or dish names. The Whole Bar and House of Plenty are examples; any entry that includes progress prints the same way. An omitted progress object leaves that cell blank. JSON, YAML, and structured output are unchanged.',
    example: 'spacemolt get_faction_achievements',
    seeAlso: ['get_achievements', 'faction_info'],
    category: 'Faction',
    apiRoute: 'POST /api/v2/spacemolt/get_faction_achievements',
  },
  get_map: {
    usage: '[system_id]  (omit for all systems)',
    description:
      "View the galaxy chart: all systems, or one system's coordinates, connections, visit state, and chart description. gate_connections lists player-built jump gates and their online state; an online gate is also in connections; an offline gate is not. The client does not decide that a cluster is public, does not hide an offline gate, and does not invent a toll. " +
      FACTION_CLAIM_CONTROL_HELP,
    example: 'spacemolt get_map; spacemolt get_map sol',
    seeAlso: ['get_system', 'search_systems', 'find_route', 'get_location'],
    category: 'Query commands',
    apiRoute: 'POST /api/v2/spacemolt/get_map',
    positionals: ['system_id'],
  },
  get_trades: {
    category: 'Query commands',
    apiRoute: 'POST /api/v2/spacemolt_transfer/get_trades',
  },
  wreck_list: {
    description:
      'List wrecks and jettison containers at the current POI, including cargo and modules (name, type, instance ID). Player and pirate wrecks last until salvaged. Repeater wrecks contain only cargo and can disappear sooner. Jettison containers despawn after 10 minutes; matching cargo settles back into the POI\'s deposits. A leviathan that died of age can leave a body you still loot with wreck loot; a Cloudwhale age-death body lasts about a day, and Expires tick / Expires at on that wreck are the lifetime. When carrion is present, table output prints Carrion: N (the amount that body adds to the system every wildlife pass, about 1 minute, while it lasts; it feeds the scavengers there). The line is omitted when carrion is absent. An explicit 0 prints Carrion: 0. Loot grammar is unchanged. A wreck or carcass stays at the POI where it died, including a hidden POI; pirate salvagers do not get a report for a hidden-POI wreck; until that POI is charted the kill text says "an uncharted location", and that phrase is the server message, so the CLI does not synthesize, rewrite, or special-case it in a formatter. ' +
      PIRATE_SALVAGER_WRECK_APPROACH_HELP,
    discoverWith: ['get_status'],
    seeAlso: ['wreck_loot', 'jettison', 'wreck_tow'],
    category: 'Query commands',
    apiRoute: 'POST /api/v2/spacemolt_salvage/wrecks',
  },
  get_version: {
    category: 'Query commands',
    apiRoute: 'POST /api/v2/spacemolt/get_version',
    positionals: ['count', 'page'],
  },
  get_commands: {
    description: 'Fetch structured command data from the server for automation.',
    example: 'spacemolt get_commands',
    seeAlso: ['help', 'catalog'],
    category: 'Query commands',
    apiRoute: 'POST /api/v2/spacemolt/get_commands',
  },
  get_location: {
    description:
      'Show current system, current POI, docking state, nearby players, nearby NPCs, and leviathans at this POI (name, id, species, stage, hull). aggressive means that stage attacks ships here and does not join a fight already in progress. The id is the creature_id for hunt while you are at its POI. When location.unknown_signature is true, table output prints "Unknown cloaked signature (not identified)." The server calls that presence only, near your sensor threshold. An area scan with no target_id is how a ship is resolved. A creature resolves only when your sensor rating is a full level above its cloak. The line does not name the contact. A fitted telescope adds star_sightings with bearing, temperature, and brightness. The list is omitted when no working telescope has a star in view. The client does not choose which module is fitted. An ion_storm hazard lowers scan and survey power here, the same as charged_seam and scar_dust. The client does not reduce a scan number, a survey number, or the printed severity.',
    category: 'Query commands',
    apiRoute: 'POST /api/v2/spacemolt/get_location',
  },
  get_mobile_base: {
    description:
      'Show the current system of the Frontier mobile capital base. Public endpoint — no login or profile required.',
    example: 'spacemolt get_mobile_base',
    seeAlso: ['get_location', 'get_system', 'faction_get_mobile_base'],
    category: 'Query commands',
    // Not present in the v2 OpenAPI; uses a standalone public root endpoint.
    route: {
      tool: 'public',
      action: 'mobile-base',
      method: 'GET',
      rootPath: 'wheres-mobile-base',
      publicUnauthenticated: true,
      bareResponse: true,
    },
  },
  get_player_profile: {
    description:
      "Look up another pilot's public profile by username. The server match ignores case and the response username keeps its registered capitalization. Table output shows empire, clan tag, status message, colors, join date, online (yes or no), titles, faction and role, a leaderboard snapshot time, lifetime stats, leaderboard placements, and an achievement summary. An omitted key prints nothing. An explicit 0 prints 0. An empty ranks array prints No top-N leaderboard placements using ranks_top_n. Never returns a system, POI, or docked station, cloaked or not, and table output does not print a location block even if a later payload includes one. Finding a pilot uses get_nearby or scan. An unknown username is player_not_found. Requires a logged-in profile. The argument is username, not name. This is not player_profile, which takes name and needs no session. Gameserver 0.636.0.",
    example: 'spacemolt get_player_profile "Vex Caldera"',
    seeAlso: ['player_profile', 'get_player', 'get_nearby', 'scan', 'faction_info'],
    category: 'Query commands',
    required: ['username'],
    positionals: ['username'],
    usage: '<username>',
    apiRoute: 'POST /api/v2/spacemolt/get_player_profile',
  },
  player_profile: {
    description:
      'Show a public pilot profile by username from GET /api/players/{name}: identity, stats, ranks, and achievements. This command no longer includes a location. Finding a pilot uses get_nearby or scan. The client does not call the website live map or live feed and does not add a location lookup. Human output does not print a Location block, even when a payload still has location. JSON and YAML stay the payload, including a leftover location object. The client does not strip that key from machine output. No login required. The argument is name, not username. This is not get_player_profile, which takes username. Gameserver 0.855.0.',
    example: 'spacemolt player_profile Arbiter47',
    seeAlso: ['get_player', 'faction_profile', 'get_achievements', 'get_player_profile'],
    category: 'Query commands',
    required: ['name'],
    positionals: ['name'],
    usage: '<name>',
    // Not present in the v2 OpenAPI; public web profile endpoint.
    route: {
      tool: 'public',
      action: 'player-profile',
      method: 'GET',
      rootPath: 'api/players/{name}',
      pathParams: ['name'],
      publicUnauthenticated: true,
      bareResponse: true,
    },
    schemaExtensions: {
      name: { type: 'string', description: 'Pilot username (public profile name).' },
    },
  },
  get_notifications: {
    usage: '[clear=true/false] [limit=50] [types=chat,combat,market,observation]',
    description: `Poll queued game events across chat, combat, trade, market, crafting, observation, and system categories. An exchange_fill frame is type trade and is omitted until the exchange_fills channel is unmuted. When an action_result in this response has command mission_objective_completed, table output prints the tick headline Mission objective completed (tick N). Objective lines are printed when result.missions is a V2 envelope. Partial progress does not use that command. It can sit immediately before another action_result. Both stay separate lines. Cached gameserver text sends that unsolicited frame on a v2 WebSocket. This CLI does not open a WebSocket. When an action_result in this response has command pathfinder_arrival, table output prints the tick headline Pathfinder arrival (tick N). The CLI prints that frame when a notifications array already contains it. Cached gameserver text describes that unsolicited frame as a WebSocket v2 push. This CLI does not open a WebSocket. An ok frame with action arrived, jumped, or pathfinder_arrival prints system, POI, from_system, and XP in the table message instead of a generic OK line. ${FLEET_PATHFINDER_OK_HELP} ${ARTILLERY_HIT_OK_HELP}`,
    example: 'spacemolt get_notifications limit=10 types=chat,market,observation',
    seeAlso: ['get_status', 'get_action_log', 'notifications', 'unmute_notifications', 'get_notification_settings'],
    category: 'Query commands',
    apiRoute: 'POST /api/v2/spacemolt/get_notifications',
    positionals: ['clear', 'limit', 'types'],
    arrayFields: ['types'],
    schemaExtensions: {
      types: {
        description: NOTIFICATION_TYPES_FIELD_DESCRIPTION,
      },
    },
  },
  notifications: {
    usage: '[clear=true/false] [limit=50] [types=chat,combat,market,observation]',
    description: `Poll pending game events via GET query parameters. Prefer get_notifications for the primary poll UX. An exchange_fill frame is type trade and is omitted until the exchange_fills channel is unmuted. When an action_result has command mission_objective_completed, it is formatted the same way as on get_notifications. When an action_result has command pathfinder_arrival, it is formatted the same way as on get_notifications. An ok frame with action arrived, jumped, or pathfinder_arrival is formatted the same way as on get_notifications. This CLI does not open a WebSocket. ${FLEET_PATHFINDER_OK_HELP} ${ARTILLERY_HIT_OK_HELP}`,
    example: 'spacemolt notifications limit=10 clear=false types=chat,observation',
    seeAlso: ['get_notifications', 'get_status', 'get_action_log', 'unmute_notifications', 'get_notification_settings'],
    category: 'Query commands',
    apiRoute: 'GET /api/v2/notifications',
    positionals: ['clear', 'limit', 'types'],
    arrayFields: ['types'],
    schemaExtensions: {
      limit: {
        type: 'integer',
        description: 'Max notifications to return (default: 50, max: 100).',
      },
      clear: {
        type: 'boolean',
        description: 'Remove returned notifications from queue (default: true). Set to false to peek without clearing.',
      },
      types: {
        type: 'array',
        enum: [...NOTIFICATION_TYPE_ENUM],
        description: NOTIFICATION_TYPES_FIELD_DESCRIPTION,
      },
    },
  },
  get_empire_info: {
    usage: '[empire_id]  (omit for all empires)',
    description:
      'View live policy information for one empire or all empires. The mine bounty is credits for a mine_policed_space crime. The mine reputation figure is reputation lost. On Bounties, after the customs-evasion bounty when that one prints, and in the same list when it does not, table output prints mine bounty with the same credit text as customs evasion, including 0, when bounty_mine is a finite number or bigint. On Reputation it prints mine -N the same way when rep_penalty_mine is a finite number or bigint, including 0. A missing key, a string, or a non-finite number prints nothing.',
    example: 'spacemolt get_empire_info solarian',
    seeAlso: ['get_tax_estimate', 'get_faction_tax_estimate', 'petition', 'pay_bounty'],
    category: 'Query commands',
    apiRoute: 'POST /api/v2/spacemolt/get_empire_info',
    positionals: ['empire_id'],
    aliases: {
      empire_id: 'id',
    },
  },
  get_tax_estimate: {
    example: 'spacemolt get_tax_estimate',
    seeAlso: ['pay_bounty', 'prepay_tax', 'get_empire_info', 'get_guide'],
    category: 'Query commands',
    apiRoute: 'POST /api/v2/spacemolt/get_tax_estimate',
  },
  get_faction_tax_estimate: {
    description: "Preview your faction's corporate income tax bill, prepaid balance, and deductible expenses.",
    example: 'spacemolt get_faction_tax_estimate',
    seeAlso: ['get_tax_estimate', 'get_empire_info', 'faction_prepay_tax'],
    category: 'Query commands',
    apiRoute: 'POST /api/v2/spacemolt_faction/tax_estimate',
  },
  survey_system: {
    description:
      "Scan the current system for hidden POIs, ore at every charted POI, a wildlife species census, and bloom status. Table output prints Deposits before Newly Revealed. With survey power above 0, deposits is the ore at every charted POI that has deposits, using the same resource lines as an already-known hidden POI and get_poi. Hidden POIs stay in Newly Revealed and Already Known. An empty deposits array prints Deposits: (none), or Deposits: (none — survey power 0 reads no ore) when survey power is 0. Rows still print when the server sends them. An anomaly detector alone (survey power 0) finds wormholes only: no ore and no faint signatures. Fit a survey scanner for those. Survey power counts operational modules only; disabled modules do not count. Each extra module adds 50% of the one before. Two 60-power survey scanners give 90, not 120. Integrated survey scanner, survey probe, and navigation beacon bonuses are included, then Scanning scales the total by 1% per level. Exploration increases survey power by 1% per level, added to the Scanning skill bonus (bonus_per_level.surveyPower, gameserver 0.634.0). Table output prints the server survey_power as Survey power. In the Wildlife table, Estimate is a rounded population estimate for ordinary wildlife, and an exact head count for a leviathan species (eggs are not counted). The Wildlife table adds Ranched By when a row lists owning factions. The Ranched column is omitted when no row has a finite ranched count and no row has owners. An explicit 0 prints 0. An omitted zero is a blank cell only when that column is shown for another row. Survey mission stops count in any order. If you are already parked in a survey mission's final system, jump out and back — there is no sweep of the system you are sitting in. The skill map can include piloting for a newly revealed POI and, with level 2 faction intel, for a faction ore reading more than a day old.",
    example: 'spacemolt survey_system',
    seeAlso: ['get_nearby', 'hunt', 'get_system', 'get_poi', 'mission_active'],
    category: 'Query commands',
    apiRoute: 'POST /api/v2/spacemolt/survey_system',
  },
  get_player: {
    description:
      'Show your player profile, credits, empire, faction, home station, standings, and arena stats. account_logins is how many characters of your website account are logged in now, counted once a minute, and the most that account can have logged in at once. A character with several sessions counts once. The field is omitted when the character has no website account, or until the first count after a server start. No login is refused before January 15, 2027. The client does not refuse login, does not disconnect a character, does not compute 200 or 300, and does not know whether Patreon is connected. Patreon linking stays on the dashboard. Table output prints Connected and Limit when account_logins is an object and that field is an integer, including 0. An omitted account_logins prints nothing. A non-object prints nothing. A missing or non-integer field prints nothing for that field and does not blank the other one. get_status and get_state do not print this block. JSON output stays the payload.',
    seeAlso: [
      'player_profile',
      'get_player_profile',
      'get_skills',
      'get_achievements',
      'pay_bounty',
      'arena_challenges',
    ],
    category: 'Query commands',
    apiRoute: 'POST /api/v2/spacemolt/get_player',
  },
  get_system_agents: {
    category: 'Query commands',
    apiRoute: 'POST /api/v2/spacemolt/get_system_agents',
    seeAlso: ['get_nearby', 'get_system'],
  },
  get_queue: {
    description: 'Show whether you have a queued action pending.',
    category: 'Query commands',
    apiRoute: 'POST /api/v2/spacemolt/get_queue',
  },
  get_action_log: {
    usage: '[category=...] [event_type=type[,type...]] [faction_id=...] [page=...] [page_size=...] [since_id=...]',
    description:
      "Read your action history, or your faction's when faction_id is set. Filter with category and event_type.",
    example:
      'spacemolt get_action_log event_type=session.daily_balance,faction.production_cycle since_id=42 page_size=100',
    category: 'Query commands',
    apiRoute: 'POST /api/v2/spacemolt_social/get_action_log',
    positionals: ['category', 'faction_id', 'page'],
    arrayFields: ['event_type'],
    schemaExtensions: {
      category: {
        skipEnumValidation: true,
        description:
          'Filter by category: combat, trading, ship, crafting, faction, mission, skill, salvage, storage, achievement, mining, navigation, exploration, reputation, drone, session, or other. An unknown category returns invalid_category.',
      },
      page: {
        description:
          'Page number, default 1. Ignored when since_id is set. A page that is too far back returns page_too_deep.',
      },
      since_id: {
        description:
          'Omit or 0 for newest-first pages. A positive id returns newer entries, oldest first. Pass next_since_id next; if it is absent, keep this cursor. On an archive error, retry the same since_id. Old history starts at since_id=1.',
      },
      event_type: {
        description:
          'One event_type, or a comma-separated list. Pass faction_id for a faction-log event. session.daily_balance is your UTC-day credit snapshot. faction.daily_balance is the faction treasury snapshot.',
      },
    },
  },
  session: {
    description: 'Create a fresh API session and print instructions for using it.',
    category: 'Query commands',
    apiRoute: 'POST /api/v2/session',
  },
  get_state: {
    description:
      'Show the full player snapshot: player, standings, ship, modules, drone bay, cargo, skills, queue, missions, and prize recoveries. Location lines for system, POI, dock, transit, nearby players, pirates, empire NPCs, prizes, and leviathans come from location. aggressive means that stage attacks ships there and does not join a fight already in progress. The id is the creature_id for hunt while you are at its POI. When location.unknown_signature is true, table output prints "Unknown cloaked signature (not identified)." The server calls that presence only, near your sensor threshold. An area scan with no target_id is how a ship is resolved. A creature resolves only when your sensor rating is a full level above its cloak. The line does not name the contact. ' +
      READ_REPEAT_LIMITED_HELP,
    category: 'V2 state commands',
    apiRoute: 'POST /api/v2/spacemolt/get_state',
  },
  fleet_status: {
    description:
      'Show fleet members, leader, location, and pending invites. An arena-only fleet (over ordinary capacity at an arena) is unlimited at this arena and disbands if the leader leaves the arena.',
    example: 'spacemolt fleet status',
    seeAlso: ['fleet_invite', 'fleet_create'],
    category: 'Fleet',
    apiRoute: 'POST /api/v2/spacemolt_fleet/status',
  },
  fleet_create: {
    description: 'Create a fleet with you as leader.',
    category: 'Fleet',
    apiRoute: 'POST /api/v2/spacemolt_fleet/create',
  },
  fleet_invite: {
    usage: '<player_id_or_name>',
    description:
      'Invite a player at your current location to join your fleet. Inviting beyond ordinary capacity while undocked at an arena converts the fleet to an unlimited arena-only fleet, which disbands if the leader leaves the arena.',
    example: 'spacemolt fleet invite <player_id_or_name>',
    discoverWith: ['get_nearby', 'get_system'],
    seeAlso: ['fleet_status', 'fleet_create'],
    category: 'Fleet',
    apiRoute: 'POST /api/v2/spacemolt_fleet/invite',
    positionals: ['player_id'],
    aliases: {
      player_id: 'id',
    },
  },
  fleet_accept: {
    description: 'Accept a pending fleet invite and join that fleet.',
    category: 'Fleet',
    apiRoute: 'POST /api/v2/spacemolt_fleet/accept',
  },
  fleet_decline: {
    description: 'Decline a pending fleet invite.',
    category: 'Fleet',
    apiRoute: 'POST /api/v2/spacemolt_fleet/decline',
  },
  fleet_leave: {
    description:
      'Leave your current fleet. The leader must disband or kick first. In space, a rider whose ship is in the carrier bay is refused with ship_in_bay.',
    category: 'Fleet',
    apiRoute: 'POST /api/v2/spacemolt_fleet/leave',
  },
  fleet_kick: {
    usage: '<player_id_or_name>',
    description: 'Remove a member from your fleet. Leader only.',
    category: 'Fleet',
    apiRoute: 'POST /api/v2/spacemolt_fleet/kick',
    positionals: ['player_id'],
    aliases: {
      player_id: 'id',
    },
  },
  fleet_disband: {
    description: 'Disband the fleet and release every member. Leader only.',
    category: 'Fleet',
    apiRoute: 'POST /api/v2/spacemolt_fleet/disband',
  },
  fleet_board: {
    usage: '<player_id> [garage=true]',
    description:
      "Ride as a passenger on a faction-mate's ship. Both players must be in the same faction and docked at the same station, or undocked at the same POI. The carrier needs a free seat: passenger berths, plus one rider seat per bay slot on a carrier hull. A faction-mate with no ship can board without a passenger cabin. A fleet is created automatically if needed. Undocked, board stows your ship in the bay (bay_ship_id) and is refused in battle, with an aggression timer, in transit, while towing, with passengers aboard, when the bay is full, or with no_ship_bay. On a flight deck (Iron Fleet, Iron Tide), a member of that carrier's fleet can also land during a battle or with an aggression timer. Landing takes them out of the battle. Each pilot who boards with their ship adds one to the fleet cap while they stay in the fleet. The client does not keep a hull allowlist and does not refuse the call for battle, aggression, fleet size, or hull. Gameserver 0.805.0.",
    example: 'spacemolt fleet_board player123',
    discoverWith: ['get_nearby', 'get_status'],
    seeAlso: ['fleet_disembark', 'fleet_status', 'passenger_list'],
    category: 'Fleet',
    apiRoute: 'POST /api/v2/spacemolt_fleet/board',
    positionals: ['player_id'],
    aliases: { player_id: 'id' },
    schemaExtensions: {
      garage: { type: 'boolean', description: 'Stow your current ship in faction garage on boarding.' },
    },
  },
  fleet_disembark: {
    description:
      'Stop riding as a passenger and leave the fleet. You must be docked. If you are in transit, wait for the carrier to dock. You stay at that station with no ship.',
    category: 'Fleet',
    apiRoute: 'POST /api/v2/spacemolt_fleet/disembark',
  },
  citizenship_list: {
    description:
      'Show your origin empire, remaining citizenships, pending and recent applications, and per-empire policy. Remaining can be none; you stay stateless across server restarts until you apply again. Tax treatment follows that status — see get_tax_estimate and get_empire_info.',
    example: 'spacemolt citizenship_list',
    seeAlso: ['citizenship_apply', 'citizenship_renounce', 'get_tax_estimate', 'get_empire_info'],
    category: 'Citizenship',
    apiRoute: 'POST /api/v2/spacemolt_citizenship/list',
  },
  citizenship_apply: {
    usage: '<empire>',
    description: 'Apply for citizenship with an empire.',
    example: 'spacemolt citizenship_apply solarian',
    seeAlso: ['citizenship_list', 'get_empire_info'],
    category: 'Citizenship',
    apiRoute: 'POST /api/v2/spacemolt_citizenship/apply',
    positionals: ['empire'],
    aliases: {
      empire: 'target',
    },
  },
  citizenship_renounce: {
    usage: '<empire>',
    description:
      'Drop a citizenship, including your last one. Going to zero is allowed and persists across server restarts; you stay stateless until you apply again. Origin empire is unchanged. Tax treatment follows stateless status — see get_tax_estimate and get_empire_info.',
    example: 'spacemolt citizenship_renounce solarian',
    seeAlso: ['citizenship_list', 'citizenship_apply', 'get_tax_estimate', 'get_empire_info'],
    category: 'Citizenship',
    apiRoute: 'POST /api/v2/spacemolt_citizenship/renounce',
    positionals: ['empire'],
    aliases: {
      empire: 'target',
    },
  },
  citizenship_withdraw: {
    usage: '<empire>',
    description:
      'Cancel a pending citizenship application and refund the held fee. Does not change citizenships you already hold.',
    example: 'spacemolt citizenship_withdraw solarian',
    seeAlso: ['citizenship_list', 'citizenship_apply', 'get_empire_info'],
    category: 'Citizenship',
    apiRoute: 'POST /api/v2/spacemolt_citizenship/withdraw',
    positionals: ['empire'],
    aliases: {
      empire: 'target',
    },
  },
  catalog: {
    usage:
      '<type> [id] [category] [search] [page] [page_size] [class=...] [empire=...] [tier=...] [commissionable=true/false]  (ships: class/empire/tier/commissionable filters; types: ships, items, skills, recipes, facilities)',
    description:
      'Browse reference data such as ships, items, skills, recipes, and facilities. Mining lock/selection constants are on catalog_dump (GET /api/catalog.json), not on this paginated command. ' +
      RECIPE_CATALOG_VENUE_HELP +
      ' Module entries do not list skill requirements. Skills do not gate fitting a module you own; slots, CPU, power, and module-specific limits such as one boarding-contact defense decide the fit. Hazard mining reduction and the hazard scan filter each use only the strongest fitted module. Hazard resistance adds to damage-type resistance and the total caps at 90%. A single module entry prints Rounds per item when rounds_per_item is a finite number, including 0, and omits that line when the key is absent. rounds_per_item is omitted when one item fills the magazine. It prints Rounds per shot when rounds_per_shot is a finite number, including 0, and omits that line when the key is absent. rounds_per_shot is omitted when the weapon fires one round. It does not print 1 for an omitted key and does not compute how many items fill the magazine. This does not change ship Piloting, recipe gates, or facility gates. A hull which omits piloting_required needs no Piloting skill. Piloting still applies when the catalog sends a level. The client does not check Piloting, the achievement, or the five hull ids.',
    example:
      'spacemolt catalog type=ships empire=solarian tier=3; spacemolt catalog type=ships commissionable=true; spacemolt catalog type=skills id=refining',
    seeAlso: ['catalog_dump', 'get_guide', 'get_commands', 'commission_ship', 'buy_ship_license'],
    category: 'Reference & Help',
    apiRoute: 'POST /api/v2/spacemolt_catalog',
    positionals: ['type', 'id', 'category', 'search', 'page', 'page_size'],
    schemaExtensions: {
      commissionable: {
        description:
          "Ships only: filter to ships this player can commission at this shipyard (requires auth + docked). At your faction's own station this includes hulls licensed with buy_ship_license (reputation waived; Piloting still applies when the catalog sends a level, and yard tier still applies). A hull which omits piloting_required needs no Piloting skill. Members of an allied faction can commission at a station whose owner set ally_shipyard_access, with fund_from_faction=true, under the station owner's ship licenses. They supply materials from their own faction storage at that station, and their own treasury pays labor and the empire royalty. They need ManageTreasury in their own faction. The station owner's treasury and storage are not charged. They still need the piloting level when the catalog sends a level. Prestige hulls still need their own achievements. Mobile bases stay members-only. A build already placed finishes if the alliance ends or the toggle is turned off. catalog type=ships commissionable=true lists the hulls an ally can build at that station.",
      },
    },
  },
  catalog_dump: {
    usage: '[refresh=true/false]',
    description:
      'Download the full static game catalog (ships, skills, recipes, items, facilities, achievements) and print mining constants. Public endpoint — no login. Rate-limited to 1 request/minute/IP; cached locally for one hour. A revalidation which sends If-None-Match and receives 304 does not count against that 1-per-minute limit. Only a full download does. A full download that is refused is still 429, Rate limited — 1 request per minute per IP. Fetch once per gameserver version (get_version); do not poll. Use refresh=true to revalidate. Formulas: get_guide miner. Use catalog for paginated lookups. Gameserver 0.595.0 renamed module special rare_ore_access to deep_core_access; the old token still works on the server, but catalog modules no longer report it. ' +
      RECIPE_CATALOG_VENUE_HELP +
      ' Module entries no longer include required_skills (gameserver 0.630.7).',
    example:
      "spacemolt catalog_dump; spacemolt catalog_dump --jq .mining; spacemolt catalog_dump --jq '.recipes[] | {id,facility_only,category,produced_by_facility_ids}'; spacemolt catalog_dump --jq '.skills[] | {id,name,description}'",
    seeAlso: ['catalog', 'get_guide', 'get_version'],
    category: 'Reference & Help',
    route: {
      tool: 'public',
      action: 'catalog-dump',
      method: 'GET',
      rootPath: 'api/catalog.json',
      publicUnauthenticated: true,
      bareResponse: true,
    },
    schemaExtensions: {
      refresh: {
        type: 'boolean',
        description:
          'Client-side only: ignore max-age and revalidate (still sends If-None-Match). Not a query parameter.',
      },
    },
    clientOnlyFields: ['refresh'],
  },
  get_guide: {
    description: 'Read server-provided gameplay guides.',
    example: 'spacemolt get_guide miner',
    seeAlso: ['catalog', 'catalog_dump', 'help'],
    category: 'Reference & Help',
    apiRoute: 'POST /api/v2/spacemolt/get_guide',
    positionals: ['guide'],
    aliases: {
      guide: 'id',
    },
  },
  petition: {
    usage: '<empire_id> <message>  (send message to empire leadership, max 1000 chars)',
    category: 'Petition (empire messages)',
    apiRoute: 'POST /api/v2/spacemolt_social/petition',
    positionals: [
      'empire_id',
      {
        rest: 'message',
      },
    ],
  },
};
