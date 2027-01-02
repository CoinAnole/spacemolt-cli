import {
  LAWLESS_CITIZEN_BILLING_GAMESERVER,
  LAWLESS_CITIZEN_BILLING_HELP,
  REPEATER_WRECK_SCRAP_TOW_HELP,
  SHIPYARD_SUPPLY_MISSION_END_HELP,
  STARTER_SHIP_ATTACK_LIMIT_HELP,
} from './command-descriptions.ts';
import {
  PIRATE_SALVAGER_WRECK_APPROACH_HELP,
  PIRATE_SUPPORT_SHIP_HELP,
  WILDLIFE_FLEE_WINDOW_HELP,
} from './command-overrides-core';
import type { CommandOverride } from './commands';

export const BATTLE_SHIPYARD_COMMAND_OVERRIDES: Record<string, CommandOverride> = {
  arena_status: {
    description:
      "Show your arena lobby: whether your current POI hosts arena matches, lifetime wins/losses/knockouts, any incoming or outgoing challenge, the arena battle you are in, live NPC-challenge match state (elapsed ticks, ticks remaining, enemies and waves remaining, objective) when you are in one, and today's arena XP per skill against the daily cap.",
    example: 'spacemolt arena status',
    seeAlso: ['arena_challenge', 'arena_accept', 'arena_challenges', 'arena_fight', 'get_battle_status', 'get_nearby'],
    category: 'Battle',
    apiRoute: 'POST /api/v2/spacemolt_arena/status',
  },
  arena_challenge: {
    usage: '<player> [max_side_size=N]  (0 = every eligible fleet member at the arena joins; 1 = solo duel)',
    description:
      'Challenge a pilot at your arena POI to consequence-free combat on the normal battle engine. Both sides must stay undocked at the arena until the challenge is answered; only one pending challenge per player. Ships, crew, and drones are restored after the match.',
    example: 'spacemolt arena challenge Kestrel max_side_size=1',
    discoverWith: ['get_poi', 'get_nearby', 'arena_status'],
    seeAlso: ['arena_status', 'arena_cancel', 'arena_accept'],
    category: 'Battle',
    apiRoute: 'POST /api/v2/spacemolt_arena/challenge',
    positionals: ['player'],
    aliases: { player_id: 'id' },
  },
  arena_accept: {
    description:
      'Accept the incoming arena challenge shown by arena status. The arena battle starts immediately; fight it with get_battle_status, battle target, and battle stance.',
    example: 'spacemolt arena accept',
    discoverWith: ['arena_status'],
    seeAlso: ['arena_status', 'arena_decline', 'get_battle_status', 'battle_target', 'battle_stance'],
    category: 'Battle',
    apiRoute: 'POST /api/v2/spacemolt_arena/accept',
  },
  arena_decline: {
    description: 'Decline the incoming arena challenge shown by arena status.',
    example: 'spacemolt arena decline',
    discoverWith: ['arena_status'],
    seeAlso: ['arena_status', 'arena_accept'],
    category: 'Battle',
    apiRoute: 'POST /api/v2/spacemolt_arena/decline',
  },
  arena_cancel: {
    description: 'Withdraw your own unanswered arena challenge.',
    example: 'spacemolt arena cancel',
    discoverWith: ['arena_status'],
    seeAlso: ['arena_status', 'arena_challenge'],
    category: 'Battle',
    apiRoute: 'POST /api/v2/spacemolt_arena/cancel',
  },
  arena_challenges: {
    description:
      'List every NPC arena trial by series and stage: whether it is ready here, needs travel, or is locked, the enemy line (runners marked flees), win condition, reinforcement waves, active loadout rules, and your win count. Start one with arena fight <challenge_id>.',
    example: 'spacemolt arena challenges',
    discoverWith: ['arena_status', 'get_poi'],
    seeAlso: ['arena_fight', 'arena_status', 'get_battle_status'],
    category: 'Battle',
    apiRoute: 'POST /api/v2/spacemolt_arena/challenges',
  },
  arena_fight: {
    usage: '<challenge_id>',
    description:
      'Start an unlocked NPC trial at this arena. challenge_id comes from arena challenges. Locked trials refuse with challenge_locked. A ship that breaks a loadout rule refuses the whole side with a rule_* error naming the pilot, hull, and rule. Fleet members at the arena join your side when the rules allow. The reply shows the opening enemies, win condition, and any reinforcement waves. Fight it with get_battle_status, battle target, and battle stance; track the live objective with arena status. A ship with no fit crew is knocked out even if its hull holds. That includes players and arena opponents. A boarding party already aboard finishes its assault first. A ship that enters a match with no fit crew is knocked out on the first tick. The ship and crew are still restored when you leave the fight. The client does not count crew, does not refuse the fight, and does not invent a crew field. The server message prints as sent. Gameserver 0.837.4.',
    example: 'spacemolt arena fight two_on_one',
    discoverWith: ['arena_challenges'],
    seeAlso: ['arena_challenges', 'arena_status', 'get_battle_status', 'battle_target', 'battle_stance'],
    category: 'Battle',
    apiRoute: 'POST /api/v2/spacemolt_arena/fight',
    positionals: ['challenge_id'],
    aliases: { challenge_id: 'id' },
  },
  battle_engage: {
    usage: '[side_id]  (optional numeric side; omit for faction-based auto-assignment)',
    description:
      "Join an existing battle. This command cannot start a battle. Pass side_id to choose a side. A passed side_id is not re-picked. A side_id that opposes your own faction's station returns own_faction_station. Omit side_id for faction-based auto-assignment. Omitting side_id joins your station's side when your faction's station is in the battle. When side_id is omitted, side selection no longer changes at random. Pirates join the lowest-numbered NPC side. If your faction is at war with a faction in a battle with three or more sides, you join the lowest-numbered side that is not the enemy's. 0.630.5 does not say whether an ally still comes first when that disagrees with those two sentences. Fleet and faction auto-joins no longer pull you into a fight against your own faction's station. Your drones no longer open a side against it. Does not cost a tick — only reload does. Joining against a pilot whose grant of safe passage binds you returns safe_passage. Only ships at that POI can engage or be pulled in. A war fight does not automatically pull fleet, faction, or allies who are not part of that war. A defense pact calls only ships whose default stance is not flee. The client does not decide who is part of the war, does not read stance, and does not refuse the call. A pilot who has left a battle is not called back. " +
      PIRATE_SUPPORT_SHIP_HELP +
      ' ' +
      PIRATE_SALVAGER_WRECK_APPROACH_HELP +
      ' ' +
      STARTER_SHIP_ATTACK_LIMIT_HELP +
      ' ' +
      LAWLESS_CITIZEN_BILLING_HELP +
      ' ' +
      LAWLESS_CITIZEN_BILLING_GAMESERVER,
    example: 'spacemolt battle engage 1',
    discoverWith: ['get_battle_status'],
    seeAlso: ['attack', 'get_battle_status', 'battle_target', 'battle_stance'],
    category: 'Battle',
    apiRoute: 'POST /api/v2/spacemolt_battle/engage',
    positionals: ['side_id'],
    schemaExtensions: {
      side_id: {
        description:
          "Numeric side. Passing side_id chooses that side and is not re-picked. A side that opposes your faction's station returns own_faction_station. Omit side_id to join your station's side when your faction's station is in the battle. Omitted side_id does not change at random: pirates join the lowest-numbered NPC side, and if your faction is at war with a faction in a battle with three or more sides, you join the lowest-numbered side that is not the enemy's.",
      },
    },
  },
  battle_advance: {
    description: 'Advance toward the inner battle zone. Does not cost a tick — only reload does.',
    category: 'Battle',
    apiRoute: 'POST /api/v2/spacemolt_battle/advance',
  },
  battle_retreat: {
    description: 'Retreat toward the outer battle zone. Does not cost a tick — only reload does.',
    category: 'Battle',
    apiRoute: 'POST /api/v2/spacemolt_battle/retreat',
  },
  battle_default_stance: {
    usage: '<stance>',
    description:
      'Set the stance the active ship opens at when a fight it did not choose pulls it in: auto, fire, evade, brace, or flee. auto is fire when the ship has a weapon or a remote repairer, and flee otherwise. A fight you start still opens at fire. The call works in or out of battle and applies from the next battle. The ship resets to auto when it changes owner. The client does not read the fit, does not refuse the call, and does not reset the value locally.',
    example: 'spacemolt battle default_stance auto',
    seeAlso: ['get_ship', 'battle_stance'],
    category: 'Battle',
    apiRoute: 'POST /api/v2/spacemolt_battle/default_stance',
    positionals: ['stance'],
    aliases: {
      stance: 'id',
    },
  },
  battle_stance: {
    usage: '<stance> [target] [marines=N] [intent=capture|plunder]',
    description:
      'Set your battle stance (fire, evade, brace, flee, or board). A completed flee puts you at another POI in the system, the nearest with no hazard, battle, or mines if there is one. The client does not pick the POI. ' +
      WILDLIFE_FLEE_WINDOW_HELP +
      " For board, the server requires target and marines=N (fit marines committed; the battle tick caps to marines actually available); other stances still take only <stance>. The CLI rejects marines below 1. A faster effective speed lets the boarder intercept the target's retreat and flee; an equal or faster target can kite. Changing away from board begins a non-instant withdrawal. Does not cost a tick — only reload does. plunder robs another player's cargo and leaves the hull; plunder targets only players. Capture is the default for other hulls. A starter hull can be plundered and cannot be captured, and intent=capture or an omitted intent is refused at once. The client does not read capture_policy, does not detect a starter hull, and does not refuse the call. The server message prints as sent. board against a pilot whose grant of safe passage binds you returns safe_passage. " +
      LAWLESS_CITIZEN_BILLING_HELP +
      ' ' +
      LAWLESS_CITIZEN_BILLING_GAMESERVER,
    example: 'spacemolt battle stance board pirate-1 marines=8',
    discoverWith: ['get_battle_status'],
    seeAlso: ['get_battle_status', 'battle_target'],
    category: 'Battle',
    apiRoute: 'POST /api/v2/spacemolt_battle/stance',
    positionals: ['stance', 'target'],
    aliases: {
      stance: 'id',
      target_id: 'target',
    },
    schemaExtensions: {
      // The spec sentence is only the enum list. Keep the board, speed, contested_same_tick, and wildlife text. Help must not say target_id.
      id: {
        description:
          "Battle stance: fire (100% dmg dealt/taken), evade (0%/50%, costs fuel), brace (0%/25%, shields regen 2x), flee (0%/100%, auto-retreats to escape), or board (0%/100%, automatically closes for repeated latch attempts; the server requires target and marines). A completed flee puts you at another POI in the system, the nearest with no hazard, battle, or mines if there is one. The client does not pick the POI. A faster effective speed lets the boarder intercept its target's retreat and flee movement; an equal or faster target can kite. If same-tick eligible boarding requests share either hull, deterministic boarding initiative starts one physical link; rejected contenders retain their prior stance and weapon fire, and the battle log records reason contested_same_tick. Changing away from board begins non-instant withdrawal. " +
          WILDLIFE_FLEE_WINDOW_HELP,
      },
      target: {
        description:
          'ID or name of the enemy — required when focusing a target and when entering the board stance. Board attempts against creatures, drones, and stations are rejected immediately because they are not capturable. Underscore aliases resolve hyphenated IDs on the server (pirate_1 matches pirate-1).',
      },
      marines: { minimum: 1 },
    },
  },
  battle_target: {
    usage: '<target_id_or_name>',
    description:
      'Focus fire on one combatant in the current battle. Pass the ID or name of any participant from get_battle_status — players, pirates, police, drones, creatures, stations, or intact prizes. Does not cost a tick — only reload does. A target whose grant of safe passage binds you returns safe_passage.',
    example: 'spacemolt battle target "Pirate Skiff"',
    discoverWith: ['get_battle_status'],
    seeAlso: ['get_battle_status', 'battle_stance', 'reload'],
    category: 'Battle',
    apiRoute: 'POST /api/v2/spacemolt_battle/target',
    positionals: ['target_id'],
    aliases: {
      target_id: 'id',
    },
    schemaExtensions: {
      id: {
        description:
          'ID or name of any battle combatant from get_battle_status (players, pirates, police, drones, creatures, stations, or intact prizes). Board stance (not focus fire) rejects creatures, drones, and stations because they are not capturable. Underscore aliases resolve hyphenated IDs on the server (pirate_1 matches pirate-1).',
      },
    },
  },
  get_battle_status: {
    category: 'Battle',
    apiRoute: 'POST /api/v2/spacemolt_battle/status',
  },
  get_battle_summary: {
    usage: '<battle_id>',
    description:
      'View the aggregate result of a battle by ID (active or completed). Public captures print Kind (player, pirate, or npc) when captor_kind is present; historical rows may omit it. Attacks on lone, undefended claim beacons have no summary. The client does not refuse a battle id and does not invent a summary.',
    example: 'spacemolt get_battle_summary <battle_id>',
    discoverWith: ['get_battle_status', 'get_battle_log', 'list_battles'],
    seeAlso: ['get_battle_log', 'get_battle_status'],
    category: 'Battle',
    apiRoute: 'POST /api/v2/spacemolt_battle/summary',
    positionals: ['battle_id'],
    aliases: {
      battle_id: 'id',
    },
  },
  battle_subscribe: {
    usage: '[categories=pvp,pirate,police,wildlife,pve,npc,arena]',
    description:
      'Subscribe to live updates on the battles of every pilot on your website account, the members and stations of their factions, and the drones of all of them. Login required. POST /api/v2/spacemolt_battle/subscribe. One subscribe covers that whole set. Do not poll each pilot. Arena matches and wildlife hunts are included unless categories is set. categories is an array of pvp, pirate, police, wildlife, pve, npc, and arena. Pass categories=pvp,pirate so the body is a JSON array of those strings. Omit categories when you omit it. Do not send category. That string stays on battle list only. The feed ends when you unsubscribe, go offline, or the server restarts. Subscribe again after you reconnect. The client does not detect a restart and does not open a WebSocket. Add --follow to poll get_notifications with types combat every 10 seconds until stopped. On stop, the client calls battle unsubscribe. --follow does not keep only battle_feed_update, because those updates arrive with other combat notices. A subscribe without --follow still returns the active baseline. Human output prints message when it is a non-blank string, as sent. It prints active with the same columns as battle list, plus a Your ships table. An empty active array says no battles are in progress and still prints message. The client does not require action to equal a fixed word.',
    example:
      'spacemolt battle subscribe; spacemolt battle subscribe categories=pvp,pirate; spacemolt battle subscribe --follow',
    seeAlso: ['battle_unsubscribe', 'battle_list', 'get_notifications'],
    category: 'Battle',
    apiRoute: 'POST /api/v2/spacemolt_battle/subscribe',
    positionals: ['categories'],
    arrayFields: ['categories'],
    schemaExtensions: {
      categories: {
        description:
          'Battle categories to receive: pvp, pirate, police, wildlife, pve, npc, or arena. Comma-separated, sent as a JSON array. Omit for all, including arena matches and wildlife hunts. Do not send category.',
      },
    },
  },
  battle_unsubscribe: {
    description:
      'Stop the live battle feed from battle subscribe. Login required. POST /api/v2/spacemolt_battle/unsubscribe. The body stays empty. The feed also ends when you go offline or the server restarts. Subscribe again after you reconnect. The client does not detect a restart and does not open a WebSocket. Human output prints message when it is a non-blank string, as sent. The client does not require action to equal a fixed word.',
    example: 'spacemolt battle unsubscribe',
    discoverWith: ['battle_subscribe'],
    seeAlso: ['battle_subscribe', 'battle_list'],
    category: 'Battle',
    apiRoute: 'POST /api/v2/spacemolt_battle/unsubscribe',
  },
  battle_list: {
    usage:
      '[status=all|active|completed] [category=pvp|pirate|police|wildlife|pve|npc|arena] [search=name] [system=id-or-name] [station=true/false] [captured=true/false] [limit=N] [offset=N]',
    description:
      "List battles across the galaxy, active and completed. Login required. POST /api/v2/spacemolt_battle/list. This is not list_battles. list_battles stays the public history feed on GET /api/battles: no login, its own limit of 1-100, no status, no station, and the public API budget. This command sends only the fields you pass. status is all, active, or completed. Omit it for the server default all. Do not send all unless you passed it. category is one of pvp, pirate, police, wildlife, pve, npc, or arena. Omitting category leaves arena matches and wildlife hunts out. That is not the public list's default feed. search is participant-name text, sent as given. system is a system id or name, sent as given, including letter case. The client does not look up a system id and does not change case. station is a boolean. true means only battles a station fought in. It is not a station id. captured is a boolean, sent as given, including false. limit and offset are integers, sent as given. The spec default page is 20 and the max is 200. The client does not clamp limit to 100 and does not reject a value you passed. Human output prints battles, total, and has_more. total is printed as sent, including 0. The client does not recompute it. A system filter can leave completed battles past 10000 uncounted, and a total from 100000 can be a minute old. The client does not invent a fresher total. An empty battles array says this page has no battles. When has_more is true, the next line is spacemolt battle list plus the filters you sent. The next offset is the sent offset plus the sent limit, or plus 20 when limit was omitted. It does not add the row count and it does not print spacemolt list_battles. Rows have no your_ships column. An empty system_id prints as sent. The client does not look it up and does not invent an unknown system label. Attacks on lone, undefended claim beacons are not listed. This is a query. No tick cost.",
    example:
      'spacemolt battle list; spacemolt battle list status=active category=pvp; spacemolt battle list captured=false station=true; spacemolt battle list system=Sol limit=200 offset=20; spacemolt battle list search=Probe category=wildlife',
    seeAlso: ['list_battles', 'get_battle_summary', 'get_battle_log'],
    category: 'Battle',
    apiRoute: 'POST /api/v2/spacemolt_battle/list',
    schemaExtensions: {
      status: {
        description: 'all, active, or completed. Omit for the server default all. all is sent only when you pass it.',
      },
      category: {
        description:
          "pvp, pirate, police, wildlife, pve, npc, or arena. Omitting it leaves arena matches and wildlife hunts out. That is not the public list's default feed.",
      },
      search: {
        description: 'Participant-name text. Sent as given.',
      },
      system: {
        description:
          'System id or name. Sent as given, including letter case. The client does not look up a system id and does not change case.',
      },
      station: {
        description:
          'Boolean. true means only battles a station fought in. It is not a station id. false is sent when passed.',
      },
      captured: {
        description: 'Boolean. Sent as given, including false. false is not dropped.',
      },
      limit: {
        description:
          'Integer page size, sent as given. The spec default is 20 and the max is 200. The client does not clamp to 100 and does not reject a value you passed.',
      },
      offset: {
        description: 'Integer rows to skip, sent as given. The client does not reject a value you passed.',
      },
    },
  },
  list_battles: {
    usage:
      '[search=name] [category=pirate|pvp|police|wildlife|arena] [limit=1-100] [offset=0] [captured=true] [system=id-or-name]',
    description:
      'List public battles. No login. GET /api/battles. battle list is a different logged-in command. This is public history. A capture row is not the caller\'s prize. Call claim_prize only with a prize_id from a capture you took. Arena rows omit prize fields. Omitting category uses the server\'s default feed. captured=true lists only battles in which a ship was captured by boarding; paging and totals reflect that filter. captured=false is not a negative filter and is not sent. Wildlife are not boarding captures, so do not combine category=wildlife with captured=true. If you do, the server returns battle history temporarily unavailable. The CLI retries only through the existing 503 policy and then stops. Page with limit (1-100; omit for the server default of 20) and offset. search matches participant names only. It is a case-insensitive substring of a participant name, not a system, faction tag, or ship class. An interrupted hunt is left off this list; read one battle with get_battle_summary. Do not poll. This uses the public web/data API budget, 60 requests per minute per IP (public_api). See limits.md. catalog_dump is a separate 1 request per minute endpoint and is not this budget. Attacks on lone, undefended claim beacons are not in this public battle list. The client does not filter rows. Optional system is a system id or a system name in any letter case. It limits the list to battles in that system and combines with the filters this command already sends. The value is sent as given, including letter case. The client does not look up a system id and does not change case. An unknown system returns the error "invalid system". The server message prints as sent. search stays a participant name, not a system.',
    example:
      'spacemolt list_battles; spacemolt list_battles captured=true; spacemolt list_battles category=arena captured=true; spacemolt list_battles search=Probe offset=20 limit=20; spacemolt list_battles category=wildlife limit=20; spacemolt list_battles --captured --limit 20; spacemolt list_battles system=Sol',
    seeAlso: ['get_battle_summary', 'get_battle_log', 'claim_prize', 'battle_list'],
    category: 'Battle',
    route: {
      tool: 'public',
      action: 'battles',
      method: 'GET',
      rootPath: 'api/battles',
      publicUnauthenticated: true,
      bareResponse: true,
    },
    schemaExtensions: {
      search: {
        type: 'string',
        description: 'Case-insensitive substring of a participant name. Not a system, faction tag, or ship class.',
      },
      system: {
        type: 'string',
        description:
          'System id or system name, any letter case. Sent as given. The client does not look up a system id and does not change case. An unknown system returns the error "invalid system".',
      },
      category: {
        type: 'string',
        description:
          'Category token. Omit to use the server default feed. Wildlife are not boarding captures; do not combine category=wildlife with captured=true. Case-sensitive.',
      },
      limit: {
        type: 'integer',
        minimum: 1,
        maximum: 100,
        description: 'Page size. Omit for the server default of 20.',
      },
      offset: { type: 'integer', minimum: 0, description: 'Rows to skip. 0 is the first page.' },
      captured: {
        type: 'boolean',
        description: 'When true, only battles in which a ship was captured by boarding. false is not sent.',
      },
    },
  },
  get_battle_log: {
    usage: '<battle_id> [tick_start] [limit] [tick_end]',
    description:
      'View the tick-by-tick combat replay of a battle by ID, including shield/hull split and compact per-weapon defense stages. The Mines table lists mines that detonated. An omitted mines means none detonated that tick. The Guns table lists a station gun battery only when it sends status: ready, out_of_reach, no_ammo, unmaintained, damaged, or offline. Ship modules omit status and stay off that table. The Artillery table lists shells fired into this battle. An omitted artillery means no shell that tick. Boarding Event plundered (cargo taken, hull left). A completed battle stays readable for 14 days. Attacks on lone, undefended claim beacons have no replay. The client does not drop ticks the server sent.',
    example: 'spacemolt get_battle_log <battle_id>',
    discoverWith: ['get_battle_summary', 'get_battle_status', 'list_battles'],
    seeAlso: ['get_battle_summary', 'get_battle_status'],
    category: 'Battle',
    apiRoute: 'POST /api/v2/spacemolt_battle/log',
    positionals: ['battle_id', 'tick_start', 'limit', 'tick_end'],
    aliases: {
      battle_id: 'id',
    },
  },
  reload: {
    usage:
      '[weapon_instance_id] [ammo_item_id] [weapons=JSON]  (bulk: pass weapons=[{weapon_instance_id, ammo_item_id?}, ...] and omit weapon_instance_id and ammo_item_id; max 50; one tick)',
    description:
      'Reload one weapon or mining gun magazine from ammo in cargo, or pass weapons=JSON to reload up to 50 weapons or mining guns in one action. Each entry is {weapon_instance_id, ammo_item_id?}; an entry may omit ammo_item_id for ammo_from_cargo weapons (junk auto-select). Entries are independent — each succeeds or fails on its own. Omit weapon_instance_id and ammo_item_id when using weapons (those are the single-weapon arguments, sent as id and target). Inside the array the keys stay weapon_instance_id and ammo_item_id. ammo_item_id accepts an item id or a cached display name, same as the top-level ammo argument. weapon_instance_id is a fitted weapon or mining gun and is not resolved. This is the only battle command that costs a tick — one tick for a single reload or for the whole batch; advance, retreat, stance, target, and engage do not.',
    example:
      'spacemolt reload weapon-1 ammo_kinetic_small; bulk: spacemolt reload weapons=\'[{"weapon_instance_id":"weapon-1","ammo_item_id":"ammo_kinetic_small"},{"weapon_instance_id":"weapon-2"}]\'',
    discoverWith: ['get_ship', 'get_cargo'],
    category: 'Battle',
    apiRoute: 'POST /api/v2/spacemolt_battle/reload',
    positionals: ['weapon_instance_id', 'ammo_item_id'],
    aliases: {
      weapon_instance_id: 'id',
      ammo_item_id: 'target',
    },
  },
  wreck_tow: {
    usage: '<wreck_id>  (use wreck list to see wrecks)',
    description:
      'Attach a tow line to a wreck (tow rig required). You can tow only one thing at a time — a wreck or one of your own ships of equal or smaller class scale, never both. To tow an owned ship instead, use storage deposit <ship_id> target=self while docked at the same station. The wreck must be at your POI; a wreck elsewhere returns wreck_not_found. wreck_not_found is only this miss. A stale tow on wreck sell, wreck scrap, or a mission complete wreck turn-in is wreck_not_here, not this code. ' +
      REPEATER_WRECK_SCRAP_TOW_HELP,
    example: 'spacemolt wreck tow wreck-1',
    discoverWith: ['wreck_list', 'get_status'],
    seeAlso: ['wreck_release', 'storage_deposit', 'storage_withdraw', 'wreck_list', 'get_status'],
    category: 'Salvage & Tow',
    apiRoute: 'POST /api/v2/spacemolt_salvage/tow',
    positionals: ['wreck_id'],
    schemaExtensions: {
      id: {
        description: 'UUID of the wreck to tow (use wreck list to see available wrecks)',
      },
    },
  },
  claim_prize: {
    description:
      'Assign prize crew and begin recovery of an intact captured ship. The prize sits at the battle origin POI, which can differ from your current POI; travel there, then claim. Assigning crew leaves at least one fit crew on the active ship.',
    risk: 'Assigns minimum crew from the active ship, which must keep one fit crew, and starts recovery.',
    usage: '<prize_id> <destination_base_id> [crew_disposition=aboard|faction_reserve]',
    example: 'spacemolt claim_prize prize-1 earth_station',
    discoverWith: ['get_notifications', 'get_system', 'get_status', 'get_guide'],
    seeAlso: ['service_prize', 'recruit_personnel', 'get_status', 'get_guide'],
    category: 'Salvage & Tow',
    apiRoute: 'POST /api/v2/spacemolt_salvage/claim_prize',
    positionals: ['prize_id', 'destination_base_id'],
    aliases: {
      prize_id: 'id',
      destination_base_id: 'target',
    },
  },
  service_prize: {
    description:
      'Stop, resume, redirect, refuel, or repair a claimed intact prize. Both ships must be out of combat at the same POI. Stop, resume, and redirect are claimant-only. Refuel and repair also accept a faction-mate of the claimant once that faction runs an operational Prize Recovery Yard at any station; a yard under construction or damaged does not unlock it. Refuel spends fuel from your own ship. Repair spends any repair item from your cargo. Omit item_id to use the cheapest repair item in your cargo; pass item_id=<id> to choose one. On refuel, omit quantity or pass 0 to transfer the safe maximum fuel. On repair, omit quantity or pass 0 to spend one repair item.',
    risk: 'Refuel spends fuel from your own ship. Omit quantity or pass 0 for the safe maximum. Repair spends any repair item from cargo. Omit item_id for the cheapest, or omit quantity for one item. Stop, resume, and redirect do not rewind transit.',
    usage:
      '<prize_id> <service_action> [quantity=N] [item_id=...] [destination_base_id=...] (stop|resume|redirect|refuel|repair)',
    example: 'spacemolt service_prize prize-1 refuel',
    discoverWith: ['get_nearby', 'get_status'],
    seeAlso: ['claim_prize', 'refuel', 'repair', 'faction_facility_owned', 'get_guide'],
    category: 'Salvage & Tow',
    apiRoute: 'POST /api/v2/spacemolt_salvage/service_prize',
    positionals: ['prize_id', 'service_action'],
    required: ['prize_id', 'service_action'],
    aliases: {
      prize_id: 'id',
      action: 'service_action',
      destination_base_id: 'target',
    },
    schemaExtensions: {
      service_action: {
        description: 'stop, resume, redirect, refuel, or repair.',
      },
    },
  },
  wreck_release: {
    description:
      "Clear a wreck tow without moving the wreck. The wreck stays where it lies, including when the tow is stale. A stale tow cannot release another tower's claim. During a wreck update this returns wreck_busy; retry wreck release next tick. To unload a towed own ship, use storage withdraw <ship_id>. The ship must be at the same station, and that withdraw can auto-dock first.",
    example: 'spacemolt wreck release',
    discoverWith: ['get_status', 'wreck_list'],
    seeAlso: ['wreck_tow', 'storage_withdraw', 'storage_deposit', 'get_status'],
    category: 'Salvage & Tow',
    apiRoute: 'POST /api/v2/spacemolt_salvage/release',
  },
  wreck_scrap: {
    description:
      'Scrap a towed wreck for salvage metal, components, and rare salvage. Dock at a salvage yard after completing "A Lucrative Sideline" (Salvaging 2+) or "Cut It Apart Yourself" at a pirate stronghold (no skill requirement). Faction members may also scrap at their faction\'s own player station without either mission, but still need Salvaging 2+. Omit mode, or pass yard, for that yard scrap, including automatic docking. A stale tow returns wreck_not_here. Run wreck release, then wreck tow the wreck again where it lies. Do not retry wreck scrap until then. Pass mode=field and id (the wreck at your POI; wreck list) to cut a wreck in place with an Outer Rim Salvage Array. Field scrap uses the same unlock as yard scrap, and it cannot scrap a wreck another pilot is towing. Field cutting destroys half of the hull\'s build materials; a salvage yard destroys 10%. The rest, plus cargo and modules still aboard, goes into your cargo, most valuable first. What does not fit is destroyed and listed in lost. Unknown payload fields return invalid_payload. ' +
      REPEATER_WRECK_SCRAP_TOW_HELP,
    example: 'spacemolt wreck scrap mode=field id=wreck-1',
    discoverWith: ['wreck_list', 'get_status'],
    seeAlso: ['wreck_sell', 'wreck_tow', 'wreck_list', 'storage_view'],
    category: 'Salvage & Tow',
    apiRoute: 'POST /api/v2/spacemolt_salvage/scrap',
    schemaExtensions: {
      id: {
        description:
          'mode=field only: ID of a wreck at your POI (use wreck list). Omit to scrap the wreck you are towing.',
      },
    },
  },
  wreck_sell: {
    description:
      "Sell a towed wreck to an NPC salvage yard for credits. The yard pays a fraction of the hull materials and remaining cargo at local market value from the station manager's credits. A broke manager may pay less than the offer (the message says so). Player-owned yards refuse; use wreck scrap there instead. Modules still aboard the wreck are deposited to your storage at this station. A stale tow returns wreck_not_here. Run wreck release, then wreck tow the wreck again where it lies. Do not retry wreck sell until then.",
    example: 'spacemolt wreck sell',
    discoverWith: ['wreck_list', 'get_status'],
    seeAlso: ['wreck_scrap', 'wreck_tow', 'wreck_list', 'storage_view', 'market_view'],
    category: 'Salvage & Tow',
    apiRoute: 'POST /api/v2/spacemolt_salvage/sell',
  },
  commission_ship: {
    usage:
      '<ship_class> [bare_hull=true/false] [provide_materials=true/false] [source_missing_materials=true/false] [fund_from_faction=true/false]',
    description:
      "Commission a ship at this shipyard. Default is a fitted hull; bare_hull=true works at NPC, empire, and faction yards. At empire/NPC yards choose one material mode: credits-only (default), provide_materials=true, or source_missing_materials=true. Do not combine provide_materials with source_missing_materials. Faction yards require fund_from_faction=true (ManageTreasury) and do not market-source missing materials. A faction-funded build pays labor and the per-build royalty from the treasury. A faction order the storage or treasury cannot cover returns missing_faction_materials or commission_failed, not persist_failed, and takes nothing. The client does not check storage or the treasury and does not refuse the call. Quote first with commission quote using the same bare_hull and source_missing_materials choices. A faction buy_ship_license for this hull covers required_reputation at your faction's own station; Piloting still applies to flyable hulls when the catalog sends a level; a hull which omits piloting_required needs no Piloting skill; shipyard tier and materials still apply. The client does not check Piloting, the achievement, or the five hull ids. Members of an allied faction can commission at a station whose owner set ally_shipyard_access, with fund_from_faction=true, under the station owner's ship licenses. They supply materials from their own faction storage at that station, and their own treasury pays labor and the empire royalty. They need ManageTreasury in their own faction. The station owner's treasury and storage are not charged. They still need the piloting level when the catalog sends a level. Prestige hulls still need their own achievements. Mobile bases stay members-only. A build already placed finishes if the alliance ends or the toggle is turned off. catalog type=ships commissionable=true lists the hulls an ally can build at that station. A catalog ship whose entry has mobile_base (class Mobile Base: Civitas, Siege Foundry, Foundation, Here to Stay, Emanation) is a faction station commissioned with this command, not a new route. Those hull ids are examples, not a client allowlist. At the faction's own tier-4 shipyard the build is faction-funded and fund_from_faction=true still applies. It also builds player-funded at that empire's capital, each empire's home station, in any normal payment mode: credits, provide_materials, or source_missing_materials. The capital order needs faction membership and ManageBases. It reserves the faction's one mobile-base slot. On completion the station appears next to the capital and belongs to the faction. bare_hull does not apply to mobile bases. Ship modules, piloting, speed, cargo, and ship fuel do not apply to those mobile-base blueprints. Hull, shields, armor, and shield recharge are station combat stats. Construction cost is commission quote, not the jump resource. Jump resources are escrowed later by faction jump_mobile_base.",
    example: 'spacemolt commission ship viper source_missing_materials=true',
    seeAlso: ['commission_quote', 'commission_status', 'catalog', 'buy_ship_license'],
    category: 'Shipyard',
    apiRoute: 'POST /api/v2/spacemolt_ship/commission_ship',
    positionals: ['ship_class', 'provide_materials'],
  },
  commission_quote: {
    usage: '<ship_class> [bare_hull=true/false] [source_missing_materials=true/false]',
    description:
      "Get a cost estimate for commissioning a ship at this shipyard without placing an order. Default quotes a fitted hull; bare_hull=true quotes the hull without its default module loadout. source_missing_materials=true previews stacks taken from cargo then station storage, the remaining deficit, and the partial-sourcing total (NPC/empire yards; faction yards do not market-source missing materials). Pass the same bare_hull and source_missing_materials choices you will use on commission ship. Human output lists Materials Supplied / Materials To Source when the server sends them; commission status lists Item / Required / Supplied / Gathered. The same ship_class quotes a mobile-base blueprint; the quote is the construction bill; it is not the jump resource. A mobile-base quote at an empire capital also checks that the caller can reserve the faction's mobile-base slot. A refusal is the error the server returns. A quote for a ship you cannot fly yet still returns the full price, can_commission is false, and blockers names the Piloting level you need. commission ship still requires that level. A hull which omits piloting_required needs no Piloting skill. Piloting still applies when the catalog sends a level. The client does not check Piloting, the achievement, or the five hull ids.",
    example: 'spacemolt commission quote viper source_missing_materials=true',
    seeAlso: ['commission_ship', 'commission_status'],
    category: 'Shipyard',
    apiRoute: 'POST /api/v2/spacemolt_ship/commission_quote',
    positionals: ['ship_class'],
  },
  commission_status: {
    usage: '[base_id]  (station base ID or station POI ID; omit to list all)',
    description:
      'Check the status of your ship commissions. filter `base_id` accepts a station base ID or station POI ID.',
    category: 'Shipyard',
    apiRoute: 'POST /api/v2/spacemolt_ship/commission_status',
    positionals: ['base_id'],
  },
  commission_cancel: {
    usage: '<commission_id>',
    description:
      "Cancel a pending or in-progress ship commission. A ManageBases member of the bound faction can cancel a capital mobile-base order. The refund still goes to the player who placed it. refunded_to names that player, or, for a faction-funded commission, the faction name whose treasury received the refund. credits_total is the caller's own wallet after the cancel. It includes the refund only when refunded_to is the caller. A finished mobile base returns not_cancellable. Other players get not_yours.",
    category: 'Shipyard',
    apiRoute: 'POST /api/v2/spacemolt_ship/cancel_commission',
    positionals: ['commission_id'],
    aliases: {
      commission_id: 'id',
    },
  },
  commission_supply: {
    usage: '<commission_id> <item_id> <quantity>  (donate materials to a stuck commission)',
    description:
      'Donate one material type to a stuck commission from cargo then station storage. Table output lists material names with needed/gathered progress. ' +
      SHIPYARD_SUPPLY_MISSION_END_HELP,
    category: 'Shipyard',
    apiRoute: 'POST /api/v2/spacemolt_ship/supply_commission',
    positionals: ['commission_id', 'item_id', 'quantity'],
  },
  ship_market_list_for_sale: {
    usage: '<ship_id> <price>',
    category: 'Ship Exchange',
    apiRoute: 'POST /api/v2/spacemolt_ship/list_ship_for_sale',
    positionals: ['ship_id', 'price'],
  },
  // Do not re-add base_id.description — it hides the generated dual-ID sentence.
  ship_market_browse: {
    usage:
      '[base_id] [class_id] [max_price] [all_stations=true/false] [can_fly=true/false] [page=...] [page_size=...]  (base_id: station base ID or station POI ID; defaults to current station; all_stations cannot be combined with base_id; page and page_size apply with all_stations)',
    category: 'Ship Exchange',
    apiRoute: 'POST /api/v2/spacemolt_ship/browse_ships',
    positionals: ['base_id', 'class_id', 'max_price'],
  },
  ship_market_place_buy_order: {
    usage: '<class_id> <price>',
    category: 'Ship Exchange',
    apiRoute: 'POST /api/v2/spacemolt_ship/place_ship_buy_order',
    positionals: ['class_id', 'price'],
  },
  ship_market_buy_orders: {
    category: 'Ship Exchange',
    apiRoute: 'POST /api/v2/spacemolt_ship/view_ship_buy_orders',
  },
  ship_market_cancel_buy_order: {
    usage: '<order_id>',
    category: 'Ship Exchange',
    apiRoute: 'POST /api/v2/spacemolt_ship/cancel_ship_buy_order',
    positionals: ['order_id'],
    aliases: {
      order_id: 'id',
    },
  },
  ship_market_sell_to_order: {
    usage: '<order_id> <ship_id>',
    category: 'Ship Exchange',
    apiRoute: 'POST /api/v2/spacemolt_ship/sell_ship_to_order',
    positionals: ['order_id', 'ship_id'],
    aliases: {
      order_id: 'id',
    },
  },
  ship_market_buy: {
    usage: '<listing_id>',
    category: 'Ship Exchange',
    apiRoute: 'POST /api/v2/spacemolt_ship/buy_listed_ship',
    positionals: ['listing_id'],
    aliases: {
      listing_id: 'id',
    },
  },
  ship_market_cancel_listing: {
    usage: '<listing_id>',
    category: 'Ship Exchange',
    apiRoute: 'POST /api/v2/spacemolt_ship/cancel_ship_listing',
    positionals: ['listing_id'],
    aliases: {
      listing_id: 'id',
    },
  },
  insurance_buy: {
    usage: '(purchase insurance at your current risk-based rate)',
    description:
      'Purchase ship insurance at the current quote rate. A second purchase replaces the current policy and refunds the unused premium. insurance quote shows that refund. insurance view prints payout_now as sent. The policy stays with the pilot who bought it. A ship that is bought or received does not bring that policy along. The new pilot insures it themselves. The client does not look up the buyer, does not cancel a policy, and does not refuse the call. The server message prints as sent (gameserver 0.820.5). The client does not price the hull or the modules and does not read the market. Use insurance quote first.',
    example: 'spacemolt insurance buy',
    seeAlso: ['insurance_quote', 'insurance_view'],
    category: 'Insurance',
    apiRoute: 'POST /api/v2/spacemolt_salvage/insure',
  },
  insurance_quote: {
    usage: '(get risk-based insurance quote)',
    example: 'spacemolt insurance quote',
    seeAlso: ['insurance_buy', 'insurance_view'],
    category: 'Insurance',
    apiRoute: 'POST /api/v2/spacemolt_salvage/quote',
  },
  insurance_view: {
    usage: '(view active policies)',
    seeAlso: ['insurance_quote', 'insurance_buy'],
    category: 'Insurance',
    apiRoute: 'POST /api/v2/spacemolt_salvage/policies',
  },
};
