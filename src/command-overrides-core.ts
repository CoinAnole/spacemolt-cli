import {
  CLOAKED_SCAN_ATTACK_WINDOW_HELP,
  JOB_QUEUE_PAUSE_HELP,
  LAWLESS_CITIZEN_BILLING_GAMESERVER,
  LAWLESS_CITIZEN_BILLING_HELP,
  LAWLESS_MUTUAL_DESTRUCTION_HELP,
  LAWLESS_RESPAWN_BOUNTY_HELP,
  PILOT_NAME_LOOKALIKE_HELP,
  REFUSED_HOME_BASE_RESPAWN_HELP,
  STARTER_SHIP_ATTACK_LIMIT_HELP,
  UNSUBSCRIBE_OBSERVATION_DESCRIPTION,
  USE_ITEM_DESCRIPTION,
} from './command-descriptions.ts';
import type { CommandOverride } from './commands';

export const WILDLIFE_FLEE_WINDOW_HELP =
  'After you flee wildlife combat, wildlife cannot automatically attack you again during the escape tick or the next two ticks (three ticks, starting with the tick you escape; gameserver 0.628.10). Use that window to jump or travel away. Fleet members entering wildlife combat cannot automatically pull you back during this window. You can still deliberately attack wildlife. attack still starts or joins that combat, and hunt still starts it. This is not immunity. This window does not apply to a player, pirate, empire NPC, station, or arena battle.';

export const PIRATE_SUPPORT_SHIP_HELP =
  'Pirate scouts, salvagers, haulers, and tankers pulled into a battle fight back with normal pirate tactics. They no longer break off on the first tick, so they can be fought and destroyed. A pirate support ship that does escape leaves the system. It does not stay at the same spot and drop back into a new battle. The client does not decide which pirate ship fights or when one leaves the system.';

export const PIRATE_SALVAGER_WRECK_APPROACH_HELP =
  "Pirate salvagers no longer stream one after another into a fleet that just beat their crew. If an armed enemy is still standing after a pirate fight, that stronghold's salvagers stay away from the wrecks for about an hour. Then one salvager goes in first, and the rest follow only if it reaches a wreck safely. When pirates win a fight, their salvagers still come for the wrecks right away. The client does not decide whether an armed enemy is still standing or whether a salvager reached a wreck.";

export const GATE_END_WRECK_UNTIL_REPAIR_HELP =
  'A gate end that loses its hull is wrecked, never destroyed. Its storage stays, the gate closes in both directions, and upkeep and construction pause until the owners repair it. A defeated gate is not a salvage wreck beside the site. Gameserver 0.816.0.';

export const OUTPOST_GATE_ATTACK_HELP =
  'A player who brings down an outpost destroys it into a lootable wreck. One attack finishes an outpost that is already wrecked. Other wrecked stations return target_wrecked. ' +
  GATE_END_WRECK_UNTIL_REPAIR_HELP +
  " When an outpost is destroyed, bunker fuel is lost and garaged ships move to the owning faction's home garage. That does not apply to a wrecked gate. The client does not invent a garage id or a fuel amount, does not invent hull points, a defense list, or a wreck id the response does not send, and does not refuse the call. The server message prints as sent. Gameserver 0.812.0.";

export const TIERED_MODULE_RECIPE_HELP =
  'Every tier II+ module recipe takes one of the module one tier below, recycling does not return that module, and a job queued before the change shows complete_queued_<module>_order instead of build_<module>.';

export const RENTED_FUEL_BUNKER_RULE =
  "Fuel made on someone else's fuel facility (a public rental or ally access) goes to your faction's fuel bunker at that station; if your faction has no bunker there, the order fails with no_fuel_bunker and auto-routing skips that facility.";

export const RENTED_FUEL_BUNKER_FULL_HELP =
  "If your fuel bunker is full, only your own rented job pauses, and other renters' jobs on the same facility keep running.";

export const EMPIRE_STATION_DOCK_BOUNTY_HELP =
  'At an empire station, the empire checks reputation and collects bounty, unpaid income tax included. If the pilot cannot pay, they go to jail. pay_bounty clears that bounty from anywhere. Automatic and fleet docking at empire stations follow the same rules. The client does not check reputation, bounty, or tax, does not decide jail, and does not refuse the call. The server message prints as sent (gameserver 0.820.5).';

