import { READ_REPEAT_LIMITED_HELP } from './command-descriptions';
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

export const QUERY_REFERENCE_COMMAND_OVERRIDES: Record<string, CommandOverride> = {
  get_status: {
    usage: '[--summary]',
    description: 'Inspect player, ship, current system, current POI, dock state, cargo/fuel, and nearby players.',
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
      'List current-system POIs and connected systems. Each POI includes a ship count when your ship has a ship scanner. Fuel and services are on get_poi.',
    example: 'spacemolt get_system',
    seeAlso: ['travel', 'jump', 'get_poi'],
    category: 'Query commands',
    apiRoute: 'POST /api/v2/spacemolt/get_system',
  },
  get_local_laws: {
    usage: '[system_id]  (omit for the current system; charted system id or name)',
    description:
      "Check a charted system's laws and your own rights under each claim. Entry allows entering and staying. Extraction includes entry. An empty right means no access permit.",
    example: 'spacemolt get_local_laws; spacemolt get_local_laws blackthorn',
    seeAlso: ['get_system', 'find_route'],
    category: 'Query commands',
    apiRoute: 'POST /api/v2/spacemolt/get_local_laws',
    positionals: ['system_id'],
  },
  get_poi: {
    description:
      'Current POI details, resources, and station services when docked. When a station is present, it prints the same lines as get_base.',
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
      'Look up a visible package, item, module, ship class, known system, current-system POI, or docked base by ID. Package instances use the package:<id> form. Look up skills, recipes, and facilities with catalog, not inspect. Docked-base inspect prints the same lines as get_base. An uncharted hidden POI in this system returns not_found.',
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
      'Show stats, modules, weapons, CPU, power, hull, shield, fuel, and cargo for the ship you are flying or another ship you own. Remote reads work from anywhere. ' +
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
    description: `List cargo item IDs, quantities, and cargo capacity. ${READ_REPEAT_LIMITED_HELP}`,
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
      'Show visible nearby players, pirates, empire NPCs, wildlife, intact prizes, and frontier repeaters at your current POI. Prize rows provide actor_id for attack or scan and prize_id for claim_prize.',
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
      'List citizens waiting for transport at a station. id is a station base ID or station POI ID for another charted station. A waiting passenger can show Access denied and you can still load them.',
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
      'Load waiting passengers bound for a destination into your passenger berths. You can still load a waiting passenger when the destination access rules bar docking.',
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
      'Put a passenger off the ship at the current station. Pass all to put every passenger off at once. For connecting flights, pass target=lounge or a docked ship.',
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
    description: 'Show faction achievement progress and earned faction entries.',
    example: 'spacemolt get_faction_achievements',
    seeAlso: ['get_achievements', 'faction_info'],
    category: 'Faction',
    apiRoute: 'POST /api/v2/spacemolt/get_faction_achievements',
  },
  get_map: {
    usage: '[system_id]  (omit for all systems)',
    description:
      "View the galaxy chart: all systems, or one system's coordinates, connections, visit state, and chart description. gate_connections lists player-built jump gates and their online state; an online gate is also in connections; an offline gate is not.",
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
      'List wrecks and jettison containers at the current POI, including cargo and modules. Repeater wrecks contain only cargo. Loot them with wreck loot.',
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
      'Show current system, current POI, docking state, nearby players, nearby NPCs, and leviathans at this POI. aggressive means that stage attacks ships here and does not join a fight already in progress. The id is the creature_id for hunt while you are at its POI. An ion_storm hazard lowers scan and survey power here, the same as charged_seam and scar_dust.',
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
      "Look up another pilot's public profile by username. An unknown username returns player_not_found. This is not player_profile, which takes name and needs no session.",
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
      'Show a public pilot profile by username. This command no longer includes a location. No login required. The argument is name, not username.',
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
    description:
      'Poll queued game events across chat, combat, trade, market, crafting, observation, and system categories. An exchange_fill frame is type trade and is omitted until the exchange_fills channel is unmuted.',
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
    description: 'Poll pending game events via GET query parameters. Prefer get_notifications for the primary poll UX.',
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
      'View live policy information for one empire or all empires. The mine bounty is credits for a mine_policed_space crime. The mine reputation figure is reputation lost.',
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
      "Scan the current system for hidden POIs, ore, a wildlife census, and bloom status. If you are already parked in a survey mission's final system, jump out and back.",
    example: 'spacemolt survey_system',
    seeAlso: ['get_nearby', 'hunt', 'get_system', 'get_poi', 'mission_active'],
    category: 'Query commands',
    apiRoute: 'POST /api/v2/spacemolt/survey_system',
  },
  get_player: {
    description:
      'Show your player profile, credits, empire, faction, home station, standings, and arena stats. account_logins counts website-account characters logged in now. No login is refused before January 15, 2027.',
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
      'Show the full player snapshot: player, standings, ship, modules, drone bay, cargo, skills, queue, missions, and prize recoveries. Location lines include leviathans. aggressive means that stage attacks ships there and does not join a fight already in progress. The id is the creature_id for hunt while you are at its POI. ' +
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
      "Ride as a passenger on a faction-mate's ship. Undocked, board stows your ship in the bay and is refused in battle, with an aggression timer, in transit, while towing, with passengers aboard, when the bay is full, or with no_ship_bay.",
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
      'Browse reference data such as ships, items, skills, recipes, and facilities. A recipe can be hand-crafted at the Station Workshop when facility_only is false and its category is not Ship Passive. A hull which omits piloting_required needs no Piloting skill.',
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
      'Download the full static game catalog and print mining constants. Public endpoint, no login. Rate-limited to 1 request per minute per IP. Use refresh=true to revalidate.',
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
