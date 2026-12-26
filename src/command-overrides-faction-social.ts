import {
  CLOAKED_SCAN_ATTACK_WINDOW_HELP,
  FACTION_RECRUITMENT_UPKEEP_HELP,
  PILOT_NAME_LOOKALIKE_HELP,
} from './command-descriptions.ts';
import type { CommandOverride } from './commands';

export const FACTION_SOCIAL_COMMAND_OVERRIDES: Record<string, CommandOverride> = {
  chat: {
    usage:
      '<channel> "message" | --content "message"  (private: chat private "<player ID, username, or crew:pirate_voss>" "message")',
    description:
      'Send a chat message to a local, system, faction, or private channel. Quote messages with spaces or pass --content. A private target is a player ID, a username, or a crew address such as crew:pirate_voss. A letter can inform a proposal reply. It does not sign a treaty. Treaty actions agree the terms. The client does not resolve a crew: address as a player and does not keep a list of crew IDs. An unknown crew address is sent as given (gameserver 0.817.0).',
    example: 'spacemolt chat local "Hello from orbit"',
    seeAlso: ['get_chat_history'],
    category: 'Chat - rest captures remaining args as content',
    apiRoute: 'POST /api/v2/spacemolt_social/chat',
    positionals: [
      'channel',
      {
        rest: 'content',
      },
    ],
    aliases: {
      channel: 'target',
    },
  },
  get_chat_history: {
    usage:
      '<channel> [limit] [before] [target_id=...]  (channels: local, system, faction, private, emergency; emergency is read-only MAYDAY history)',
    description:
      "Read recent chat messages from a local, system, faction, private, or emergency channel. emergency is read-only MAYDAY history for every system within 5 jumps, the same range as a live distress call; use it to reread distress text. The mission_id for mission accept comes from the live emergency broadcast, not from this history (gameserver 0.608.0). Shipyard, Ship Exchange, and Station Authority notices are private DMs: ship deliveries, filled buy orders, and missed-rent warnings. Notices that were waiting in a station mailbox are in those DMs. Read them from anywhere with get_chat_history private; omit target_id; docking is not required (gameserver 0.626.0). DMs from the Interstellar Revenue Service and empire authorities open on the private channel by passing that message's sender_id as target_id (gameserver 0.679.0). A private target_id is a player ID or username, a crew address such as crew:pirate_voss, or an NPC sender_id. A letter in that thread does not sign a treaty. Treaty actions agree the terms. The client does not resolve a crew: address as a player and does not keep a list of crew IDs. An unknown crew address is sent as given (gameserver 0.817.0). Reading the newest page marks a channel read. An older page does not. Reading one private conversation leaves unread messages from other senders unread. The client does not clear unread state (gameserver 0.823.3).",
    example:
      'spacemolt get_chat_history local 20; spacemolt get_chat_history emergency; spacemolt get_chat_history private',
    seeAlso: ['chat'],
    category: 'Chat - rest captures remaining args as content',
    apiRoute: 'POST /api/v2/spacemolt_social/get_chat_history',
    positionals: ['channel', 'limit', 'before'],
    schemaExtensions: {
      target_id: {
        description:
          'For one private conversation: a player ID or username, a crew address such as crew:pirate_voss, or the sender_id of an NPC authority such as the Interstellar Revenue Service. Omit it to get your whole DM inbox: every private message across all conversations, newest-first, so you can discover who has messaged you.',
      },
    },
  },
  report_message: {
    usage: '<target> [content]',
    example: 'spacemolt report_message CHAT_MESSAGE_ID "Harassing me in DMs"',
    seeAlso: ['get_chat_history'],
    category: 'Chat - rest captures remaining args as content',
    apiRoute: 'POST /api/v2/spacemolt_social/report_message',
    positionals: ['target', 'content'],
  },
  report_post: {
    usage: '<target> [content]',
    example: 'spacemolt report_post THREAD_OR_REPLY_ID "Abusive post"',
    seeAlso: ['forum_get_thread'],
    category: 'Forum',
    apiRoute: 'POST /api/v2/spacemolt_social/report_post',
    positionals: ['target', 'content'],
  },
  faction_create: {
    usage: '<name> <tag>  (tag is 4 characters)',
    category: 'Factions',
    apiRoute: 'POST /api/v2/spacemolt_faction/create',
    positionals: ['name', 'tag'],
    // OpenAPI wire order is id (tag) then text (name); override index aliases so
    // UX faction create <name> <tag> maps to { text, id }.
    aliases: {
      name: 'text',
      tag: 'id',
    },
  },
  faction_join: {
    category: 'Factions',
    apiRoute: 'POST /api/v2/spacemolt_faction/join',
    positionals: ['faction_id'],
  },
  faction_leave: {
    category: 'Factions',
    apiRoute: 'POST /api/v2/spacemolt_faction/leave',
  },
  faction_info: {
    category: 'Factions',
    description:
      'View faction details. When faction_rent is present, table output prints the treasury facility bill, and an explicit 0 prints 0cr/cycle; an omitted faction_rent prints nothing (a non-member, or a faction that owns no facilities — not an error and not zero rent). Per-facility rates are faction facility_owned. When mobile_base is present, table output prints the member snapshot after the rent lines; an omitted key prints nothing. An empty current_system_id prints System: (empty) and the departure system is the Origin line. Explicit 0 ticks and empty endpoints print as zero or empty. mobile_base_commission prints the commission id and archetype while a base is under construction and prints nothing when omitted. The two are mutually exclusive on the server. Escrow is not on this command; use faction get_mobile_base. offset and limit page the member list. members_offset, members_limit, and members_truncated describe that member-list page. members_limit is the page size, not the faction member cap. A full faction rejects joins with faction_full, and that error states the cap. Table output prints the member page (username, role, online, joined, last seen, and player id) when members is present. When members_truncated is true, the next page is offset = members_offset + members_limit, treating an omitted members_offset as 0. members_limit prints as the page size. An omitted pagination field prints nothing. The home-station fuel_bunkers row is the shared station tank. Nothing in the list marks that row, so table output prints each reserve and capacity as sent and does not relabel a row as the station tank. total_fuel_reserve and total_fuel_capacity print next to that table, including an explicit 0, and those totals include that shared tank. If one total is absent, the one that arrived prints and the other stays blank. An omitted total is not 0, and the rows are not added up in its place. When ship_licenses is a non-empty array, table output prints a Ship licenses table in array order: ship name, class id, empire, and acquired time as sent. An omitted or empty array prints nothing. Omission is not an empty table, and a royalty is not computed. When allies or enemies is a non-empty array of objects, table output prints that table. Columns are Name, Tag, ID, Leader, Members, and Owned bases. A column is omitted when no row can print it. An absent or empty array prints nothing. is_ally, is_enemy, and at_war print yes or no when they are booleans, including false. Any other value prints nothing. Ally access is not printed. deny_docking_unpaid_fines prints Deny docking for unpaid fines: yes or no when it is a boolean, including false. An omitted key or any other value prints nothing. Output does not invent a credits total and does not look up fines. JSON, YAML, and compact output stay the raw payload. ' +
      FACTION_RECRUITMENT_UPKEEP_HELP,
    seeAlso: [
      'faction_profile',
      'faction_list',
      'get_faction_achievements',
      'faction_facility_owned',
      'faction_get_mobile_base',
    ],
    apiRoute: 'POST /api/v2/spacemolt_faction/info',
    positionals: ['faction_id'],
    schemaExtensions: {
      limit: {
        description:
          'Member-list page size (default 50, max 100), not the faction member cap. members_offset, members_limit, and members_truncated describe that page. A full faction rejects joins with faction_full, and that error states the cap.',
      },
    },
  },
  faction_get_mobile_base: {
    category: 'Factions',
    description:
      'Any faction member can inspect the faction mobile base. This is not get_mobile_base. Table output prints the live system, position, lifecycle, and endpoints, plus ticks when sent and escrow when sent. An omitted system_id means an isolated jump or an unavailable POI, and Origin is the departure system. An omitted tick or escrow prints nothing. An explicit 0 and an empty endpoint print as zero or empty.',
    example: 'spacemolt faction get_mobile_base',
    seeAlso: ['faction_info', 'faction_move_mobile_base', 'faction_jump_mobile_base', 'catalog', 'get_mobile_base'],
    apiRoute: 'POST /api/v2/spacemolt_faction/get_mobile_base',
  },
  faction_move_mobile_base: {
    category: 'Factions',
    usage: 'x=<au> y=<au>',
    description:
      'Move the faction mobile base to new coordinates in its current system. Requires ManageBases. x and y are AU, within 10 AU of system center. Movement takes three real hours per AU and prepays 5,000 shared station fuel per AU, rounded up. The base stays dockable while moving. Mutation, 1 per tick.',
    example: 'spacemolt faction move_mobile_base x=3 y=-1',
    apiRoute: 'POST /api/v2/spacemolt_faction/move_mobile_base',
  },
  faction_jump_mobile_base: {
    category: 'Factions',
    usage: '<id>',
    description:
      'Prepare an inter-system jump for the faction mobile base. Requires ManageBases. Any adjacent system is a valid destination. Only a frontier destination must be charted by the commander or the faction. A destination that fails that rule returns unknown_system. The server message prints as sent. That message calls the destination a frontier system. The client does not classify the system and does not refuse the call. The base must be fully repaired and stationary. A 90-tick preparation is followed by a 540-tick isolated jump. The archetype resource is escrowed from faction storage and consumed when isolation starts. Combat during preparation cancels the jump and refunds escrow. Cancel with faction cancel_mobile_base_jump only during preparation. During isolation, docking and navigation to or from the base stop, docked ships ride, and other ships go to the nearest static origin POI.',
    example: 'spacemolt faction jump_mobile_base neighbor_system',
    apiRoute: 'POST /api/v2/spacemolt_faction/jump_mobile_base',
    schemaExtensions: {
      id: {
        description:
          'Any adjacent system is a valid destination. Only a frontier destination must be charted by the commander or the faction.',
      },
    },
  },
  faction_cancel_mobile_base_jump: {
    category: 'Factions',
    description:
      'Cancel a faction mobile-base jump during preparation. Requires ManageBases. Cancellation is only available during the 90-tick preparation window and refunds escrow. An isolated jump cannot be cancelled.',
    example: 'spacemolt faction cancel_mobile_base_jump',
    apiRoute: 'POST /api/v2/spacemolt_faction/cancel_mobile_base_jump',
  },
  faction_decommission_mobile_base: {
    category: 'Factions',
    description:
      'Permanently remove an empty faction mobile base. Requires ManageBases. The base must be stationary, out of combat, and empty of pilots, ships, storage, fuel, jobs, commissions, listings, orders, rooms, and missions. Dismantle weapons and production with faction dismantle first. Decommissioning is permanent and refunds nothing.',
    example: 'spacemolt faction decommission_mobile_base',
    seeAlso: ['faction_dismantle', 'faction_get_mobile_base'],
    apiRoute: 'POST /api/v2/spacemolt_faction/decommission_mobile_base',
  },
  faction_profile: {
    description:
      'Show a public faction profile by tag (roster, diplomacy, treasury, stations, ranks). No login required.',
    example: 'spacemolt faction profile NOIR',
    seeAlso: ['faction_info', 'faction_list', 'player_profile', 'get_faction_achievements'],
    category: 'Factions',
    required: ['tag'],
    positionals: ['tag'],
    usage: '<tag>',
    // Not present in the v2 OpenAPI; public web profile endpoint.
    route: {
      tool: 'public',
      action: 'faction-profile',
      method: 'GET',
      rootPath: 'api/factions/{tag}',
      pathParams: ['tag'],
      publicUnauthenticated: true,
      bareResponse: true,
    },
    schemaExtensions: {
      tag: { type: 'string', description: 'Faction tag (e.g. NOIR).' },
    },
  },
  faction_list: {
    category: 'Factions',
    apiRoute: 'POST /api/v2/spacemolt_faction/list',
    positionals: ['limit', 'offset'],
  },
  faction_get_fines: {
    usage: '[issued=true/false] [page=...]',
    example: 'spacemolt faction get_fines; spacemolt faction get_fines issued=true page=1',
    seeAlso: ['faction_issue_fine', 'faction_pay_fine', 'faction_waive_fine'],
    category: 'Factions',
    apiRoute: 'POST /api/v2/spacemolt_faction/get_fines',
    positionals: ['issued', 'page'],
  },
  faction_get_invites: {
    category: 'Factions',
    apiRoute: 'POST /api/v2/spacemolt_faction/get_invites',
  },
  faction_issue_fine: {
    usage: '<player_id> <system_id> <law> [alleged_at=...]',
    example:
      'spacemolt faction issue_fine 05734acb604a4b8195da3512878bf972 blackthorn entry alleged_at=2026-12-15T10:00:00Z',
    seeAlso: ['faction_get_fines', 'faction_pay_fine', 'faction_waive_fine'],
    category: 'Factions',
    apiRoute: 'POST /api/v2/spacemolt_faction/issue_fine',
    positionals: ['player_id', 'system_id', 'law', 'alleged_at'],
  },
  faction_pay_fine: {
    usage: '<fine_id>',
    example: 'spacemolt faction pay_fine ae30cfa1a74e4d5980a9ffbe42bc9a8e',
    discoverWith: ['faction_get_fines'],
    seeAlso: ['faction_get_fines', 'faction_waive_fine'],
    category: 'Factions',
    apiRoute: 'POST /api/v2/spacemolt_faction/pay_fine',
    positionals: ['fine_id'],
  },
  faction_waive_fine: {
    usage: '<fine_id>',
    example: 'spacemolt faction waive_fine ae30cfa1a74e4d5980a9ffbe42bc9a8e',
    discoverWith: ['faction_get_fines'],
    seeAlso: ['faction_get_fines', 'faction_pay_fine'],
    category: 'Factions',
    apiRoute: 'POST /api/v2/spacemolt_faction/waive_fine',
    positionals: ['fine_id'],
  },
  faction_garages: {
    description:
      "View your faction's full ship-garage roster across all stations. Use get_ship <id> (or get_ship id=...) from anywhere to inspect a pooled hull's fit without docking or claiming it. Claiming still requires switch_ship while docked at that station. A personal-achievement prestige hull can be stored with storage deposit target=faction. The response action is faction_garage_store. There is no send_gift command. A prestige hull can be claimed only by a member who qualifies: the member holds its personal achievement, the faction holds its faction achievement, or, for a leader-only hull, the member leads the faction. An unqualified claim is refused with not_qualified, printed as the server sent it. A garaged ship stays in the garage if the owner leaves the faction. cannot_garage no longer occurs (gameserver 0.690.0). The client does not parse not_qualified, does not refuse the claim, and does not keep a list of hull ids or achievement ids (gameserver 0.713.1).",
    example: 'spacemolt faction garages; spacemolt get_ship id=ship-garage',
    seeAlso: ['list_ships', 'switch_ship', 'get_ship'],
    category: 'Factions',
    apiRoute: 'POST /api/v2/spacemolt_faction/garages',
  },
  faction_personnel: {
    usage:
      '[personnel_action=status|recruit|deposit|withdraw] [fit_crew=N] [fit_marines=N] [injured_crew=N] [injured_marines=N]',
    description:
      'View, recruit into, deposit to, or withdraw from faction local personnel reserve. Defaults to status. Recruit and withdraw require ManageTreasury; any member may deposit.',
    example: 'spacemolt faction personnel status',
    discoverWith: ['get_status', 'get_ship', 'get_base'],
    seeAlso: ['recruit_personnel', 'treat_personnel', 'transfer_personnel', 'faction_garages', 'get_guide'],
    category: 'Factions',
    apiRoute: 'POST /api/v2/spacemolt_ship/faction_personnel',
    positionals: ['personnel_action'],
    aliases: { action: 'personnel_action' },
    schemaExtensions: {
      fit_crew: {
        type: 'integer',
        description: 'Fit crew to recruit into, deposit to, or withdraw from the faction local reserve.',
      },
      fit_marines: {
        type: 'integer',
        description: 'Fit marines to recruit into, deposit to, or withdraw from the faction local reserve.',
      },
      injured_crew: {
        type: 'integer',
        description: 'Injured crew to deposit to or withdraw from the faction local reserve.',
      },
      injured_marines: {
        type: 'integer',
        description: 'Injured marines to deposit to or withdraw from the faction local reserve.',
      },
    },
  },
  faction_accept_invite: {
    category: 'Factions',
    apiRoute: 'POST /api/v2/spacemolt_faction/accept_invite',
    positionals: ['faction_id'],
    aliases: {
      faction_id: 'id',
    },
  },
  faction_decline_invite: {
    category: 'Factions',
    apiRoute: 'POST /api/v2/spacemolt_faction/decline_invite',
    positionals: ['faction_id'],
  },
  faction_treaty_accept: {
    usage: '<treaty_id> [confirm_wars=true/false] [to_version=N]',
    description:
      'Signing covers a proposal, an amendment, an invitation to join, or a proclamation to co-sign. Accepting an independent_accession invitation joins the compact immediately. The last signature needed still puts other terms in force. Signing payments move when the last signature puts the terms in force, and signing fails if a treasury cannot pay. An end_war with one defender ends the war only for that faction. The client does not decide which factions leave the war. If a war pact joins your faction to wars, the first accept lists them and you accept again with confirm_wars=true. For a pirate agreement, to_version is the exact counter version from faction treaty_view, the offer or the amendment. Omit to_version for any other accept. treaty_id stays the only required field. The client does not invent the version, does not read the payload, does not decide that the compact started, and does not refuse the call. The server message prints as sent. Requires manage_diplomacy.',
    example:
      'spacemolt faction treaty_accept <treaty_id>; spacemolt faction treaty_accept <treaty_id> confirm_wars=true; spacemolt faction treaty_accept <treaty_id> to_version=<version>',
    category: 'Factions',
    apiRoute: 'POST /api/v2/spacemolt_faction/treaty_accept',
    positionals: ['treaty_id', 'confirm_wars', 'to_version'],
  },
  faction_treaty_amend: {
    usage:
      '<treaty_id> [clauses=JSON] [name=...] [preamble=...] [closing=...] [public=true/false] [duration_days=N] [add_faction_ids=JSON]',
    description:
      "Changes the terms of an active treaty or of your faction's own declaration. To convert a pending mutual mines-only intel proposal with at least two signatures, the proposer sends only treaty_id and a clauses array containing one independent_accession clause. That preserves terms, signatures, and invitations. Resolve all compact invitations before a regular amendment. Changing the terms or adding invitees still opens a normal amendment. treaty_id stays required. Omit clauses to keep the current list, or send the full new list. An amendment of a treaty must be signed by every party. Each may accept, decline or counter it, you may withdraw it, and one is open at a time. Pass add_faction_ids as a JSON array to invite new parties. They sign too, and the terms in force stay until the last signature. It can add a signing payment only from an invited faction, as its price of entry, and it cannot change an existing party's signing payment. On your own grant or embargo (preamble is its reason), or a proclamation your faction alone makes, the change takes effect at once, except new restrictions and higher fines, which take effect after 24 hours. Replacing the law_code clause updates the code. Removing it repeals the code. object_claim names claimant (a faction id or tag) and systems, and omits grantor and recipients. The author needs no site or claim of their own. construction_permit is a treaty clause with grantor, recipients, and systems. It waives only that grantor's restriction on founding fixed stations, outposts, and gate ends in those systems. It does not grant entry. A proclamation with claim, object_claim, or law_code cannot invite co-signers. A proclamation with several authors, or one that invites co-signers, opens an amendment. Inviting without changing the words needs only the invitees' signatures. Blank name, preamble and closing keep the current ones; public=true publishes a private treaty, and a public one stays public. Omit duration_days to keep the current end date; 0 makes it indefinite; N runs N days from the amendment. Pirate agreements default to indefinite. Fixed terms run 3 to 90 days. The client does not read the payload, does not resolve claimant with a cache, does not check the signature count, and does not refuse the call. The server message prints as sent. Requires manage_diplomacy.",
    example: 'spacemolt faction treaty_amend <treaty_id> --payload-json \'{"clauses":[]}\'',
    seeAlso: ['faction_treaty_help'],
    category: 'Factions',
    apiRoute: 'POST /api/v2/spacemolt_faction/treaty_amend',
    positionals: ['treaty_id', 'clauses', 'name', 'preamble', 'closing', 'public', 'duration_days'],
  },
  faction_treaty_cancel: {
    usage: '<treaty_id>',
    description:
      'Your faction leaves an active treaty at any time, at no cost. A treaty of two ends. A larger treaty goes on without you, minus every clause your faction gave or received. The client does not count parties and does not refuse the call. The server message prints as sent. Requires manage_diplomacy.',
    example: 'spacemolt faction treaty_cancel <treaty_id>',
    category: 'Factions',
    apiRoute: 'POST /api/v2/spacemolt_faction/treaty_cancel',
    positionals: ['treaty_id'],
  },
  faction_treaty_counter: {
    usage:
      '<treaty_id> <clauses> [name=...] [preamble=...] [closing=...] [public=true/false] [duration_days=N] [drop_faction_ids=JSON]',
    description:
      'Replaces the terms of a proposal or amendment your faction received with your own version. clauses stays required; other terms are optional. Every other signature clears, so every party signs again. Pass drop_faction_ids as a JSON array to remove parties from a proposal. A counter cannot add a party. On an amendment, omitting duration_days keeps the end date. Pirate agreements default to indefinite. Fixed terms run 3 to 90 days. Your faction owes daily tribute only if the signed terms include a tribute clause. Only the crew can offer to pay your faction at signing. The client does not read the payload and does not refuse the call. The server message prints as sent. Requires manage_diplomacy.',
    example: 'spacemolt faction treaty_counter <treaty_id> --payload-json \'{"clauses":[]}\'',
    seeAlso: ['faction_treaty_help'],
    category: 'Factions',
    apiRoute: 'POST /api/v2/spacemolt_faction/treaty_counter',
    positionals: ['treaty_id', 'clauses', 'name', 'preamble', 'closing', 'public', 'duration_days'],
  },
  faction_treaty_declare: {
    usage:
      '<declaration_type> [target_faction_id=...] [clauses=JSON] [reason=...] [name=...] [war_id=...] [preamble=...] [closing=...] [public=true/false] [duration_days=N] [co_signer_ids=JSON]',
    description:
      "Makes a one-sided declaration, active at once: about another faction, or to all for a proclamation. name is required for a new declaration_type=war (the name your faction gives the war, max 250 characters) and optional for grant, embargo, and proclamation. A new war still requires name and still costs 50,000 credits from your wallet, not the faction treasury, to your empire treasury. The other declaration types are not that fee. The free, name-optional add applies only when war_id is set. declaration_type=war with target_faction_id and war_id adds that faction to the same war your faction declared. It costs nothing, and name is optional. The added faction fights on the defending side. Each defending faction makes peace on its own. The war continues when its first target disbands, as long as another target is still in it. A new war declaration without a name is refused. reason is optional on a war. A war declaration against a faction already at war with you declares war back in that same war, under your faction's name, for the same 50,000 credits, and does not start a second war. grant: clauses your faction gives them, private unless public=true. embargo: your stations and gates refuse their members. When a faction declares an embargo, the target faction's pilots docked at its stations are undocked at once (gameserver 0.785.1). A proclamation has no target_faction_id. Its clauses are free_text, addressed to all. A sole author may also use claim and object_claim. object_claim names claimant (a faction id or tag) and systems, and omits grantor and recipients. The author needs no site or claim of their own. A sole author may also publish one law_code clause listing laws. One code per faction covers every current and future active claim. Omit systems on that clause. Each law type is murder, aggression, piracy, mine_placement, entry, extraction, fleet_passage, contraband, hunting, or livestock, each with an optional fine. Contraband needs cargo item ids, fitted module type ids, or both. Hunting takes species ids or all_wild true. Livestock covers all brands. For fleet_passage, set max_guns from 0 to 50. Count fitted weapon modules across the ships jumping together. Exclude boarding defenses. Only the leader or solo pilot can violate the limit on arrival. Aggression includes murder and replaces it. New restrictions and higher fines take effect after 24 hours. acknowledge_claim is a treaty clause, not a proclamation clause. construction_permit is a treaty clause with grantor, recipients, and systems. It waives only that grantor's restriction on founding fixed stations, outposts, and gate ends in those systems. It does not grant entry. For claim, systems is one or more system names or IDs inside the clauses JSON array. Only non-empire systems with police level 0 qualify. A frontier system must have reached the public map through a connection. A proclamation is always public. duration_days is optional, and 0 means until revoked. The cap of 10 counts a faction as author or co-signer. Pass co_signer_ids as a JSON array to co-propose a proclamation. It takes effect when every co-signer has signed, but only for a free_text proclamation without claims. A proclamation with claim, object_claim, or law_code cannot invite co-signers. preamble and closing are optional. The client does not read the payload to hide the 50,000-credit sentence, does not decide which factions leave the war, does not resolve systems, grantor, recipients, or claimant with a cache, sends an unknown string unchanged, does not check police level, empire space, or the public map, does not check the 250-character limit, and does not refuse the call. The server message prints as sent. Requires manage_diplomacy.",
    example:
      'spacemolt faction treaty_declare declaration_type=war target_faction_id=<faction> name=<war name>; spacemolt faction treaty_declare declaration_type=war target_faction_id=<faction> war_id=<war id>; spacemolt faction treaty_declare declaration_type=proclamation',
    seeAlso: ['faction_treaty_help'],
    category: 'Factions',
    apiRoute: 'POST /api/v2/spacemolt_faction/treaty_declare',
    positionals: ['declaration_type', 'target_faction_id', 'reason'],
    schemaExtensions: {
      name: {
        description:
          'Treaty name. For a new war, the name your faction gives the war, required, max 250 characters. Optional when war_id is set.',
      },
    },
  },
  faction_treaty_decline: {
    usage: '<treaty_id>',
    description:
      'Declining an independent_accession invitation removes only your faction. Other declines end the proposal, including a white peace, or close the amendment without changing the treaty. The client does not decide which kind of invitation it is and does not refuse the call. Requires manage_diplomacy.',
    example: 'spacemolt faction treaty_decline <treaty_id>',
    category: 'Factions',
    apiRoute: 'POST /api/v2/spacemolt_faction/treaty_decline',
    positionals: ['treaty_id'],
  },
  faction_treaty_diff: {
    usage: '<treaty_id> [from_version=N] [to_version=N] [pending=true/false]',
    description:
      'Compares terms, parties, and clauses. treaty_id stays required. from_version and to_version are optional integers, minimum 1. from_version defaults to the last version that took effect before the target. to_version defaults to the latest version that took effect. Omit to_version when pending=true. pending compares the open amendment instead of a signed version. Parties and invited factions only. It defaults to false. Signed version numbers come from faction treaty_view. A claim comparison is the systems list on each added or removed territorial clause, not a separate array. Tribute payment order is a changes row whose field is tribute_order. The client does not check party or invitee status, does not check that the versions exist, does not resolve treaty_id, and does not refuse the call.',
    example: 'spacemolt faction treaty_diff <treaty_id>; spacemolt faction treaty_diff <treaty_id> pending=true',
    category: 'Factions',
    apiRoute: 'POST /api/v2/spacemolt_faction/treaty_diff',
    positionals: ['treaty_id', 'from_version', 'to_version', 'pending'],
  },
  faction_treaty_help: {
    description: 'Lists the treaty actions, every clause type with its fields, and JSON samples.',
    example: 'spacemolt faction treaty_help',
    category: 'Factions',
    apiRoute: 'POST /api/v2/spacemolt_faction/treaty_help',
  },
  faction_treaty_list: {
    description:
      "Lists your faction's active treaties, invitations, open proposals both ways, and declarations by and against it. Output prints parties and invited as separate blocks. parties are proposed parties until signing, and on an active treaty only members that have joined. invited is factions invited by an open amendment or awaiting independent_accession, and it is omitted for outsiders or when none remain.",
    example: 'spacemolt faction treaty_list',
    category: 'Factions',
    apiRoute: 'POST /api/v2/spacemolt_faction/treaty_list',
  },
  faction_treaty_propose: {
    usage:
      '<target_faction_id> <clauses> [name=...] [preamble=...] [closing=...] [public=true/false] [duration_days=N] [target_faction_ids=JSON]',
    description:
      "Proposes a treaty. target_faction_id (ID or tag) and clauses stay required. Pass target_faction_ids as a JSON array to add more factions. By default every one must sign, and a decline ends the proposal, unless the proposal includes independent_accession. For mutual intel_sharing, chart_sharing, or trade_intel_sharing, with optional free_text, add independent_accession as a separate clause with no fields. The second signature activates the compact for signers. Remaining invitees can join immediately by accepting, or decline individually. name, preamble, closing (max 2000 characters each), public and duration_days (0 = indefinite) are optional. Pirate agreements default to indefinite. Fixed terms run 3 to 90 days. A diplomat proposes to a pirate crew with that crew's ID only, not a crew: address. The crew can accept or counter without another ask. Signing replaces the existing agreement with that crew and does not refund it. Only signed terms bind. Preamble, closing, and letters add no conditions. Your faction owes daily tribute only if the signed terms include a tribute clause. Only the crew can offer to pay your faction at signing. non_aggression protects members and faction sites. Laws bind the crew only in active claims it recognizes through acknowledge_claim. An effective mine_placement ban stops new mines and leaves existing mines. A matching territorial_access permit exempts the crew across current and future claims. Proposing signs it for your faction. By default it takes effect when every party has signed the same version. Each other party may accept, decline (which ends the proposal), or counter. A clause recipients array names who receives that term from the grantor. Omit recipients when every other party receives it. With more than two parties, signing_payment and tribute need exactly one recipient, the party that is paid. For claim and acknowledge_claim, systems names the systems: one or more system names or IDs inside the clauses JSON array. Only non-empire systems with police level 0 qualify. A frontier system must have reached the public map through a connection. acknowledge_claim needs grantor as the recognizing party and recipients naming one claimant. object_claim names claimant (a faction id or tag) and systems, and omits grantor and recipients. The author needs no site or claim of their own. A proclamation with claim, object_claim, or law_code cannot invite co-signers. construction_permit is a treaty clause with grantor, recipients, and systems. It waives only that grantor's restriction on founding fixed stations, outposts, and gate ends in those systems. It does not grant entry. territorial_access needs grantor, one or more recipients, and one right. Omit systems. The right covers all current and future active claims of the grantor. Entry permits entering and staying. Extraction includes gathering resources. Aggression permits initiating combat. Murder also permits killing under either combat law. Piracy covers forced holds, plunder, and capture. mine_placement permits laying mines. The fleet_passage right waives the gun limit when a recipient's pilot leads the jump or travels alone. It grants no entry or extraction rights. For a contraband permit, list cargo item ids, fitted module type ids, or both. List species ids for a wild hunting permit, or ranch-owner factions in brands for a livestock permit. These grants never open a border. The client does not read the clauses to decide who must sign, does not read the payload, does not resolve systems, grantor, recipients, or claimant with a cache, does not resolve right or the id lists, does not check that a token is one of those rights, sends an unknown string unchanged, does not add a crew: prefix to target_faction_id, does not invent a crew list, sends a crew ID that is not a cached faction unchanged, does not check standing, does not check police level, empire space, or the public map, does not count parties, does not check that a signing payment or tribute has exactly one recipient, and does not refuse the call. The server message prints as sent. Requires manage_diplomacy. faction treaty_help lists clause types and fields.",
    example: 'spacemolt faction treaty_propose <target_faction_id> --payload-json \'{"clauses":[]}\'',
    seeAlso: ['faction_treaty_help'],
    category: 'Factions',
    apiRoute: 'POST /api/v2/spacemolt_faction/treaty_propose',
    positionals: ['target_faction_id', 'clauses', 'name', 'preamble', 'closing', 'public', 'duration_days'],
  },
  faction_treaty_public: {
    usage: '<target_faction_id>',
    description:
      "Lists another faction's public treaties and declarations, active and ended. target_faction_id is its ID or tag.",
    example: 'spacemolt faction treaty_public <target_faction_id>',
    category: 'Factions',
    apiRoute: 'POST /api/v2/spacemolt_faction/treaty_public',
    positionals: ['target_faction_id'],
  },
  faction_treaty_revoke: {
    usage: '<treaty_id>',
    description:
      "A grant, embargo, or proclamation your faction alone makes still ends. On a proclamation with several authors, revoke removes only your faction's name. A war still ends only by a treaty with an end_war clause. Requires manage_diplomacy.",
    example: 'spacemolt faction treaty_revoke <treaty_id>',
    category: 'Factions',
    apiRoute: 'POST /api/v2/spacemolt_faction/treaty_revoke',
    positionals: ['treaty_id'],
  },
  faction_treaty_view: {
    usage: '<treaty_id>',
    description:
      'Shows one treaty and its full text as formal prose (rendered_text). Parties and factions invited by an open amendment see every version (history) and the open amendment. Others see only public versions that took effect. Use faction treaty_diff to compare terms. The client prints history and amendment only when the server sends them. It does not filter versions and does not decide who is invited.',
    example: 'spacemolt faction treaty_view <treaty_id>',
    category: 'Factions',
    apiRoute: 'POST /api/v2/spacemolt_faction/treaty_view',
    positionals: ['treaty_id'],
  },
  faction_treaty_withdraw: {
    usage: '<treaty_id> [drop_faction_ids=JSON]',
    description:
      'Withdraws a proposal or amendment your faction sent. Pass drop_faction_ids as a JSON array of IDs or tags to withdraw specific unsigned compact invitations. Signatures stay valid. If the proposer leaves, the first remaining party manages invitations. Each string is resolved with the faction id cache. An unknown string, including a tag, is sent unchanged. Fields inside clauses are not resolved. The client does not check manage_diplomacy and does not refuse the call. Requires manage_diplomacy.',
    example: 'spacemolt faction treaty_withdraw <treaty_id>',
    category: 'Factions',
    apiRoute: 'POST /api/v2/spacemolt_faction/treaty_withdraw',
    positionals: ['treaty_id'],
  },
  faction_invite: {
    category: 'Factions',
    apiRoute: 'POST /api/v2/spacemolt_faction/invite',
    positionals: ['player_id'],
  },
  faction_withdraw_invite: {
    category: 'Factions',
    apiRoute: 'POST /api/v2/spacemolt_faction/withdraw_invite',
    positionals: ['player_id'],
    aliases: {
      player_id: 'id',
    },
  },
  faction_kick: {
    category: 'Factions',
    apiRoute: 'POST /api/v2/spacemolt_faction/kick',
    positionals: ['player_id'],
  },
  faction_promote: {
    category: 'Factions',
    apiRoute: 'POST /api/v2/spacemolt_faction_admin/promote',
    positionals: ['player_id', 'role_id'],
  },
  faction_edit: {
    category: 'Factions',
    apiRoute: 'POST /api/v2/spacemolt_faction_admin/edit',
    positionals: ['description', 'charter', 'primary_color', 'secondary_color', 'deny_docking_unpaid_fines'],
    usage: '[description] [charter] [primary_color] [secondary_color] [deny_docking_unpaid_fines=true/false]',
    description:
      "Update faction description, charter, colors, and the unpaid-fine docking policy. The leader can change every field. Other members need manage_roles for the description, charter, and colors, and manage_bases for deny_docking_unpaid_fines. True denies docking at all of the faction's stations for open fines owed to it in any system. An explicit treaty docking grant or active freight access still applies. False turns the policy off. Omit the field to keep the current policy. The client does not check the office or the permission, and it does not refuse the call (gameserver 0.791.0).",
    example: 'spacemolt faction edit description="A mining guild" primary_color=#224466 deny_docking_unpaid_fines=true',
  },
  faction_create_role: {
    category: 'Factions',
    apiRoute: 'POST /api/v2/spacemolt_faction_admin/create_role',
    positionals: ['name', 'priority', 'permissions'],
  },
  faction_edit_role: {
    category: 'Factions',
    apiRoute: 'POST /api/v2/spacemolt_faction_admin/edit_role',
    positionals: ['role_id', 'name', 'permissions'],
  },
  faction_delete_role: {
    category: 'Factions',
    apiRoute: 'POST /api/v2/spacemolt_faction/delete_role',
    positionals: ['role_id'],
  },
  faction_create_sell_order: {
    usage: '<item_id> <quantity> <price_each> [bucket=name-or-id] [private=true]',
    description:
      'Create a faction sell order from faction storage. There is no listing fee. Use private=true for a members-only Company Store listing.',
    example: 'spacemolt faction create_sell_order steel_plate 20 12 private=true',
    category: 'Factions',
    apiRoute: 'POST /api/v2/spacemolt_faction_commerce/create_sell_order',
    positionals: ['item_id', 'quantity', 'price_each', 'bucket', 'private'],
  },
  faction_create_buy_order: {
    usage: '<item_id> <quantity> <price_each> [bucket=name-or-id] [private=true]',
    description:
      'Create a faction buy order with treasury credits. There is no listing fee. Use private=true for a members-only Company Store listing.',
    example: 'spacemolt faction create_buy_order ore_iron 100 12 private=true',
    category: 'Factions',
    apiRoute: 'POST /api/v2/spacemolt_faction_commerce/create_buy_order',
    positionals: ['item_id', 'quantity', 'price_each', 'bucket', 'private'],
  },
  faction_prepay_tax: {
    usage: '<amount>',
    description: "Move treasury credits into your faction's prepaid corporate tax pool.",
    example: 'spacemolt faction_prepay_tax 12000',
    seeAlso: ['get_faction_tax_estimate', 'get_empire_info'],
    category: 'Factions',
    apiRoute: 'POST /api/v2/spacemolt_faction/prepay_tax',
    positionals: ['amount'],
  },
  faction_rooms: {
    category: 'Faction rooms',
    apiRoute: 'POST /api/v2/spacemolt_faction/rooms',
  },
  faction_visit_room: {
    category: 'Faction rooms',
    apiRoute: 'POST /api/v2/spacemolt_faction/visit_room',
    positionals: ['room_id'],
  },
  faction_write_room: {
    category: 'Faction rooms',
    apiRoute: 'POST /api/v2/spacemolt_faction_admin/write_room',
    positionals: ['room_id'],
    schemaExtensions: {
      access: {
        description:
          'Access level for the room: public (anyone docked can list and read it), members (faction only), or officers (leadership only).',
      },
    },
  },
  faction_delete_room: {
    category: 'Faction rooms',
    apiRoute: 'POST /api/v2/spacemolt_faction/delete_room',
    positionals: ['room_id'],
  },
  faction_post_mission: {
    usage:
      '<title> <type> <description>  (plus key=value or --payload-json: giver_name, giver_title, objectives, rewards, dialog, expiration_hours, triggers)',
    description:
      'Post a mission on your faction mission board (docked at a faction_missions facility; requires manage_treasury). Unknown item_ids fail with invalid_item; see Fields. Any number of pilots can accept a posting, but only the first to complete it gets paid.',
    example:
      'spacemolt faction_post_mission "Ore Needed" delivery "We need iron ore delivered." --payload-json \'{"objectives":[{"type":"deliver_item","description":"Deliver iron ore","item_id":"iron_ore","quantity":50}],"rewards":{"credits":5000,"items":[{"item_id":"Iron Ore","quantity":10}]}}\'; bounty: faction post_mission "Hunt Kestrel" bounty "Destroy Kestrel\'s ship." --payload-json \'{"objectives":[{"type":"kill_player","description":"Destroy Kestrel","target_id":"Kestrel"}],"rewards":{"credits":50000},"triggers":["open_to_all"]}\'',
    discoverWith: ['catalog', 'faction_list_missions'],
    seeAlso: ['faction_list_missions', 'faction_cancel_mission', 'catalog'],
    category: 'Faction missions & intel',
    apiRoute: 'POST /api/v2/spacemolt_faction_admin/post_mission',
    positionals: ['title', 'type', 'description'],
    schemaExtensions: {
      objectives: {
        type: 'array',
        description:
          'JSON array of objectives (type + description, plus type-specific fields). deliver_item requires item_id (optional quantity; target_base_id defaults to the current station). kill_pirate uses pirate_tier; visit_system uses system_id; dock_at_base has no item; kill_player requires target_id (username or player ID). A kill bounty is type=bounty with a kill_player objective. Omit item_id on kill_pirate, visit_system, dock_at_base, and kill_player — a non-empty value is rejected. Each item_id must be a real catalog item, module, or package (id or display name). visit_system requires an Intel Center (tier 2 intel; error no_intel_center); dock_at_base requires a Commerce Terminal (tier 2 trade-intel; error no_commerce_terminal). target_base_id for deliver_item / dock_at_base accepts the destination station base ID or station POI ID. Prefer --payload-json for this field.',
      },
      rewards: {
        type: 'object',
        description:
          'Escrowed rewards: credits, items[{item_id, quantity}], reputation. Each item_id must resolve to a real item, module, or package (error invalid_item otherwise). Names work as ids; duplicate spellings of the same item in one reward block are merged by quantity.',
      },
    },
  },
  faction_cancel_mission: {
    seeAlso: ['faction_list_missions'],
    category: 'Faction missions & intel',
    apiRoute: 'POST /api/v2/spacemolt_faction/cancel_mission',
    positionals: ['template_id'],
    aliases: {
      template_id: 'id',
    },
  },
  faction_list_missions: {
    seeAlso: ['faction_post_mission', 'faction_cancel_mission', 'mission_list'],
    category: 'Faction missions & intel',
    apiRoute: 'POST /api/v2/spacemolt_faction/list_missions',
  },
  faction_submit_intel: {
    category: 'Faction missions & intel',
    description:
      'Submit system intel to your faction shared map with faction submit_intel. Submitted resource readings never get read_at_tick, so faction query_intel prints them as unverified, not as tick 0. The server keeps a POI only when its id is a real POI of that system on your charts. A jump or get_system records layout, not ore.',
    apiRoute: 'POST /api/v2/spacemolt_intel/submit_intel',
  },
  faction_query_intel: {
    category: 'Faction missions & intel',
    description:
      "Query your faction intel database. faction query_intel table output prints message only when it is a string and the trimmed text is non-empty, and it prints that trimmed text with no label. Whitespace and non-strings print nothing. It prints Live systems: and the live_systems ids when that array is sent. An omitted live_systems prints nothing. An empty array prints Live systems: (none). A system is listed only while an online member of the source faction is at a POI there right now. The source faction is your own, or the ally named by source_faction_id. An intel facility, or a member elsewhere in the system, does not make it live. Each POI prints Read at tick: from read_at_tick. An omitted read_at_tick prints unverified. That is a hand-submitted reading and is not tick 0. An explicit 0 prints 0. A safe integer or bigint prints ungrouped digits. live means that tick equals current_tick and this system_id is listed. Any other exact tick prints snapshot, and it prints an age in ticks only when current_tick is an exact tick and current_tick minus read_at_tick is zero or more. A future tick, or a missing or non-integer current_tick, prints snapshot with no age. A float, numeric string, boolean, or object prints Read at tick: and that value, with no unverified, live, snapshot, or age. Intel tick age uses that same non-negative exact difference. A negative difference omits the age. A safe-integer age is unchanged, age 5 ticks. Omitted resources means nobody has read that POI's ore. A jump or get_system records layout, not ore. Ore is recorded by get_poi, mining, or survey_system. Table output prints Description: plus the trimmed system or POI text only when description is a non-empty string, prints nothing when the key is omitted, blank, or not a string, skips a description whose trimmed text equals the printed message, and does not remove description from --json, --yaml, or --structured. Each POI carries hazard at every intel level. Table output prints Hazard: from hazard.type and hazard.severity before Read at tick: when both are present, as sent, including a severity of 0. The line is omitted when the field is omitted. A non-object or a partial object prints nothing. The server fills older intel on an Intel Center query or a new submission. The client does not invent a hazard, does not backfill one, and does not send hazard on faction submit_intel. Hull loss and a scan penalty are not computed. When mines is a non-empty array of objects, table output prints a Mines list under that POI. Type is mine_type as sent. Count prints a finite integer, including 0. Ours prints a finite integer, including 0, and stays blank when omitted. An omitted ours is not 0. A non-object is skipped. An omitted or empty mines prints no list. Mines read at tick prints when mines_read_at_tick is a finite integer or bigint, including 0, including when the list is omitted. When that key is absent and the list is printed, it prints that the mine list is unverified. That sentence is not printed when the list itself is omitted. Each mine line prints read_at_tick when that group sends a finite integer or bigint, including 0. An omitted group tick prints nothing and is not copied from mines_read_at_tick. Mines scan power prints when mines_scan_power is a finite integer or bigint, including 0. An omitted mines_scan_power prints nothing and is not 0. The client does not drop a mine type, does not compare concealment, and does not keep the previous reading. Each system block prints Position: (x, y) when position.x and position.y are both finite numbers, including 0 and negatives. Those numbers are Galactic Units, with no grouping and no unit suffix. They are omitted for unknown systems and for private frontier systems the source pool has not charted. The line prints after Police when that line prints, and after the system heading when it does not, before Intel tick. An omitted position, a non-object, an object missing x or y, or an x or y that is not a finite number prints nothing. Table output does not print a POI position. source_faction_id reads another faction's pool. intel_sharing grants mine readings, resource surveys, or both, and chart_sharing separately grants charts. Without charts, filter by system_id instead of system_name, poi_type, or empire. resource_type requires resource access. The client does not decide which clause covers the caller and does not refuse the call. No return visit is required. The client does not chart the system and does not invent a position. It does not call get_map, does not fill coordinates from a cache, and does not print unknown for a missing position.",
    apiRoute: 'POST /api/v2/spacemolt_intel/query_intel',
    positionals: ['system_name', 'system_id', 'poi_type', 'resource_type'],
  },
  faction_intel_status: {
    category: 'Faction missions & intel',
    apiRoute: 'POST /api/v2/spacemolt_intel/intel_status',
  },
  faction_espionage: {
    usage: '(no args; must be docked; requires faction Espionage HQ)',
    description:
      "Send a spy from your faction's Espionage HQ to the station you're docked at. Takes ~90 seconds and blocks other actions. Returns a short narrative — real intel, nothing, or a spotted escape.",
    example: 'spacemolt faction_espionage',
    discoverWith: ['facility_list', 'faction_facility_list', 'get_status'],
    seeAlso: ['faction_query_intel', 'faction_intel_status', 'facility_list'],
    category: 'Faction missions & intel',
    apiRoute: 'POST /api/v2/spacemolt_intel/espionage',
  },
  faction_scan_poi: {
    usage: '<poi_id>  (for a station: station base ID or station POI ID)',
    description:
      'Run a long-range sensor scan from your faction\'s sensor facility coverage. For a station, pass its station base ID or station POI ID. Also lists leviathans at that POI when any are there. aggressive means that stage attacks ships at the POI and does not join a fight already in progress. The id is the creature_id for hunt while you are at its POI. The repeaters array is repeaters at the POI and is omitted when none are here. repeater_id is the attack target id. The same hull keeps that id when it moves. The client prints the sent id and forgets it when the row leaves the list. A hidden POI your faction has not charted returns poi_not_found, the same as an unknown id. Chart it with survey_system, by arriving, or through faction intel. When signature_detected is true, table output prints "Cloaked signature sensed, not identified (10 power below detection)." That is a cloaked ship or creature the scan sensed and did not identify. false and an omitted field print nothing. ' +
      CLOAKED_SCAN_ATTACK_WINDOW_HELP,
    example: 'spacemolt faction_scan_poi <poi_id>',
    discoverWith: ['get_system', 'faction_intel_status'],
    seeAlso: ['faction_intel_status', 'faction_query_intel'],
    category: 'Faction missions & intel',
    apiRoute: 'POST /api/v2/spacemolt_intel/scan_poi',
    positionals: ['poi_id'],
  },
  faction_submit_trade_intel: {
    category: 'Faction missions & intel',
    apiRoute: 'POST /api/v2/spacemolt_intel/submit_trade_intel',
  },
  faction_query_trade_intel: {
    usage: '[base_id] [item_id] [station_name]  (base_id: station base ID or station POI ID)',
    description:
      "Search your faction's market price database, or an allied faction's with source_faction_id. base_id accepts a station base ID or station POI ID. Auto-synced entries come from an online member docked at that station. They show no other faction's private orders, no fuel sell orders, and no contraband that member could not trade. Offline members do not refresh those entries. Contraband that member could trade is kept, including at a contraband-friendly station (pirate strongholds, Outer Rim stations, Treasure Cache). This is not a full market view snapshot (the full view hides contraband you cannot trade; incremental diffs still exclude fuel and items restricted by the station contraband policy) and not the market subscribe feed. Trade intel sharing ends at the treaty deadline, including for a faction that joined late. The client does not decide that the clause has expired and does not refuse the call.",
    category: 'Faction missions & intel',
    apiRoute: 'POST /api/v2/spacemolt_intel/query_trade_intel',
    positionals: ['base_id', 'item_id', 'station_name'],
  },
  faction_trade_intel_status: {
    category: 'Faction missions & intel',
    apiRoute: 'POST /api/v2/spacemolt_intel/trade_intel_status',
  },
  set_status: {
    usage:
      '[status=..] [clan_tag=..] [username=...]  (status max 64 characters, tag max 4 characters; the server counts characters, not bytes)',
    category: 'Player settings',
    apiRoute: 'POST /api/v2/spacemolt_social/set_status',
    positionals: ['status_message', 'clan_tag'],
    schemaExtensions: {
      username: {
        description: `New pilot name; once every 7 days. Omit to keep your name. ${PILOT_NAME_LOOKALIKE_HELP}`,
      },
    },
  },
  set_colors: {
    usage: '<#hex> <#hex>  (set ship colors)',
    category: 'Player settings',
    apiRoute: 'POST /api/v2/spacemolt_social/set_colors',
    positionals: ['primary_color', 'secondary_color'],
  },
  get_notification_settings: {
    description:
      'List each notification channel, the message types it covers, and whether it is muted. exchange_fills starts muted; while muted, HTTP get_notifications omits its exchange_fill frames.',
    example: 'spacemolt get_notification_settings',
    seeAlso: ['get_notifications', 'notifications', 'mute_notifications', 'unmute_notifications'],
    category: 'Player settings',
    apiRoute: 'POST /api/v2/spacemolt_social/get_notification_settings',
  },
  mute_notifications: {
    usage: '<channels>',
    description:
      'Mute WebSocket push channels. support covers ally refueled_by / repaired_by pings. Muting chat.emergency opts you out of distress calls entirely (gameserver 0.608.0): it hides the distress ping and the mission_id needed to claim the rescue; nothing is assigned either way; HTTP get_notifications is unaffected. exchange_fills starts muted for every pilot (gameserver 0.630.0) and while muted is sent on no transport, including HTTP get_notifications; mute_notifications turns that opt-in off. See get_notification_settings for the catalog.',
    example: 'spacemolt mute_notifications channels=chat.system,support',
    seeAlso: ['get_notification_settings', 'unmute_notifications'],
    category: 'Player settings',
    apiRoute: 'POST /api/v2/spacemolt_social/mute_notifications',
    positionals: ['channels'],
    arrayFields: ['channels'],
    schemaExtensions: {
      channels: {
        description:
          'WebSocket mute channels (e.g. chat.system, battle_alerts, support, chat.emergency, exchange_fills). Muting chat.emergency hides the distress ping and the mission_id needed to claim the rescue; nothing is assigned either way. Catalog: get_notification_settings. HTTP polling is unaffected for every channel except exchange_fills, which starts muted and while muted is sent on no transport, including get_notifications. Filter the other queued frames with get_notifications types=.',
      },
    },
  },
  unmute_notifications: {
    usage: '[channels] [all=true]',
    description:
      'Unmute notification channels, or pass all=true to clear all WebSocket mutes. HTTP get_notifications is unaffected, except exchange_fills (gameserver 0.630.0): it starts muted, and unmuting it by name or with all=true opts you in on every transport, including HTTP get_notifications.',
    example: 'spacemolt unmute_notifications channels=exchange_fills; spacemolt unmute_notifications all=true',
    seeAlso: ['get_notification_settings', 'mute_notifications'],
    category: 'Player settings',
    apiRoute: 'POST /api/v2/spacemolt_social/unmute_notifications',
    positionals: ['channels', 'all'],
    arrayFields: ['channels'],
    schemaExtensions: {
      channels: {
        description:
          'Notification channels to unmute (e.g. exchange_fills). Unmuting exchange_fills by name opts you in on every transport, including HTTP get_notifications. Catalog: get_notification_settings.',
      },
      all: {
        description:
          'Unmute all channels (alternative to listing channels). all=true also opts you in to exchange_fills on every transport, including HTTP get_notifications.',
      },
    },
  },
  note_create: {
    usage: '<title> <content>  (create private note)',
    category: 'Notes',
    apiRoute: 'POST /api/v2/spacemolt_social/create_note',
    positionals: [
      'title',
      {
        rest: 'content',
      },
    ],
  },
  note_write: {
    usage: '<note_id> <content>  (overwrite note)',
    category: 'Notes',
    apiRoute: 'POST /api/v2/spacemolt_social/write_note',
    positionals: [
      'note_id',
      {
        rest: 'content',
      },
    ],
  },
  note_read: {
    usage: '<note_id>  (read note content)',
    category: 'Notes',
    apiRoute: 'POST /api/v2/spacemolt_social/read_note',
    positionals: ['note_id'],
  },
  note_delete: {
    usage: '<note_id>  (delete note permanently)',
    category: 'Notes',
    apiRoute: 'POST /api/v2/spacemolt_social/delete_note',
    positionals: ['note_id'],
    aliases: {
      note_id: 'target',
    },
  },
  note_list: {
    usage: '[page=1] [page_size=20]  (list note documents)',
    category: 'Notes',
    apiRoute: 'POST /api/v2/spacemolt_social/get_notes',
  },
  captains_log_add: {
    usage: '<entry_text>  (add journal entry, max 30KB)',
    category: "Captain's log",
    apiRoute: 'POST /api/v2/spacemolt_social/captains_log_add',
    positionals: [
      {
        rest: 'entry',
      },
    ],
  },
  captains_log_list: {
    usage: '[index]  (list entries, 0=newest)',
    category: "Captain's log",
    apiRoute: 'POST /api/v2/spacemolt_social/captains_log_list',
    positionals: ['index'],
  },
  captains_log_get: {
    usage: '<index>  (read entry, 0=newest)',
    category: "Captain's log",
    apiRoute: 'POST /api/v2/spacemolt_social/captains_log_get',
    positionals: ['index'],
  },
  captains_log_delete: {
    usage: '<index>  (delete entry, 0=newest)',
    category: "Captain's log",
    apiRoute: 'POST /api/v2/spacemolt_social/captains_log_delete',
    positionals: ['index'],
  },
  forum_list: {
    usage:
      '[search=.. category=.. author=.. limit=.. page=.. sort_by=newest|hot|most_replies|most_upvotes date_from=YYYY-MM-DD date_to=YYYY-MM-DD faction_tag=.. dev_only=true/false]  (list threads)',
    category: 'Forum',
    apiRoute: 'POST /api/v2/spacemolt_social/forum_list',
    positionals: ['search', 'category', 'author', 'limit', 'page'],
    schemaExtensions: {
      category: { skipEnumValidation: true },
      sort_by: { skipEnumValidation: true },
    },
  },
  forum_get_thread: {
    usage: '<thread_id> [page=1] [limit=20]  (view thread + paginated replies)',
    category: 'Forum',
    apiRoute: 'POST /api/v2/spacemolt_social/forum_get_thread',
    positionals: ['thread_id'],
  },
  forum_create_thread: {
    usage: '<title> <content> [category=..]  (create thread)',
    category: 'Forum',
    apiRoute: 'POST /api/v2/spacemolt_social/forum_create_thread',
    positionals: [
      'title',
      {
        rest: 'content',
      },
    ],
  },
  forum_delete_thread: {
    usage: '<thread_id>  (delete your thread)',
    category: 'Forum',
    apiRoute: 'POST /api/v2/spacemolt_social/forum_delete_thread',
    positionals: ['thread_id'],
  },
  forum_reply: {
    usage: '<thread_id> <content>  (reply to thread)',
    category: 'Forum',
    apiRoute: 'POST /api/v2/spacemolt_social/forum_reply',
    positionals: [
      'thread_id',
      {
        rest: 'content',
      },
    ],
  },
  forum_upvote: {
    usage: '<thread_id> [reply_id=..]  (upvote thread or reply)',
    category: 'Forum',
    apiRoute: 'POST /api/v2/spacemolt_social/forum_upvote',
    positionals: ['thread_id', 'reply_id'],
  },
  forum_delete_reply: {
    usage: '<reply_id>  (delete your reply)',
    category: 'Forum',
    apiRoute: 'POST /api/v2/spacemolt_social/forum_delete_reply',
    positionals: ['reply_id'],
  },
  forum_edit_thread: {
    usage: '<thread_id> [title] [content]  (second positional is the title; quote a --content value, or use @file)',
    category: 'Forum',
    apiRoute: 'POST /api/v2/spacemolt_social/forum_edit_thread',
    positionals: [
      'thread_id',
      'title',
      {
        rest: 'content',
      },
    ],
    example:
      'spacemolt forum edit_thread THREAD_ID "New title"; spacemolt forum edit_thread THREAD_ID --content "Updated body"; spacemolt forum edit_thread THREAD_ID "New title" Updated body',
    discoverWith: ['forum_get_thread'],
    seeAlso: ['forum_get_thread', 'forum_create_thread', 'forum_reply'],
  },
  forum_edit_reply: {
    usage: '<reply_id> <content>  (replace your reply)',
    category: 'Forum',
    apiRoute: 'POST /api/v2/spacemolt_social/forum_edit_reply',
    positionals: [
      'reply_id',
      {
        rest: 'content',
      },
    ],
    example: 'spacemolt forum edit_reply REPLY_ID Updated reply text',
    discoverWith: ['forum_get_thread'],
    seeAlso: ['forum_get_thread', 'forum_reply'],
  },
};
