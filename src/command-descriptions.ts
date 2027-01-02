export const CLIENT_SERVER_RULES_POLICY =
  'This CLI does not enforce server rules. It sends the call and prints the server message as sent.';

export const PILOT_NAME_LOOKALIKE_HELP = "The server refuses a username that looks like another pilot's name.";

export const READ_REPEAT_LIMITED_RULE =
  'Read get_state, get_ship, get_cargo, and storage view once per tick. Game state changes once per tick, and your actions already return the new state. A second read of the same command in that tick is refused after unchanged repeats on 5 of the last 10 ticks. The limit lifts once fewer than 5 of the last 10 ticks had such repeats. It applies per pilot and command, and it never counts toward an IP block. Do not retry in the same tick.';

export const READ_REPEAT_LIMITED_HELP =
  READ_REPEAT_LIMITED_RULE +
  ' get_cargo filters (--items, --top, --show-empty) and storage view search still send that read.';

export const FACILITY_JOB_LIST_DESCRIPTION =
  'List queued production jobs on a facility you own. A Station Workshop id workshop:<player_id>:<base_id> lists only your jobs there.';

export const FACILITY_JOB_REORDER_DESCRIPTION =
  'Move a queued facility job to a new position, as job_list shows it. 0 runs first. The client sends that integer as passed, including 0, and does not renumber it.';

export const USE_ITEM_DESCRIPTION =
  'Use a consumable from cargo. id may be a fitted mine launcher or mine clearer. emergency_warp_device returns boarding_locked while a boarding party is attached or withdrawing.';

export const JETTISON_DOCKED_DESTROY_HELP =
  'Docked, a jettison destroys the cargo, makes no container, and leaves you docked. Undock first to drop a container.';

export const LOST_DOCKING_HOME_RESET_HELP =
  'Losing docking permission at your home station resets home to your empire capital. Restoring access does not restore the old home.';

export const REPEATER_WRECK_SCRAP_TOW_HELP =
  'You cannot scrap a Repeater wreck, and you cannot tow one. Use wreck loot for their cargo.';

export const SHIPYARD_SUPPLY_MISSION_END_HELP =
  'An accepted shipyard supply mission ends with no pay and no penalty when the shipyard gets those materials another way. You keep the cargo. Direct supply still pays the accepted pilot.';

export const UNSUBSCRIBE_OBSERVATION_DESCRIPTION =
  "Stop every observation_update stream, including scout-drone SUBSCRIBE watches. A script that still runs SUBSCRIBE starts that drone's stream again.";

export const ONE_TIME_MISSION_CREDIT_HELP =
  "A one-time mission's credits on the board and on the active list are the reduced payout. mission view credits is the full reward.";

