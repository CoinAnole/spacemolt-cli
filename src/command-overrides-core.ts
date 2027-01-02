import {
  PILOT_NAME_LOOKALIKE_HELP,
  UNSUBSCRIBE_OBSERVATION_DESCRIPTION,
  USE_ITEM_DESCRIPTION,
} from './command-descriptions.ts';
import type { CommandOverride } from './commands';

export const TIERED_MODULE_RECIPE_HELP =
  'Every tier II+ module recipe takes one of the module one tier below, recycling does not return that module, and a job queued before the change shows complete_queued_<module>_order instead of build_<module>.';

export const RENTED_FUEL_BUNKER_RULE =
  "Fuel made on someone else's fuel facility (a public rental or ally access) goes to your faction's fuel bunker at that station; if your faction has no bunker there, the order fails with no_fuel_bunker and auto-routing skips that facility.";

export const RENTED_FUEL_BUNKER_FULL_HELP =
  "If your fuel bunker is full, only your own rented job pauses, and other renters' jobs on the same facility keep running.";

export const EMPIRE_STATION_DOCK_BOUNTY_HELP =
  'At an empire station, unpaid bounty or income tax can jail you. pay_bounty clears it from anywhere.';

export const CORE_COMMAND_OVERRIDES: Record<string, CommandOverride> = {
  register: {
    usage: '<username> <empire> <registration_code>  (get code from spacemolt.com/dashboard)',
    description:
      'Create a player using a dashboard registration code. At or above the slot limit, register and claim return character_limit_reached. Registering sooner than one hour returns character_creation_cooldown.',
    example: 'spacemolt register myname solarian YOUR_REGISTRATION_CODE --profile myname',
    seeAlso: ['login', 'get_status'],
    category: 'Authentication',
    apiRoute: 'POST /api/v2/spacemolt_auth/register',
    positionals: ['username', 'empire', 'registration_code'],
    schemaExtensions: {
      username: {
        description:
          'Your unique username (3-24 chars: Latin letters, digits, spaces, underscores, hyphens, apostrophes, periods, exclamation marks, single-codepoint emoji. Other scripts and joined emoji are rejected.) A new username cannot be the same as a station id: combat commands resolve a name to a player before a station, so that name would hide the station. The check ignores case and matches the whole name only, so ordinary names that merely contain a station word are still accepted. ' +
          PILOT_NAME_LOOKALIKE_HELP,
      },
      empire: {
        description:
          'Your starting empire (solarian, voidborn, crimson, nebula, outerrim). Empires: solarian (balanced), voidborn (stealth/shields), crimson (combat), nebula (cargo), outerrim (speed).',
      },
    },
  },
  login: {
    usage: '<username> <password>',
    description: 'Authenticate and save credentials in the local session file.',
    example: 'spacemolt login myname <password> --profile myname',
    seeAlso: ['session', 'get_status'],
    category: 'Authentication',
    apiRoute: 'POST /api/v2/spacemolt_auth/login',
    positionals: ['username', 'password'],
  },
  login_token: {
    usage: '<token>',
    description: 'Authenticate with a short-lived login token from the play client.',
    category: 'Authentication',
    apiRoute: 'POST /api/v2/spacemolt_auth/login_token',
    positionals: ['token'],
  },
  logout: {
    usage: '',
    description: 'Clear saved credentials from the local session file.',
    example: 'spacemolt logout',
    seeAlso: ['login', 'session'],
    category: 'Authentication',
    apiRoute: 'POST /api/v2/spacemolt_auth/logout',
  },
  claim: {
    usage: '<registration_code>  (link existing player to your account)',
    category: 'Authentication',
    apiRoute: 'POST /api/v2/spacemolt_auth/claim',
    positionals: ['registration_code'],
  },
  travel: {
    usage: '<poi_id_or_cached_name>  (station: station base ID or station POI ID; get_system caches names)',
    description:
      'Move to a POI in the current system. A station accepts its station base ID or station POI ID. An uncharted hidden POI returns invalid_poi.',
    example: 'spacemolt travel earth',
    discoverWith: ['get_system', 'get_status'],
    seeAlso: ['get_system', 'get_location', 'jump'],
    category: 'Navigation',
    apiRoute: 'POST /api/v2/spacemolt/travel',
    positionals: ['target_poi'],
    aliases: {
      target_poi: 'id',
    },
  },
  jump: {
    usage: '<system_id_or_bearing>  (connected system ID/name, or numeric Pathfinder bearing)',
    description:
      "Move to a connected system, or plot a numeric compass bearing with a Pathfinder Drive. If a member has no Pathfinder Drive or not enough fuel, the jump fails with fleet_no_pathfinder_drive or fleet_no_fuel. An uncharted wormhole entrance returns unknown_system. If you are already parked in a survey mission's final system, jump out and back.",
    example: 'spacemolt jump 90',
    discoverWith: ['get_system', 'get_map', 'get_location', 'find_route'],
    seeAlso: ['get_system', 'get_map', 'get_location', 'travel', 'refuel', 'mission_active'],
    category: 'Navigation',
    apiRoute: 'POST /api/v2/spacemolt/jump',
    positionals: ['target_system'],
    aliases: {
      target_system: 'id',
    },
  },
  dock: {
    usage: '',
    description:
      'Dock at the current station. A station in a battle shuts its blast doors and refuses with station_under_attack. ' +
      EMPIRE_STATION_DOCK_BOUNTY_HELP,
    example: 'spacemolt dock',
    discoverWith: ['get_status', 'get_system'],
    seeAlso: [
      'undock',
      'get_status',
      'market_view',
      'get_battle_status',
      'mission_active',
      'get_cargo',
      'get_chat_history',
    ],
    category: 'Navigation',
    apiRoute: 'POST /api/v2/spacemolt/dock',
  },
  undock: {
    usage: '',
    description: 'Leave the current station.',
    example: 'spacemolt undock',
    discoverWith: ['get_status'],
    seeAlso: ['dock', 'travel', 'get_system'],
    category: 'Navigation',
    apiRoute: 'POST /api/v2/spacemolt/undock',
  },
  search_systems: {
    usage: '<query>  (case-insensitive partial match on system names)',
    category: 'Navigation',
    apiRoute: 'POST /api/v2/spacemolt/search_systems',
    positionals: ['query'],
    aliases: {
      query: 'text',
    },
  },
  find_route: {
    usage: '<system_id>  (system ID, POI ID, or station base ID or station POI ID)',
    category: 'Navigation',
    apiRoute: 'POST /api/v2/spacemolt/find_route',
    positionals: ['target_system'],
    aliases: {
      target_system: 'id',
    },
  },
  mine: {
    description:
      'Mine one cycle at the current POI. Deep-core deposits still work down to zero. If filters reject every workable deposit, the cycle returns nothing.',
    example: 'spacemolt mine',
    discoverWith: ['get_status', 'get_system', 'get_poi'],
    seeAlso: ['get_cargo', 'sell', 'get_poi', 'survey_system', 'catalog'],
    category: 'Mining',
    apiRoute: 'POST /api/v2/spacemolt/mine',
  },
  attack: {
    usage:
      '<target_id>  (player, pirate, empire NPC, wildlife, intact prize, claim beacon, repeater_id from get_nearby, or station/base)',
    description:
      'Attack a nearby player, pirate, empire NPC, wildlife creature, intact prize, claim beacon, repeater, or station. Attacking your own beacon returns own_faction_beacon. A missing target returns invalid_target. A station owned by your faction returns own_faction_station. A target whose grant of safe passage binds you returns safe_passage.',
    example: 'spacemolt attack <target_id>',
    discoverWith: ['get_nearby', 'get_status'],
    seeAlso: ['get_nearby', 'hunt', 'scan', 'get_battle_status', 'battle_target', 'battle_stance'],
    category: 'Combat',
    apiRoute: 'POST /api/v2/spacemolt/attack',
    positionals: ['target_id'],
    aliases: {
      target_id: 'id',
    },
  },
  hunt: {
    usage: '<creature_id>',
    description:
      'Hunt a wildlife creature from get_nearby and start a battle with that single creature. A creature elsewhere returns invalid_target. For a leviathan, pass its leviathan_id.',
    example: 'spacemolt hunt <creature_id>',
    discoverWith: ['get_nearby', 'survey_system'],
    seeAlso: ['get_nearby', 'scan', 'get_battle_status'],
    category: 'Combat',
    apiRoute: 'POST /api/v2/spacemolt/hunt',
    positionals: ['creature_id'],
  },
  scan: {
    usage:
      '[target_id]  (player, NPC, pirate, creature, intact prize, repeater_id from get_nearby, charted POI id, or station base id; omit to sweep your location for cloaked ships)',
    description:
      "Scan a nearby player, NPC, pirate, creature, or intact prize, or omit the target for an area sweep. Pass a charted POI id to scan ships there. Pass mode=cargo to read a player's hold. A repeater_id from get_nearby no longer returns invalid_target.",
    example: 'spacemolt scan',
    discoverWith: ['get_nearby'],
    seeAlso: ['hunt', 'attack', 'get_ship', 'get_system'],
    category: 'Combat',
    apiRoute: 'POST /api/v2/spacemolt/scan',
    positionals: ['target_id'],
    aliases: {
      target_id: 'id',
    },
    schemaExtensions: {
      id: {
        description:
          'Player ID/username, NPC ID/name, wildlife creature ID, or intact-prize actor ID to scan. Prize actor IDs come from get_nearby. A charted POI ID (or station base ID) in your system runs a remote POI scan of every ship there; it needs a ship scanner and loses 10 power away from your own POI. Omit to run an area sensor sweep that reveals cloaked ships at your location your scanner out-powers. A repeater_id from get_nearby is also accepted. That target no longer returns invalid_target. repeater_id is the attack target id. The same hull keeps that id when it moves.',
      },
    },
  },
  cloak: {
    category: 'Combat',
    apiRoute: 'POST /api/v2/spacemolt/cloak',
    positionals: ['enable'],
  },
  self_destruct: {
    usage: '(destroy ship, create wreck, respawn at your home base or your empire home)',
    description: 'Destroy your own ship. A refused home base respawns you at your empire home.',
    risk: 'Destroys your active ship. A refused home base respawns you at your empire home.',
    category: 'Combat',
    apiRoute: 'POST /api/v2/spacemolt/self_destruct',
  },
  sell: {
    usage:
      '<item_id_or_cached_name> <quantity> [auto_list=true]  (cargo first, then docked-station storage; use get_cargo or storage view to cache items)',
    description:
      'Sell items from cargo first, then from station storage at the docked station. auto_list lists unsold items at the average fill price and pays no listing fee. At the limit a new order fails with order_limit, and existing orders stay.',
    risk: 'Sells cargo first, then station storage at the docked station. auto_list may list the unsold quantity at the average fill price and pays no listing fee.',
    example: 'spacemolt sell iron 50',
    discoverWith: ['get_cargo', 'storage_view', 'market_view'],
    seeAlso: ['get_cargo', 'storage_view', 'market_view'],
    category: 'Trading',
    apiRoute: 'POST /api/v2/spacemolt/sell',
    positionals: ['item_id', 'quantity', 'auto_list'],
  },
  buy: {
    usage:
      '<item_id_or_cached_name> [quantity] [auto_list=true] [delivery=cargo|storage]  (defaults to station storage; use market view to cache items)',
    description:
      'Buy an item from the current market. Purchases deliver to station storage by default; pass delivery=cargo to use ship cargo. At the limit a new order fails with order_limit, and existing orders stay. A hazardous instant fill goes to station storage when the ship has no hazmat cargo module.',
    risk: 'Buys into station storage unless delivery=cargo. auto_list pays no listing fee and escrows sales tax or the station market fee.',
    example: 'spacemolt buy fuel 10 delivery=cargo',
    discoverWith: ['market_view', 'get_status'],
    seeAlso: ['market_view', 'storage', 'get_cargo'],
    category: 'Trading',
    apiRoute: 'POST /api/v2/spacemolt/buy',
    positionals: ['item_id', 'quantity', 'auto_list', 'delivery'],
    defaults: {
      deliver_to: 'storage',
    },
    aliases: {
      delivery: 'deliver_to',
    },
    schemaExtensions: {
      deliver_to: {
        type: 'string',
        enum: ['cargo', 'storage'],
        description:
          'Where to deliver purchased items. CLI default is storage (station storage, useful for large buys); use delivery=cargo to put items in ship cargo. A hazardous instant fill goes to station storage when the ship has no hazmat cargo module.',
      },
    },
  },
  trade_offer: {
    usage:
      '<player> [credits=N] [offer_items=JSON] [request_items=JSON] [request_credits=N] [station_id=BASE_ID]  (player trade or faction station sale; use get_trades for pending offers)',
    description:
      "Offer a P2P trade or a faction station sale. credits= is what you give (offer_credits). Pass offer_items/request_items as JSON arrays of {item_id, quantity}. station_id is the exact Base ID of an assembled stationary station or outpost; request_credits is paid between faction treasuries. A jump gate end sells together with its partner end for one price and one set of fees. Gate ends do not count toward the buyer's five-station cap or eight-outpost cap. A faction that is building a gate pair cannot buy an unfinished one, and the error is gate_in_progress.",
    example: `spacemolt trade_offer Marlowe offer_items='[{"item_id":"iron_ore","quantity":50}]' request_credits=1000`,
    seeAlso: ['get_trades', 'trade_accept', 'trade_decline', 'trade_cancel'],
    category: 'P2P Trading',
    apiRoute: 'POST /api/v2/spacemolt_transfer/trade_offer',
    positionals: ['target_id', 'credits'],
    aliases: {
      target_id: 'target',
      credits: 'offer_credits',
    },
    schemaExtensions: {
      station_id: {
        description:
          "Optional exact Base ID of an assembled stationary faction station or outpost. Leaders only. Includes seller-faction facilities and storage at acceptance. request_credits is paid between faction treasuries. No items or offer_credits. Seller must already hold 4000000 credits for 1000000 labor plus 3000000 tax. A jump gate end sells together with its partner end for one price and one set of fees. Gate ends do not count toward the buyer's five-station cap or eight-outpost cap. A faction that is building a gate pair cannot buy an unfinished one, and the error is gate_in_progress.",
      },
    },
  },
  trade_accept: {
    usage: '<trade_id>  (use get_trades to see offers)',
    category: 'P2P Trading',
    apiRoute: 'POST /api/v2/spacemolt_transfer/trade_accept',
    positionals: ['trade_id'],
  },
  trade_decline: {
    usage: '<trade_id>',
    seeAlso: ['get_trades'],
    category: 'P2P Trading',
    apiRoute: 'POST /api/v2/spacemolt_transfer/trade_decline',
    positionals: ['trade_id'],
  },
  trade_cancel: {
    usage: '<trade_id>',
    seeAlso: ['get_trades'],
    category: 'P2P Trading',
    apiRoute: 'POST /api/v2/spacemolt_transfer/trade_cancel',
    positionals: ['trade_id'],
  },
  wreck_loot: {
    usage:
      '[wreck_id] [item_id] [quantity] [module_id=…]  (omit wreck_id while towing; module_id= loots that module into cargo unfitted; fit later at a station with install_mod; use wreck list to see wrecks)',
    description:
      'Loot wreck cargo into your hold, or loot a wreck module into cargo unfitted with module_id=. A wreck at another POI returns not_found.',
    example: 'spacemolt wreck loot wreck-1 module_id=module-1',
    discoverWith: ['wreck_list'],
    seeAlso: ['storage_loot', 'wreck_list', 'install_mod'],
    category: 'Wrecks',
    apiRoute: 'POST /api/v2/spacemolt_salvage/loot',
    positionals: ['wreck_id', 'item_id', 'quantity', 'module_id'],
    schemaExtensions: {
      // OpenAPI item_id still says omit-to-loot-everything. Gameserver 0.628.3 does not.
      item_id: {
        description:
          'Cargo item ID to loot. Omit item_id and module_id to take every cargo stack that fits and leave the rest in the wreck.',
      },
      module_id: {
        description:
          'Module instance ID to loot into your cargo hold. Get module IDs from wreck list; fit it later at a station with install_mod.',
      },
    },
  },
  name_ship: {
    usage: '<name>  (set ship name, empty to clear)',
    category: 'Ship management',
    apiRoute: 'POST /api/v2/spacemolt_ship/rename_ship',
    positionals: ['name'],
  },
  list_ships: {
    usage: '(owned ships, locations, fitted module types, faction garage)',
    description:
      'List every ship you own and where each is parked, including fitted module type ids. Works from anywhere. Use get_ship <id> for the full fit of a parked, garaged, or carried hull.',
    example: 'spacemolt list_ships',
    seeAlso: ['get_ship', 'switch_ship', 'scrap_ship', 'faction_garages', 'storage_view'],
    category: 'Ship management',
    apiRoute: 'POST /api/v2/spacemolt_ship/list_ships',
  },
  switch_ship: {
    usage:
      "<ship_id>  (at a station: swap active ship or claim a faction-garage ship. Cargo moves to station storage, or stays aboard the parked ship when the station has no storage. A stored-ship swap does not require shipyard service. A garage claim needs no shipyard. A prestige hull in the garage can be claimed only by a member who qualifies: the member holds its personal achievement, the faction holds its faction achievement, or, for a leader-only hull, the member leads the faction; undocked at a faction-mate carrier: swap with your ship in the bay, and each ship keeps its cargo, modules, and crew. That swap is out of battle and has no aggression timer. A flight deck (Iron Fleet, Iron Tide) launches even during a battle: the fighter joins the carrier's side and stays in its fleet. Drones racked in a ship's drone bay stay with that ship)",
    category: 'Ship management',
    apiRoute: 'POST /api/v2/spacemolt_ship/switch_ship',
    positionals: ['ship_id'],
    aliases: {
      ship_id: 'id',
    },
  },
  recruit_personnel: {
    usage: '[crew=N] [marines=N]  (docked; at least one count must be positive)',
    description:
      'Hire from station pools; at least one of crew/marines must be positive (server-enforced). See get_guide boarding.',
    risk: 'Spends credits and draws from the station crew and marine pools.',
    example: 'spacemolt recruit_personnel crew=4 marines=2',
    discoverWith: ['get_status', 'get_ship', 'get_base'],
    seeAlso: ['treat_personnel', 'transfer_personnel', 'faction_personnel', 'get_guide'],
    category: 'Ship management',
    apiRoute: 'POST /api/v2/spacemolt_ship/recruit_personnel',
  },
  treat_personnel: {
    usage:
      '[target] [crew=N] [marines=N] [provider=station|field|faction] [reserve=true/false]  (omit target for self/reserve; allied at same POI for remote field; field is out of combat)',
    description:
      'Treat injured crew and marines through a station medical service, a faction hospital, or an onboard medical module. provider=field is out of combat and consumes medical_supplies. provider=faction reserve=true requires ManageTreasury.',
    risk: 'Spends credits or medical supplies. reserve=true mutates the faction reserve and requires ManageTreasury.',
    example:
      'spacemolt treat_personnel provider=station; spacemolt treat_personnel provider=field; spacemolt treat_personnel ally provider=field; spacemolt treat_personnel provider=faction reserve=true',
    discoverWith: ['get_status', 'get_ship', 'get_base'],
    seeAlso: ['recruit_personnel', 'transfer_personnel', 'repair', 'faction_personnel', 'inspect', 'get_guide'],
    category: 'Ship management',
    apiRoute: 'POST /api/v2/spacemolt_ship/treat_personnel',
    positionals: ['target', 'crew', 'marines', 'provider', 'reserve'],
    aliases: {
      target: 'id',
    },
    schemaExtensions: {
      provider: {
        description:
          'Treatment source. Omit to choose the appropriate local station or field provider automatically. station is the station medical pool; the charge is at least 25 credits per crew and 50 per marine and rises to cover supply costs, and facility list shows the current rates. field is active out-of-combat onboard treatment with medical_supplies; it is not automatic fleet triage. faction is the faction hospital pool at the station with no personal charge.',
      },
      id: {
        description:
          'Optional allied player ID or username for remote field treatment. The ally must be at the same location; the action is out of combat. Omit to treat your active ship or faction reserve. Field Hospital and Fleet Hospital can treat an ally; Shipboard Sickbay can treat an ally only when the hull has remote medical treatment. Confirm with inspect of the fitted module (Remote medical) or, for Sickbay, inspect of the ship class (Capabilities: remote_medical_treatment). get_ship Type column identifies the fitted module.',
      },
      reserve: {
        description:
          'Treat personnel in the local faction reserve. Requires provider=faction and ManageTreasury. The reserve is station-local logistics, not teleportation.',
      },
    },
  },
  transfer_personnel: {
    usage:
      '<target> [fit_crew=N] [fit_marines=N] [injured_crew=N] [injured_marines=N]  (allied player at same POI; out of combat)',
    description:
      'Transfer fit or injured crew and marines to an allied ship at the same POI. The donor must keep one fit crew.',
    risk: 'Moves personnel off your ship. The donor must keep one fit crew.',
    example: 'spacemolt transfer_personnel ally fit_crew=2',
    discoverWith: ['get_nearby', 'get_ship'],
    seeAlso: ['recruit_personnel', 'treat_personnel', 'faction_personnel', 'get_guide'],
    category: 'Ship management',
    apiRoute: 'POST /api/v2/spacemolt_ship/transfer_personnel',
    positionals: ['target', 'fit_crew', 'fit_marines', 'injured_crew', 'injured_marines'],
    aliases: {
      target: 'id',
    },
  },
  fit_preview: {
    usage:
      'modules=<JSON array of module type ids>  (not a positional; one id per fitted module; repeat an id to fit two; [] previews an empty ship)',
    example: 'spacemolt fit_preview modules=\'["pulse_laser_i","shield_booster_i","mining_laser_i"]\'',
    seeAlso: ['install_mod', 'uninstall_mod', 'get_ship'],
    category: 'Ship management',
    apiRoute: 'POST /api/v2/spacemolt_ship/fit_preview',
    positionals: [],
  },
  install_mod: {
    usage: '<module_id>  (module must be in cargo, use get_cargo to see)',
    category: 'Ship management',
    apiRoute: 'POST /api/v2/spacemolt/install_mod',
    positionals: ['module_id'],
    aliases: {
      module_id: 'id',
    },
  },
  uninstall_mod: {
    usage:
      '<module_id> [ship_id=...]  (omit ship_id for the active ship; stored ship while docked at its station; use get_ship to see installed modules)',
    category: 'Ship management',
    apiRoute: 'POST /api/v2/spacemolt/uninstall_mod',
    positionals: ['module_id'],
    aliases: {
      module_id: 'id',
    },
  },
  refit_ship: {
    usage: '(no arguments; dock at a shipyard)',
    seeAlso: ['get_ship', 'storage_view', 'storage_withdraw', 'install_mod'],
    category: 'Ship management',
    apiRoute: 'POST /api/v2/spacemolt_ship/refit_ship',
  },
  scrap_ship: {
    usage: '<ship_id>  (permanently destroy a stored ship)',
    description:
      'Permanently destroy a stored ship you no longer want. A ship with queued field workshop jobs is refused with field_jobs_queued: cancel them first.',
    risk: 'Permanently destroys a stored ship.',
    category: 'Ship management',
    apiRoute: 'POST /api/v2/spacemolt_ship/scrap_ship',
    positionals: ['ship_id'],
    aliases: {
      ship_id: 'id',
    },
  },
  refuel: {
    usage:
      '[fuel_cell_id [cell_count] | target=player|fleet quantity=units]  (station credit refuel fills to full; quantity applies only to fuel cells and transfers)',
    description:
      'Refuel from a station, fuel cell, or tanker ship. A station credit refuel fills to full and ignores quantity. Ship-to-ship refuel grants piloting_xp once per target per UTC day.',
    risk: 'Station credit refueling ignores quantity and fills the tank. quantity applies only to fuel cells or ship-to-ship transfers.',
    example: 'spacemolt refuel',
    discoverWith: ['get_status', 'get_cargo'],
    seeAlso: ['dock', 'get_status'],
    category: 'Ship management',
    apiRoute: 'POST /api/v2/spacemolt/refuel',
    positionals: ['id', 'quantity', 'target'],
  },
  repair: {
    usage: '[id] [quantity] [target=player|fleet]  (named target= only)',
    description:
      'Repair hull at a station, in space with repair kits, or on another ship at the same POI. target=fleet lists fleet hull and does not repair.',
    example:
      'spacemolt repair; spacemolt repair quantity=3; spacemolt repair target=Alice quantity=2; spacemolt repair id=hull_patch quantity=2',
    discoverWith: ['get_status', 'get_ship', 'get_nearby'],
    seeAlso: ['refuel', 'dock', 'get_ship', 'get_nearby'],
    category: 'Ship management',
    apiRoute: 'POST /api/v2/spacemolt/repair',
  },
  use_item: {
    usage: '<item_id> [quantity]  (consumables: repair_kit, shield_charge, emergency_warp_device, etc.)',
    description: USE_ITEM_DESCRIPTION,
    example: 'spacemolt use_item repair_kit; spacemolt use_item emergency_warp_device',
    discoverWith: ['get_cargo'],
    seeAlso: ['get_cargo', 'get_poi', 'get_battle_status', 'battle_stance'],
    category: 'Ship management',
    apiRoute: 'POST /api/v2/spacemolt/use_item',
    positionals: ['item_id', 'quantity'],
    schemaExtensions: {
      id: {
        description:
          'A consumable item id (e.g., repair_kit, shield_charge, emergency_warp_device), or the module instance id of a fitted mine launcher or mine clearer. A launcher or clearer call is undocked and out of combat only.',
      },
      quantity: {
        description: 'How many to use. On a mine launcher, a passed quantity is the mine count. Omit it for one use.',
      },
    },
  },
  set_home_base: {
    usage: '<base_id>  (set respawn point, requires cloning service)',
    category: 'Insurance',
    apiRoute: 'POST /api/v2/spacemolt_salvage/set_home',
    positionals: ['base_id'],
  },
  prepay_tax: {
    usage: '<amount>',
    description: 'Move wallet credits into the prepaid pool for your next personal tax assessment.',
    example: 'spacemolt prepay_tax 5000',
    seeAlso: ['get_tax_estimate', 'get_empire_info', 'pay_bounty'],
    category: 'Taxes',
    apiRoute: 'POST /api/v2/spacemolt/prepay_tax',
    positionals: ['amount'],
  },
  pay_bounty: {
    usage:
      '[id] [source=self|faction]  (second bare token is source, e.g. pay_bounty solarian faction; omit id when you owe exactly one empire; use source=faction if omitting id)',
    description:
      'Settle outstanding bounty with one empire from anywhere, including unpaid income and property tax. Pays from your wallet by default, or from the faction treasury with ManageTreasury.',
    example: 'spacemolt pay_bounty solarian faction',
    discoverWith: ['get_tax_estimate', 'get_status', 'get_empire_info'],
    seeAlso: ['get_tax_estimate', 'get_status', 'get_empire_info', 'prepay_tax'],
    category: 'Taxes',
    apiRoute: 'POST /api/v2/spacemolt/pay_bounty',
    positionals: ['id', 'source'],
    aliases: {
      empire: 'id',
      empire_id: 'id',
    },
  },
  craft: {
    usage:
      '[recipe_id] [quantity] [facility_id=<id>] [job_id=<id>|job_ids=JSON] [dry_run=true] [preset=fast|cheap|prefer_own|workshop] [source=storage|faction|faction:<bucket>|cargo] [deliver_to=storage|faction|faction:<bucket>|cargo] [package_ids=id[,id...]] [output_package_label=...] [items=JSON] [label=...] [package_id=...] [target=storage|cargo|faction|faction:<bucket>] [jobs=JSON]  (list jobs with no recipe, or pass facility_id=<id> with no recipe to list only your jobs at that venue, including a Station Workshop id workshop:<player_id>:<base_id>; the filter runs before the 200-job limit and total_jobs counts only the matching jobs; start, cancel, or retarget docked jobs; package recipes pack_package/unpack_package; package_ids/output_package_label for packaged ordinary craft; cargo on source/target is for package recipes; docked ordinary craft uses storage or faction on source and deliver_to; undocked field-workshop craft omits source and deliver_to or sets them to cargo, refuses facility_id, and cannot be redirected)',
    description:
      "List queued crafting and recycling jobs, queue new work, cancel queued jobs, or retarget remaining output. A recipe with requires_unlock true fails with recipe_locked until a mission grants the recipe. The Recipe column on a job list is the display name, not the catalog id. It falls back to the recipe id only when the recipe is no longer in the catalog. Docked ordinary production escrows inputs from source (defaults to deliver_to) and delivers to deliver_to (default: storage). Undocked, a field-workshop hull can craft recipes whose facility_only is false and whose category is not Ship Passive. source and deliver_to must be omitted or cargo. Facility-only recipes, package recipes, package_ids, output_package_label, and facility_id are refused there. A Ship Passive recipe cannot be hand-crafted. Escrowed inputs keep their cargo space until a run uses them. The job runs at Station Workshop speed and gives the same XP. Hand-crafting also trains a second skill by category. Material work (Smelting, Chemical Synthesis, Gas Separation, and similar) trains Refining. Parts, modules, weapons, and ship systems train Engineering. Rendering trains Xenobiology. Scrap Reclamation trains Salvaging. Drone Building trains Drone Control. Cooking, Brewing & Distilling, Ammunition Loading, Field Kit Assembly, Hydroponic Farming, and Packing & Crating train Crafting only. It keeps running while you are offline. A finished run that does not fit in cargo waits. Cancel refunds unused inputs to that ship's cargo. Field jobs cannot be redirected. You cannot sell, list, gift, donate, scrap, or garage a ship with queued field jobs: cancel them first. package pack/unpack jobs cannot be retargeted. spacemolt craft job_id=craft-job-1 deliver_to=faction:Workshop. Omitted preset defaults to fast. A paid public rental can beat your own idle facility. A boarding plunder ends the jobs and returns the inputs to the hold before the boarders take cargo. A customs seizure ends the jobs that hold contraband the same way. Each of those two endings writes one get_action_log entry with event_type=crafting.lost per input. A cargo scan shows the inputs as ordinary cargo and does not end the job. " +
      RENTED_FUEL_BUNKER_RULE +
      ' ' +
      RENTED_FUEL_BUNKER_FULL_HELP +
      ' ' +
      TIERED_MODULE_RECIPE_HELP,
    example: "spacemolt craft iron_plates 10 package_ids=pkg-1,pkg-2 output_package_label='Plate Pack'",
    discoverWith: ['catalog', 'storage', 'get_status', 'inspect'],
    seeAlso: ['recycle', 'catalog', 'storage', 'inspect', 'get_guide'],
    category: 'Crafting',
    apiRoute: 'POST /api/v2/spacemolt/craft',
    positionals: ['recipe_id', 'quantity'],
    arrayFields: ['package_ids'],
    schemaExtensions: {
      deliver_to: {
        type: 'string',
        description:
          "Docked ordinary craft output destination: 'storage' (default), 'faction', or 'faction:<bucket name or id>'. Pass with job_id to redirect an already queued job's remaining output. A field-workshop job accepts only cargo, or an omission, and cannot be redirected. For package recipes, deliver_to is accepted as an alias for target (which may also be cargo).",
      },
      source: {
        type: 'string',
        description:
          'Where inputs and labor/rental credits are pulled FROM. Docked ordinary craft: same values as deliver_to (storage, faction, or faction:<bucket>), defaults to deliver_to. Package recipes also accept cargo. Undocked on a field-workshop hull, inputs come from ship cargo and only cargo, or omitting source, is accepted.',
      },
      dry_run: {
        type: 'boolean',
        description:
          'Return a cost, routing, and ETA quote without queuing work or spending escrow. For packaged craft (package_ids / output_package_label), also previews exact-match, Logistics, cargo_container, single-package size, and destination-room gates. Not supported with bulk jobs.',
      },
      facility_id: {
        type: 'string',
        description: `Route the job to a specific owned or public rental facility. With no recipe_id, lists only your jobs at that venue, including a Station Workshop id workshop:<player_id>:<base_id>. The filter runs before the 200-job limit, and total_jobs counts only the matching jobs. A field-workshop craft still refuses facility_id. ${RENTED_FUEL_BUNKER_RULE}`,
      },
      id: {
        type: 'string',
        description: 'Recipe ID to craft. Inputs are escrowed when the job is queued.',
      },
      items: {
        type: 'array',
        description:
          'For pack_package: JSON array of {item_id, quantity} to pack (total unpacked size may not exceed 100).',
      },
      label: {
        type: 'string',
        description: 'For pack_package: player-visible package label.',
      },
      output_package_label: {
        type: 'string',
        description:
          'Seal ordinary craft outputs into one package with this label on completion (instead of loose deposit). Requires accessible Logistics and one cargo_container; total output size across all runs must be ≤ 100. Cancelling refunds inputs and produces no package.',
      },
      package_id: {
        type: 'string',
        description: 'For unpack_package: package instance ID to open.',
      },
      package_ids: {
        type: 'array',
        description:
          'Source ordinary craft inputs from these sealed packages (raw id or package:<id>) in the source location. Pooled contents must equal recipe inputs × quantity exactly — any shortage or overage is rejected before consumption (no storage/cargo backfill). Empty cargo_containers are reclaimed only when an accessible Logistics facility is present.',
      },
      target: {
        type: 'string',
        description:
          'For package recipes: output destination (storage, cargo, faction, or faction:<bucket>); defaults to source. deliver_to is accepted as an alias.',
      },
      jobs: {
        type: 'array',
        description:
          'Bulk mode JSON array of jobs, each with recipe_id, quantity, and optional facility_id, preset, deliver_to, source, or package fields (items, package_id, label, target).',
      },
      job_id: {
        type: 'string',
        description:
          'Queued crafting job to act on. Pass job_id alone to cancel it; pass job_id with deliver_to to retarget its remaining output without changing recipe, runs, escrow, cost, or queue position. Run spacemolt craft with no recipe to list job IDs.',
      },
      job_ids: {
        type: 'array',
        description: 'Queued crafting job IDs to cancel in bulk; run spacemolt craft with no recipe to list job IDs.',
      },
      preset: {
        type: 'string',
        enum: ['fast', 'cheap', 'prefer_own', 'workshop'],
        description:
          "Auto-routing preset. 'fast' (default) picks the soonest finish across your own, faction, ally-granted, and (for facility-only recipes) public facilities; ownership only breaks ties, so it can pick another player's public facility over your own idle one, and a public route prepays that facility's per-run rental fee. 'cheap' picks the lowest fee you would actually pay — your own and your faction's facilities are free to you, so they always win. 'prefer_own' keeps the job on your own (then faction, then ally-granted) facility and only rents a public one when you have none that can run it. With no facility at all, jobs hand-craft at the Station Workshop; 'workshop' forces hand-crafting even when you have a facility (for unpack_package: slower and does not recover the cargo_container).",
      },
      quantity: {
        type: 'integer',
        description: 'Number of output items to make. The server rounds up to whole production runs.',
      },
    },
  },
  recycle: {
    usage:
      '[recipe_id] [quantity] [job_id=<id>|job_ids=JSON] [dry_run=true] [preset=fast|cheap|prefer_own] [source=storage|faction|faction:<bucket>] [deliver_to=storage|faction|faction:<bucket>] [jobs=JSON]  (queue, cancel, or retarget lossy reverse production; split source/deliver_to to route feedstock and recovered inputs separately)',
    description:
      'Queue a recycling job. A recipe with no_recycle true cannot be reversed. An omitted or false no_recycle can be reversed. Recycling always needs a real recycler. workshop does not apply. Omitted preset defaults to fast. ' +
      TIERED_MODULE_RECIPE_HELP,
    example: 'spacemolt recycle job_id=recycle-job-1 deliver_to=faction:Scrap',
    discoverWith: ['catalog', 'facility_list', 'storage'],
    seeAlso: ['craft', 'catalog', 'storage', 'get_guide'],
    category: 'Crafting',
    apiRoute: 'POST /api/v2/spacemolt/recycle',
    positionals: ['recipe_id', 'quantity'],
    schemaExtensions: {
      deliver_to: {
        type: 'string',
        description:
          "Output destination: 'storage' (default), 'faction', or 'faction:<bucket name or id>'. Pass with job_id to redirect an already queued job's remaining output. Recycling never delivers to cargo.",
      },
      source: {
        type: 'string',
        description:
          'Where feedstock and labor/rental credits are pulled FROM. Same values as deliver_to; defaults to deliver_to.',
      },
      dry_run: {
        type: 'boolean',
        description: 'Return a feedstock, fee, venue, and ETA quote without queuing recycling work.',
      },
      facility_id: {
        type: 'string',
        description: 'Route the job to a specific recycler facility.',
      },
      id: {
        type: 'string',
        description: "Recipe ID to recycle. The recycler consumes the recipe's output items from station storage.",
      },
      jobs: {
        type: 'array',
        description:
          'Bulk mode JSON array of recycling jobs, each with recipe_id, quantity, and optional facility_id, preset, deliver_to, or source.',
      },
      job_id: {
        type: 'string',
        description:
          'Queued recycling job to act on. Pass job_id alone to cancel it; pass job_id with deliver_to to retarget its remaining output without changing anything else about the job. Run spacemolt craft with no recipe, or facility_job_list, to find IDs.',
      },
      job_ids: {
        type: 'array',
        description:
          'Queued recycling job IDs to cancel in bulk; run spacemolt craft with no recipe, or facility_job_list, to find IDs.',
      },
      preset: {
        type: 'string',
        enum: ['fast', 'cheap', 'prefer_own'],
        description:
          "Auto-routing preset. 'fast' (default) picks the soonest finish across your own, faction, and ally-granted recyclers; ownership only breaks ties. 'cheap' picks the lowest fee you would actually pay — your own and your faction's recyclers are free to you, so they always win. 'prefer_own' keeps the job on your own (then faction, then ally-granted) recycler whenever one can run it. 'workshop' doesn't apply — recycling always needs a real recycler facility.",
      },
      quantity: {
        type: 'integer',
        description:
          "Number of the recipe's output items to feed into the recycler, rounded up to whole recycling runs.",
      },
    },
  },
  subscribe_observation: {
    category: 'Exploration',
    apiRoute: 'POST /api/v2/spacemolt/subscribe_observation',
    usage: '[active_scan=true/false]',
    description:
      'Subscribe once and return the current observation snapshot at this POI. Add --follow to keep polling observation notifications. If you subscribed with active_scan=true, a later active scan false means the sweep has stopped.',
    example: 'spacemolt subscribe_observation active_scan=true --follow',
    discoverWith: ['get_nearby', 'get_system'],
    seeAlso: ['unsubscribe_observation'],
  },
  unsubscribe_observation: {
    category: 'Exploration',
    apiRoute: 'POST /api/v2/spacemolt/unsubscribe_observation',
    description: UNSUBSCRIBE_OBSERVATION_DESCRIPTION,
    discoverWith: ['subscribe_observation'],
    seeAlso: ['subscribe_observation'],
  },
};
