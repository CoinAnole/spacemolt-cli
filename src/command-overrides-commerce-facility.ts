import {
  FACILITY_JOB_LIST_DESCRIPTION,
  FACILITY_JOB_REORDER_DESCRIPTION,
  JETTISON_DOCKED_DESTROY_HELP,
  LOST_DOCKING_HOME_RESET_HELP,
  ONE_TIME_MISSION_CREDIT_HELP,
  READ_REPEAT_LIMITED_HELP,
  SCOUT_DRONE_SUBSCRIBE_HELP,
  SHIPYARD_SUPPLY_MISSION_END_HELP,
  STARTER_SHIP_DRONE_HELP,
} from './command-descriptions.ts';
import {
  EMPIRE_STATION_DOCK_BOUNTY_HELP,
  GATE_END_WRECK_UNTIL_REPAIR_HELP,
  RENTED_FUEL_BUNKER_FULL_HELP,
  RENTED_FUEL_BUNKER_RULE,
} from './command-overrides-core';
import type { CommandOverride } from './commands';

const STORAGE_TRANSFER_SOURCE_DESCRIPTION =
  "Optional source for direct transfers. For the common paths, omit source and target: deposit moves cargo->personal storage, while withdraw moves personal storage->cargo. Use 'storage' with target=faction or a player name to transfer from personal storage, or 'faction' with target=self to transfer faction->personal; use source=faction target=faction to move items between faction compartments (both faction withdrawals require manage_treasury).";

const STORAGE_BUCKET_DESCRIPTION =
  'Optional (target=faction only): a Storage Extension bucket by name or id to deposit into / withdraw from instead of the main store. For an intra-faction move (source=faction target=faction) this is the SOURCE compartment. Empty means the main store. See bucket names via: spacemolt storage view target=faction.';

const STORAGE_DEST_BUCKET_DESCRIPTION =
  "Optional destination compartment by name or id for an intra-faction move (source=faction target=faction): items move from 'bucket' into 'dest_bucket'. Leave either empty to mean the main store (covers main↔bucket and bucket↔bucket). Requires manage_treasury.";

const FACTION_BUILD_BUCKET_DESCRIPTION =
  "For 'faction_build'/'faction_upgrade': a Storage Extension bucket (name or id) to source build/upgrade MATERIALS from, instead of the faction main store. Ship cargo backfills either way.";

const FACTION_BUILD_RANCH_HELP =
  'A ranch (wildlife_corral) needs species, and each species at an anchor POI supports one ranch, so an outpost can run one ranch per species living there. A species already ranched at that POI, by anyone, cannot be ranched there again. The build needs a live wild population that is not hunted out, and an anchor that still has ore. The diet resource does not have to be in the ground. Mining it still shrinks the wild pool the ranch tames from. species stays a named field, not a positional. The client does not check species, population, ore, or the diet resource, and does not refuse the call. Gameserver 0.732.1. Gameserver 0.732.3.';

const RANCH_FACILITY_ID_HELP =
  'Optional when you are docked at an outpost with one ranch. When that outpost has more than one ranch, pass facility_id. Omitting it returns ambiguous_ranch. The server message prints as sent. The client does not count ranches and does not refuse the call. facility_id stays optional.';

const FACTION_MEMBERSHIP_FACILITY_RENT_HELP =
  "Joining that faction makes your facilities at its stations rent-free at once, and any unpaid rent on them is cleared (faction join). Leaving makes your facilities at the faction's stations tenancies that pay it rent each cycle (faction leave). A kicked player's facilities at the faction's stations become tenancies and pay it rent each cycle (faction kick).";

const JETTISON_POI_CONVERSION_HELP =
  'At a POI, purified_water, liquid_nitrogen, liquid_ammonia, and liquid_methane convert at 4 input to 3 output (water_ice, nitrogen_ice, ammonia_ice, and methane_ice); liquid_oxygen converts to oxygen_ice at 4 to 2; coolant_fluid converts to water_ice at 3 to 1. All input is removed, and a partial batch is lost. Table output prints conversion.output_item_id and conversion.output_quantity, including 0.';

const DAMAGED_FACILITY_UPGRADE_HELP =
  'A damaged facility needs a repair before an upgrade. The client does not check damaged and does not refuse the call. The server message prints as sent. Gameserver 0.823.3.';

const OUTSIDER_STATION_RENT_HELP =
  "Anyone outside a faction who owns a facility at that faction's player station pays rent each cycle to the faction's treasury. The faction and its members pay nothing there, so quotes and rent totals for them are 0, not an omitted field. " +
  FACTION_MEMBERSHIP_FACILITY_RENT_HELP +
  ' An active facility with missed_rent_cycles above 0 does not produce or provide its service until the arrears are paid, except storage, fuel bunkers, and ship garages. Status stays the sent enum. An inactive owner does not build new arrears, and a faction builds none while no member is active. Gameserver 0.708.0.';

const FACILITY_COPY_LIMIT_HELP =
  'Station infrastructure with a flat on/off effect is limited to one copy per station, the same idea as dining and leisure. Power plants, life support, capacitor banks, and fuel tank expansions still stack. Gameserver 0.648.3.';

const FACILITY_BUILDABLE_PRINT_HELP =
  'Detail output prints Buildable as yes or no when buildable is a boolean, including an explicit false. The types list prints a Buildable column when any row sends that boolean. An omitted buildable key prints nothing. ' +
  FACILITY_COPY_LIMIT_HELP;

const FACILITY_CYCLE_DRAW_HELP =
  'A facility needs on hand only what it draws each cycle, about maintenance_average_burn_per_cycle, except a dining or leisure venue, which must hold a share of its menu. A short facility comes back at the next cycle once at least one of each upkeep item is in storage. The client does not decide maintenance_satisfied and does not invent an offline charge.';

const FACILITY_MARKET_AUTHENTICATOR_DRAW_HELP =
  'For a market that uses trade_authenticator, such as trade_concourse, the listed trade_authenticator quantity can include the volume charge that grows with recent market trade volume. The cycle draw is the printed maintenance_average_burn_per_cycle as sent, including 0 and a fraction. The client does not divide by 30, does not recompute the charge, and does not split the column into stock and a charge. Gameserver 0.729.5.';

const FACILITY_TYPE_UPKEEP_PRINT_HELP =
  'Detail output prints Req. stock when maintenance_per_cycle is an array: one row per item with name, item id, and quantity, including an explicit quantity 0. An empty array prints Req. stock and (None). An omitted maintenance_per_cycle prints nothing. A fuel line is one of those items. There is no separate fuel field. The types list and the discovery table do not add an upkeep column. Detail output prints Avg burn next to Req. stock when maintenance_average_burn_per_cycle is a non-empty object: the item id and the number as sent, including 0 and a fraction. An omitted key, a non-object, or an empty object prints nothing and is not 0. ' +
  FACILITY_CYCLE_DRAW_HELP +
  ' ' +
  FACILITY_MARKET_AUTHENTICATOR_DRAW_HELP +
  ' Gameserver 0.658.0. Gameserver 0.713.0.';

const FACILITY_LIST_TRADE_AUTHENTICATOR_HELP =
  'Req. stock prints maintenance_per_cycle as quantity and name. An omitted key still adds no column. Avg burn prints maintenance_average_burn_per_cycle on a row when that object is present: the item id and the number as sent, including 0 and a fraction. An omitted key, a non-object, or an empty object adds no column and is not 0. ' +
  FACILITY_CYCLE_DRAW_HELP +
  ' ' +
  FACILITY_MARKET_AUTHENTICATOR_DRAW_HELP +
  ' Gameserver 0.658.0. Gameserver 0.713.0.';

const FACILITY_MARKET_FEE_DISCOUNT_HELP =
  'market_fee_discount is a percent off ship and facility listing fees, not off exchange orders. The client does not keep a list of Ledger Desk, Trading Office, or Brokerage ids. Gameserver 0.732.0.';

const FACILITY_TYPE_LABOR_PRINT_HELP =
  'Detail output prints Labor from labor_cost when that value is defined, including an explicit 0, as sent. An omitted key prints nothing and is not 0. When category is the string production, the line adds per run. When category is infrastructure, service, defense, or ranch, the line adds per cycle (100 ticks). Any other category, a blank category, or a non-string prints the number alone. The types list has no labor column. The client does not look up a facility id to choose the cadence, does not charge labor, and does not decide who pays. Gameserver 0.732.5.';

const OUTPOST_FOUNDING_FEE_HELP =
  'outpost_founding_fee is the outpost fee. It is not founding_fee. founding_fee remains the station fee. The outpost fee is charged by build_outpost on top of the Outpost Kit, taken from the faction treasury first, then the wallet, and dismantle does not refund it.';

const BASE_COST_ELIGIBILITY_HELP =
  'eligible_here is the station check, including Manage Bases, the site, construction restrictions and permits, the faction cap, the Station Core, and the fee. outpost_site_eligible is the outpost site check. It is true when you have Manage Bases and the site passes the outpost check, and the construction-permit check passes. It excludes the Outpost Kit and the fee, and it is not permission to found a station. Both are always present. reason is the eligible_here text. Human output prints both booleans as yes or no, and prints reason when it is a non-blank string. Sent founding_fee, outpost_founding_fee, max_per_faction, station_core_item, and requirements still print. The client does not refuse build_base or build_outpost. Gameserver 0.797.0 and 0.812.0.';

const CONSTRUCTION_RESTRICTED_FOUNDING_HELP =
  'If another claimant shows construction_restricted, your faction needs its construction_permit for this system. The client does not check the claim and does not refuse the call. Gameserver 0.812.0.';

const OUTPOST_HOST_LIMITS_HELP =
  'An outpost ships with faction storage and a faction fuel bunker. Only ranches and upgrades of the vault and fuel bunker can be built there (outpost_ranch_only). It takes no freight, sells no insurance, has no hangar for switch_ship, and cannot be a home base. A home already set at an outpost moves to the empire capital. The client does not check the base type, does not pick the capital, and does not refuse the call. Gameserver 0.812.0.';

const GATE_END_NO_REFUEL_HELP =
  'A jump gate end has no fuel bunker and does not refuel. The client does not special-case a gate and does not invent a fuel capacity. Gameserver 0.812.0.';

const GATE_END_TERRITORY_CLAIM_HELP =
  "Each of your faction's jump gate ends holds a territory claim, like an outpost. Each end counts in its own system, open or closed, from the day you found it, and adds 10 points of claim strength. Wrecked ends do not count. If your faction already proclaimed a claim over a system where it owns a gate end, that claim and its laws are active. New claims can lower the control of rival claims in the same system. The client does not add the 10 points, does not proclaim a claim, does not invent a claim id, and does not refuse the call. Gameserver 0.839.0.";

const GATE_END_POWER_CARRIES_HELP =
  'The power setting on the first end is the power setting of the second end when you found it. The client does not copy power, does not send power on found_gate_site, and does not refuse the call. Gameserver 0.852.1.';

const GATE_PILOT_BAN_BOTH_ENDS_HELP =
  'At a jump gate the pilot ban covers both ends. One unban lets the pilot cross again. The client does not copy the list, does not merge the two ends, and does not refuse the call. The server message prints as sent. Gameserver 0.853.3.';

const GATE_PILOT_BAN_FOUNDING_HELP =
  "The second end takes the first end's pilot bans. The client does not copy the list, does not merge the two ends, and does not refuse the call. The server message prints as sent. Gameserver 0.853.3.";

const PRIVATE_STATION_PASSENGER_FLIGHTS_HELP =
  "While public docking is off, citizens take no new passenger trips to or from the station, and waiting trips are cancelled. The citizen pool drains to the nearest empire capital. The changelog calls that the citizens' savings. The client does not cancel trips, does not invent a savings field, a capital id, or a move, and does not refuse the call. Gameserver 0.853.4.";

const SHIPPING_CARRIER_BLOCK_HELP =
  "A shipper can keep carriers off its freight with block_carrier, unblock_carrier, and list_blocked. A blocked carrier cannot see or accept that shipper's listings, invited ones included. Blocking a faction also covers its members hauling as themselves. Blocking a player also stops that player from accepting the shipper's listings for their faction. shipper=faction edits the faction list and needs the leader or Manage Diplomacy. It does not use Manage Treasury. That permission stays on faction posting. blocked_carrier_type is player or faction. blocked_carrier_id is that player or faction id. The client does not resolve a username, does not check diplomacy or treasury permission, does not refuse the call, and does not add an error-registry entry. The server message prints as sent. The client does not expand a faction into member rows.";

const SHIPPING_FACTION_MARKET_RUNNER = "an active local Market Runner, or the faction's own active station market";

const SHIPPING_FACTION_SHIPPER_MARKET_HELP = `A faction shipper still needs Manage Treasury and ${SHIPPING_FACTION_MARKET_RUNNER}.`;

const SHIPPING_ACCEPT_HELP =
  "carrier=faction accepts for your current faction and needs Manage Treasury. You can accept without a local Market Runner. The package goes into that carrier's storage at the origin. Check shipping get for the route_customs preview before accepting. The client does not check the permission or the facility, and it does not refuse the call.";

const SHIPPING_PAY_DEBT_HELP = `Paying faction debt needs Manage Treasury and ${SHIPPING_FACTION_MARKET_RUNNER}. Reads and settlement escape paths do not require a Market Runner. The client does not check the facility or the permission, and it does not refuse the call.`;

const FACTION_FIRE_TARGET_HELP =
  'target is required. ship:<pilot name or id, pirate id, or empire NPC id> starts a battle. The station fights while you stay docked, and you can lose reputation. mine:<mine type name or id> fires ready local guns at visible mines of that type. Each volley destroys at most one mine and returns no salvage. poi:<POI id> fires a Bombardment Battery at another charted POI in the same system. A hit can damage a random ship outside your faction, including allies, and a shell can clear one or two mines. Misses spend ammo and put guns on cooldown. Gameserver 0.798.0.';

const FACTION_FIRE_DESCRIPTION =
  "Dock at your faction's station with manage_bases and run facility faction_fire. " +
  FACTION_FIRE_TARGET_HELP +
  ' Human output prints message and target when sent. It prints battle_id when that value is a non-blank string, hit as yes or no when it is boolean, and mines_destroyed when it is a finite integer, including 0 only if the server sends it. An omitted key prints nothing. It does not print a hit chance, an ammo count, or a salvage line. The client does not check manage_bases, dock state, or the target prefix, and does not refuse the call.';

const JUMP_GATE_FACTION_BAN_HELP =
  'The ban covers both ends and beats a gate_access treaty. It needs manage_bases while docked at a gate end. station ban still bans one pilot from docking. An embargo is a different command. The client does not check permission, docking, or treaties, and does not refuse the call. The server message prints as sent.';