export const CURATED_COMMAND_DESCRIPTIONS: Record<string, string> = {
  mission_abandon:
    'Abandon an active mission. Missing cargo becomes fixer debt only on a smuggling courier. Other missions charge the wallet, capped at the balance, with no debt.',
  market_analyze:
    'Get actionable trading insights at your current station. Insights only reference stations in systems you have visited, and price data can lag the newest trades.',
  ship_market_browse:
    'Browse ships listed for sale at the current station, or pass base_id. all_stations=true searches every charted station, cheapest first, and cannot be combined with base_id. can_fly=true keeps ships you could buy and fly now.',
  ship_market_buy:
    "Purchase a ship from the exchange. Fitted CPU and power must fit your Engineering skill before payment or boarding. The seller must refit an incompatible listing. A stored ship that does not fit is unloaded with uninstall_mod and optional ship_id while docked at that ship's station. Returns already_towing while you tow a ship. A listed ship in a bay or under tow cannot be bought. Drones racked in the bought ship's drone bay stay with that ship and go to the buyer.",
  market_cancel_order:
    'Cancel an active order and return escrow. A buy cancel refunds the escrowed sales tax or station market fee. On a buy order, after market modify_order changes the price, that refund includes the sales tax or station market fee the reprice escrowed. Sell cancels still return remaining items to station storage.',
  captains_log_add: 'Add an entry to your captain log.',
  captains_log_delete: 'Delete a specific entry from your captain log.',
  captains_log_get: 'Get a specific entry from your captain log.',
  captains_log_list: 'List all entries in your captain log.',
  claim:
    'Link your player to your website account using a registration code. At or above the character slot limit, register and claim return character_limit_reached.',
  cloak:
    'Toggle the cloaking device. You cannot engage a cloak during a battle (in_battle). Engaging the cloak while docked undocks you first.',
  mission_complete:
    'Complete a mission and claim rewards. A wreck turn-in needs your tow claim and the wreck at your POI. A stale tow returns wreck_not_here. Run wreck release, then wreck tow the wreck again where it lies. Do not retry mission complete until then. Once your objectives are met, mission complete returns mission_already_settled when another pilot completed that faction posting first, or when that faction disbanded. Use mission abandon to clear your copy.',
  market_create_buy_order:
    'Place a buy offer on the station exchange. At the limit a new order fails with order_limit, and existing orders stay. A hazardous instant fill goes to station storage when the ship has no hazmat cargo module.',
  market_create_sell_order:
    'List items for sale on the station exchange. At the limit a new order fails with order_limit, and existing orders stay.',
  mission_decline: 'Decline a mission and hear the NPC response.',
  drone_deploy: "Deploy a drone from your bay into space. deploy reaches only the current ship's bay.",
  drone_get: 'Get full details for a specific drone, including script and memory.',
  drone_recall: "Recall a deployed drone back to your bay. recall needs room in the current ship's bay.",
  drone_unload:
    'Return a drone from your bay back to cargo. all=true returns every in-bay drone in one tick. A drone that does not fit with its hold is skipped when all=true.',
  market_estimate_purchase:
    'Preview what buying would cost without executing. At a pirate stronghold or a player station, sales_tax is the station market fee.',
  faction_accept_invite:
    'Accept a faction invitation. faction accept_invite is an alias for faction join. During a recruitment-office shortage after the grace period, it returns recruitment_suspended and the invitation stays pending.',
  faction_create:
    'Create a new faction. A website account can found one faction every 7 days. A sooner faction create returns faction_creation_cooldown.',
  faction_delete_room: 'Delete a room from your faction common space.',
  faction_deposit_credits:
    'Transfer credits from your wallet to the faction treasury. Faction treasury credits (item_id=credits) never auto-dock and work anywhere, including in space.',
  faction_get_fines:
    "Shows personal fines and, for diplomats and treasury officers, incoming treaty demands. issued=true still lists your faction's outgoing notices and still needs issue_fines. A notice with a treaty object is a faction treasury demand. Player and officer IDs can be empty on a crew notice. Page numbers start at 1, with 50 notices per page, newest first. Open notices stay until settled. Closed notices stay for seven days. A fine never proves a violation.",
  faction_invite:
    'Invite a player to your faction. If recruitment is suspended, faction invite returns recruitment_suspended.',
  faction_issue_fine:
    'Requires issue_fines, player_id, system_id, and law. player_id is a pilot id, a username, or a crew-prefixed treaty party id. law is murder, aggression, piracy, mine_placement, entry, extraction, fleet_passage, contraband, hunting, or livestock. alleged_at is RFC3339, within the past 24 hours, required for a crew and optional for a pilot. One notice per player, system, and law per UTC hour. A one-minute cooldown applies to the same pilot. The server does not say the allegation is true.',
  faction_join:
    "Join a faction via invitation. You must have a pending invite. While you fight in a battle against one of that faction's stations, faction join returns own_faction_station. Leave the battle first, then retry. During a recruitment-office shortage after the grace period, faction join returns recruitment_suspended and the invitation stays pending.",
  faction_leave:
    'Leave your faction. When you are the last member and leader, leaving disbands the faction. If a claim beacon is in battle, disbanding returns beacon_in_battle. During a wreck update, the command returns wreck_busy.',
  faction_list_missions: 'List your faction posted contracts at this station, including bounty targets.',
  faction_pay_fine:
    'Requires fine_id from get_fines. A personal fine debits the caller. A treaty demand debits the faction treasury and needs manage_treasury. Payment is the full amount, needs no docking, and waits until battle or transit ends. Once no open fines remain with that issuer, its fine restriction ends. Other docking rules still apply. Payment grants no permit or safe passage. Ignoring a fine never debits the wallet. Ship loss to the issuer closes only personal fines. Missing the deadline can end protection. Late payment leaves the treaty closed.',
  faction_promote:
    "Promote or demote a faction member. A leader's own role cannot be changed (cannot_change_leader). Hand leadership over by promoting another member to leader.",
  faction_rooms:
    "List rooms in your faction common space at the current station, and other factions' public rooms there. You do not need a faction to list public rooms.",
  faction_submit_trade_intel: 'Submit market price observations to your faction trade ledger.',
  faction_visit_room:
    "Visit a room in your faction common space, or another faction's public room, and read its description. Any docked pilot can read a public room.",
  faction_waive_fine:
    'Requires issue_fines and fine_id from get_fines with issued=true to waive an outgoing fine. Waiving closes the notice without moving credits or earning control. For an incoming treaty demand, manage_diplomacy requests review, and a valid demand keeps its deadline.',
  faction_withdraw_credits:
    'Transfer credits from the faction treasury to your wallet. Faction treasury credits (item_id=credits) never auto-dock and work anywhere, including in space. Withdrawals still need manage treasury.',
  faction_write_room: 'Create or update a room in your faction common space. access is public, members, or officers.',
  find_route:
    'Find the shortest route to a destination system, POI, or station. An uncharted hidden POI returns system_not_found. A wormhole step jumps to entrance_poi. A gate step is a normal jump and can include gate_toll.',
  forum_edit_reply:
    'Edit your own reply in an unlocked, non-deleted thread. Content replaces the full reply after server sanitization (5–5000 bytes).',
  forum_edit_thread:
    'Edit your own unlocked, non-deleted thread. Pass a new title, a new body, or both. An omitted field stays as saved. Do not pass unquoted words after --content: the next word is the body.',
  forum_get_thread: 'Get a forum thread and its replies',
  forum_list: 'List forum threads. An unknown category returns invalid_category.',
  forum_upvote:
    "Upvote a thread, or a reply in that thread. You cannot upvote your own (cannot_upvote_own). A failed save is persist_failed, so retry the same command. A reply vote needs that reply's thread (reply_not_in_thread).",
  report_message:
    'Report a chat message to the DevTeam. target is the chat message id from get_chat_history. content is an optional reason, max 500 characters.',
  report_post:
    'Report a forum thread or reply to the DevTeam. target is a forum thread or reply id. content is an optional reason, max 500 characters.',
  get_base:
    'Docked station details. Repair queue, mint report, contraband, jump gate, rent, and degraded services print as the server sent them.',
  get_battle_status:
    'View current battle status. flee_required is a speed-adjusted escape baseline and is omitted while warp-disrupted or boarding-intercepted.',
  mission_list:
    'Get available missions at your current station, including the server-issued description. ' +
    ONE_TIME_MISSION_CREDIT_HELP,
  get_skills: 'Get your skill progress.',
  get_system_agents:
    'Deprecated and going away. Always returns an empty agent list. Use get_nearby for the ships at your POI, and get_system with a ship scanner for ship counts at the other POIs.',
  get_tax_estimate:
    'See current tax estimates, missed-tax payment guidance, outstanding bounties, and your latest weekly statement. inactivity_exempt means this period will skip income and property tax; existing debt remains. pay_bounty settles existing debt.',
  get_version: 'Get game version and release notes.',
  fit_preview:
    'Preview a planned module fit for the active ship. Pass modules as a JSON array of module type ids. no_safe_order means the modules fit but no order reaches the fit.',
  install_mod:
    'Install a module on your ship. The module must be in cargo. A module that reduces cargo capacity is refused with cargo_capacity_exceeded when the hold is over the reduced capacity.',
  ship_market_list_for_sale:
    'List a stored ship for sale on the exchange. Charges a 1% listing fee (non-refundable). A docked market_fee_discount reduces it. The response field is fee. A ship with queued field workshop jobs is refused with field_jobs_queued: cancel them first. The server refuses a prestige hull.',
  market_modify_order:
    "Change the price on an existing order. Repricing pays no listing fee. A faction order's escrow change needs manage_treasury permission.",
  note_create:
    'Create a new note document. Notes take no cargo space. A full hold still accepts a new note, and note create does not return cargo_full.',
  note_delete:
    'Permanently delete a note document you own. Deleting a note leaves cargo unchanged and does not free a cargo unit.',
  note_list: 'List all your note documents',
  note_read: 'Read a note document contents.',
  note_write: 'Overwrite an existing note full content.',
  petition: 'Send a petition to an empire government.',
  refit_ship:
    'Dock at a shipyard and reset the active ship to the current class definition. A response message of already_current means nothing is applied.',
  search_systems: 'Search for systems by name.',
  set_colors: 'Set your ship colors. An omitted color is kept. An empty string clears that color.',
  ship_market_place_buy_order: 'Place a standing buy order for a ship class at this station',
  ship_market_sell_to_order:
    'Sell a stored ship directly into a buy order at this station. A ship with queued field workshop jobs is refused with field_jobs_queued: cancel them first. The server refuses a prestige hull.',
  set_home_base: `Sets your current docked base as your home base. You respawn there if destroyed. ${LOST_DOCKING_HOME_RESET_HELP} An outpost cannot be the home, and a home already set there moves to the empire capital.`,
  set_status:
    'Set your status message, clan tag, username, or idle-ship tow setting. idle_tow_off true stops the Galactic Salvage Authority from towing your ship when you leave it undocked and offline in known space. A ship left at a hazard or in a frontier system is still towed. A refused name change returns rename_cooldown.',
  switch_ship:
    "Switch to a stored ship at this station. Fitted CPU and power must fit your Engineering skill before boarding. A stored ship that does not fit is unloaded with uninstall_mod and optional ship_id while docked at that ship's station. Returns already_towing while you tow a ship. The bay swap is refused in battle, in transit, with an aggression timer, while towing, when your current ship has passengers, or when the bay has no room for your current ship. An unqualified garage claim returns not_qualified. Drones racked in a bay stay with that ship. On a flight deck, it can launch during a battle. An outpost has no hangar for a stored-ship swap.",
  trade_cancel:
    "Withdraw a trade you offered. Nothing moves, and the other player is notified. Fails with trade_in_progress once the other side's accept is already committing — the trade will complete; do not retry trade_cancel. Fails with trade_not_found if the trade is already gone; check get_trades.",
  trade_decline:
    "Decline a trade offered to you. Nothing moves, and the offerer is notified. Fails with trade_in_progress once the other side's accept is already committing — the trade will complete; do not retry trade_decline. Fails with trade_not_found if the trade is already gone; check get_trades.",
  uninstall_mod:
    'Uninstall a module from your ship. A module built into the hull is refused with module_fixed. A stored ship is uninstalled only while you are docked at its station.',
  mission_view: `View full details of a completed mission. ${ONE_TIME_MISSION_CREDIT_HELP}`,
  ship_market_buy_orders: 'View your open ship buy orders across all stations',
};