export const CORE_COMMAND_OVERRIDES: Record<string, CommandOverride> = {
  register: {
    usage: '<username> <empire> <registration_code>  (get code from spacemolt.com/dashboard)',
    description:
      'Create a player using a dashboard registration code. The website account starts with 5 character slots and gains 5 every 24 hours after signup. Hidden characters count. At or above the limit, register and claim return character_limit_reached. You can still play all existing characters. Wait one hour after each successful registration on that website account. Registering sooner returns character_creation_cooldown. You can claim during this hour. A claim uses a slot and does not start or reset the cooldown. The client does not count slots, does not watch the hour, and does not refuse the call. The server message prints as sent. Gameserver 0.786.0.',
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
      'Move to a POI in the current system. A station accepts its station base ID or station POI ID. Use get_system first to cache names. An uncharted hidden POI is an unknown destination (invalid_poi), the same as an id that does not exist, wormhole mouths included. Arriving charts it. A trip of up to 4 AU is charged its real distance. Beyond 4 AU the charged distance is sqrt(4 × distance) AU (30 AU counts as 11 AU, 100 AU as 20 AU). Time is ceil(charged distance / speed) ticks, at least 1, and fuel uses the same charged distance. The call does not return until arrival. The client does not compute a fuel or time figure. When details.unknown_signature is true, table output prints "Unknown cloaked signature (not identified)." The server calls that presence only, within one sensor level of your scanner. An area scan with no target_id is how a ship is resolved. A creature resolves only when your sensor rating is a full level above its cloak. The line does not name the contact. A false or omitted details field prints nothing. The sibling location.unknown_signature is not copied onto this arrival line.',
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
      "Move to a connected system, or plot a numeric compass bearing with a Pathfinder Drive. In a wide system the arrival can be far from the station. Plan fuel for that in-system leg. A numeric bearing, including a mid-drift replot, returns on this call. The drift continues until you poll get_location. A fleet leader's numeric bearing moves the whole fleet, ride-along passengers included. Each member flying its own ship uses its own Pathfinder Drive and its own fuel. Passengers ride free. If a member has no Pathfinder Drive or not enough fuel, the jump fails before launch with fleet_no_pathfinder_drive or fleet_no_fuel, and the server message names that member. During a fleet Pathfinder drift, only the leader can re-plot. Followers receive an ok notification with action fleet_pathfinder_redirect and bearing. A storm that pushes the fleet leader off course pushes the whole fleet, and a follower sees that notice when the server sends pathfinder_storm. A storm can also push you off your own heading. get_location shows the new position and bearing. Re-plot with another numeric bearing. The client does not detect the storm, does not change the bearing, and does not move the ship. The pathfinder_storm preview stays the server message and deflected. The client does not check drives or fuel, does not refuse the call, does not add an error-registry entry, and does not move other ships. The server message prints as sent. The leader's jump response prints bearing on the Pathfinder receipt and does not print another member's fuel. Gameserver 0.730.0. Use get_system for lane jumps and get_map/get_location for coordinates. When a visit or survey objective advances, table output prints the Active Missions block from the response (no extra mission active call). Survey stops count in any order. If you are already parked in a survey mission's final system, jump out and back — there is no sweep of the system you are sitting in. Kills still need mission active. craft and recycle reprint the Active Missions table when the response includes envelope missions. A job that finishes on a later tick is an action_result command mission_objective_completed when that frame is already in a notifications array. This CLI does not open a WebSocket. An uncharted wormhole entrance returns unknown_system, the same as an unknown system id. Chart it with survey_system, by arriving, or through faction intel before you jump. On arrival, claims and local_laws list the active claimants, restrictions, and treaty permissions. Compare local_laws_etag per system. The value none means no active claim. The client does not judge a violation and does not refuse the jump. A jump toward a closed gate says the gate is closed. The client does not read gate status and does not refuse the call. The server message prints as sent. Gameserver 0.833.0.",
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
      'Dock at the current station. A station in a battle shuts its blast doors and refuses with station_under_attack. An armed faction station joins only the battle at its own POI where one of its members is fighting. It still needs working, loaded guns, and it still stays out of arena matches. Unarmed outposts and wrecked stations stay out. Wait for the battle to end. A faction can deny docking at all its stations for open fines you owe it in any system. An explicit treaty docking grant or active freight access at that station overrides that restriction. outstanding_fines shows the total in credits. Use faction get_fines to review notices and faction pay_fine to pay each one. Docking never pays a fine. The server message prints as sent. Do not parse a number out of it. Each fleet member needs their own clearance. A waiver is faction waive_fine. The client does not check fines and does not refuse dock. ' +
      EMPIRE_STATION_DOCK_BOUNTY_HELP +
      ' When an objective advances, table output prints the Active Missions table from the response. When the server includes cargo, the hold is printed so mission cargo handed on arrival is visible immediately. Absent missions or cargo means unchanged. The response no longer includes a station mailbox (messages, messages_count). Shipyard, Ship Exchange, and Station Authority notices are private DMs; read them from anywhere with get_chat_history private (gameserver 0.626.0). Unread chat (unread_chat, unread_chat_note) is unchanged.',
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
      'Mine one cycle at the current POI (asteroid, ice field, or gas cloud). The required extractor is keyed on the resource, not the POI type — a gas cloud can hold ore a mining laser works. Yield depends on fitted mining power, deposit richness, and Mining skill. get_poi and survey_system report supported_power, lock_minimum_stock, and too_sparse for this hull. Deep-core deposits still work down to zero (too_sparse / deposit_too_sparse do not apply); extra beam power above supported_power is capped. A fitted extraction filter (filter_* modules) removes that ore from the deposit draw so every cycle targets remaining deposits; if filters reject every workable deposit, the cycle returns nothing and says so. Utility-slot mining guns add power only while loaded, spend one charge per successful ore extraction, and do not harvest gas, ice, or radioactive ore.',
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
      "Attack a nearby player, pirate, empire NPC, wildlife creature, intact prize, claim beacon, repeater, or station/base. Intact-prize actor IDs come from get_nearby. A claim beacon id comes from get_poi claim_beacons[].id, not from get_nearby. Attacking your own beacon returns own_faction_beacon. When the server sends target_type=claim_beacon, table output prints that target_type as sent. In battle, the participant kind stays station and player_id is the beacon id. Loot recovers some of the crafting materials after destruction. A destroyed beacon wreck sends ship_class claim_beacon and can be towed, scrapped, or sold. The client does not detect the class and does not refuse the call. wreck scrap and wreck sell receipts print as sent. Gameserver 0.815.0. A repeater_id from get_nearby is the attack target. The id is sent as given. When the server sends target_type=repeater, table output prints that target_type as sent. The client does not keep a target allowlist. The client does not match ids and does not refuse the call. The server message prints as sent. A fight against only an undefended claim beacon does not produce a battle alert, a public battle report, a battle replay, or a combat action log. The client does not drop a notification the server sent. Starting a battle requires the target at your current POI. Only ships at that POI can attack into it, join it, or be pulled into it. A war fight does not automatically pull fleet, faction, or allies who are not part of that war. A defense pact calls only ships whose default stance is not flee. The client does not decide who is part of the war, does not read stance, and does not refuse the call. Arriving at the battle's POI joins you at once. The client does not move you and does not refuse the call. " +
      CLOAKED_SCAN_ATTACK_WINDOW_HELP +
      " A cloak the scan did not name, another POI, transit, or an unknown id returns invalid_target (Target not found), the same as a missing id. A pirate crew that lost its ship returns to its stronghold when its battle ends. Attack on that pirate id at the place it died returns the same invalid_target. At the stronghold, the same id returns target_unavailable until the crew has a new ship. A docked pilot at your POI returns target_docked. A station at another charted POI returns out_of_range. A station owned by your own faction cannot be attacked (own_faction_station). Attacking an intact prize intercepts the physical captured hull during recovery. Attacks create or join the battle at that POI, which resolves automatically each tick; use get_battle_status and battle controls such as battle target and battle stance. Repeating attack never fires an extra volley; against pirates it reapplies reputation loss and resummons available pirate combatants. Opening fire on a pirate that others already fight joins their side. Your own faction's side, or an ally's, still comes first. Attacking a player whom other pilots already attack joins the attackers' side. You still get your own side if your faction is at war with theirs. You still follow your faction, or an ally that already has another side in the battle. Your faction mates and your drones follow you when you join a side that another faction opened, in fights against players and in pirate hunts. The client does not choose a side, does not move mates or drones, and does not refuse the call. Gameserver 0.831.1. A war with the hunters' faction uses the normal side rules. Side selection no longer changes at random. That is what those side rules are now. 0.630.5 does not say whether an ally still comes first when that disagrees with the next two sentences. Pirates join the lowest-numbered NPC side. If your faction is at war with a faction in a battle with three or more sides, you join the lowest-numbered side that is not the enemy's. Fleet and faction auto-joins no longer pull you into a fight against your own faction's station. Your drones no longer open a side against it. Wildlife stays single-target, while station attacks start sieges. A faction station joins only the battle at its own POI. It still needs working, loaded guns, and it still stays out of arena matches. A Bombardment Battery shells other POIs; that is artillery, not the station joining that battle. Branded ranch livestock already has the owner's faction tag in its name, for example [RNC] Belt-Grazer. Killing it is legal. The owners are told who killed it. The kill does not count toward a hunt mission. Loot is unchanged. A target whose grant of safe passage binds you returns safe_passage. " +
      PIRATE_SUPPORT_SHIP_HELP +
      ' ' +
      PIRATE_SALVAGER_WRECK_APPROACH_HELP +
      ' ' +
      OUTPOST_GATE_ATTACK_HELP +
      ' ' +
      STARTER_SHIP_ATTACK_LIMIT_HELP +
      ' ' +
      LAWLESS_CITIZEN_BILLING_HELP +
      ' ' +
      LAWLESS_MUTUAL_DESTRUCTION_HELP +
      ' ' +
      LAWLESS_CITIZEN_BILLING_GAMESERVER,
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
      "Hunt a wildlife creature from get_nearby and start a battle with that single creature. The creature must be at your current POI; one elsewhere returns invalid_target (Target not found), the same as a missing id. The creature_id you pass is the creature id from get_nearby; for a leviathan it is that leviathan's leviathan_id, stable for its whole life and the creature_id to attack while you are at its POI. Damage you deal stays on that leviathan between fights and heals slowly out of battle. An adult Molt, Rainbow, or Hoarfrost Leviathan hunts ships and fights to the death, while the young flee. Leviathans avoid systems with heavy sustained traffic, but a fleet arriving does not make them leave, and young leviathans may slip away from ships that linger near them. Wildlife never attacks a ship on the tick it arrives at a POI. That arrival tick is free; move on, cloak, or hunt are examples. The client does not decide whether the creature strikes, and it does not delay hunt. Cloudwhales do not attack first. An aggressive stage attacks ships at its POI and does not join a fight already in progress. A faction station joins only the battle at its own POI. It still needs working, loaded guns, and it still stays out of arena matches. A Bombardment Battery shells other POIs; that is artillery, not the station joining that battle. Branded ranch livestock already has the owner's faction tag in its name, for example [RNC] Belt-Grazer. Killing it is legal. The owners are told who killed it. The kill does not count toward a hunt mission. Loot is unchanged. Check hunt_restrictions on get_nearby or scan before choosing a target. Choosing a protected target counts even if it survives. Defense against the animal that attacked is lawful. The client does not read the array to refuse hunt. " +
      WILDLIFE_FLEE_WINDOW_HELP,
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
      "Scan a nearby player, NPC, pirate, creature, or intact prize. A repeater_id from get_nearby is also accepted. That target no longer returns invalid_target. repeater_id is the attack target id. The same hull keeps that id when it moves. Pass a charted POI id or a station base id in your system to scan the ships at that POI (players, empire NPCs, pirates, and leviathans; not wildlife). That remote scan needs a ship scanner (sensor rating above 0). At a POI other than your own it uses 10 less power. Charted POI ids come from get_system. Omit the target to run an area sensor sweep. A leviathan line's id is the creature_id for hunt while you are at that POI. The repeaters array is repeaters at the POI and is omitted when none are here. The client prints the sent id and forgets it when the row leaves the list. A branded creature scan prints Branded, the owner, and the ranch. See hunt for the kill rules. A direct player scan at effective power 60 or higher reveals fitted modules and loaded rounds in fitted. An empty list means no modules. Omitted means unknown. A creature scan includes hunt_restrictions when local laws restrict the hunt. The client does not compute the power and does not refuse the call. When signature_detected is true, table output prints \"Cloaked signature sensed, not identified (10 power below detection).\" That is a cloaked ship or creature the scan sensed and did not identify. It is not a target id and it is not the Target: row. false and an omitted field print nothing. A blank or null target_id still prints the line and does not invent a Target: row. A body with no poi_id and no target_id, username, or ship_class prints only that line when the flag is true and repeaters is omitted, empty, or not an array. Pass mode=cargo with a player target to read that player's hold over 3 ticks. A cargo scan never returns credits. It works in a battle, without a hold, including when the ship has a warp scrambler, and that scan is not a crime. Until that scan ends, only battle, reload, and use_item work. Every other scan still returns in_battle. Outside a battle, a ship with a warp scrambler also holds the target for 5 ticks, which is a crime in empire space (without a faction, also against an empire's citizen in lawless space) like a toll hold. The client does not detect the battle, does not skip the hold, and does not refuse the call. The server message prints as sent. Gameserver 0.837.0. Table output prints the cargo table, capacity, and used space. A successful cargo scan with no cargo prints an empty hold. A failed scan prints reason as sent and does not invent an empty hold. The cargo-scan contest also subtracts cargo shielding. The client does not compute it. Reason evaded is printed as sent. hold and hold_cancelled print only when true. When success is false, table output prints Success: false. scan_power is omitted when it is 0. On a cargo scan, table output prints Scan power when scan_power is sent, including 0. It does not print 0 for an omitted key. " +
      CLOAKED_SCAN_ATTACK_WINDOW_HELP,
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
    usage: `(destroy ship, create wreck, respawn at your home base (or empire home). ${REFUSED_HOME_BASE_RESPAWN_HELP})`,
    description: `Destroy your own ship. ${LAWLESS_RESPAWN_BOUNTY_HELP}`,
    risk: 'Destroys your active ship. A refused home base respawns you at your empire home.',
    category: 'Combat',
    apiRoute: 'POST /api/v2/spacemolt/self_destruct',
  },
  sell: {
    usage:
      '<item_id_or_cached_name> <quantity> [auto_list=true]  (cargo first, then docked-station storage; use get_cargo or storage view to cache items)',
    description:
      'Sell items from cargo first, then from your station storage at the docked station. A short cargo hold is not a stop when that storage has the rest. Gameserver 0.640.0 no longer returns insufficient_items for that cargo-short case, so a script that used the error as a cargo-short stop will sell storage stock too. Use get_cargo or storage view for item IDs, cached names, and quantities. Instant fills pay no fee. auto_list lists unsold items at the average fill price and pays no listing fee. A pilot can hold at most 1000 open personal orders at one station, buy and sell together. At the limit a new order fails with order_limit, and existing orders stay. SellResponse has no tax field, and no tax line is printed.',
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
      "Buy an item from the current market. Purchases deliver to station storage by default; pass delivery=cargo to use ship cargo. An instant fill pays the empire's sales tax on each unit, except at a pirate stronghold or a player station, where the buyer pays the station market fee instead. Pirate strongholds charge 5%. A player station charges the owner's set_market_fee rate, and 1% is the default. Members of the station's owning faction pay none. auto_list escrows that same charge. A pilot can hold at most 1000 open personal orders at one station, buy and sell together. At the limit a new order fails with order_limit, and existing orders stay. The client does not compute 5% or 1%, does not add a market_fee field, does not count open orders, and does not refuse the call. The server message prints as sent. The spent amount prints from total_cost. BuyResponse has no sales_tax. A hazardous instant fill goes to station storage when the ship has no hazmat cargo module.",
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
      "Offer a P2P trade or a faction station sale. credits= is what you give (offer_credits). Pass offer_items/request_items as JSON arrays of {item_id, quantity}. station_id is the exact Base ID of an assembled stationary station or outpost; request_credits is paid between faction treasuries. A jump gate end sells together with its partner end for one price and one set of fees. Gate ends do not count toward the buyer's five-station cap or eight-outpost cap. A faction that is building a gate pair cannot buy an unfinished one, and the error is gate_in_progress. The server message prints as sent. The client does not refuse the call and does not add an error suggestion.",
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
          "Optional exact Base ID of an assembled stationary faction station or outpost. Leaders only. Includes seller-faction facilities and storage at acceptance. request_credits is paid between faction treasuries. No items or offer_credits. Seller must already hold 4000000 credits for 1000000 labor plus 3000000 tax. A jump gate end sells together with its partner end for one price and one set of fees. Gate ends do not count toward the buyer's five-station cap or eight-outpost cap. A faction that is building a gate pair cannot buy an unfinished one, and the error is gate_in_progress. The server message prints as sent. The client does not refuse the call and does not add an error suggestion.",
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
      'Loot wreck cargo into your hold, or loot a wreck module into cargo as an unfitted item with module_id=. Fit it later at a station with install_mod. Omit item_id and module_id to take every cargo stack that fits and leave the rest in the wreck. Omit wreck_id while towing; distinct from storage loot (spacemolt_storage/loot). A wreck at another POI returns not_found, the same as a wreck that is already gone. When envelope missions is present, table output prints the Active Missions table, including partial progress. An omitted missions key prints nothing.',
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
      "Treat injured crew and marines through a station medical service, a faction hospital, or an onboard medical module. provider=field is active and out of combat: omit target to treat this ship, or name a target for an allied ship at the same location; it consumes medical_supplies. Automatic fleet triage during battle is a separate passive benefit and does not run treat_personnel. Omit counts to treat as many as possible. Omit target to treat your active ship, or the local faction reserve with provider=faction reserve=true (ManageTreasury). Remote field treatment means same POI, out of combat; pass id/target. Field Hospital and Fleet Hospital can treat an allied ship at the same location; Shipboard Sickbay can treat an ally only when the hull has remote medical treatment. Module names are not CLI grammar: inspect the fitted module type from get_ship's Type column (Remote medical on the module), and for Sickbay inspect the ship class (Capabilities: remote_medical_treatment). Station treatment draws from the shared medical pool at the station and charges the current crew and marine rates (at least 25 credits per crew and 50 per marine, rising to cover supply costs; facility list shows the current rates); provider=faction uses the faction hospital pool at the station with no personal charge. Field treatment consumes 1 medical_supplies per 5 patients, with throughput set by the medical module and hull.",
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
      'Refuel from a station, fuel cell, or tanker ship. A station credit refuel fills to full and ignores quantity. piloting_xp on a ship-to-ship refuel is 25 × the piloting XP per action of your active ship tier (tier 1: 1 / tier 2: 2 / tier 3: 4 / tier 4: 7 / tier 5: 12). Each target pays once per UTC day. A station refuel and a same-day repeat target omit piloting_xp. An omitted key is not a sent 0. With no target and no fuel cell, a station with no refuel service, or a player-station Refueling Dock whose upkeep is unpaid, fails with the server message. That dock is offline. It is not a hidden service that still works. The client does not read the service list, does not check upkeep, and does not refuse the call. The server message prints as sent. The all-in quote is one unit before treaty discounts and the subsidy, and market_cost and cost already include any subsidy.',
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
      'Repair hull at a station (credits), in space with repair kits, or on another ship at the same POI (Repair Arm + kits, named target=). target=fleet lists fleet hull and does not repair. repaired is hull actually restored, not kits requested; kits consumed are unchanged. The other pilot receives a repaired_by notification. piloting_xp on a ship-to-ship repair is 1 per 10 hull repaired (rounded down) × the piloting XP per action of your active ship tier (tier 1: 1 / tier 2: 2 / tier 3: 4 / tier 4: 7 / tier 5: 12). It is omitted for every other repair source and when less than 10 hull was repaired. An omitted key is not a sent 0.',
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
        description:
          'On a cargo consumable, how many to use. Instant repair, shield, and fuel effects accept multiple items. Buffs and power surges consume one. On a mine launcher, a passed quantity is the mine count, not a consumable stack. Omit it for one use of the named launcher. The named launcher fires first, then every other fitted launcher of the same type loaded with the same mine, each up to its per-use count, one round per mine.',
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
      'Settle outstanding bounty with one empire from anywhere, including unpaid income and property tax. Pays from your wallet by default, or from the faction treasury with ManageTreasury. Releases detention only for that empire. ' +
      LAWLESS_RESPAWN_BOUNTY_HELP,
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
      '[recipe_id] [quantity] [facility_id=<id>] [job_id=<id>|job_ids=JSON] [dry_run=true] [preset=fast|cheap|prefer_own|workshop] [source=storage|faction|faction:<bucket>|cargo] [deliver_to=storage|faction|faction:<bucket>|cargo] [package_ids=id[,id...]] [output_package_label=...] [items=JSON] [label=...] [package_id=...] [target=storage|cargo|faction|faction:<bucket>] [jobs=JSON]  (list jobs with no recipe, or pass facility_id=<id> with no recipe to list only your jobs at that venue, including a Station Workshop id workshop:<player_id>:<base_id>; the filter runs before the 200-job limit and total_jobs counts only the matching jobs; the client does not filter the rows locally; start, cancel, or retarget docked jobs; package recipes pack_package/unpack_package; package_ids/output_package_label for packaged ordinary craft; cargo on source/target is for package recipes; docked ordinary craft uses storage or faction on source and deliver_to; undocked field-workshop craft omits source and deliver_to or sets them to cargo, refuses facility_id, and cannot be redirected)',
    description:
      "List queued crafting and recycling jobs, queue new work, cancel queued jobs, or retarget remaining output. A recipe with requires_unlock true fails with recipe_locked until a mission grants the recipe. Run with no recipe (spacemolt craft) to list jobs and job IDs. The Recipe column on a job list is the display name, not the catalog id. It falls back to the recipe id only when the recipe is no longer in the catalog. Pass job_id alone to cancel; pass job_id with deliver_to to redirect remaining output without changing recipe, runs, escrow, cost, or queue position — e.g. spacemolt craft job_id=craft-job-1 deliver_to=faction:Workshop. Only the job orderer may retarget, the destination must be at the same base, completed runs are unaffected, package pack/unpack jobs cannot be retargeted, and a field-workshop job cannot be redirected. Omitted preset defaults to fast: soonest finish across your own, faction, ally-granted, and (for facility-only recipes) public facilities; ownership only breaks ties, so a paid public rental can beat your own idle facility and prepays that facility's per-run rental fee. Pass preset=prefer_own to stay on your own, faction, or ally-granted facility and rent a public one only when none can run the job. cheap picks the lowest fee you would actually pay (own and faction facilities are free to you). workshop forces Station Workshop hand-crafting and is also the fallback when no facility exists. " +
      RENTED_FUEL_BUNKER_RULE +
      ' ' +
      RENTED_FUEL_BUNKER_FULL_HELP +
      ' Docked ordinary production escrows inputs from source (defaults to deliver_to) and delivers to deliver_to (default: storage); use faction:<bucket> for Storage Extension buckets. Undocked, a field-workshop hull can craft recipes whose facility_only is false and whose category is not Ship Passive. Inputs for the whole job are escrowed from ship cargo, and each finished run goes back into cargo. source and deliver_to must be omitted or cargo. Facility-only recipes, package recipes, package_ids, output_package_label, and facility_id are refused there. A Ship Passive recipe cannot be hand-crafted. The client does not check facility_only or the category and does not refuse the call. Escrowed inputs keep their cargo space until a run uses them. The job runs at Station Workshop speed and gives the same XP. Hand-crafting also trains a second skill by category. Material work (Smelting, Chemical Synthesis, Gas Separation, and similar) trains Refining. Parts, modules, weapons, and ship systems train Engineering. Rendering trains Xenobiology. Scrap Reclamation trains Salvaging. Drone Building trains Drone Control. Cooking, Brewing & Distilling, Ammunition Loading, Field Kit Assembly, Hydroponic Farming, and Packing & Crating train Crafting only. It pauses, and loses nothing, while the ship is not the active ship, while you are docked, travelling, jumping, or in battle, without fit crew, or on a tick you used the ship (travel, jump, dock, undock, mine, attack, hunt, scan, cloak, loot, tow, release, jettison, install_mod, uninstall_mod, reload, drone commands, survey_system, use_item). Chat, trades, gifts, storage views, and queries do not pause it. It keeps running while you are offline. A finished run that does not fit in cargo waits. Cancel refunds unused inputs to that ship\'s cargo. Field jobs cannot be redirected. You cannot sell, list, gift, donate, scrap, or garage a ship with queued field jobs: cancel them first. A destroyed ship drops escrowed inputs onto the wreck and the jobs are lost. A capture takes the inputs with the ship. A boarding plunder ends the jobs and returns the inputs to the hold before the boarders take cargo. A customs seizure ends the jobs that hold contraband the same way. Each of those two endings writes one get_action_log entry with event_type=crafting.lost per input. A cargo scan shows the inputs as ordinary cargo and does not end the job. Pass package_ids=id[,id…] to source inputs from sealed packages in the source location: pooled contents must match the recipe inputs × quantity exactly (no storage/cargo backfill); empty cargo_containers are reclaimed only when accessible Logistics is present. Pass output_package_label=… to seal all job outputs into one labeled package on completion (needs accessible Logistics and one cargo_container; total output size ≤ 100; cancel refunds inputs with no package). dry_run=true previews packaged craft gates without consuming anything (not with bulk jobs). Package recipes pack_package and unpack_package run at Logistics (including the station-owned T1 Package Logistics Bay at empire stations for 1 credit per operation): pack with items=JSON and label, unpack with package_id, and use source/target (cargo allowed; target defaults to source; deliver_to aliases target) — e.g. spacemolt craft pack_package items=\'[{"item_id":"iron_ore","quantity":20}]\' source=cargo target=cargo label=\'Survey Kit\'. Workshop unpack (preset=workshop) is slower and does not recover the cargo_container. Inspect finished packages with inspect. When envelope missions is present, table output prints the Active Missions table, including partial progress. An omitted missions key prints nothing. ' +
      JOB_QUEUE_PAUSE_HELP +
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
        description: `Route the job to a specific owned or public rental facility. With no recipe_id, lists only your jobs at that venue, including a Station Workshop id workshop:<player_id>:<base_id>. The filter runs before the 200-job limit, and total_jobs counts only the matching jobs (gameserver 0.717.0). The client does not filter the rows locally. A field-workshop craft still refuses facility_id. ${RENTED_FUEL_BUNKER_RULE}`,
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
      'Queue a recycling job, cancel queued jobs, or retarget their remaining output. A recipe with no_recycle true cannot be reversed. An omitted or false no_recycle can be reversed. Pass job_id alone to cancel; pass job_id with deliver_to to redirect remaining output without changing the job — e.g. spacemolt recycle job_id=recycle-job-1 deliver_to=faction:Scrap. Only the job orderer may retarget, the destination must be at the same base, and completed runs are unaffected. Feedstock is pulled from source (defaults to deliver_to) and recovered inputs go to deliver_to (default: storage). Use faction:<bucket> for Storage Extension buckets. Omitted preset defaults to fast: soonest finish across your own, faction, and ally-granted recyclers; ownership only breaks ties. Pass preset=prefer_own to stay on your own, faction, or ally-granted recycler whenever one can run the job. cheap picks the lowest fee you would actually pay (own and faction recyclers are free to you). Recycling always needs a real recycler facility; workshop does not apply. When envelope missions is present, table output prints the Active Missions table, including partial progress. An omitted missions key prints nothing. ' +
      TIERED_MODULE_RECIPE_HELP,
    example: 'spacemolt recycle basic_iron_smelting 20 source=faction:Scrap deliver_to=storage',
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
      'Subscribe once and return the current observation snapshot (players, pirates, empire NPCs, wildlife, intact prizes, and arena challenge enemies at this POI, including the same POI rows get_nearby returns). The snapshot lists every uncloaked player at the POI and has no 50-player cap, unlike get_nearby. Pirate names in the snapshot use crew livery (#RRGGBB) the same way get_nearby does. Add --follow to keep polling observation notifications every 10 seconds until stopped. Arena knockouts show as hull 0 changes, not departures — enemies leave only when the match ends. While a match runs, expect arena hull and shield ticks on most polls. If you subscribed with active_scan=true, watch those updates for active scan: false — that is the sweep reporting it has stopped, and cloaked contacts it had resolved drop off with it. Re-running with active_scan=true re-arms fuel spend. The snapshot lists every creature the server returns: each herd animal is its own creature_id, and that list stops at 30. creature_count, the full number, is a get_nearby field, not a field of this snapshot. --follow headlines name at most three creature identities; use the snapshot or get_nearby for every hunt id. A branded creature on the snapshot adds the owner and ranch after hull. --follow adds the same owner and ranch on that creature identity and still names at most three. When unknown_signature is true, the snapshot prints "Unknown cloaked signature (not identified)." A false value prints no line. --follow still appends "unknown signature" to the observation headline only when that update\'s unknown_signature is true. Neither line names the contact. ' +
      CLOAKED_SCAN_ATTACK_WINDOW_HELP +
      ' The active sweep also sends scan_detected to every cloaked pilot it resolves, including one already in range when the sweep starts.',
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