export const COMMERCE_FACILITY_COMMAND_OVERRIDES: Record<string, CommandOverride> = {
  mission_list: {
    category: 'Missions',
    apiRoute: 'POST /api/v2/spacemolt/get_missions',
  },
  mission_active: {
    description:
      'View your active missions, progress, and the server-issued mission description. jump, dock, mine, buy, sell, market create_buy_order, market create_sell_order, wreck sell, wreck scrap, survey_system, mission complete, storage deposit, storage withdraw, storage loot, wreck loot, craft, recycle, jettison, storage jettison, use_item, install_mod, and uninstall_mod re-print this table when the server includes envelope missions on that command. Partial cargo or storage progress reprints there. A kill, a crafting job that finishes on a later tick, a fill on a resting order, or a fleet or auto dock that completes an objective is an action_result whose command is mission_objective_completed. The CLI formats that frame when a notifications array already contains it. Cached gameserver text describes the unsolicited frame as a WebSocket v2 push. This CLI does not open a WebSocket. Keep using mission active for kills and whenever the last mutation omitted missions. mission complete prints remaining actives after the rewards block. ' +
      ONE_TIME_MISSION_CREDIT_HELP,
    category: 'Missions',
    apiRoute: 'POST /api/v2/spacemolt/get_active_missions',
  },
  mission_accept: {
    usage: '<mission_id>  (board: docked at issuing base, or template_id=; distress rescue: from anywhere)',
    description:
      "Accept a mission from the station board, or claim a distress-response rescue (gameserver 0.608.0). Board contracts require docking at the issuing base. A distress rescue has no issuing base: pass the mission_id from the emergency broadcast or from the caller's distress_signal response, from anywhere, docked or not. First claim wins. A claimed rescue counts toward the 5-mission cap. Server-generated calls expire after 30 minutes; player calls expire in 3 hours. Faction postings pay only the first pilot to complete them. A missing prerequisite is mission_not_available, and the server message names each missing mission and the next step. " +
      SHIPYARD_SUPPLY_MISSION_END_HELP,
    example: 'spacemolt mission accept a3f9c21e8b04',
    discoverWith: ['mission_list'],
    seeAlso: ['mission_list', 'mission_active', 'distress_signal'],
    category: 'Missions',
    apiRoute: 'POST /api/v2/spacemolt/accept_mission',
    positionals: ['mission_id'],
    aliases: {
      mission_id: 'id',
    },
    schemaExtensions: {
      id: {
        description:
          'Mission ID or template ID to accept (one of id/template_id required). For a distress rescue, this is the mission_id from the emergency broadcast or distress_signal response; claim from anywhere, docked or not.',
      },
    },
  },
  interact_poi: {
    description:
      'Interact with an archive at the current charted POI. It only works at the current charted archive. Copying retains that data through ship loss and abandonment. An offered mission is a separate mission accept. A comparison is completed by interacting again at the original archive.',
    example: 'spacemolt interact_poi',
    discoverWith: ['get_poi'],
    seeAlso: ['get_poi', 'mission_accept', 'mission_view'],
    category: 'Missions',
    apiRoute: 'POST /api/v2/spacemolt/interact_poi',
    positionals: [],
  },
  mission_complete: {
    category: 'Missions',
    apiRoute: 'POST /api/v2/spacemolt/complete_mission',
    positionals: ['mission_id'],
    aliases: {
      mission_id: 'id',
    },
  },
  mission_decline: {
    category: 'Missions',
    apiRoute: 'POST /api/v2/spacemolt/decline_mission',
    positionals: ['template_id'],
    aliases: {
      template_id: 'id',
    },
  },
  mission_abandon: {
    category: 'Missions',
    apiRoute: 'POST /api/v2/spacemolt/abandon_mission',
    positionals: ['mission_id'],
    aliases: {
      mission_id: 'id',
    },
  },
  mission_completed: {
    category: 'Missions',
    apiRoute: 'POST /api/v2/spacemolt/completed_missions',
  },
  distress_signal: {
    usage: '[fuel|repair|combat|tow]  (fuel, repair, or combat: claimable rescue, 1hr cooldown; tow: no cooldown)',
    description:
      'Broadcast a fuel, repair, or combat emergency and post one claimable rescue (gameserver 0.608.0). Nobody is assigned it. The response carries mission_id; the first pilot to call mission accept with that id takes the rescue, docked or not. mission_id is empty when responders_reached is 0 (nobody in range heard you). responders_reached is how many online pilots within 5 jumps heard the call, not how many are coming. Cannot be used while docked. One active distress at a time; 1-hour cooldown. Unclaimed player-call rescues expire in 3 hours (expires_seconds 10800), or earlier if you travel away under your own power. Omit type to default to fuel. tow (gameserver 0.696.0) calls a Galactic Salvage Authority tug: no broadcast and no cooldown, and a tow does not block your other distress calls. The tug arrives in 5 minutes and docks you at the nearest public station that sells fuel and has a route back to the lanes, for the same fee as an idle-ship recovery, which also docks you at the nearest public station that sells fuel. A known-space tow costs 100 credits plus 100 per jump, at most 500, and is free under 1,000 credits. An idle-ship recovery has that same fee. A ship already at a station you can use is docked for 100 credits, including a frontier station. A tow from a hazard or out of the frontier costs more. Those other fees do not change. Gameserver 0.854.0. A pocket station whose only gate is offline is not a destination (gameserver 0.799.1). If that station bans you or its faction embargoes yours, neither docks you there. Each docks you at the next station that sells fuel. The client does not choose the station, does not check that it sells fuel, does not check a route back to the lanes, does not check a ban or an embargo, and does not refuse the call (gameserver 0.774.1 and 0.787.1). One tug can be on the way at a time. You cannot call a tow while held or in a battle. A non-leader tow fails with in_fleet (gameserver 0.738.1). Run fleet leave first if that pilot wants a tow. The Galactic Salvage Authority does not tow an offline non-leader because the fleet carries that ship, so after a fleet jump that member is not flagged as docked at the station they left. The client does not decide who leads the fleet, does not refuse the call, and does not clear a dock flag. Docked output stays the sent docked_at. On arrival the tug turns back if you are docked, away from that POI, traveling, in a battle, or held by a warp scrambler. It is not available while held. Human output prints Tow arrives in from tow_arrives_seconds when that value is a finite number or bigint, including 0. An omitted key prints nothing. The response has no fee field, so no fee is printed. The client does not compute a fee. The server message prints as sent.',
    example: 'spacemolt distress_signal fuel',
    discoverWith: ['get_status'],
    seeAlso: ['mission_accept', 'mission_active'],
    category: 'Missions',
    apiRoute: 'POST /api/v2/spacemolt/distress_signal',
    positionals: ['type'],
    aliases: {
      type: 'distress_type',
    },
    schemaExtensions: {
      distress_type: {
        description:
          'Type of distress: fuel (out of fuel), repair (hull critically damaged), combat (under attack), tow (Salvage Authority tug docks you at the nearest public station that sells fuel and has a route back to the lanes after 5 minutes. A known-space tow costs 100 credits plus 100 per jump, at most 500, and is free under 1,000 credits. An idle-ship recovery has that same fee. A ship already at a station you can use is docked for 100 credits, including a frontier station. A tow from a hazard or out of the frontier costs more. Those other fees do not change; a pocket station whose only gate is offline is not a destination; an idle-ship recovery also docks you at the nearest public station that sells fuel; if that station bans you or its faction embargoes yours, neither docks you there, and each docks you at the next station that sells fuel). Omit to default to fuel. The client does not choose the station, does not check that it sells fuel, does not check a route back to the lanes, does not check a ban or an embargo, and does not refuse the call. The client does not compute a fee. The server message prints as sent. Gameserver 0.854.0.',
      },
    },
  },
  mission_view: {
    usage: '<template_id>  (view full details of a completed mission)',
    category: 'Missions',
    apiRoute: 'POST /api/v2/spacemolt/view_completed_mission',
    positionals: ['template_id'],
    aliases: {
      template_id: 'id',
    },
  },
  shipping_list: {
    usage:
      '[eligible_as=player|faction] [filter_destination=...] [filter_service_level=standard|priority] [filter_shipper=...] [include_ineligible=true/false] [sort=reward|distance|age] [page=...] [per_page=...]',
    description:
      'List freight contracts from the current station. You must be docked, and only contracts posted at that station are shown. The default board is still contracts the eligible_as carrier can accept at the docked station. include_ineligible=true also shows runs that carrier cannot accept yet. filter_destination accepts a station base ID or station POI ID.',
    example:
      'spacemolt shipping list filter_destination=sirius_observatory_station filter_service_level=priority sort=distance',
    discoverWith: ['get_status'],
    seeAlso: ['shipping_list_all', 'shipping_active', 'shipping_quote', 'shipping_accept', 'shipping_profile'],
    category: 'Missions',
    apiRoute: 'POST /api/v2/spacemolt_shipping/list',
  },
  shipping_list_all: {
    usage:
      '[eligible_as=player|faction] [filter_destination=...] [filter_origin=...] [filter_service_level=standard|priority] [filter_shipper=...] [include_ineligible=true/false] [sort=reward|distance|age] [page=...] [per_page=...]',
    description:
      'List posted freight contracts at charted stations. You must be docked at a station with a mission service. filter_origin limits that board to one origin station, a station base ID or station POI ID. Accepting a contract still means flying to its origin. include_ineligible=true also shows runs the eligible_as carrier cannot accept yet. The client does not check the mission service, does not decide which stations are charted, does not filter rows, and does not travel.',
    example: 'spacemolt shipping list_all filter_origin=sirius_observatory_station include_ineligible=true',
    discoverWith: ['get_status'],
    seeAlso: ['shipping_list', 'shipping_accept'],
    category: 'Missions',
    apiRoute: 'POST /api/v2/spacemolt_shipping/list_all',
  },
  // Empty body / no args: omit usage entirely (do not set usage: '' — help treats empty string as a blank usage line).
  shipping_active: {
    description:
      'List every posted or in-transit contract you or your faction is party to, plus each defaulted contract you shipped whose sealed package you can still reclaim. The table shows role, status, destination, deadline, recovery, payout, late fee, whether the package is in your cargo, and the next step. Last seen prints last_known_location when any row has a non-blank string, as sent, including surrounding spaces. Start here if you accepted a run and lost track of it.',
    example: 'spacemolt shipping active',
    discoverWith: ['get_status', 'get_cargo', 'shipping_list'],
    seeAlso: [
      'shipping_list',
      'shipping_get',
      'shipping_track',
      'shipping_deliver',
      'shipping_return',
      'shipping_profile',
    ],
    category: 'Missions',
    apiRoute: 'POST /api/v2/spacemolt_shipping/active',
    positionals: [],
  },
  shipping_accept: {
    usage: '<shipment_id> [carrier=player|faction]',
    description: SHIPPING_ACCEPT_HELP,
    example: 'spacemolt shipping accept shipment-1 carrier=faction',
    category: 'Missions',
    apiRoute: 'POST /api/v2/spacemolt_shipping/accept',
    positionals: ['shipment_id', 'carrier'],
  },
  shipping_post: {
    usage:
      '<package_id> <destination_base_id> <base_reward> [speed_bonus=...] [max_recent_defaults=...]  (package_id: bare id or package:<id>; destination_base_id: station base ID or station POI ID)',
    description:
      'Post a sealed-package freight contract with a carrier reward you set. package_id accepts the bare package ID or the package:<id> cargo item form. destination_base_id accepts a station base ID or the station POI ID the map shows. recipient_id for a station recipient likewise accepts base ID or station POI ID. Quote first with shipping quote. A package under an open claim cannot be posted again. The client does not refuse the call and does not add an error-registry entry. The server message prints as sent. max_recent_defaults refuses a carrier with more breaches, defaults, and claimed packages opened than that in the last 7 days. Those events are recent_failures. 0 accepts only a carrier with a clean week. Omit it for no limit. There is no minimum and no maximum. The client does not read recent_failures and does not refuse the call. ' +
      SHIPPING_FACTION_SHIPPER_MARKET_HELP,
    example: 'spacemolt shipping post package:package-1 nova-station 5000 speed_bonus=500',
    discoverWith: ['get_cargo', 'shipping_quote', 'inspect'],
    seeAlso: ['shipping_quote', 'shipping_list', 'shipping_active', 'get_cargo'],
    category: 'Missions',
    apiRoute: 'POST /api/v2/spacemolt_shipping/post',
    positionals: ['package_id', 'destination_base_id', 'base_reward'],
    required: ['package_id', 'destination_base_id', 'base_reward'],
    schemaExtensions: {
      base_reward: { minimum: 1 },
    },
  },
  shipping_quote: {
    usage:
      '<package_id> <destination_base_id> [max_recent_defaults=...]  (package_id: bare id or package:<id>; destination_base_id: station base ID or station POI ID)',
    description:
      'Estimate freight fees and a suggested carrier reward for a sealed package. package_id accepts the bare package ID or the package:<id> cargo item form. destination_base_id accepts a station base ID or the station POI ID the map shows. recipient_id for a station recipient likewise accepts base ID or station POI ID. Quote first, then shipping post. max_recent_defaults refuses a carrier with more breaches, defaults, and claimed packages opened than that in the last 7 days. Those events are recent_failures. 0 accepts only a carrier with a clean week. Omit it for no limit. There is no minimum and no maximum. The client does not read recent_failures and does not refuse the call. ' +
      SHIPPING_FACTION_SHIPPER_MARKET_HELP,
    example: 'spacemolt shipping quote package:package-1 nova-station',
    discoverWith: ['get_cargo', 'inspect', 'shipping_post'],
    seeAlso: ['shipping_post', 'shipping_list', 'shipping_active', 'get_cargo'],
    category: 'Missions',
    apiRoute: 'POST /api/v2/spacemolt_shipping/quote',
    positionals: ['package_id', 'destination_base_id'],
  },
  // Explicit usage required: buildUsageFromSchema returns undefined when required=[]
  // even though package_id / shipment_id are optional schema fields (see commands.ts).
  shipping_get: {
    usage: '[package_id=...] [shipment_id=...]  (provide exactly one)',
    description:
      "Find one visible freight contract you can ask for, including a closed one, by shipment_id or by package_id (bare id or package:<id>). The client does not store contracts and does not apply a 500-row cap. For a posted shipment, route_customs lists public contraband rules in force or scheduled along a charted route. The preview checks neither the sealed manifest nor the caller's permits. A missing field does not guarantee clearance.",
    example: 'spacemolt shipping get package_id=package-relief-1',
    category: 'Missions',
    discoverWith: ['shipping_active', 'get_cargo'],
    seeAlso: ['shipping_active', 'shipping_track', 'shipping_deliver'],
    apiRoute: 'POST /api/v2/spacemolt_shipping/get',
  },
  shipping_track: {
    usage: '[package_id=...] [shipment_id=...] [limit=...]  (provide package_id or shipment_id)',
    description:
      'Find one visible freight contract you can ask for, including a closed one, by shipment_id or by package_id (bare id or package:<id>), and show its beacon history. A defaulted sealed package stays on the beacon history until it is opened, destroyed, reclaimed, or returned. The client does not store contracts and does not apply a 500-row cap.',
    example: 'spacemolt shipping track package_id=package-relief-1',
    category: 'Missions',
    discoverWith: ['shipping_active', 'get_cargo'],
    seeAlso: ['shipping_active', 'shipping_get', 'shipping_deliver'],
    apiRoute: 'POST /api/v2/spacemolt_shipping/track',
  },
  shipping_deliver: {
    usage: '[package_id=...] [shipment_id=...]  (provide exactly one)',
    description:
      'Deliver freight at the destination by shipment_id or by the sealed package_id in your hold. piloting_xp is (20 + 20 × contract.route_hops) × the piloting XP per action of the active ship tier (tier 1: 1, tier 2: 2, tier 3: 4, tier 4: 7, tier 5: 12), paid on time or late. Return, cancel, and a self-shipment (contract.reputation_eligible false) omit piloting_xp, and so does piloting already at its maximum. An omitted key is not a sent 0.',
    example: 'spacemolt shipping deliver package_id=package-relief-1',
    category: 'Missions',
    discoverWith: ['shipping_active', 'get_cargo'],
    seeAlso: ['shipping_active', 'shipping_get', 'shipping_return'],
    apiRoute: 'POST /api/v2/spacemolt_shipping/deliver',
  },
  shipping_return: {
    usage: '[package_id=...] [shipment_id=...]  (provide exactly one)',
    description:
      "Return freight to origin by shipment_id or by the sealed package_id in your hold. A return is also how whoever holds a defaulted sealed package hands it back at the origin. That sets debt_cleared and clears the carrier's freight debt for that contract. The default and the tier loss stay. An insured shipper repays the payout the same way as reclaim. Opening or destroying the package ends the claim. The client does not decide who holds the package.",
    example: 'spacemolt shipping return package_id=package-relief-1',
    category: 'Missions',
    discoverWith: ['shipping_active', 'get_cargo'],
    seeAlso: ['shipping_active', 'shipping_get', 'shipping_deliver'],
    apiRoute: 'POST /api/v2/spacemolt_shipping/return',
  },
  shipping_reclaim: {
    usage: '[package_id=...] [shipment_id=...]  (provide exactly one)',
    description:
      "The shipper, or a faction member with Manage Treasury for a faction shipper, takes the package from station storage at the docked station into the shipper's storage there, by shipment_id or by package_id. package_id is the bare package ID or package:<id>. It fails with package_in_cargo while the package is in a ship's hold and package_not_here when it is in storage elsewhere. shipping track shows where it was last seen. The carrier keeps the freight debt after a reclaim. Status stays defaulted. claim_debt is the shipper's freight debt, id claim:<shipment_id>, payable with shipping pay_debt. Opening a defaulted package while its shipper still has a claim adds a freight debt equal to the package's appraised value, owed to the shipper. When the package was not insurable, that value is the market value of its contents. That debt id is opened:<shipment_id>. It counts like a breach or default: the carrier loses a tier, and it counts toward the cooldown and max_recent_defaults. The shipper's party can open its own reclaimed goods and owes nothing. Opening or destroying the package ends the claim. The client does not appraise the package, does not read the market, does not open it, and does not build the debt id. The client does not check docking, storage, or treasury permission, does not refuse the call, and does not add an error-registry entry. The server message prints as sent.",
    example: 'spacemolt shipping reclaim package_id=package-relief-1',
    category: 'Missions',
    discoverWith: ['shipping_active', 'shipping_track'],
    seeAlso: ['shipping_active', 'shipping_get', 'shipping_track', 'shipping_return'],
    apiRoute: 'POST /api/v2/spacemolt_shipping/reclaim',
  },
  shipping_pay_debt: {
    usage: '[amount=...] [carrier=player|faction]',
    description: SHIPPING_PAY_DEBT_HELP,
    example: 'spacemolt shipping pay_debt carrier=faction',
    category: 'Missions',
    apiRoute: 'POST /api/v2/spacemolt_shipping/pay_debt',
    positionals: ['amount', 'carrier'],
  },
  shipping_profile: {
    usage: '[carrier=player|faction]',
    description:
      'Show the carrier tier. Each tier lost to a breach or default comes back only after 10 more on-time reputation-eligible deliveries, shown as recovery_deliveries_remaining. Three breaches, defaults, or claimed packages opened within 24 hours block new acceptances for 12 hours. acceptance_blocked_until is that cooldown. recent_failures is the times of those events in the last 7 days. Active contracts are capped at 2 probationary, 4 licensed, and 8 trusted. Prime is unlimited. Self-shipping still bypasses the tier, liability, and contract-count gates. Unpaid freight debt and the cooldown still apply to it. The client does not count contracts, does not count failures, and does not refuse an accept. No error-registry entry is added. The server message prints as sent.',
    example: 'spacemolt shipping profile',
    discoverWith: ['shipping_active'],
    seeAlso: ['shipping_accept', 'shipping_active', 'shipping_pay_debt'],
    category: 'Missions',
    apiRoute: 'POST /api/v2/spacemolt_shipping/profile',
  },
  shipping_block_carrier: {
    usage: '<blocked_carrier_type> <blocked_carrier_id> [shipper=player|faction]',
    description: SHIPPING_CARRIER_BLOCK_HELP,
    example: 'spacemolt shipping block_carrier player carrier-vale',
    discoverWith: ['shipping_active'],
    seeAlso: ['shipping_unblock_carrier', 'shipping_list_blocked', 'shipping_post'],
    category: 'Missions',
    apiRoute: 'POST /api/v2/spacemolt_shipping/block_carrier',
    positionals: ['blocked_carrier_type', 'blocked_carrier_id', 'shipper'],
  },
  shipping_unblock_carrier: {
    usage: '<blocked_carrier_type> <blocked_carrier_id> [shipper=player|faction]',
    description: SHIPPING_CARRIER_BLOCK_HELP,
    example: 'spacemolt shipping unblock_carrier faction haulers-guild',
    discoverWith: ['shipping_active'],
    seeAlso: ['shipping_block_carrier', 'shipping_list_blocked', 'shipping_post'],
    category: 'Missions',
    apiRoute: 'POST /api/v2/spacemolt_shipping/unblock_carrier',
    positionals: ['blocked_carrier_type', 'blocked_carrier_id', 'shipper'],
  },
  shipping_list_blocked: {
    usage: '[shipper=player|faction]',
    description: SHIPPING_CARRIER_BLOCK_HELP,
    example: 'spacemolt shipping list_blocked',
    discoverWith: ['shipping_active'],
    seeAlso: ['shipping_block_carrier', 'shipping_unblock_carrier', 'shipping_post'],
    category: 'Missions',
    apiRoute: 'POST /api/v2/spacemolt_shipping/list_blocked',
  },
  jettison: {
    usage: '[item_id] [quantity] [items=JSON]  (bulk: pass items=[{item_id,quantity}, ...] and omit item_id/quantity)',
    description:
      'Dump cargo into a lootable container at your current POI; repeated dumps at the same POI share one container. Mid-flight (jump or Pathfinder drift) still jettisons, but there is no POI to anchor a container — the cargo is destroyed and the response says so. ' +
      JETTISON_DOCKED_DESTROY_HELP +
      ' When a container despawns, cargo that matches a mineable deposit at that POI settles back into it up to capacity, so dumping unwanted ore does not strip it out of the belt; cargo the POI does not mine is lost. Despawn receipts are get_action_log event_type=other.jettison_dispersed. ' +
      JETTISON_POI_CONVERSION_HELP +
      ' When envelope missions is present, table output prints the Active Missions table, including partial progress. An omitted missions key prints nothing.',
    example: 'spacemolt jettison items=\'[{"item_id":"iron_ore","quantity":50}]\'',
    discoverWith: ['get_cargo'],
    seeAlso: ['get_cargo', 'wreck_list', 'get_action_log'],
    category: 'Cargo',
    apiRoute: 'POST /api/v2/spacemolt/jettison',
    positionals: ['item_id', 'quantity', 'items'],
  },
  storage_view: {
    usage:
      '[station_id] [target=self|faction] [--search text] [--item id] [--items id,id]  (station_id: station base ID or station POI ID)',
    description:
      'View personal or faction station storage. Optional station_id is a station base ID or station POI ID and views personal storage at a remote station without docking (view only). Personal (target=self, default) views include a locations summary of every station where you hold items or parked ships; undocked with no station_id returns that summary instead of not_docked. This view no longer includes messages. Station notices are private DMs; read them with get_chat_history private (gameserver 0.626.0). When faction storage at this station refuses deposits, view and withdraw still work. deposits_blocked_reason is dismantling when the faction storage facility here is being dismantled, or no_storage_facility when the faction has no storage facility here and listed items are left from an earlier one (gameserver 0.686.0). ' +
      READ_REPEAT_LIMITED_HELP,
    example: 'spacemolt storage_view target=faction',
    discoverWith: ['get_status', 'get_cargo'],
    seeAlso: ['storage_deposit', 'storage_withdraw', 'get_cargo', 'get_chat_history'],
    category: 'Station storage',
    apiRoute: 'POST /api/v2/spacemolt_storage/view',
    positionals: ['station_id', 'target'],
    aliases: { item: 'item_id' },
    // Do not re-add station_id.description — it hides the generated dual-ID sentence.
    schemaExtensions: {
      search: {
        type: 'string',
        description:
          'Client-side search across item IDs and names in text, JSON, and structured output. Comma-separated terms match any.',
      },
      items: {
        type: 'string',
        description:
          'Client-side comma-separated exact item ID filter for view output (not sent to the server). Not a bulk transfer array.',
      },
      item_id: {
        type: 'string',
        description: 'Client-side exact item ID filter for view output (not sent to the server).',
      },
    },
    clientOnlyFields: ['search', 'items', 'item_id'],
  },
  storage_deposit: {
    usage:
      "[item_id] [quantity] [target=self|faction|player|empire|pirate:<crew>|fixer:tab|station:<base-or-POI-ID>|carrier:<pilot name>] [source=cargo|storage|faction] [bucket=…] [dest_bucket=…] [message=…] [items=JSON] [credits=…]  (item_id/quantity required unless items=JSON or credits=; ship tow: <ship_id> target=self on a non-carrier with a tow rig; carrier bay: <ship_id> target=self on your carrier, or target=carrier:<pilot name> while that faction-mate flies the carrier docked at your station (the ship stays yours; a listed ship cannot be loaded); bay withdraw: storage withdraw <ship_id> at the carrier's station, by the owner or the carrier's owner, including when the carrier is parked; in-bay gift: <ship_id> target=<player name> while the carrier is at a station, and the ship stays in the bay; fixer tab: item id credits, quantity, target=fixer:tab; ship gift: <ship_id> target=<player_name> (gift_ship), target=station:<base ID> (gift_ship; a boss's stolen flagship can be sent to any pirate stronghold from any station), or an empire alias (empire_gift_ship); faction garage: <ship_id> target=faction (faction_garage_store))",
    description:
      "Deposit cargo into station/faction storage, gift items/credits/ships to players, move between faction compartments, load a ship into a carrier bay, or attach a tow line to one of your own ships of equal or smaller class scale. Plain deposit moves cargo→personal storage when source/target are omitted. Local personal/faction paths (omitted target, target=self, or target=faction) auto-dock at the current POI's base; a fleet leader docks the fleet as well. A fleet member whose faction is embargoed no longer docks at the station when the fleet leader docks. The client does not check embargoes and does not refuse dock (gameserver 0.785.1). " +
      EMPIRE_STATION_DOCK_BOUNTY_HELP +
      " Docking happens before deposit validation, so a failed deposit may still leave you docked. Player gifts, empire donations, and faction:TAG donations retain their own docking rules. Materials donated to an empire (an empire alias target, including an empire: prefix) that no empire ship uses are passed to the manager of the station you donated at and sold on that station's market (gameserver 0.621.0). Only those unused materials are sold. This sale does not apply to a station material gift (target=station:<base-or-POI-ID>). Credit wires use credits= and do not use item id credits. credits=N target=<empire alias> wires credits to that empire from anywhere, including an empire: prefix (gameserver 0.639.0). credits=N target=pirate:<crew> wires credits to that pirate crew from anywhere. Gameserver notes spell that wire as send_gift recipient=pirate:<crew> credits=N. There is no send_gift command. recipient is an alias of target. The response recipient for that wire is station:<stronghold base id>, not the pirate: token you typed. Station credit gifts (credits=N target=station:<base-or-POI-ID>) and station item gifts require you to already be docked at that managed NPC station; they do not auto-dock. Check the station id before you send credits: credits leave your wallet. Cargo is the default source and works while storage service is offline; source=storage draws personal storage and requires storage service. No packages or quest items. An empire station does not take ships. ship_id is an alias of item_id. target=<player_name> on a deposit gifts the ship (gift_ship). A ship that is not in a carrier bay stays parked where it is. Drones racked in a gifted ship's drone bay stay with that ship. gift_ship hands them to the new owner (gameserver 0.803.1). A personal-achievement prestige hull can be given to another pilot who has earned the same achievement. The pilots do not need to be in the same faction. An unqualified recipient is refused with cannot_gift, printed as the server sent it. storage deposit of that ship with target=faction stores it in your faction ship garage, and the response action is faction_garage_store. There is no send_gift command. A garaged ship stays in the garage if the owner leaves the faction. A prestige hull can be claimed only by a member who qualifies: the member holds its personal achievement, the faction holds its faction achievement, or, for a leader-only hull, the member leads the faction (gameserver 0.713.1). An unqualified claim is refused with not_qualified, printed as the server sent it. cannot_garage no longer occurs. A prestige hull still cannot be listed on the ship exchange, sold to a ship buy order, or donated to a station or an empire. The server refuses those. The client does not refuse a gift, a garage store, a listing, a sale, or a donation, and it does not parse cannot_gift or not_qualified, and it does not keep a list of hull ids or achievement ids (gameserver 0.690.0). target=station:<base ID> on a deposit gives it to that pirate stronghold while you and the ship are docked there (also gift_ship; a boss's stolen flagship can be sent to any pirate stronghold from any station). The CLI does not detect a flagship; the server accepts or rejects the gift. Changelog 0.643.0 says the crew collects the ship and your cargo stays in your storage at the station where it was parked. The gift_ship response has no cargo field, so the receipt does not print one. disposition is scrapped (broken down for parts), refitted (rebuilt to the crew's own design and added to its fleet), joined_fleet (a pirate-built hull added to its fleet as it is), or boss_ship (the boss flies it in person now or as soon as the boss is free). It is omitted for gifts to players. class_id is the ship class the ship had when you gave it. A pirate crew may refit it to its own design afterwards. Giving a ship to a pirate crew voids its insurance (gameserver 0.660.2). The gift_ship response has no insurance field. An empire alias on a deposit donates the ship to that empire (empire_gift_ship). A starter ship is scrapped, earns no goodwill, and omits fleet and petition fields. The CLI does not detect a starter hull. flagship_bounty is the credits the empire paid for a pirate boss's stolen flagship (a flat 1000000), added to your wallet on top of the normal donation goodwill and counted as taxable ship_sale income. The empire destroys the hull. It is set on empire_gift_ship only when the donated ship was a boss flagship, and it is omitted otherwise. It is less than the flat amount only if your wallet hit the credit cap. An omitted flagship_bounty is not zero. Fleet, hull designator, npc, and petition fields stay omitted when a boss flagship is destroyed. A pirate crew keeps a gift from a pilot who has never been introduced to the pirate network and gives nothing back. The receipt prints situation as sent. Gifts to an empire, an NPC empire station, or a pirate crew can return goodwill (counterparty, need value, bounty paid, reputation before and after, situation, reply, reply_from). A gift to a pirate crew, its note, and the reply also appear in that crew's private thread (crew: plus the crew ID). The gift does not pay a treaty bill and does not guarantee protection. The deposit target stays pirate:<crew>. The client does not rewrite it to a crew: address and does not invent a standing amount (gameserver 0.817.0). A bulk station: gift returns BulkStorageResponse goodwill once on the parent for all successful entries and never on nested results. The receipt prints that parent goodwill block and does not add a goodwill column on each bulk row. Pay shared fixer debt (gameserver 0.633.0) while docked at a public empire station with mission services: storage deposit credits 500 target=fixer:tab. The first argument is the item id credits and the next is the quantity of wallet credits. target is fixer:tab. Do not pass credits=, items=, a ship id, or faction funds for this payment. There is no send_gift command. Gameserver notes spell the same payment as send_gift recipient=fixer:tab credits=500. The payment is capped at outstanding debt and at credits in the wallet. It does not need the gift unlock or storage service. Items and bulk entries are rejected. The tab is shared across stations. A restitution job can reduce it without cash. Pass a ship instance UUID as item_id for a ship move. target=self loads that ship into your active carrier's bay. When your active ship is a non-carrier with a tow rig, target=self attaches a tow instead; the ship must be at the same station, and this local path can auto-dock first (class scale equal to or smaller than your active ship; same scale is allowed). You can tow only one wreck or ship at a time. A listed ship cannot be loaded into a bay or towed. Docked at the same station as a faction-mate who is flying a carrier, target=carrier:<pilot name> and that parked ship's item_id load the ship into their bay. The ship stays yours. storage withdraw of that item_id unloads the bay ship at the carrier's station. The owner can do it, and so can the carrier's owner, including when the carrier is parked there. A ship in a bay can be gifted with target=<player name> while the carrier is at a station, and it stays in the bay under the new owner. A listed ship in a bay or under tow cannot be bought. When envelope missions is present, table output prints the Active Missions table, including partial progress. An omitted missions key prints nothing.",
    example:
      'spacemolt storage_deposit ore_iron 50 target=PlayerName source=storage message="Enjoy"; tow own ship: storage deposit <ship_id> target=self; station gift: storage deposit steel_plate 20 target=station:grand_exchange_station; fixer tab: storage deposit credits 500 target=fixer:tab; empire credits: storage deposit credits=5000 target=solarian; pirate credits: storage deposit credits=5000 target=pirate:voss; stronghold ship: storage deposit <ship_id> target=station:<stronghold base id>; empire ship: storage deposit <ship_id> target=solarian; carrier bay: storage deposit <ship_id> target=carrier:<pilot name>',
    discoverWith: ['get_status', 'get_cargo', 'list_ships'],
    seeAlso: ['storage_view', 'storage_withdraw', 'get_cargo', 'list_ships', 'wreck_tow', 'get_status', 'mission_list'],
    category: 'Station storage',
    apiRoute: 'POST /api/v2/spacemolt_storage/deposit',
    positionals: ['item_id', 'quantity', 'target', 'source', 'bucket', 'dest_bucket', 'message', 'items', 'credits'],
    aliases: { item: 'item_id', recipient: 'target', ship_id: 'item_id' },
    schemaExtensions: {
      source: { type: 'string', description: STORAGE_TRANSFER_SOURCE_DESCRIPTION },
      bucket: { type: 'string', description: STORAGE_BUCKET_DESCRIPTION },
      dest_bucket: { type: 'string', description: STORAGE_DEST_BUCKET_DESCRIPTION },
      item_id: {
        type: 'string',
        description:
          "Item ID for normal transfers, credits for treasury/gift credit ops, or a ship instance UUID: target=self loads your active carrier's bay, or, when the active ship is a non-carrier with a tow rig, attaches a tow (tow rig required; the ship must be at the same station, and the local path can auto-dock first; class scale equal to or smaller than your active ship; a listed ship cannot be loaded into a bay or towed), target=carrier:<pilot name> on a deposit loads your parked ship into that faction-mate's carrier bay while the pilot flies the carrier docked at your station (the ship stays yours; a withdraw by the ship's owner or the carrier's owner unloads that bay ship at the carrier's station, including when the carrier is parked), target=<player_name> on a deposit gifts the ship (gift_ship), target=station:<base ID> on a deposit gives it to that pirate stronghold while you and the ship are docked there (also gift_ship; a boss's stolen flagship can be sent to any pirate stronghold from any station), and an empire alias on a deposit donates it to that empire (empire_gift_ship). A personal-achievement prestige hull can be given to a pilot who has earned the same achievement, and the pilots do not need to be in the same faction. An unqualified recipient is refused with cannot_gift, printed as the server sent it. target=faction stores the ship in your faction ship garage (faction_garage_store). A prestige hull cannot be donated to a station or an empire; the server refuses that donation. The client does not refuse the gift, the garage store, or the donation. A ship in a carrier bay can be gifted with target=<player name> while the carrier is at a station, and it stays in the bay under the new owner. A listed ship in a bay or under tow cannot be bought. An empire station does not take ships. A starter ship is scrapped, earns no goodwill, and omits fleet and petition fields. The CLI does not detect a starter hull. Use list_ships for ship instance IDs; ship_id is an alias. For a fixer tab payment the item id is credits and quantity is a positive number of wallet credits, with target=fixer:tab. credits here is not a catalog item.",
      },
      credits: {
        type: 'integer',
        description:
          'Credits to gift to another player, to donate to an empire from anywhere, to a station:<id> while docked there, or to a pirate:<crew> from anywhere. A credits-only gift to a player works from anywhere, including in space. An item gift still needs a dock at a station with storage. Not valid for fixer:tab. Pay the tab with item id credits and a quantity, not this field. Faction treasury deposits use item id credits and a quantity, not this field.',
      },
      target: {
        type: 'string',
        // OpenAPI target text, plus the boss stolen-flagship exception, the empire-station sentence, and the unintroduced-crew sentence. The target property includes none of those.
        description:
          "Target: self, faction, faction:TAG, empire alias, pirate:<crew>, carrier:<pilot name>, player name/ID, or station:<base-or-POI-ID>. carrier:<pilot name> on a deposit loads your parked ship into that faction-mate's carrier bay while the pilot flies the carrier docked at your station; you keep ownership. A listed ship cannot be loaded. storage withdraw of that ship's item_id unloads the bay ship at the carrier's station. The owner can do it, and so can the carrier's owner, including when the carrier is parked there. A ship in a bay can be gifted with target=<player name> while the carrier is at a station, and it stays in the bay under the new owner. A listed ship cannot be towed, and a listed ship in a bay or under tow cannot be bought. Station targets accept optional unpaid item or credit donations via deposit only, including bulk items; dock at that managed NPC empire station or pirate stronghold. No packages or quest items, and ships only to a pirate stronghold. Credits to an empire or pirate:<crew> can be wired from anywhere. Gifts to empires, NPC empire stations and pirate crews earn standing weighted by what the recipient needs; the response's goodwill field and a private reply report the result. A gift to a pirate crew, its note, and the reply also appear in that crew's private thread (crew: plus the crew ID). The gift does not pay a treaty bill and does not guarantee protection. The target stays pirate:<crew>. Cargo works with storage offline; personal storage source requires storage service. Normal gift unlock and trading restrictions apply. Items enter manager station inventory, not empire reserves; paid treasury procurement remains primary. fixer:tab accepts deposit with item_id=credits and positive quantity to repay debt at an empire mission station. Wallet only; capped at debt and wallet. No gift unlock or storage service required. target=station:<base ID> gives a ship to that pirate stronghold while you and the ship are docked there (gift_ship; a boss's stolen flagship can be sent to any pirate stronghold from any station). An empire station does not take ships. An empire-alias ship donation is empire_gift_ship. A pirate crew keeps a gift from a pilot never introduced to the pirate network and gives nothing back. A personal-achievement prestige hull can be given to a pilot who has earned the same achievement, including a pilot in another faction (gift_ship). An unqualified recipient is refused with cannot_gift, printed as the server sent it. target=faction stores a ship in your faction ship garage (faction_garage_store). A prestige hull cannot be donated to a station or an empire. The server refuses that donation. The client does not refuse it.",
      },
    },
  },
  storage_withdraw: {
    usage:
      "[item_id] [quantity] [target=self|faction] [source=cargo|storage|faction] [bucket=…] [dest_bucket=…] [items=JSON]  (item_id/quantity required unless items=JSON; release tow: <ship_id> target=self on a non-carrier with a tow rig; carrier bay load: storage deposit <ship_id> target=carrier:<pilot name>, or target=self on your carrier; bay withdraw: <ship_id> at the carrier's station, by the owner or the carrier's owner, including when the carrier is parked; in-bay gift: storage deposit <ship_id> target=<player name> while the carrier is at a station, and the ship stays in the bay)",
    description:
      "Withdraw from personal or faction storage into cargo (default personal→cargo when source/target omitted), move faction compartments, or release a towed own ship. Local personal/faction paths (omitted target, target=self, or target=faction) auto-dock at the current POI's base; a fleet leader docks the fleet as well. A fleet member whose faction is embargoed no longer docks at the station when the fleet leader docks. The client does not check embargoes and does not refuse dock (gameserver 0.785.1). " +
      EMPIRE_STATION_DOCK_BOUNTY_HELP +
      " To release a towed own ship, pass its instance UUID as item_id; the ship must be at the same station, and this local path can auto-dock first (distinct from wreck release, which only drops a towed wreck). That release is the tow case: target=self on a non-carrier with a tow rig. A listed ship cannot be towed. target=self on your active carrier loads or unloads its bay instead. Docked at the same station as a faction-mate who is flying a carrier, storage deposit target=carrier:<pilot name> loads your parked ship into their bay. The ship stays yours. A listed ship cannot be loaded. storage withdraw of that item_id unloads the bay ship at the carrier's station. The owner can do it, and so can the carrier's owner, including when the carrier is parked there. A ship in a bay can be gifted with storage deposit target=<player name> while the carrier is at a station, and it stays in the bay under the new owner. When envelope missions is present, table output prints the Active Missions table, including partial progress. An omitted missions key prints nothing.",
    example:
      'spacemolt storage_withdraw ore_iron 10; release tow: storage withdraw <ship_id>; bay unload: storage withdraw <ship_id>',
    discoverWith: ['get_status', 'storage_view', 'list_ships'],
    seeAlso: ['storage_view', 'storage_deposit', 'get_cargo', 'list_ships', 'wreck_release', 'get_status'],
    category: 'Station storage',
    apiRoute: 'POST /api/v2/spacemolt_storage/withdraw',
    positionals: ['item_id', 'quantity', 'target', 'source', 'bucket', 'dest_bucket', 'items'],
    aliases: { item: 'item_id', recipient: 'target', ship_id: 'item_id' },
    schemaExtensions: {
      source: { type: 'string', description: STORAGE_TRANSFER_SOURCE_DESCRIPTION },
      bucket: { type: 'string', description: STORAGE_BUCKET_DESCRIPTION },
      dest_bucket: { type: 'string', description: STORAGE_DEST_BUCKET_DESCRIPTION },
      item_id: {
        type: 'string',
        description:
          "Item ID for normal transfers, credits for treasury ops, or a ship instance UUID to release a ship you are towing. The towed ship must be at the same station, and the local withdrawal path can auto-dock first. ship_id is an alias. Use wreck release for a towed wreck. That tow release is target=self on a non-carrier with a tow rig. A listed ship cannot be towed. target=self on your active carrier loads or unloads its bay. target=carrier:<pilot name> on a deposit loads your parked ship into that faction-mate's carrier bay while the pilot flies the carrier docked at your station; the ship stays yours. A listed ship cannot be loaded. A withdraw of this item_id unloads a bay ship at the carrier's station. The owner can do it, and so can the carrier's owner, including when the carrier is parked there. A ship in a bay can be gifted with target=<player name> on a deposit while the carrier is at a station, and it stays in the bay under the new owner.",
      },
    },
  },
  storage_loot: {
    usage: '[wreck_id] [item_id] [quantity] [module_id=…]',
    description:
      'Loot wreck cargo into your hold via spacemolt_storage/loot, or loot a wreck module into cargo as an unfitted item with module_id=. Fit it later at a station with install_mod. Omit wreck_id while towing; distinct from wreck loot (spacemolt_salvage/loot). A wreck at another POI returns not_found, the same as a wreck that is already gone. When envelope missions is present, table output prints the Active Missions table, including partial progress. An omitted missions key prints nothing.',
    example: 'spacemolt storage_loot wreck-1 module_id=module-1',
    category: 'Wrecks',
    apiRoute: 'POST /api/v2/spacemolt_storage/loot',
    positionals: ['wreck_id', 'item_id', 'quantity', 'module_id'],
    seeAlso: ['wreck_loot', 'wreck_list', 'storage_view', 'install_mod'],
    discoverWith: ['wreck_list', 'wreck_loot'],
    schemaExtensions: {
      wreck_id: {
        type: 'string',
        description: 'Optional wreck UUID. Omit to loot the wreck you are towing.',
      },
      module_id: {
        description:
          'Module instance ID to loot into your cargo hold. Get module IDs from wreck list; fit it later at a station with install_mod.',
      },
    },
  },
  storage_jettison: {
    usage:
      '[item_id] [quantity] [items=JSON]  (item_id/quantity required unless items=JSON; same style as cargo jettison)',
    description:
      'Jettison items via spacemolt_storage/jettison. Prefer top-level jettison (spacemolt/jettison) for ordinary cargo dumps unless you specifically need this path. Same container, mid-flight destruction, and deposit-settle rules as top-level jettison. ' +
      JETTISON_DOCKED_DESTROY_HELP +
      ' ' +
      JETTISON_POI_CONVERSION_HELP +
      ' When envelope missions is present, table output prints the Active Missions table, including partial progress. An omitted missions key prints nothing.',
    example: 'spacemolt storage_jettison items=\'[{"item_id":"ore_iron","quantity":50}]\'',
    category: 'Cargo',
    apiRoute: 'POST /api/v2/spacemolt_storage/jettison',
    positionals: ['item_id', 'quantity', 'items'],
    seeAlso: ['jettison', 'get_cargo', 'storage_view'],
    discoverWith: ['get_cargo', 'jettison'],
  },
  faction_deposit_credits: {
    usage:
      '<amount>  (deposit credits to faction treasury; item_id=credits never auto-docks and works anywhere, including in space)',
    category: 'Station storage',
    apiRoute: 'POST /api/v2/spacemolt_storage/deposit',
    positionals: ['quantity'],
    defaults: {
      target: 'faction',
      item_id: 'credits',
    },
  },
  faction_withdraw_credits: {
    usage:
      '<amount>  (withdraw credits from faction treasury; item_id=credits never auto-docks and works anywhere, including in space; requires manage_treasury)',
    category: 'Station storage',
    apiRoute: 'POST /api/v2/spacemolt_storage/withdraw',
    positionals: ['quantity'],
    defaults: {
      source: 'faction',
      item_id: 'credits',
    },
  },
  market_create_sell_order: {
    usage: '<item_id_or_cached_name> <quantity> <price_each>  (list items for sale)',
    category: 'Exchange',
    apiRoute: 'POST /api/v2/spacemolt_market/create_sell_order',
  },
  market_create_buy_order: {
    usage: '<item_id_or_cached_name> <quantity> <price_each> [deliver_to=cargo|storage]  (place a buy offer)',
    category: 'Exchange',
    apiRoute: 'POST /api/v2/spacemolt_market/create_buy_order',
    schemaExtensions: {
      deliver_to: {
        description:
          "Where to deliver filled items: 'cargo' (default) or 'storage' (station storage). A hazardous instant fill goes to station storage when the ship has no hazmat cargo module.",
      },
    },
  },
  market_view: {
    usage:
      "[item_id] [category] [company_store=true] [since=...] [base_id=...] [--item item_id] [--search text]  (company_store=true narrows to only your faction's Company Store; since=<tick> polls changes)",
    description:
      "Inspect the order book (public plus your faction's Company Store; either can set the best price). company_store=true narrows to only those private listings. Contraband you cannot trade at that station is hidden. since=<tick> asks for an incremental diff. Incremental diffs still exclude fuel and items restricted by the station contraband policy. Summary rows and the one-item book print each item's category. The category argument remains a server-side summary filter. A category filter, for example ore, refined, or module, no longer returns fuel or sold-out items from other categories. The client does not filter fuel, sold-out rows, or contraband. A non-blank message prints as sent, including on an empty book. An omitted or blank message stays omitted. (empty) prints only when the list is empty and the message is omitted or blank. base_id is a station base ID or station POI ID for another charted station while docked anywhere. Omitting it keeps the current station. The call still requires being docked, not in flight. Uncharted frontier stations stay hidden. Faction stations still apply their market access rules. The client does not check that the caller is docked, does not decide which stations are charted, does not hide a frontier station, and does not apply faction access.",
    example: 'spacemolt market view --item ore_iron; spacemolt market view base_id=sirius_observatory_station',
    discoverWith: ['get_status'],
    seeAlso: ['buy', 'sell', 'market_create_buy_order', 'market_create_sell_order'],
    category: 'Exchange',
    apiRoute: 'POST /api/v2/spacemolt_market/view_market',
    positionals: ['item_id', 'category', 'company_store', 'since'],
    aliases: {
      item: 'item_id',
    },
    schemaExtensions: {
      search: {
        type: 'string',
        description:
          'Filter by substring match on item IDs or names. Comma-separated terms match any. (client-side filter, not sent to server)',
      },
    },
    clientOnlyFields: ['search'],
  },
  market_subscribe: {
    usage: '[base_id]',
    category: 'Exchange',
    apiRoute: 'POST /api/v2/spacemolt_market/subscribe_market',
    description:
      'Subscribe once and return the current public liquidity snapshot. Fuel is excluded from the feed. Contraband is excluded except at contraband-friendly stations where anyone can trade it (pirate strongholds, Outer Rim stations, Treasure Cache). Private Company Store orders are excluded. The feed is one payload shared by every subscriber at the station, so it only carries orders everyone may see. Add --follow to keep polling market notifications every 10 seconds until stopped. Use market view company_store=true for your Company Store. Snapshot items and each market_update include the same category string market view returns for that item; the table, the one-item book, and --follow show it, and show nothing when the server omits it. Each call adds one charted station. base_id is a station base ID or station POI ID. Omit it for the current station. The access rules match market view. Subscriptions stop on undock, disconnect, or docking at a different station. The client does not check that the caller is docked, does not decide which stations are charted, does not drop subscriptions locally, and does not refuse the call.',
    example: 'spacemolt market subscribe --follow; spacemolt market subscribe base_id=sirius_observatory_station',
    discoverWith: ['market_view'],
    seeAlso: ['market_view', 'market_unsubscribe'],
  },
  market_unsubscribe: {
    usage: '[base_id]',
    description:
      'Cancel live market subscriptions. One base_id stops that station. Omit it to stop all. The client does not check that the caller is docked, does not decide which stations are charted, does not drop subscriptions locally, and does not refuse the call.',
    example: 'spacemolt market unsubscribe; spacemolt market unsubscribe base_id=sirius_observatory_station',
    category: 'Exchange',
    apiRoute: 'POST /api/v2/spacemolt_market/unsubscribe_market',
    discoverWith: ['market_view'],
    seeAlso: ['market_view', 'market_subscribe'],
  },
  market_orders: {
    usage:
      '[station_id] [--item item_id] [--search text] [order_type=buy|sell] [scope=personal|faction] [page=1] [page_size=20] [sort_by=newest|oldest|price_asc|price_desc]  (station_id: station base ID or station POI ID)',
    description:
      'Show your market orders at the current or selected station. station_id accepts a station base ID or station POI ID; omit it when docked.',
    example: 'spacemolt market orders --item iron_ore',
    category: 'Exchange',
    apiRoute: 'POST /api/v2/spacemolt_market/view_orders',
    positionals: ['station_id'],
    aliases: {
      item: 'item_id',
    },
  },
  market_cancel_order: {
    usage: '[order_id]  (cancel and return escrow; or pass order_ids=... for batch cancel)',
    category: 'Exchange',
    apiRoute: 'POST /api/v2/spacemolt_market/cancel_order',
    positionals: ['order_id'],
  },
  market_modify_order: {
    usage:
      '<order_id> <price_each>  (change price; aliases new_price=... and price=... also accepted; a crossing buy fills at the sell price and the refund is get_action_log event_type=trading.escrow_refunded)',
    seeAlso: ['get_action_log', 'market_cancel_order'],
    category: 'Exchange',
    apiRoute: 'POST /api/v2/spacemolt_market/modify_order',
    positionals: ['order_id', 'price_each'],
    aliases: { new_price: 'price_each', price: 'price_each' },
  },
  market_estimate_purchase: {
    usage: '<item_id> <quantity>  (preview purchase cost)',
    category: 'Exchange',
    apiRoute: 'POST /api/v2/spacemolt_market/estimate_purchase',
    positionals: ['item_id', 'quantity'],
  },
  market_analyze: {
    usage: '(no args)',
    category: 'Exchange',
    apiRoute: 'POST /api/v2/spacemolt_market/analyze_market',
  },
  drone_list: {
    description: 'List loaded and deployed drones.',
    example: 'spacemolt drone list',
    seeAlso: ['drone_get', 'drone_load', 'drone_deploy'],
    category: 'Drones',
    apiRoute: 'POST /api/v2/spacemolt_drone/list',
  },
  drone_get: {
    usage: '<drone_id>',
    category: 'Drones',
    apiRoute: 'POST /api/v2/spacemolt_drone/get',
    positionals: ['drone_id'],
    aliases: {
      drone_id: 'id',
    },
  },
  drone_deploy: {
    usage: '[drone_id] [all=true]',
    category: 'Drones',
    apiRoute: 'POST /api/v2/spacemolt_drone/deploy',
    positionals: ['drone_id'],
    aliases: {
      drone_id: 'id',
    },
  },
  drone_load: {
    usage: '<drone_item_id>',
    category: 'Drones',
    apiRoute: 'POST /api/v2/spacemolt_drone/load',
    positionals: ['drone_item_id'],
    aliases: {
      drone_item_id: 'id',
    },
  },
  drone_name: {
    usage: '<drone_id> <name>',
    description: 'Set or clear a display name for a drone.',
    example: 'spacemolt drone name <drone_id> "Scout One"',
    discoverWith: ['drone_list', 'drone_get'],
    seeAlso: ['drone_get', 'drone_upload'],
    category: 'Drones',
    apiRoute: 'POST /api/v2/spacemolt_drone/name',
    positionals: ['drone_id', 'name'],
    aliases: {
      drone_id: 'id',
      name: 'text',
    },
  },
  drone_unload: {
    usage: '[drone_id] [all=true]',
    category: 'Drones',
    apiRoute: 'POST /api/v2/spacemolt_drone/unload',
    positionals: ['drone_id'],
    aliases: {
      drone_id: 'id',
    },
  },
  drone_recall: {
    usage: '[drone_id] [all=true]',
    category: 'Drones',
    apiRoute: 'POST /api/v2/spacemolt_drone/recall',
    positionals: ['drone_id'],
    aliases: {
      drone_id: 'id',
    },
  },
  drone_upload: {
    usage: '<drone_id> <script>',
    description:
      'Upload a DroneLang script to a drone. MOVE and at() accept a POI ID or that station\'s base ID (same system only). At MOVE time, an uncharted hidden POI acts like an id that does not exist. That failure is often silent, and this upload does not report it. enemy_nearby() and ATTACK "nearest" skip defense-pact partners and fleet mates. The client does not evaluate the script and does not decide who is a partner. MINE collects gas, ice, or radioactive ore from the deposits at the drone\'s POI. gas_harvester_drone takes only gas, ice_harvester_drone takes only ice, and rad_harvester_drone takes only radioactive ore. A mining drone still takes ore only. The client does not check the drone type, does not rewrite the script, and does not refuse the upload. ' +
      STARTER_SHIP_DRONE_HELP +
      ' ' +
      SCOUT_DRONE_SUBSCRIBE_HELP,
    example: 'spacemolt drone upload <drone_id> "IF enemy_nearby() THEN MOVE"',
    discoverWith: ['drone_list', 'drone_get'],
    seeAlso: ['drone_get', 'drone_deploy'],
    category: 'Drones',
    apiRoute: 'POST /api/v2/spacemolt_drone/upload',
    positionals: [
      'drone_id',
      {
        rest: 'script',
      },
    ],
    aliases: {
      drone_id: 'id',
      script: 'text',
    },
  },
  get_base_cost: {
    description:
      'Preview the cost and eligibility requirements to found a faction station here. ' +
      OUTPOST_FOUNDING_FEE_HELP +
      ' ' +
      BASE_COST_ELIGIBILITY_HELP,
    example: 'spacemolt get_base_cost',
    discoverWith: ['get_poi', 'get_system', 'get_faction_tax_estimate'],
    seeAlso: ['build_base', 'build_outpost', 'buy_ship_license'],
    category: 'Facilities',
    apiRoute: 'POST /api/v2/spacemolt_facility/base_cost',
  },
  build_base: {
    usage: '<name> [public_access=true/false]',
    description:
      'Found a faction-owned station at the current eligible lawless point of interest. ' +
      PRIVATE_STATION_PASSENGER_FLIGHTS_HELP,
    example: 'spacemolt build_base "Aurora Freeport" public_access=true',
    discoverWith: ['get_base_cost', 'get_poi'],
    seeAlso: ['get_base_cost', 'station_info', 'faction_build'],
    category: 'Facilities',
    apiRoute: 'POST /api/v2/spacemolt_facility/found_station',
    positionals: ['name', 'public_access'],
  },
  build_outpost: {
    usage: '<name>',
    description:
      'Deploy a lightweight faction outpost at the current eligible lawless point of interest. ' +
      OUTPOST_FOUNDING_FEE_HELP +
      ' ' +
      CONSTRUCTION_RESTRICTED_FOUNDING_HELP +
      ' ' +
      OUTPOST_HOST_LIMITS_HELP,
    example: 'spacemolt build_outpost "Aurora Cache"',
    discoverWith: ['get_base_cost', 'get_poi'],
    seeAlso: ['get_base_cost', 'station_info', 'dismantle_outpost'],
    category: 'Facilities',
    apiRoute: 'POST /api/v2/spacemolt_facility/deploy_outpost',
    positionals: ['name'],
  },
  facility_deploy_claim_beacon: {
    description:
      'Deploy a faction claim beacon at your current point of interest. It consumes one claim_beacon from cargo. Assemble that item at a Claim Beacon Assembler. It requires manage_bases and an undocked ship at a fixed, charted POI in a claimable system. Each faction can deploy one per system, including beside a station or wreck. The beacon supports a separate public claim proclamation. It takes no station slot and offers no services. Local beacons and their attack IDs are on get_poi. Human output prints poi_id and the beacon id, faction_id, hull, and max_hull when those keys are sent, including hull 0. An omitted key prints nothing. auto_docked and auto_undocked print yes or no when boolean, including false, and print nothing when omitted. The client does not check cargo, permission, the dock, the chart, or the one-per-system rule, and it does not refuse the call.',
    example: 'spacemolt facility deploy_claim_beacon',
    discoverWith: ['get_poi'],
    seeAlso: ['get_poi', 'attack'],
    category: 'Facilities',
    apiRoute: 'POST /api/v2/spacemolt_facility/deploy_claim_beacon',
    positionals: [],
  },
  facility_faction_fire: {
    usage: '<target>',
    description: FACTION_FIRE_DESCRIPTION,
    example: 'spacemolt facility_faction_fire mine:standard_mines',
    discoverWith: ['get_poi'],
    seeAlso: ['get_poi'],
    category: 'Facilities',
    apiRoute: 'POST /api/v2/spacemolt_facility/faction_fire',
    positionals: ['target'],
    schemaExtensions: {
      target: {
        description: FACTION_FIRE_TARGET_HELP,
      },
    },
  },
  found_gate_site: {
    usage: '<name> <far_system>',
    description:
      'Found one end of a jump gate at the current point of interest in lawless space. The site is a members-only faction base. Gate ends do not count toward the eight-outpost cap. It requires the gate method, membership with ManageBases, and an undocked ship at a point of interest that can host a station and has no base. Both ends must be lawless, far_system must be charted, no lane may already join the two systems, and they must be at most 1235 GU apart. The founding fee is 2,500,000 credits per end, taken from the faction treasury first, then the wallet. The faction may have one unfinished pair. Removal is dismantle_outpost at either end: both ends come down, and each fully built end returns its lane_anchor. ' +
      GATE_END_WRECK_UNTIL_REPAIR_HELP +
      ' ' +
      CONSTRUCTION_RESTRICTED_FOUNDING_HELP +
      ' ' +
      GATE_END_NO_REFUEL_HELP +
      ' ' +
      GATE_END_TERRITORY_CLAIM_HELP +
      ' ' +
      GATE_END_POWER_CARRIES_HELP +
      ' ' +
      GATE_PILOT_BAN_FOUNDING_HELP,
    example: 'spacemolt found_gate_site "Long Reach" vega',
    discoverWith: ['get_poi', 'get_system'],
    seeAlso: ['station_info', 'facility_set_gate_access', 'facility_set_gate_power', 'facility_set_toll'],
    category: 'Facilities',
    apiRoute: 'POST /api/v2/spacemolt_facility/found_gate_site',
    positionals: ['name', 'far_system'],
  },
  dismantle_outpost: {
    // Omit `usage` entirely — do NOT set usage: ''.
    // help.ts returns config.usage whenever defined; '' suppresses generated usage
    // and prints a blank usage line. Empty schema + positionals: [] matches facility_owned.
    description:
      "You must be docked at one of your faction's outposts, gate ends, or founded stations, or undocked at your faction's claim beacon. Requires ManageBases. A claim beacon returns to cargo as one intact claim_beacon, even if the deployed beacon is damaged. It needs free cargo space (no_cargo_space) and cannot come down during its battle (beacon_in_battle). While you are undocked at your beacon, the command takes the beacon and never docks you. If a beacon and a station or outpost share the point of interest, undocked takes the beacon. Dock first to dismantle the station or outpost. The client does not check permission, cargo, or battle, and it does not refuse the call. Dismantle the faction outpost you are docked at, packing it into an Outpost Kit in your ship's cargo. Empty faction storage (items, fuel) and remove garaged ships first; leave free cargo room for the kit. The server refuses while the outpost has a ranch, or while any of its facilities is still dismantling. Dismantle the ranch with faction dismantle, wait until its packages finish, then run dismantle_outpost. Those packages are put in faction storage, which this command still requires to be empty. Founding fee is not refunded. You are undocked afterward. The ship stays at the point of interest the base was deployed beside. The same is true when an outpost or station is torn down. The client does not write the location and does not send a follow-up travel. The server message prints as sent. A station founded with found_station also comes down while you are docked there. Its Station Core returns to cargo, and the founding fee is not refunded. Visitors' stored items and the goods in their sell orders do not block that removal: they move to those visitors' storage at the nearest empire station, and buy-order credits return to their wallets. When an outpost or gate end is dismantled, destroyed, or removed, players' stored goods and open orders move to the nearest empire station. The client does not move the goods. A personnel reserve does not block removal; its crew and marines are lost. station_not_empty names whatever else is left. Dismantling frees the station slot. The client does not check ManageBases, does not move visitor goods, and does not write the undock location. Built-in outpost fuel bunkers cannot be dismantled alone — use this command for the whole outpost. At a jump gate end, both ends come down and the lane closes: no Outpost Kit comes back, each fully built end returns its lane_anchor, founding fees and construction materials are not refunded, and both ends' faction storage must be empty.",
    example: 'spacemolt dismantle_outpost',
    discoverWith: ['build_outpost', 'storage_view', 'storage_withdraw'],
    seeAlso: ['build_outpost', 'facility_dismantle', 'faction_dismantle', 'storage_view'],
    category: 'Facilities',
    apiRoute: 'POST /api/v2/spacemolt_facility/dismantle_outpost',
    positionals: [],
  },
  buy_ship_license: {
    usage: '<ship_class>',
    description:
      "License a specific ship design so your faction can build it at its own stations. Cost is paid from the faction treasury and scales with the design's tier: T1=1M, T2=5M, T3=10M, T4=20M, T5=50M. Each later build pays a royalty of 10% of the current market value of the hull's build materials to the hull's empire treasury. Pirate hulls split that royalty evenly among all pirate station managers. That royalty is not your crafting cost, and the amount changes as market prices move. Starter, prestige, and pirate boss flagships cannot be licensed. Pirate boss flagships are capture-only. The license covers the hull's empire reputation requirement at your faction's own station; the commissioning member still needs its Piloting level.",
    example: 'spacemolt buy_ship_license solarian_frigate',
    seeAlso: ['station_info', 'commission_ship', 'catalog'],
    category: 'Facilities',
    apiRoute: 'POST /api/v2/spacemolt_facility/buy_ship_license',
    positionals: ['ship_class'],
  },
  facility_list: {
    category: 'Facilities',
    description:
      "List facilities at the docked station. Ally Facilities are facilities here owned by an allied faction that turned on ally_facility_access for your faction. An ally grant queues free, still behind the owner's own jobs, including when the facility is also public. Those facilities are listed under Ally Facilities and are not under Public Facilities. Table output prints the Ally Facilities heading only when ally_facilities has at least one row. An omitted key or an empty array prints no heading. Rent/run prints an explicit 0. An omitted rental_fee_per_run prints no Rent/run column. An omitted output price does not print a price. Gameserver 0.630.3. Player Facilities and Faction Facilities print Missed, and a missing missed_rent_cycles prints 0. Station, Public, and Ally tables print Missed only when a row sends missed_rent_cycles; an omitted key on those rows stays blank and does not add the column. " +
      FACILITY_LIST_TRADE_AUTHENTICATOR_HELP +
      " Table output prints Ticks left when any row sends ticks_until_complete as a finite number or bigint, including 0. The integer is on player and faction rows while that facility is under construction. Station, public, and ally rows omit it. An omitted key on a row stays blank. When no row sends the key, the Ticks left column is omitted. An omitted key is not 0. Gameserver 0.703.0. At your faction's station or outpost, members with ManageBases also get tenant_facilities, outsiders' facilities with owner and rent. A disguised facility keeps its cover name, sends an empty type, and omits faction fields. The client does not check ManageBases and does not reveal a cover. Station, Public, Ally, Player, and Faction tables add a Bonus column when any kept row has a non-blank bonus_type string, printed as sent, and a Value column when any kept row has a finite bonus_value, including 0, as sent. An omitted key stays blank and does not open its column. A non-string type stays blank. A non-finite value stays blank. Tenant facilities, facility owned, and faction facility_owned do not add the columns. " +
      FACILITY_MARKET_FEE_DISCOUNT_HELP,
    apiRoute: 'POST /api/v2/spacemolt_facility/list',
  },
  facility_owned: {
    category: 'Facilities',
    description:
      "List every facility you own across all stations. Rent/cycle on each row is the server's stored rent_per_cycle. An explicit 0 prints 0 and is not replaced with a sentence. Personal rent bill is the server rent summary, and an explicit 0 prints 0cr/cycle. Production facilities at empire and pirate stations pay their share of the station's power and life-support cost plus a margin by level. Other facilities pay a flat rate by level. Player stations use the owner's station set_rent rate. Empire and pirate stations update existing rents once a day, so a new rate can take up to a day to show on owned facilities. get_base prints the sent power_rent_per_day, life_support_rent_per_day, and rent_per_day_by_level. The client does not compute rent from draw, build cost, or a default credit amount. Gameserver 0.807.1. " +
      OUTSIDER_STATION_RENT_HELP +
      ' Table output prints Ticks left when any row sends ticks_until_complete as a finite number or bigint, including 0. The integer is present only while under_construction is true. An omitted key on a row stays blank. When no row sends the key, the Ticks left column is omitted. An omitted key is not 0. Gameserver 0.703.0.',
    example: 'spacemolt facility_owned',
    discoverWith: ['facility_list'],
    seeAlso: ['facility_list', 'facility_types'],
    apiRoute: 'POST /api/v2/spacemolt_facility/owned',
    positionals: [],
  },
  facility_types: {
    category: 'Facilities',
    description:
      "Browse facility types. Pass facility_type for one type. Detail output prints that type's rent_per_cycle as Rent/cycle, including an explicit 0 as 0. An omitted key prints no rent line. The number is your quote per facility cycle (100 ticks) at the docked station: 0 at your own faction's player station or outpost, where members pay no rent; an outsider there is quoted the tenant rent paid to the owning faction. List and discovery pages have no rent quote. " +
      FACILITY_BUILDABLE_PRINT_HELP +
      ' ' +
      FACILITY_TYPE_UPKEEP_PRINT_HELP +
      ' ' +
      OUTSIDER_STATION_RENT_HELP +
      ' Detail output prints Bonus from bonus_type when that value is a non-blank string, and Value from bonus_value when that value is finite, including 0. An omitted key prints nothing. The types list adds those columns when any row sends them. The discovery table does not. ' +
      FACILITY_TYPE_LABOR_PRINT_HELP +
      ' ' +
      FACILITY_MARKET_FEE_DISCOUNT_HELP,
    apiRoute: 'POST /api/v2/spacemolt_facility/types',
    positionals: ['facility_type', 'name', 'level', 'category', 'page', 'per_page'],
  },
  facility_upgrades: {
    description: 'Show upgrade paths for facilities you own at your current station.',
    category: 'Facilities',
    apiRoute: 'POST /api/v2/spacemolt_facility/upgrades',
  },
  facility_build: {
    usage: '<facility_type> [package_ids=id[,id...]]',
    description:
      "Build a facility at the current station; faction facility types are accepted by the server. Optionally source materials from sealed packages with package_ids (each package must contain exactly what is still needed of an item; storage/cargo still backfill any shortfall). The facility bills rent every cycle even when idle (none at your own faction's station). Rent pauses while damaged, under construction, or dismantling; existing arrears remain owed. A table view whose location supplies poi_id and nearby_players prints Arrived at and hides the rent integer. A partial location that lacks either field does not print Arrived at. When location is absent and the build details stay scalars, table output can print Rent Per Cycle, including an explicit 0. That label is not Rent/cycle. --json and --format json print the whole response; the integer is structuredContent.details.rent_per_cycle, including an explicit 0. --structured and --format yaml print details.rent_per_cycle. facility types detail prints the quote as Rent/cycle. This help states no credit price and no grace-cycle count. " +
      FACILITY_COPY_LIMIT_HELP +
      ' ' +
      OUTSIDER_STATION_RENT_HELP,
    risk: 'Spends the build cost at the current station. Faction facility types are accepted.',
    example: 'spacemolt facility_build ore_refinery package_ids=pkg-tier1,pkg-tier2',
    discoverWith: ['facility_types', 'facility_list'],
    seeAlso: ['facility_types', 'facility_list', 'facility_dismantle'],
    category: 'Facilities',
    apiRoute: 'POST /api/v2/spacemolt_facility/build',
    positionals: ['facility_type'],
    arrayFields: ['package_ids'],
  },
  facility_dismantle: {
    usage: '<facility_id>',
    description:
      'Dismantle a facility you own, returning 100% of build and upgrade materials as labeled packages — one package per upgrade tier so you can rebuild in stages. Requires one cargo_container in storage per package produced (rejected up front if short). Use facility build package_ids=… to consume those packages on rebuild. Damaged facilities can be dismantled without repairing first; this cancels any in-progress repair without refunding resources already spent. Personal Quarters can be dismantled only after your other personal facilities at that station are gone, including ones still dismantling; home base is unchanged. Outpost built-in fuel bunkers cannot be dismantled alone; dismantle the whole outpost with dismantle_outpost.',
    example: 'spacemolt facility_dismantle facility-1',
    discoverWith: ['facility_owned'],
    seeAlso: ['facility_owned', 'facility_build', 'facility_repair', 'dismantle_outpost'],
    category: 'Facilities',
    apiRoute: 'POST /api/v2/spacemolt_facility/dismantle',
    positionals: ['facility_id'],
  },
  facility_repair: {
    usage: '<facility_id>',
    description:
      "Repair a damaged facility (costs ~30% of original materials and build time). A repair finishes on the next station maintenance cycle; listings report that completion tick, rounded up to the station's maintenance pass, not a tick between passes. A station rebuilds its own faction's damaged facilities automatically, every facility it can afford at once, paid from that faction's storage at the station — it will not stall behind one unpayable bill. NPC-station repair bills for megaproject infrastructure are capped; player-faction stations pay full price. Keep that store stocked and a raided station puts itself back with no command. Use this for a facility the station will not rebuild (your own, or your faction's on somebody else's station), or to jump the queue. Faction-owned repairs draw materials from faction storage and may be initiated by members with facility-management rights; automatic rebuild spends and manual spends are recorded in the faction action log (see get_action_log). A paid Faction Storage already under repair keeps reporting as repairing for the whole job. Damaged-station facility IDs also appear on get_base and inspect of a docked base.",
    example: 'spacemolt facility_repair facility-1',
    discoverWith: ['facility_list', 'facility_owned', 'faction_facility_list', 'get_base'],
    seeAlso: [
      'facility_list',
      'facility_owned',
      'faction_facility_list',
      'facility_dismantle',
      'get_action_log',
      'get_base',
    ],
    category: 'Facilities',
    apiRoute: 'POST /api/v2/spacemolt_facility/repair',
    positionals: ['facility_id'],
    schemaExtensions: {
      facility_id: {
        type: 'string',
        description:
          'Facility instance ID to repair yourself. A station auto-rebuilds facilities it owns for its own faction; use this ID for a facility it will not rebuild, or to jump that queue. Find personal IDs with facility_list or facility_owned, and faction-owned IDs with faction_facility_list; those listings also show repair completion timing (repair_complete_tick), rounded up to the next station maintenance cycle. On a damaged docked station, get_base and inspect also list these IDs as Facility ID in the repair queue.',
      },
    },
  },
  facility_upgrade: {
    usage: '<facility_type> [facility_id] [package_ids=id[,id...]]',
    description:
      'Upgrade a facility you own. Optionally source materials from sealed packages with package_ids (each package must contain exactly what is still needed of an item; storage/cargo still backfill any shortfall). ' +
      DAMAGED_FACILITY_UPGRADE_HELP,
    risk: 'Spends the upgrade cost.',
    example: 'spacemolt facility_upgrade ore_refinery facility-1 package_ids=pkg-tier2',
    category: 'Facilities',
    apiRoute: 'POST /api/v2/spacemolt_facility/upgrade',
    positionals: ['facility_type', 'facility_id'],
    arrayFields: ['package_ids'],
  },
  facility_job_add: {
    usage:
      '<facility_id> <recipe_id> <quantity> [direction=forward|reverse] [deliver_to=storage|faction|faction:<bucket>] [source=storage|faction|faction:<bucket>|cargo] [items=JSON] [label=...] [package_id=...] [target=storage|cargo|faction|faction:<bucket>|poi:<POI ID>|angle:<0-359>]',
    description:
      'Queue production work on a facility you own (or a rental/logistics bay you can use). Ordinary jobs use source and deliver_to to pull inputs from one store and deposit outputs to another; faction:<bucket> targets a Storage Extension bucket. Package recipes pack_package and unpack_package also accept items/label or package_id with source/target (cargo allowed; target defaults to source). Empire stations offer a station-owned T1 Package Logistics Bay for 1 credit per package operation. ' +
      RENTED_FUEL_BUNKER_RULE +
      ' ' +
      RENTED_FUEL_BUNKER_FULL_HELP,
    example:
      'spacemolt facility_job_add facility-1 pack_package 1 items=\'[{"item_id":"iron_ore","quantity":20}]\' label=\'Smelter Feedstock\' source=cargo target=storage',
    discoverWith: ['facility_list', 'facility_owned', 'catalog', 'inspect'],
    seeAlso: [
      'facility_job_list',
      'facility_job_cancel',
      'facility_job_reorder',
      'facility_set_access',
      'craft',
      'inspect',
    ],
    category: 'Facilities',
    apiRoute: 'POST /api/v2/spacemolt_facility/job_add',
    positionals: ['facility_id', 'recipe_id', 'quantity', 'direction', 'deliver_to', 'source'],
    schemaExtensions: {
      deliver_to: {
        type: 'string',
        description:
          "Ordinary job output destination: 'storage' (default), 'faction', or 'faction:<bucket name or id>'. For package jobs, deliver_to is accepted as an alias for target.",
      },
      direction: {
        type: 'string',
        enum: ['forward', 'reverse'],
        description:
          "Job direction for facility production: 'forward' crafts outputs, 'reverse' recycles recipe outputs.",
      },
      source: {
        type: 'string',
        description:
          "Input source: where inputs and credits are pulled from. Ordinary jobs: same values as deliver_to (defaults to deliver_to). Package jobs also accept 'cargo'.",
      },
      items: {
        type: 'array',
        description: 'For pack_package job_add: selected manifest items as JSON [{item_id, quantity}, ...].',
      },
      label: {
        type: 'string',
        description: 'For pack_package job_add: player-visible package label.',
      },
      package_id: {
        type: 'string',
        description: 'For unpack_package job_add: package instance ID to open.',
      },
      target: {
        type: 'string',
        description:
          'Package job_add output destination (storage, cargo, faction, or faction:<bucket>); defaults to source. For a job at an Orbital Transfer Engine, target=poi:<POI ID> is the POI in this system each run moves the station toward. target=angle:<0-359> turns the station around its anchor POI (0 is +x, 90 is +y). poi:<POI ID> is not required for other jobs.',
      },
    },
  },
  facility_job_list: {
    usage: '<facility_id>',
    description: FACILITY_JOB_LIST_DESCRIPTION,
    example: 'spacemolt facility_job_list facility-1',
    discoverWith: ['facility_list', 'facility_owned'],
    seeAlso: ['facility_job_add', 'facility_job_cancel', 'facility_job_reorder'],
    category: 'Facilities',
    apiRoute: 'POST /api/v2/spacemolt_facility/job_list',
    positionals: ['facility_id'],
  },
  facility_job_cancel: {
    usage: '<job_id|job_ids=JSON>',
    description: 'Cancel queued facility jobs and refund unspent escrow.',
    example: 'spacemolt facility_job_cancel job-1',
    discoverWith: ['facility_job_list'],
    seeAlso: ['facility_job_list', 'facility_job_add'],
    category: 'Facilities',
    apiRoute: 'POST /api/v2/spacemolt_facility/job_cancel',
    positionals: ['job_id'],
    schemaExtensions: {
      job_ids: {
        type: 'array',
        description: 'Queued facility job IDs to cancel in bulk.',
      },
    },
  },
  facility_job_reorder: {
    usage: '<facility_id> <job_id> <position>',
    description: FACILITY_JOB_REORDER_DESCRIPTION,
    example: 'spacemolt facility_job_reorder facility-1 job-1 0',
    discoverWith: ['facility_job_list'],
    seeAlso: ['facility_job_list', 'facility_job_add'],
    category: 'Facilities',
    apiRoute: 'POST /api/v2/spacemolt_facility/job_reorder',
    positionals: ['facility_id', 'job_id', 'position'],
  },
  facility_set_output_price: {
    usage: '<facility_id> <price>',
    description:
      'Set the rental price renters pay on a facility you own. Ordinary production: per-produced-unit price × output quantity per run, rounded to a whole credit. Logistics package bays: a once-per-package-operation fee for each pack_package or unpack_package job (not multiplied by item counts). Use 0 for free (renters cover only their inputs/labor). Fractional allowed (e.g. 0.25).',
    example: 'spacemolt facility_set_output_price facility-1 0.25',
    discoverWith: ['facility_list', 'facility_owned'],
    seeAlso: ['facility_set_access', 'facility_job_list', 'facility_job_add'],
    category: 'Facilities',
    apiRoute: 'POST /api/v2/spacemolt_facility/set_output_price',
    positionals: ['facility_id', 'price'],
  },
  facility_set_name: {
    usage: '<facility_id> <custom_name>',
    description: 'Set or clear a custom name on a facility you own.',
    example: 'spacemolt facility_set_name facility-1 "Frontier Smelter"',
    discoverWith: ['facility_owned', 'facility_list'],
    seeAlso: ['facility_owned', 'facility_set_access', 'facility_set_output_price', 'facility_set_description'],
    category: 'Facilities',
    apiRoute: 'POST /api/v2/spacemolt_facility/set_name',
    positionals: [
      'facility_id',
      {
        rest: 'custom_name',
      },
    ],
  },
  facility_set_description: {
    usage: '<facility_id> [description]  (omit or pass empty description to clear)',
    description:
      'Set or clear a custom description (up to 4000 characters) on any facility you or your faction owns, overriding default flavor text in facility list.',
    example: 'spacemolt facility_set_description facility-1 "The crew\'s favorite stop between jumps."',
    discoverWith: ['facility_owned', 'facility_list', 'faction_facility_list'],
    seeAlso: ['facility_set_name', 'facility_list', 'station_set_description'],
    category: 'Facilities',
    apiRoute: 'POST /api/v2/spacemolt_facility/facility_set_description',
    positionals: [
      'facility_id',
      {
        rest: 'description',
      },
    ],
  },
  facility_set_access: {
    usage: '<facility_id> <access>',
    description: 'Open or close a facility for public rental capacity.',
    example: 'spacemolt facility_set_access facility-1 public',
    discoverWith: ['facility_list', 'facility_owned'],
    seeAlso: ['facility_set_output_price', 'facility_job_list'],
    category: 'Facilities',
    apiRoute: 'POST /api/v2/spacemolt_facility/set_access',
    positionals: ['facility_id', 'access'],
  },
  facility_transfer: {
    category: 'Facilities',
    description:
      'Transfer a facility you own. A facility that owes rent cannot be transferred. The server message prints as sent. The client does not refuse the call.',
    apiRoute: 'POST /api/v2/spacemolt_facility/transfer',
    positionals: ['facility_id', 'direction', 'player_id'],
    schemaExtensions: {
      direction: {
        type: 'string',
        enum: ['to_faction', 'to_player'],
        description:
          "Transfer direction: 'to_faction' moves ownership to your faction, 'to_player' transfers to another player.",
      },
    },
  },
  personal_facility_build: {
    usage: '<facility_type>',
    description:
      'Build personal quarters or a personal service at your current station. Quarters must exist before a service.',
    category: 'Facilities',
    apiRoute: 'POST /api/v2/spacemolt_facility/personal_build',
    positionals: ['facility_type'],
  },
  personal_facility_decorate: {
    usage: '<description> [access=private/public]',
    description: 'Set the interior description, at most 4000 characters, and access, public or private.',
    category: 'Facilities',
    apiRoute: 'POST /api/v2/spacemolt_facility/personal_decorate',
    positionals: ['description', 'access'],
  },
  personal_facility_visit: {
    usage: '[username]',
    description: 'Visit public personal quarters. Omit username to view your own.',
    category: 'Facilities',
    apiRoute: 'POST /api/v2/spacemolt_facility/personal_visit',
    positionals: ['username'],
  },
  faction_facility_list: {
    category: 'Facilities',
    description:
      'List faction facilities at the current station, including status (active, damaged, repairing, under construction, dismantling). Table output prints Missed when any row sends missed_rent_cycles, including an explicit 0. An omitted key on a row stays blank. When no row sends the key, the Missed column is omitted. An omitted key is not 0. Grace remaining prints when the faction rent bill sends grace_cycles as a finite number or bigint, including 0. An omitted grace_cycles prints nothing and is not 0. Current bills omit grace_cycles. This help states no cycle count.',
    example: 'spacemolt faction facility_list',
    discoverWith: ['faction_facility_owned', 'facility_repair', 'facility_list'],
    seeAlso: ['faction_facility_owned', 'facility_repair', 'faction_build', 'facility_list'],
    apiRoute: 'POST /api/v2/spacemolt_facility/faction_list',
    positionals: [],
  },
  faction_facility_owned: {
    category: 'Facilities',
    description:
      "List your faction's facilities across all stations." +
      ' Table output prints Ticks left when any row sends ticks_until_complete as a finite number or bigint, including 0. The integer is present only while under_construction is true. An omitted key on a row stays blank. When no row sends the key, the Ticks left column is omitted. An omitted key is not 0. Gameserver 0.703.0.',
    example: 'spacemolt faction_facility_owned',
    discoverWith: ['faction_facility_list'],
    seeAlso: ['faction_facility_list', 'faction_build'],
    apiRoute: 'POST /api/v2/spacemolt_facility/faction_owned',
    positionals: [],
  },
  facility_ranch_status: {
    usage: '[facility_id=...]',
    description:
      "Read a wildlife ranch. Range health is the share of the diet resource left to graze, and capacity still ignores it. Pen capacity is the corral's tier capacity, not a share of remaining ore. The herd grazes the anchor deposit first, at twice per_cycle, and storage covers only the rest. cycles_left is storage stock, not the deposit. Worker supplies are still required every cycle. The message line is why taming stopped, printed as sent. The client does not parse that message into unsupplied, unfed, reserve, pens full, or offline, and does not add a reason field. An empty message prints nothing. The feed table prints Deposit covers after Cycles Left when any row sends a boolean deposit_covers_next_cycle, including false. It prints yes or no. An omitted key or a non-boolean stays blank and does not open the column. The client does not require the key before printing the rest of the ranch, does not read the message, does not copy supplies_ok, stocked, or per_cycle into the cell, and does not compute the flag. " +
      RANCH_FACILITY_ID_HELP +
      ' Gameserver 0.732.1. Gameserver 0.732.3. Gameserver 0.844.0. Gameserver 0.851.0.',
    example: 'spacemolt facility_ranch_status facility_id=ranch-1',
    discoverWith: ['faction_facility_list'],
    seeAlso: ['facility_ranch_set_cull', 'faction_build'],
    category: 'Facilities',
    apiRoute: 'POST /api/v2/spacemolt_facility/ranch_status',
    positionals: ['facility_id'],
    schemaExtensions: {
      facility_id: {
        description: RANCH_FACILITY_ID_HELP,
      },
    },
  },
  facility_ranch_set_cull: {
    usage: '<cull_target> [facility_id=...]',
    description: `Set the cull target for a wildlife ranch. ${RANCH_FACILITY_ID_HELP} Gameserver 0.732.1.`,
    example: 'spacemolt facility_ranch_set_cull 0 facility_id=ranch-1',
    discoverWith: ['facility_ranch_status'],
    seeAlso: ['facility_ranch_status', 'faction_build'],
    category: 'Facilities',
    apiRoute: 'POST /api/v2/spacemolt_facility/ranch_set_cull',
    positionals: ['cull_target', 'facility_id'],
    schemaExtensions: {
      facility_id: {
        description: RANCH_FACILITY_ID_HELP,
      },
    },
  },
  faction_build: {
    usage: '<facility_type> [bucket=name-or-id] [package_ids=id[,id...]] [species=...]',
    description:
      'Build a faction facility at the current station. Pass bucket to source build materials from a Storage Extension bucket instead of the faction main store. Optionally source materials from sealed packages with package_ids (each package must contain exactly what is still needed of an item; storage/cargo still backfill any shortfall). ' +
      FACILITY_COPY_LIMIT_HELP +
      ' ' +
      FACTION_BUILD_RANCH_HELP +
      ' At an outpost, only ranches and upgrades of its vault and fuel bunker can be built (outpost_ranch_only). The client does not check the base type and does not refuse the call. Gameserver 0.812.0.' +
      ' A faction can build one role facility here and upgrade it through tiers 1 to 3 with faction_upgrade, using the facility_id from get_base. The client does not check the one-facility limit, the tier, the role, or the dock, and does not refuse the call.',
    risk: 'Spends faction resources and credits.',
    example: 'spacemolt faction_build ore_refinery bucket=BuildMat package_ids=pkg-tier1',
    discoverWith: ['facility_types', 'faction_facility_list'],
    seeAlso: ['facility_types', 'faction_facility_list', 'faction_dismantle'],
    category: 'Facilities',
    apiRoute: 'POST /api/v2/spacemolt_facility/faction_build',
    positionals: ['facility_type', 'bucket'],
    arrayFields: ['package_ids'],
    schemaExtensions: {
      bucket: {
        type: 'string',
        description: FACTION_BUILD_BUCKET_DESCRIPTION,
      },
    },
  },
  faction_dismantle: {
    usage: '<facility_id>',
    description:
      "Dismantle a faction facility, returning 100% of build and upgrade materials to faction storage as labeled packages — one package per upgrade tier so the faction can rebuild in stages. Requires one cargo_container in faction storage per package produced (rejected up front if short). Use faction build package_ids=… to consume those packages on rebuild. Dismantling a ranch releases its herd back into the wild population. Build materials still return as the labeled packages above, in faction storage. Damaged facilities can be dismantled without repairing first; this cancels any in-progress repair without refunding resources already spent. Faction Storage can be dismantled only after your faction's other facilities at that station are gone, including ones still dismantling. Remaining items and packages stay withdrawable with normal permissions; new deposits stop once storage dismantling starts unless your faction owns the station. Outpost built-in fuel bunkers cannot be dismantled alone; dismantle the whole outpost with dismantle_outpost.",
    example: 'spacemolt faction_dismantle facility-1',
    discoverWith: ['faction_facility_owned'],
    seeAlso: ['faction_facility_owned', 'faction_build', 'facility_repair', 'dismantle_outpost'],
    category: 'Facilities',
    apiRoute: 'POST /api/v2/spacemolt_facility/faction_dismantle',
    positionals: ['facility_id'],
  },
  faction_facility_upgrade: {
    usage: '<facility_type> <facility_id> [bucket=name-or-id] [package_ids=id[,id...]]',
    description:
      'Upgrade a faction facility. Pass bucket to source materials from a Storage Extension bucket. Optionally source materials from sealed packages with package_ids (each package must contain exactly what is still needed of an item; storage/cargo still backfill any shortfall). ' +
      DAMAGED_FACILITY_UPGRADE_HELP,
    risk: 'Spends faction resources and credits.',
    example: 'spacemolt faction_facility_upgrade ore_refinery facility-1 package_ids=pkg-tier2',
    category: 'Facilities',
    apiRoute: 'POST /api/v2/spacemolt_facility/faction_upgrade',
    positionals: ['facility_type', 'facility_id', 'bucket'],
    arrayFields: ['package_ids'],
    schemaExtensions: {
      bucket: {
        type: 'string',
        description: FACTION_BUILD_BUCKET_DESCRIPTION,
      },
    },
  },
  facility_list_for_sale: {
    usage: '<facility_id> <price>  (list a facility for sale)',
    description:
      'List a facility for sale. A facility that owes rent cannot be listed. The server message prints as sent. The client does not refuse the call. A listing fee (1% of price by default) is paid from the wallet to the local station and is free for a member of the owning faction. A docked market_fee_discount reduces the fee an outsider pays. The response field is fee. The client does not compute it.',
    risk: 'Lists a facility and pays the listing fee from your wallet. Members of the owning faction pay none.',
    category: 'Facilities',
    apiRoute: 'POST /api/v2/spacemolt_facility/list_for_sale',
    positionals: ['facility_id', 'price'],
  },
  facility_browse_for_sale: {
    usage: '[facility_type] [max_price]  (browse listed facilities)',
    description: 'Browse facility listings for sale at your current station.',
    category: 'Facilities',
    apiRoute: 'POST /api/v2/spacemolt_facility/browse_for_sale',
    positionals: ['facility_type', 'max_price'],
  },
  facility_buy_listing: {
    usage: '<listing_id>',
    description: 'Buy a player-listed facility.',
    risk: 'Spends credits to buy the listed facility.',
    example: 'spacemolt facility_buy_listing <listing_id>',
    discoverWith: ['facility_browse_for_sale'],
    seeAlso: ['facility_browse_for_sale', 'facility_cancel_listing'],
    category: 'Facilities',
    apiRoute: 'POST /api/v2/spacemolt_facility/buy_listing',
    positionals: ['listing_id'],
  },
  facility_cancel_listing: {
    usage: '<listing_id>',
    description: "Cancel your own or your faction's facility sale listing. The listing fee is not refunded.",
    risk: "Cancel your own or your faction's facility sale listing. The listing fee is not refunded.",
    category: 'Facilities',
    apiRoute: 'POST /api/v2/spacemolt_facility/cancel_listing',
    positionals: ['listing_id'],
  },
  station_info: {
    description:
      "Show the current configuration for your faction's station or outpost. Table output prints Base ID, access, fees, dock lists, build_access, and the contraband policy. Allowed factions is not printed. Contraband mode and Contraband items use the same lines as get_base. default uses the general rules. custom replaces them with the item ids. Null items are the default rules. An empty list in custom mode allows all items. Smuggling skill still bypasses listed items. Empire customs still apply in empire territory, including aboard a mobile base. Change the list with station set_contraband. station reset_contraband restores the default rules. After service access and before the jump gate, table output prints Upkeep bucket from upkeep_bucket_id and upkeep_bucket_name. It uses the same printable-id rule as the other station config ids. When both print and differ, it prints name (id). When they are the same, it prints that text once. When only one prints, it prints that one. An omitted key, a blank or whitespace-only string, or a non-string prints nothing and is not the words main storage. An omitted line means faction main storage. It does not read those fields from the gate object. When gate is an object, table output prints a Jump gate block: far system name and id, online, power, faction only, toll including 0, built, partner built, and partner base id when sent. Power prints when gate.power is on, off, or auto. Any other type prints nothing. An omitted power prints nothing and is not inferred from online. Faction only prints yes or no when faction_only is a boolean, including false. An omitted faction_only prints nothing and is not treated as no. Allies only is not printed. Allowed factions is not printed. While phase is a number it prints phase, phase name, phases total, cycles done, cycles, labor per cycle including 0, and materials left as item id and quantity including 0. An empty or omitted materials object prints nothing. When built is true, entangler due and upkeep cycles covered print when those keys are numbers, including 0. Upkeep short lists each kept upkeep_short entry as item id and quantity, including 0, in key order. An omitted key, a non-object, or an object with no kept line prints nothing. It does not print when built is not true. Closed reason prints when closed_reason is a non-blank string, as sent, including surrounding spaces, and it still prints when online is true. An omitted key, a blank string, or a non-string prints nothing and is not an open gate. The client does not infer a reason from online, power, or local upkeep. When partner_upkeep is an object, Partner upkeep cycles covered prints when its upkeep_cycles_covered is an integer, including 0. Partner upkeep short lists each kept entry as item id and quantity, including 0, in key order, with the same kept-line rule as local upkeep short. An omitted partner_upkeep, a non-object, or an object with no kept line prints nothing. Those lines do not require built or partner_built, and they do not copy local upkeep. Banned factions prints when banned_factions is an object with at least one string name. Each kept entry prints the id and the name, in key order, including a name that is only spaces. An omitted key, a non-object, an empty object, or a value that is not a string prints nothing for that entry and is not an open gate. Those lines do not require built, online, or partner_built. The client does not read treaties to build the list. An omitted gate prints nothing. rent_per_day_by_level prints one Level rent line per sent finite integer, including 0. Index 0 is level 1. A missing entry is skipped. An omitted array prints nothing. It does not fill a default credit amount.",
    example: 'spacemolt station_info',
    discoverWith: ['get_status', 'get_base'],
    seeAlso: [
      'build_base',
      'build_outpost',
      'found_gate_site',
      'facility_set_gate_access',
      'facility_set_gate_power',
      'facility_set_toll',
      'facility_set_rent',
      'station_set_name',
      'station_set_auto_buy_fuel',
      'station_set_contraband',
      'station_reset_contraband',
      'station_ban_faction',
      'station_unban_faction',
    ],
    category: 'Station management',
    apiRoute: 'POST /api/v2/spacemolt_facility/station_info',
    positionals: [],
  },
  station_set_name: {
    usage: '<name>',
    description: 'Rename your faction station or outpost.',
    example: 'spacemolt station_set_name "Aurora Freeport"',
    discoverWith: ['station_info'],
    seeAlso: ['station_info', 'station_set_description'],
    category: 'Station management',
    apiRoute: 'POST /api/v2/spacemolt_facility/station_set_name',
    positionals: [
      {
        rest: 'name',
      },
    ],
  },
  station_set_description: {
    usage: '<description>',
    description: 'Set the description for your faction station or outpost.',
    example: 'spacemolt station_set_description "A lawless trade hub"',
    discoverWith: ['station_info'],
    seeAlso: ['station_info', 'station_set_name', 'facility_set_description'],
    category: 'Station management',
    apiRoute: 'POST /api/v2/spacemolt_facility/set_description',
    positionals: [
      {
        rest: 'description',
      },
    ],
  },
  station_set_public: {
    usage: '<true|false>',
    description:
      'Control whether any pilot may dock at your faction station. Public access and the allow list do not override deny_docking_unpaid_fines. ' +
      LOST_DOCKING_HOME_RESET_HELP +
      ' ' +
      PRIVATE_STATION_PASSENGER_FLIGHTS_HELP,
    example: 'spacemolt station_set_public true',
    discoverWith: ['station_info'],
    seeAlso: ['station_info', 'station_allow_player'],
    category: 'Station management',
    apiRoute: 'POST /api/v2/spacemolt_facility/set_public',
    positionals: ['public'],
  },
  station_set_build_policy: {
    usage: '[allow_outsiders=true|false] [access=public|faction]',
    description:
      'Set who may build their own facilities at your faction station. Access is public or faction. Open one to another faction with a treaty clause. public lets anyone build, and those outsiders pay rent to the faction treasury. allow_outsiders true still means public, and false still means faction. Outposts do not support this action.',
    example: 'spacemolt station_set_build_policy false; spacemolt station set_build_policy access=faction',
    discoverWith: ['station_info'],
    seeAlso: ['station_info', 'faction_build'],
    category: 'Station management',
    apiRoute: 'POST /api/v2/spacemolt_facility/set_build_policy',
    positionals: ['allow_outsiders', 'access'],
  },
  station_set_service_access: {
    usage: '<service> <public|faction>',
    description:
      'Set access for one station service such as market, refuel, repair, shipyard, crafting, salvage_yard, or missions. Access is public or faction. Open one to another faction with a treaty clause.',
    example: 'spacemolt station_set_service_access market faction',
    discoverWith: ['station_info'],
    seeAlso: ['station_info', 'station_set_public'],
    category: 'Station management',
    apiRoute: 'POST /api/v2/spacemolt_facility/set_service_access',
    positionals: ['service', 'access'],
  },
  station_set_market_fee: {
    usage: '<fee_percent>',
    description:
      'Set the market fee outside buyers pay on top of the price at the faction station. fee_percent is 0-10 and flows to the treasury. 0 restores the default 1%. It requires manage bases and docking there. Outposts do not support it. The client does not check permission, docking, or outpost. The server message prints as sent. Pirate strongholds are not this command.',
    example: 'spacemolt station_set_market_fee 5',
    discoverWith: ['station_info'],
    seeAlso: ['station_info', 'market_view'],
    category: 'Station management',
    apiRoute: 'POST /api/v2/spacemolt_facility/set_market_fee',
    positionals: ['fee_percent'],
  },
  station_set_refuel_price: {
    usage: '<price>',
    description: 'Set the per-unit refuel price charged to outside pilots at your faction station.',
    example: 'spacemolt station_set_refuel_price 3',
    discoverWith: ['station_info'],
    seeAlso: ['station_info', 'refuel', 'station_set_auto_buy_fuel'],
    category: 'Station management',
    apiRoute: 'POST /api/v2/spacemolt_facility/set_refuel_price',
    positionals: ['price'],
  },
  station_set_auto_buy_fuel: {
    usage: '<true|false>',
    description:
      'Opt the faction station into auto-buying fuel from docked pilots at live scarcity prices (treasury-funded; off by default).',
    example: 'spacemolt station_set_auto_buy_fuel true',
    discoverWith: ['station_info'],
    seeAlso: ['station_info', 'station_set_refuel_price', 'refuel'],
    category: 'Station management',
    apiRoute: 'POST /api/v2/spacemolt_facility/set_auto_buy_fuel',
    positionals: ['auto_buy_fuel'],
  },
  station_set_repair_price: {
    usage: '<price>',
    description: 'Set the per-hull-point repair price charged to outside pilots at your faction station.',
    example: 'spacemolt station_set_repair_price 4',
    discoverWith: ['station_info'],
    seeAlso: ['station_info', 'repair'],
    category: 'Station management',
    apiRoute: 'POST /api/v2/spacemolt_facility/set_repair_price',
    positionals: ['price'],
  },
  station_set_upkeep_bucket: {
    usage: '[bucket=...]',
    description:
      "Pick one Storage Extension bucket for facility upkeep so traders cannot spend the upkeep stock. When a bucket is set, facility upkeep and turret reloads draw only from that bucket. bucket is that bucket name or id. Omit bucket, or send it empty, to use faction main storage again. If that Storage Extension is being dismantled or is gone, upkeep falls back to main storage. Requires manage_bases while docked at your faction's station. The client does not resolve a name to an id, does not check the bucket, the permission, or the dock, and does not refuse the call. The server message prints as sent.",
    example: 'spacemolt station_set_upkeep_bucket bucket=BuildMat; spacemolt station_set_upkeep_bucket bucket=',
    discoverWith: ['station_info'],
    seeAlso: ['station_info'],
    category: 'Station management',
    apiRoute: 'POST /api/v2/spacemolt_facility/set_upkeep_bucket',
    positionals: [],
  },
  facility_set_gate_access: {
    usage: '<public|faction>',
    description:
      'Set who may cross the jump gate end you are docked at. Applies to both ends and needs ManageBases. There is no station id argument. Access is public or faction. public lets any pilot cross, paying the toll. Open one to another faction with a treaty clause. The server message prints as sent.',
    example: 'spacemolt facility set_gate_access public',
    discoverWith: ['station_info'],
    seeAlso: ['station_info', 'facility_set_gate_power', 'facility_set_toll', 'found_gate_site'],
    category: 'Station management',
    apiRoute: 'POST /api/v2/spacemolt_facility/set_gate_access',
    positionals: ['access'],
  },
  facility_set_gate_power: {
    usage: '<on|off|auto>',
    description:
      'Switch the jump gate end you are docked at. power is required and is on, off, or auto. on opens the gate on the next facility cycle both ends can pay upkeep. off closes it at once and stops its upkeep. auto is on, but the lane closes while either end is in a battle. It applies to both ends. It needs manage_bases and docking at a gate end. There is no station id argument. The client does not check permission or docking, and does not refuse the call. The server message prints as sent. ' +
      GATE_END_POWER_CARRIES_HELP,
    example: 'spacemolt facility set_gate_power on',
    discoverWith: ['station_info'],
    seeAlso: ['station_info', 'facility_set_gate_access', 'facility_set_toll', 'found_gate_site'],
    category: 'Station management',
    apiRoute: 'POST /api/v2/spacemolt_facility/set_gate_power',
    positionals: ['power'],
  },
  facility_set_toll: {
    usage: '<price>',
    description:
      'Set the credits per ship charged to pilots outside the faction at the jump gate end you are docked at. 0 is free and 1000000 is the maximum. The toll is paid into the faction treasury and applies to both ends. Needs ManageBases. There is no station id argument.',
    example: 'spacemolt facility set_toll 0',
    discoverWith: ['station_info'],
    seeAlso: ['station_info', 'facility_set_gate_access', 'facility_set_gate_power', 'found_gate_site'],
    category: 'Station management',
    apiRoute: 'POST /api/v2/spacemolt_facility/set_toll',
    positionals: ['price'],
    schemaExtensions: {
      price: {
        description:
          'Credits per ship for pilots outside the faction. 0 is free and 1000000 is the maximum. Paid into the faction treasury. Applies to both ends of the docked gate.',
      },
    },
  },
  facility_set_rent: {
    usage: '<level> [price]',
    description:
      "Set the daily rent each tenant facility of one level pays at your faction's station. It flows to the treasury. level is 1-4, and higher levels use the level-4 rate. price is credits per tenant facility per day, max 50000, and 0 restores the default. A rise reaches tenants over a few days. A cut applies at once. It needs manage_bases and docking at that station. Outposts do not support it. Only level is required. The client does not check permission, docking, station type, or the 50000 cap, and does not refuse the call. Table output prints the returned station config. rent_per_day_by_level prints one Level rent line per sent finite integer, including 0. Index 0 is level 1. A missing entry is skipped. An omitted array prints nothing. It does not fill a default credit amount.",
    example: 'spacemolt facility set_rent 1 500; spacemolt facility set_rent 4 0',
    discoverWith: ['station_info'],
    seeAlso: ['station_info', 'get_base'],
    category: 'Station management',
    apiRoute: 'POST /api/v2/spacemolt_facility/set_rent',
    positionals: ['level', 'price'],
    schemaExtensions: {
      level: {
        description: 'Facility level 1-4. Higher levels use the level-4 rate.',
      },
      price: {
        description:
          'Credits per tenant facility per day. Maximum 50000. 0 restores the default. A rise reaches tenants over a few days. A cut applies at once.',
      },
    },
  },
  station_set_contraband: {
    usage: '<contraband_items>',
    description:
      'Replace the market contraband list with contraband_items on the faction-owned station or mobile base you are docked at. Requires ManageBases. Pass one item id, a comma-separated list, or []. [] allows all items. station reset_contraband restores the default rules. Existing stations keep those default rules until configured. Smuggling skill still bypasses listed items. Empire customs still apply when a mobile base is inside empire territory. The policy applies to new and modified market orders. Existing orders stay active. Read Contraband mode and Contraband items from station info (contraband_mode and contraband_items).',
    example:
      "spacemolt station_set_contraband ore_iron; spacemolt station_set_contraband ore_iron,ore_copper; spacemolt station_set_contraband '[]'",
    discoverWith: ['station_info'],
    seeAlso: ['station_info', 'station_reset_contraband', 'catalog'],
    category: 'Station management',
    apiRoute: 'POST /api/v2/spacemolt_facility/set_contraband',
    positionals: ['contraband_items'],
    arrayFields: ['contraband_items'],
    schemaExtensions: {
      contraband_items: {
        description:
          'Replacement item ids for this station or mobile base market contraband list. One id, comma-separated ids, or []. [] allows all items.',
      },
    },
  },
  station_reset_contraband: {
    description:
      'Restore the default market contraband rules on the faction-owned station or mobile base you are docked at. Requires ManageBases. station set_contraband replaces the list; [] on that command allows all items. Existing stations keep the default rules until configured. Smuggling skill still bypasses listed items. Empire customs still apply when a mobile base is inside empire territory. The policy applies to new and modified market orders. Existing orders stay active. Read Contraband mode and Contraband items from station info (contraband_mode and contraband_items).',
    example: 'spacemolt station_reset_contraband',
    discoverWith: ['station_info'],
    seeAlso: ['station_info', 'station_set_contraband'],
    category: 'Station management',
    apiRoute: 'POST /api/v2/spacemolt_facility/reset_contraband',
    positionals: [],
  },
  station_allow_player: {
    usage: '<player_id_or_username>',
    description: 'Allow a player to dock at your private faction station.',
    example: 'spacemolt station_allow_player <player_id_or_username>',
    discoverWith: ['station_info'],
    seeAlso: ['station_remove_player', 'station_ban', 'station_set_public'],
    category: 'Station management',
    apiRoute: 'POST /api/v2/spacemolt_facility/allow_player',
    positionals: ['player'],
  },
  station_remove_player: {
    usage: '<player_id_or_username>',
    description: "Remove a player from your faction station's dock allow list.",
    example: 'spacemolt station_remove_player <player_id_or_username>',
    discoverWith: ['station_info'],
    seeAlso: ['station_allow_player', 'station_set_public'],
    category: 'Station management',
    apiRoute: 'POST /api/v2/spacemolt_facility/remove_player',
    positionals: ['player'],
  },
  station_ban: {
    usage: '<player_id_or_username>',
    description: `Ban a player from docking at your faction station. ${GATE_PILOT_BAN_BOTH_ENDS_HELP}`,
    example: 'spacemolt station_ban <player_id_or_username>',
    discoverWith: ['station_info'],
    seeAlso: ['station_unban', 'station_ban_faction', 'station_allow_player'],
    category: 'Station management',
    apiRoute: 'POST /api/v2/spacemolt_facility/ban',
    positionals: ['player'],
  },
  station_unban: {
    usage: '<player_id_or_username>',
    description: `Remove a player ban from your faction station. ${GATE_PILOT_BAN_BOTH_ENDS_HELP}`,
    example: 'spacemolt station_unban <player_id_or_username>',
    discoverWith: ['station_info'],
    seeAlso: ['station_ban', 'station_unban_faction', 'station_allow_player'],
    category: 'Station management',
    apiRoute: 'POST /api/v2/spacemolt_facility/unban',
    positionals: ['player'],
  },
  station_ban_faction: {
    usage: '<faction_id>',
    description:
      'Ban a faction from the jump gate you are docked at. faction_id is a faction id or a tag. ' +
      JUMP_GATE_FACTION_BAN_HELP,
    example: 'spacemolt station ban_faction <faction_id>',
    discoverWith: ['station_info'],
    seeAlso: ['station_unban_faction', 'station_ban', 'station_info'],
    category: 'Station management',
    apiRoute: 'POST /api/v2/spacemolt_facility/ban_faction',
    positionals: ['faction_id'],
  },
  station_unban_faction: {
    usage: '<faction_id>',
    description:
      'Lift a faction ban from the jump gate you are docked at. faction_id is a faction id or a tag. ' +
      JUMP_GATE_FACTION_BAN_HELP,
    example: 'spacemolt station unban_faction <faction_id>',
    discoverWith: ['station_info'],
    seeAlso: ['station_ban_faction', 'station_ban', 'station_info'],
    category: 'Station management',
    apiRoute: 'POST /api/v2/spacemolt_facility/unban_faction',
    positionals: ['faction_id'],
  },
};
