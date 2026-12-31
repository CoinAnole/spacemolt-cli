import type { HighValueFixtureEntry } from './formatter-fixtures.ts';

export const adultLeviathanContact = {
  leviathan_id: 'lev-molt-1',
  species: 'molt_leviathan',
  name: 'Adult Molt Leviathan',
  stage: 'adult',
  hull: 800,
  max_hull: 1200,
  aggressive: true,
  in_combat: false,
};

export const juvenileLeviathanContact = {
  leviathan_id: 'lev-molt-2',
  species: 'molt_leviathan',
  name: 'Juvenile Molt Leviathan',
  stage: 'juvenile',
  hull: 0,
  max_hull: 90,
  aggressive: false,
  in_combat: true,
};

const intactPrizeInfo = {
  prize_id: 'prize-dust-1',
  actor_id: 'actor-prize-1',
  ship_id: 'ship-prize-1',
  ship_class: 'frigate',
  ship_name: 'Dust Devil',
  status: 'available',
  hull: 40,
  max_hull: 80,
  shield: 10,
  max_shield: 20,
  in_combat: false,
};

export const getLocationFixture = {
  message: 'Location retrieved',
  credits: 12345,
  location: {
    system_id: 'sol',
    system_name: 'Sol',
    empire: 'Terran',
    security_status: 'high security',
    connections: ['alpha_centauri'],
    poi_id: 'sol_earth',
    poi_name: 'Earth',
    poi_type: 'planet',
    docked_at: 'earth_station',
    nearby_player_count: 1,
    nearby_players: [{ username: 'Marlowe', faction_tag: 'SMC', ship_class: 'prospector' }],
    nearby_prizes: [intactPrizeInfo],
    nearby_prize_count: 1,
    nearby_pirate_count: 1,
    nearby_pirates: [
      {
        pirate_id: 'pirate-raider-1',
        name: 'Raider',
        tier: 'skiff',
        is_boss: false,
        status: 'hostile',
        hull: 40,
        max_hull: 50,
        shield: 10,
        max_shield: 20,
        faction: 'pirate_kael',
        faction_name: 'Admiral Kael',
        primary_color: '#c45a2a',
        secondary_color: '#1a1a1a',
      },
    ],
    nearby_empire_npc_count: 1,
    nearby_empire_npcs: [{ name: 'Patrol' }],
  },
};

export const v2LocationWorkabilityResources = [
  {
    item_id: 'ore_iron',
    item_name: 'Iron Ore',
    richness: 3,
    remaining: 750,
    supported_power: 12,
  },
  {
    item_id: 'ore_gold',
    item_name: 'Gold Ore',
    richness: 1,
    remaining: 74,
    supported_power: 3,
    lock_minimum_stock: 200,
    too_sparse: true,
  },
];

export const getLocationResourcesFixture = {
  ...getLocationFixture,
  location: {
    ...getLocationFixture.location,
    resources: [...v2LocationWorkabilityResources],
  },
};

export const getLocationLeviathansFixture = {
  ...getLocationFixture,
  location: {
    ...getLocationFixture.location,
    nearby_leviathans: [adultLeviathanContact],
  },
};

export const getLocationStarSightingsFixture = {
  ...getLocationFixture,
  location: {
    ...getLocationFixture.location,
    star_sightings: [
      { bearing: 12.5, temperature: 5800, brightness: 4.2 },
      { bearing: 0, temperature: 3200.5, brightness: 0 },
    ],
  },
};

export const getStatusFixture = {
  player: {
    username: 'Marlowe',
    empire: 'Terran',
    citizenships: ['solarian', 'nebula'],
    credits: 4242,
    faction_id: 'smc',
    faction_rank: 'captain',
    trading_restricted_until: '2026-07-18T12:34:56Z',
    // Empires + pirate strongholds (0.548+; no legacy `pirates` key)
    standings: {
      solarian: { baseline: 0, outstanding_bounty: 0, reputation: 12 },
      crimson: { baseline: 10, outstanding_bounty: 0, reputation: 94 },
      pirate_voss: { baseline: 0, outstanding_bounty: 500, reputation: -10 },
      pirate_kael: { baseline: 0, outstanding_bounty: 0, reputation: 5 },
    },
  },
  ship: {
    name: 'Surveyor',
    class_id: 'prospector',
    hull: 90,
    max_hull: 100,
    shield: 35,
    max_shield: 50,
    shield_recharge: 5,
    armor: 10,
    fuel: 80,
    max_fuel: 100,
    cargo_used: 12,
    cargo_capacity: 60,
    cpu_used: 8,
    cpu_capacity: 20,
    power_used: 10,
    power_capacity: 25,
    personnel: {
      fit_crew: 4,
      injured_crew: 0,
      fit_marines: 2,
      injured_marines: 0,
    },
    effective_crew_capacity: 6,
    effective_marine_capacity: 4,
    minimum_crew: 3,
    crew_efficiency: 0.67,
    operational_speed: 8,
    incapacitated: false,
  },
  prize_recoveries: [
    {
      prize_id: 'prize-recover-1',
      actor_id: 'actor-recover-1',
      ship_id: 'ship-recover-1',
      ship_class: 'frigate',
      ship_name: 'Captured Lark',
      status: 'in_transit',
      destination_base_id: 'earth_station',
      prize_crew_fit: 3,
      crew_disposition: 'aboard',
      hull: 40,
      max_hull: 80,
      fuel: 20,
      max_fuel: 50,
      transit_kind: 'jump',
      transit_from_system_id: 'sol',
      transit_to_system_id: 'alpha_centauri',
      transit_arrival_tick: 12500,
      wait_reason: 'no_fuel',
      return_crew_faction_id: 'other_faction',
    },
  ],
  location: {
    system_id: 'sol',
    system_name: 'Sol',
    poi_id: 'sol_earth',
    poi_name: 'Earth',
    docked_at: 'earth_station',
    nearby_players: [{ username: 'Ibis', ship_class: 'hauler' }],
    nearby_prizes: [intactPrizeInfo],
    nearby_prize_count: 1,
  },
};

export const getStatusOverCapacityFixture = {
  ...getStatusFixture,
  ship: {
    ...getStatusFixture.ship,
    cpu_used: 22,
    power_used: 30,
    cargo_used: 80,
  },
};

export const getStatusModuleDrawFixture = {
  ...getStatusFixture,
  ship: {
    ...getStatusFixture.ship,
    module_cpu: 9,
    module_power: 0,
  },
};

export const getStateModuleDrawFixture = {
  ...getStatusFixture,
  ship: {
    ...getStatusFixture.ship,
    module_cpu: 0,
    module_power: 12,
  },
};

export const getStatusResourcesFixture = {
  ...getStatusFixture,
  location: {
    ...getStatusFixture.location,
    resources: [...v2LocationWorkabilityResources],
  },
};

export const getStateLeviathansFixture = {
  ...getStatusFixture,
  location: {
    ...getStatusFixture.location,
    nearby_leviathans: [adultLeviathanContact],
  },
};

/** Every top-level V2GameState property. */
export const getStateSnapshotFixture = {
  account_logins: { connected: 1, limit: 2 },
  bay_capacity: 2,
  bay_used: 1,
  cargo: [{ item_id: 'ore_iron', item_name: 'Iron Ore', quantity: 4, size: 1 }],
  carried_ships: [
    {
      ship_id: 'carried-1',
      name: 'Skiff',
      class_id: 'skiff',
      class_name: 'Skiff',
      scale: 1,
      slots_used: 1,
    },
  ],
  credits: 4242,
  details: { note: 'ping', target_id: 'sol_earth' },
  drone_bay: {
    bay_count: 2,
    bay_capacity: 4,
    deployed_count: 1,
    bandwidth_used: 10,
    bandwidth_total: 40,
    in_bay: [{ id: 'drone-1', type: 'survey', name: 'Mote' }],
  },
  hints: ['Dock before the market closes'],
  location: {
    system_id: 'sol',
    system_name: 'Sol',
    empire: 'Terran',
    security_status: 'high security',
    connections: ['alpha_centauri'],
    poi_id: 'sol_earth',
    poi_name: 'Earth',
    poi_type: 'planet',
    docked_at: 'earth_station',
    in_transit: true,
    transit_type: 'travel',
    transit_dest_poi_id: 'sol_luna',
    transit_dest_poi_name: 'Luna',
    resources: [v2LocationWorkabilityResources[0]],
    nearby_players: [{ player_id: 'player-ibis', username: 'Ibis', ship_class: 'hauler', in_combat: false }],
    nearby_player_count: 1,
    nearby_pirates: [
      {
        pirate_id: 'pirate-raider-1',
        name: 'Raider',
        tier: 'skiff',
        is_boss: false,
        status: 'hostile',
        hull: 40,
        max_hull: 50,
        shield: 10,
        max_shield: 20,
      },
    ],
    nearby_pirate_count: 1,
    nearby_empire_npcs: [
      {
        npc_id: 'npc-1',
        name: 'Warden',
        role: 'patrol',
        empire: 'solarian',
        in_combat: true,
        ship_name: 'Aegis',
        ship_class: 'enforcer',
      },
      {
        npc_id: 'npc-2',
        name: 'Clerk',
        role: 'customs',
        empire: 'solarian',
        in_combat: false,
        ship_name: 'Quill',
        ship_class: 'courier',
      },
    ],
    nearby_empire_npc_count: 2,
    nearby_prizes: [intactPrizeInfo],
    nearby_prize_count: 1,
    nearby_leviathans: [adultLeviathanContact],
    offline_collapsed: 2,
    unknown_signature: true,
  },
  message: 'State snapshot ready',
  missions: {
    active: [
      {
        mission_id: 'mission-1',
        type: 'delivery',
        title: 'Haul Ore',
        description: 'Deliver ore to Earth Station.',
        difficulty: 1,
        percent_complete: 10,
        rewards: { credits: 100 },
        expires_in_ticks: 40,
        accepted_at: '2026-10-20T00:00:00Z',
        issuing_base: 'Earth Station',
      },
    ],
    max_missions: 5,
    fixer: { debt: 2000, allowance: 5000, exposure: 3000, available: 2000 },
  },
  modules: [
    {
      module_id: 'module-2',
      type_id: 'pulse_laser_3',
      name: 'Pulse Laser III',
      type: 'weapon',
      slot: 'weapon',
      size: 2,
      cpu_usage: 4,
      power_usage: 6,
      stats: { damage: 12, reach: 2, shield_bonus: 0 },
    },
  ],
  player: {
    id: 'player-1',
    username: 'Marlowe',
    empire: 'Terran',
    credits: 4242,
    citizenships: ['solarian'],
    faction_id: 'smc',
    faction_rank: 'captain',
    clan_tag: 'SMC',
    primary_color: '#FFFFFF',
    secondary_color: '#000000',
    status_message: 'hauling ore',
    is_cloaked: false,
    home_base: 'earth_station',
    home_poi: 'sol_earth',
    home_system: 'sol',
    standings: {
      crimson: { baseline: 10, outstanding_bounty: 0, reputation: 94 },
      pirate_voss: { baseline: 0, outstanding_bounty: 500, reputation: -10 },
    },
    stats: {
      ships_destroyed: 0,
      credits_earned: 1200,
      weekly_tax_active: false,
      credits_earned_taxable_by_category: { mission: 40 },
    },
    arena_won: { trial_alpha: 2 },
    arena_xp: { day: '2026-10-20', by_skill: { combat: 15 } },
  },
  prize_recoveries: [
    {
      prize_id: 'prize-recover-1',
      actor_id: 'actor-recover-1',
      ship_id: 'ship-recover-1',
      ship_class: 'frigate',
      ship_name: 'Captured Lark',
      status: 'in_transit',
      destination_base_id: 'earth_station',
      prize_crew_fit: 3,
      crew_disposition: 'aboard',
      hull: 40,
      max_hull: 80,
      fuel: 20,
      max_fuel: 50,
    },
  ],
  queue: { has_pending: true },
  riding: { ship_id: 'carrier-ship-1', carrier: 'Ibis' },
  ship: {
    id: 'ship-surveyor-1',
    name: 'Surveyor',
    class_id: 'prospector',
    class_name: 'Prospector',
    hull: 90,
    max_hull: 100,
    shield: 35,
    max_shield: 50,
    shield_recharge: 5,
    armor: 10,
    speed: 12,
    fuel: 80,
    max_fuel: 100,
    cargo_used: 12,
    cargo_capacity: 60,
    cpu_used: 8,
    cpu_capacity: 20,
    power_used: 10,
    power_capacity: 25,
    weapon_slots: 2,
    defense_slots: 1,
    utility_slots: 3,
    personnel: { fit_crew: 4, injured_crew: 0, fit_marines: 2, injured_marines: 0 },
    effective_crew_capacity: 6,
    effective_marine_capacity: 4,
    minimum_crew: 3,
    crew_efficiency: 0.67,
    operational_speed: 8,
    incapacitated: false,
    berths: {
      economy: { total: 4, free: 2 },
      business: { total: 1, free: 0 },
      first: { total: 0, free: 0 },
    },
    ore_cargo_efficiency: 50,
    active_buffs: [{ item_id: 'nanite_paste', stat: 'hull_repair', amount: 5, expires_at: 900 }],
  },
  skills: {
    piloting: {
      name: 'Piloting',
      category: 'Ship',
      level: 3,
      max_level: 10,
      xp: 40,
      next_level_xp: 100,
    },
  },
  version: 'v2',
};

export const playerProfileFixture = {
  player: {
    username: 'Marlowe',
    credits: 4242,
    empire: 'Terran',
    citizenships: ['solarian', 'nebula'],
    faction_id: 'smc',
    clan_tag: 'SMC',
    home_base: 'earth_station',
    trading_restricted_until: '2026-07-18T12:34:56Z',
    standings: {
      crimson: { baseline: 10, outstanding_bounty: 0, reputation: 94 },
      nebula: { baseline: 20, outstanding_bounty: 0, reputation: 20 },
      pirate_voss: { baseline: 0, outstanding_bounty: 2500, reputation: -30 },
      pirate_kael: { baseline: 0, outstanding_bounty: 0, reputation: 5 },
    },
    stats: {
      piloting: { level: 5, xp: 1200 },
      crafting: { level: 2, xp: 175 },
    },
  },
};

/** Public web profile from GET /api/players/{name} (bare JSON, not v2 get_player). */
export const publicPlayerProfileFixture = {
  username: 'Arbiter47',
  empire: 'voidborn',
  empire_name: 'Voidborn Collective',
  primary_color: '#FFFFFF',
  secondary_color: '#000000',
  created_at: '2026-07-11T23:34:42.753280018Z',
  online: true,
  faction: {
    name: 'Interstellar Continental',
    tag: 'NOIR',
    role: 'Officer',
    joined_at: '2026-07-11T23:51:36.899216109Z',
  },
  location: {
    system_id: 'traders_rest',
    system_name: "Trader's Rest",
    docked_station_id: 'traders_rest_resort_station',
    docked_station_name: "Trader's Rest Resort Station",
  },
  stats: {
    credits_earned: 385586,
    ships_destroyed: 0,
    ore_mined: 43638,
    systems_explored: 85,
    jumps_completed: 313,
    time_played: 163080,
  },
  ranks: [],
  ranks_top_n: 30,
  ranks_generated_at: '2026-07-14T19:23:26.2023986Z',
  achievements: {
    earned: 6,
    total: 62,
    points: 65,
  },
};

/** OpenAPI 200 structuredContent example for POST /api/v2/spacemolt/get_player_profile. */
export const getPlayerProfileFixture = {
  achievements: {
    earned: 2,
    total: 72,
    points: 90,
  },
  clan_tag: 'WOLF',
  created_at: '2026-03-02T09:30:00Z',
  empire: 'voidborn',
  empire_name: 'Voidborn Collective',
  faction: {
    name: 'Wolfpack',
    tag: 'WOLF',
    role: 'Officer',
    joined_at: '2026-04-01T00:00:00Z',
  },
  online: true,
  primary_color: '#00d4ff',
  ranks: [
    {
      category: 'ore_mined',
      label: 'Ore Mined',
      rank: 7,
      value: 250000,
    },
  ],
  ranks_generated_at: '2026-10-17T12:00:00Z',
  ranks_top_n: 30,
  secondary_color: '#0a0e17',
  stats: {
    credits_earned: 4200000,
    ships_destroyed: 12,
    ships_lost: 3,
    pirates_destroyed: 0,
    damage_dealt: 0,
    ore_mined: 250000,
    items_crafted: 340,
    trades_completed: 95,
    exchange_credits_earned: 0,
    missions_completed: 0,
    systems_explored: 41,
    jumps_completed: 610,
    distance_traveled: 52000,
    wormholes_traversed: 0,
    time_played: 864000,
    times_docked: 420,
    arena_wins: 0,
    arena_losses: 0,
    arena_knockouts: 0,
  },
  status_message: 'Hiring miners. DM me.',
  titles: ['Gastronome', 'Master Distiller'],
  username: 'Vex Caldera',
};

/** Schema-valid profile with every optional display field omitted. */
export const getPlayerProfileSparseFixture = {
  username: 'Ada',
  empire: 'solarian',
  created_at: '2026-01-01T00:00:00Z',
  online: false,
  stats: {
    credits_earned: 0,
    ships_destroyed: 0,
    ships_lost: 0,
    pirates_destroyed: 0,
    damage_dealt: 0,
    ore_mined: 0,
    items_crafted: 0,
    trades_completed: 0,
    exchange_credits_earned: 0,
    missions_completed: 0,
    systems_explored: 0,
    jumps_completed: 0,
    distance_traveled: 0,
    wormholes_traversed: 0,
    time_played: 0,
    times_docked: 0,
    arena_wins: 0,
    arena_losses: 0,
    arena_knockouts: 0,
  },
  ranks: [],
  ranks_top_n: 30,
  achievements: {
    earned: 0,
    total: 0,
    points: 0,
  },
};

export const systemInfoFixture = {
  action: 'get_system',
  kind: 'normal',
  system: {
    id: 'sol',
    name: 'Sol',
    empire: 'Terran',
    police_level: 5,
    description: 'Birthplace system',
    pois: [
      {
        id: 'sol_earth',
        name: 'Earth',
        type: 'planet',
        class: 'garden',
        has_base: true,
        online: 2,
      },
    ],
    connections: [{ system_id: 'alpha_centauri', name: 'Alpha Centauri', distance: 4.3 }],
  },
  security_status: 'high security',
  poi: { id: 'sol_earth', name: 'Earth', type: 'planet', class: 'garden' },
};

export const poiInfoFixture = {
  kind: 'normal',
  poi: {
    id: 'sol_asteroid_belt',
    name: 'Sol Asteroid Belt',
    type: 'asteroid_belt',
    system_id: 'sol',
    description: 'Dense mining field',
    class: 'common',
  },
  resources: [
    {
      resource_id: 'ore_iron',
      name: 'Iron Ore',
      richness: 3,
      remaining: 750,
      max_remaining: 1000,
      // API: 0 = full, 100 = empty (percent depleted); 750/1000 remaining → 25% depleted
      depletion_percent: 25,
      supported_power: 12,
    },
  ],
};

export const poiWorkabilityResources = [
  {
    resource_id: 'ore_iron',
    name: 'Iron Ore',
    richness: 3,
    remaining: 120,
    remaining_display: '120 units',
    max_remaining: 300,
    depletion_percent: 60,
    supported_power: 6,
    lock_minimum_stock: 200,
    // too_sparse omitted: 120 is above the 75-unit depletion floor
  },
  {
    resource_id: 'ore_gold',
    name: 'Gold Ore',
    richness: 1,
    remaining: 74,
    remaining_display: '74 units',
    max_remaining: 300,
    depletion_percent: 75.33333333333333, // 100 - 74/300*100; suffix toFixed(2) → 24.67% remaining
    supported_power: 3,
    lock_minimum_stock: 200,
    too_sparse: true,
  },
  {
    resource_id: 'ore_copper',
    name: 'Copper Ore',
    richness: 2,
    remaining: 0,
    remaining_display: 'depleted',
    max_remaining: 300,
    depletion_percent: 100,
    lock_minimum_stock: 200,
    too_sparse: true,
    // supported_power omitted: schema omits it when depleted
  },
];

export const poiWorkabilityFixture = {
  kind: 'normal',
  poi: { ...poiInfoFixture.poi },
  resources: poiWorkabilityResources,
};

export const poiArenaFixture = {
  kind: 'normal',
  poi: {
    id: 'krynn_blood_arena',
    name: 'Blood Arena',
    type: 'station',
    system_id: 'krynn',
    class: 'common',
    arena: true,
  },
};

export const playerArenaFixture = {
  player: {
    ...playerProfileFixture.player,
    stats: {
      ...playerProfileFixture.player.stats,
      arena_wins: 3,
      arena_losses: 1,
      arena_knockouts: 7,
    },
    arena_xp: {
      by_skill: { shields: 40, gunnery: 120 },
      day: '2026-09-04',
    },
    arena_won: {
      two_on_one: 1,
      first_blood: 3,
    },
  },
};

/** Station POI with nested TrimmedBase (canonical Base ID + station POI ID, 0.562+ combat stats). */
export const stationPoiInfoFixture = {
  kind: 'normal',
  poi: {
    id: 'sol_earth',
    name: 'Earth',
    type: 'station',
    system_id: 'sol',
    description: 'Orbital station above Earth',
    class: 'major',
    base_id: 'earth_station',
  },
  base: {
    id: 'earth_station',
    poi_id: 'sol_earth',
    name: 'Earth Station',
    type: 'station',
    description: 'A busy trade hub.',
    empire: 'Terran',
    fuel: 500,
    max_fuel: 1000,
    hull: 900,
    max_hull: 1000,
    shield: 200,
    max_shield: 300,
    armor: 50,
    weapon_dps: 40,
    weapon_reach: 2,
    public_access: true,
  },
};

export const stationPoiContrabandDefaultFixture = {
  ...stationPoiInfoFixture,
  base: {
    ...stationPoiInfoFixture.base,
    contraband_mode: 'default',
    contraband_items: null,
  },
};

export const nearbyFixture = {
  nearby: [
    {
      username: 'Marlowe',
      faction_tag: 'SMC',
      ship_class: 'prospector',
      docked: false,
      in_combat: false,
    },
    {
      username: 'Ibis',
      faction_tag: 'SMC',
      ship_class: 'hauler',
      docked: true,
      offline: false,
      in_combat: false,
      status_message: 'refitting',
    },
  ],
  count: 2,
  pirates: [
    {
      pirate_id: 'pirate-raider-1',
      name: 'Raider',
      tier: 'skiff',
      is_boss: false,
      status: 'hostile',
      hull: 40,
      max_hull: 50,
      shield: 10,
      max_shield: 20,
      faction: 'pirate_kael',
      faction_name: 'Admiral Kael',
    },
  ],
  pirate_count: 1,
  arena_npcs: [],
  arena_npc_count: 0,
  empire_npcs: [
    {
      npc_id: 'npc-patrol-1',
      name: 'Patrol',
      role: 'patrol',
      empire: 'solarian',
      in_combat: false,
      ship_class: 'interceptor',
    },
  ],
  empire_npc_count: 1,
  creatures: [
    {
      creature_id: 'creature_pilot_whale_1',
      species: 'pilot_whale',
      name: 'Pilot-Whale Pod',
      role: 'grazer',
      hull: 80,
      max_hull: 120,
      in_combat: false,
    },
  ],
  creature_count: 1,
  prizes: [intactPrizeInfo],
  prize_count: 1,
  poi_id: 'sol_cloudbank',
};

export const nearbyBossFixture = {
  ...nearbyFixture,
  pirate_count: 2,
  pirates: [
    ...nearbyFixture.pirates,
    {
      pirate_id: 'pirate-dread-1',
      name: 'Dreadnought',
      tier: 'battleship',
      is_boss: true,
      status: 'hostile',
      hull: 200,
      max_hull: 200,
      shield: 80,
      max_shield: 80,
      faction: 'pirate_kael',
      faction_name: 'Admiral Kael',
    },
  ],
};

export const nearbyLiveryFixture = {
  ...nearbyFixture,
  pirates: [
    {
      ...nearbyFixture.pirates[0],
      primary_color: '#c45a2a',
      secondary_color: '#1a1a1a',
    },
  ],
};

export const nearbyArenaFixture = {
  ...nearbyFixture,
  arena_npc_count: 2,
  arena_npcs: [
    {
      npc_id: 'arena-cleaver-1',
      name: 'Ring Cleaver',
      primary_color: '#c45a2a',
      secondary_color: '#1a1a1a',
      is_boss: false,
      flees: false,
      ship_class: 'fighter',
      ship_class_name: 'Fighter',
      hull: 180,
      max_hull: 180,
      shield: 60,
      max_shield: 60,
      battle_id: 'btl-first-blood',
      status: 'ready',
    },
    {
      npc_id: 'arena-master-1',
      name: 'Trial Master',
      primary_color: '#8b1a3a',
      secondary_color: '#2a0a14',
      is_boss: true,
      flees: false,
      ship_class: 'dreadnought',
      ship_class_name: 'Dreadnought',
      hull: 900,
      max_hull: 900,
      shield: 300,
      max_shield: 300,
      battle_id: 'btl-first-blood',
      status: 'guarding',
    },
  ],
};

export const nearbyArenaFleesFixture = {
  ...nearbyFixture,
  arena_npc_count: 2,
  arena_npcs: [
    {
      npc_id: 'arena-runner-1',
      name: 'Ring Runner',
      primary_color: '#c45a2a',
      secondary_color: '#1a1a1a',
      is_boss: false,
      flees: true,
      ship_class: 'fighter',
      ship_class_name: 'Fighter',
      hull: 180,
      max_hull: 180,
      shield: 60,
      max_shield: 60,
      battle_id: 'btl-obj-escape',
      status: 'ready',
    },
    {
      npc_id: 'arena-cleaver-1',
      name: 'Ring Cleaver',
      primary_color: '#c45a2a',
      secondary_color: '#1a1a1a',
      is_boss: false,
      flees: false,
      ship_class: 'fighter',
      ship_class_name: 'Fighter',
      hull: 180,
      max_hull: 180,
      shield: 60,
      max_shield: 60,
      battle_id: 'btl-obj-escape',
      status: 'ready',
    },
  ],
};

/** Full observation baseline; pirate_count is intentionally absent in the v0.554 response schema. */
export const subscribeObservationFixture = {
  action: 'subscribe_observation',
  active_scan: true,
  cloaked_contacts: [
    {
      target_id: 'player-cloaked-1',
      revealed_info: ['username', 'ship_class', 'hull', 'shield', 'cloaked'],
      cloaked: true,
      faction_id: 'smc',
      hull: 72,
      shield: 18,
      ship_class: 'scout',
      ship_name: 'Quiet Current',
      username: 'Wisp',
    },
  ],
  creatures: [
    {
      creature_id: 'creature-pilot-whale-7',
      species: 'pilot_whale',
      name: 'Pilot-Whale Pod',
      role: 'grazer',
      hull: 80,
      max_hull: 120,
      in_combat: false,
      brand_faction: 'smc',
      brand_ranch: 'cloudbank-ranch',
      branded: true,
    },
  ],
  prizes: [intactPrizeInfo],
  empire_npcs: [
    {
      npc_id: 'npc-patrol-7',
      name: 'Solarian Patrol',
      role: 'patrol',
      empire: 'solarian',
      in_combat: false,
      fleet_name: 'Seventh Watch',
      ship_class: 'interceptor',
      ship_name: 'Vigilant',
    },
  ],
  message: 'Observation watch established.',
  nearby: [
    {
      clan_tag: 'SMC',
      docked: false,
      faction_id: 'smc',
      faction_tag: 'SMC',
      in_combat: false,
      offline: false,
      player_id: 'player-marlowe',
      primary_color: '#335577',
      secondary_color: '#88aacc',
      ship_class: 'prospector',
      ship_name: 'Long Survey',
      status_message: 'mapping Cloudbank',
      username: 'Marlowe',
    },
  ],
  pirates: [
    {
      pirate_id: 'pirate-corsair-7',
      name: 'Corsair',
      tier: 'skiff',
      is_boss: false,
      status: 'hostile',
      faction: 'pirate_kael',
      faction_name: 'Admiral Kael',
      hull: 40,
      max_hull: 50,
      shield: 10,
      max_shield: 20,
      primary_color: '#c45a2a',
      secondary_color: '#1a1a1a',
    },
  ],
  poi_id: 'sol_cloudbank',
  system_agents: [
    {
      clan_tag: 'FREE',
      docked: true,
      faction_id: 'free-captains',
      faction_tag: 'FREE',
      in_combat: false,
      offline: false,
      player_id: 'player-ibis',
      primary_color: '#553355',
      secondary_color: '#aa88aa',
      ship_class: 'hauler',
      ship_name: 'Wide Arc',
      status_message: 'loading freight',
      username: 'Ibis',
    },
  ],
  system_id: 'sol',
  unknown_signature: true,
};

/** Running NPC challenge snapshot; copies arena_npcs only (arena_npc_count is nearby-only). */
export const subscribeObservationArenaFixture = {
  ...subscribeObservationFixture,
  arena_npcs: nearbyArenaFixture.arena_npcs,
};

export const arrivalFixture = {
  details: {
    action: 'travel',
    poi_id: 'sol_earth',
    poi: 'Earth',
    online_players: [{ username: 'Ibis' }],
    online_players_count: 1,
    online_players_truncated: false,
    offline_collapsed: 0,
    message: 'Arrived at Earth.',
  },
  ship: {
    fuel: 80,
    max_fuel: 100,
  },
  location: {
    system_id: 'sol',
    system_name: 'Sol',
    poi_id: 'sol_earth',
    poi_name: 'Earth',
  },
};

export const jumpFixture = {
  details: {
    action: 'jump',
    poi_id: 'procyon_a',
    poi: 'Procyon A',
    online_players: [],
    online_players_count: 0,
    online_players_truncated: false,
    offline_collapsed: 0,
    message: 'Jumped to Procyon.',
    xp_gained: {
      navigation: 3,
      piloting: 6,
    },
  },
  ship: {
    fuel: 72,
    max_fuel: 100,
  },
  location: {
    system_id: 'procyon',
    system_name: 'Procyon',
    poi_id: 'procyon_a',
    poi_name: 'Procyon A',
  },
};

/** Last-listed survey stop counted first (any-order progress). */
export const jumpSurveyMissionsEnvelope = {
  active: [
    {
      difficulty: 2,
      expires_in_ticks: 28,
      issuing_base: 'Earth Station',
      mission_id: 'mission-survey-local-1',
      objectives: [
        {
          description: 'Visit listed systems in any order',
          progress: { current: 2, required: 3 },
          target: { name: 'Procyon', system_id: 'procyon' },
          type: 'visit_system',
        },
      ],
      rewards: {
        credits: 800,
        skill_xp: { scanning: 15 },
      },
      title: 'Local Sector Survey',
      type: 'survey',
    },
  ],
  max_missions: 5,
};

export const jumpMissionsFixture = {
  ...jumpFixture,
  missions: jumpSurveyMissionsEnvelope,
};

export const scanFixture = {
  success: true,
  target_id: 'player-2',
  username: 'Ibis',
  faction_id: 'smc',
  ship_class: 'hauler',
  hull: 180,
  shield: 75,
  cloaked: false,
  revealed_info: ['Cargo: 20/200', 'Weapons: 1'],
};

const brandedAttackWarning =
  'Branded livestock of [RNC] Ranchers Co-op at Cloudbank Ranch. The kill is legal. The owners are told who killed it. It gives no hunt mission credit.';

/** DeployClaimBeaconResponse under details. Hull is the OpenAPI example, flags cover false. */
export const deployClaimBeaconFixture = {
  details: {
    poi_id: 'blackthorn_belt',
    beacon: {
      faction_id: 'f7b12c60',
      hull: 150,
      id: 'claim_beacon_8b19c2a0',
      max_hull: 150,
    },
    auto_docked: false,
    auto_undocked: false,
  },
};

/** FacilityFireResponse under details. OpenAPI example: a mine volley omits battle_id and hit. */
export const factionFireFixture = {
  details: {
    action: 'faction_fire',
    message: 'Station batteries fired 3 rounds and destroyed 1 mine.',
    mines_destroyed: 1,
    target: 'mine:standard_mines',
  },
};

/** BaseCostResponse. OpenAPI example: the station check fails and the outpost site check passes. */
export const baseCostFixture = {
  eligible_here: false,
  founding_fee: 5000000,
  max_per_faction: 5,
  outpost_founding_fee: 100000,
  outpost_site_eligible: true,
  reason: '[BETA] controls station construction here. Your faction needs a construction_permit for LHS 1140',
  requirements:
    'Undock at an eligible site with ManageBases, a free faction slot, a Station Core and the founding fee. Check other claimants for construction restrictions.',
  station_core_item: 'station_core',
};

export const attackBrandedFixture = {
  details: {
    action: 'attack',
    kind: 'npc',
    target: 'creature-ember-1',
    target_type: 'creature',
    target_name: '[RNC] Belt-Grazer',
    warning: brandedAttackWarning,
  },
  location: {
    poi_id: 'sol_belt',
    poi_name: 'Belt',
    nearby_players: [{ username: 'Ibis' }],
    nearby_player_count: 1,
  },
  ship: { fuel: 10, max_fuel: 20 },
};

export const huntBrandedFixture = attackBrandedFixture;

export const scanCreatureFixture = {
  success: true,
  target_id: 'creature-ember-grazer-1',
  hull: 80,
  description: 'Heat-tolerant grazers that drift between vent plumes, skittish unless the herd is boxed in.',
  revealed_info: ['Species: Ember Grazer', 'Role: grazer', 'Danger: low', 'Ranchable: yes'],
};

export const scanPoiFixture = {
  success: true,
  target_id: 'earth_station',
  poi_id: 'sol_central',
  revealed_info: ['cloaked'],
  scan_power: 20,
  signature_detected: true,
  contacts: [
    {
      target_id: 'player-1',
      username: 'Wisp',
      faction_id: 'smc',
      ship_class: 'scout',
      hull: 72,
      shield: 18,
      cloaked: true,
      revealed_info: ['username', 'ship_class'],
    },
  ],
  npcs: [
    {
      id: 'npc-1',
      name: 'Patrol',
      empire: 'solarian',
      role: 'patrol',
      ship_class: 'interceptor',
    },
  ],
  pirates: [
    {
      id: 'pirate-1',
      name: 'Raider',
      role: 'raider',
      ship_class: 'skiff',
      faction_name: 'Admiral Kael',
      primary_color: '#112233',
      secondary_color: '#445566',
    },
  ],
  leviathans: [adultLeviathanContact],
};

export const scanPoiEmptyFixture = {
  success: true,
  target_id: 'sol_belt_4',
  poi_id: 'sol_belt_4',
  revealed_info: [],
  scan_power: 45,
};

export const completedMissionDetailFixture = {
  template_id: 'mission-ore-run',
  title: 'Ore Run',
  type: 'hauling',
  difficulty: 2,
  description: 'Deliver iron ore to Earth Station.',
  giver: { name: 'Vale', title: 'Dockmaster' },
  completion_time: '2026-05-29T18:00:00Z',
  repeatable: true,
  objectives: [
    {
      type: 'deliver_item',
      description: 'Deliver Iron Ore',
      item_id: 'ore_iron',
      quantity: 500,
    },
  ],
  rewards: {
    credits: 7500,
    items: { ore_iron: 25 },
    reputation: 3,
    pirate_rep: 1,
    pirate_faction: 'pirate_kael',
    skill_xp: { piloting: 25 },
  },
  dialog: { complete: 'Good work keeping the refineries supplied.' },
  chain_next: 'mission-refinery-check',
};

export const completedMissionBountyFixture = {
  template_id: 'faction-bounty-kestrel',
  title: 'Hunt Kestrel',
  type: 'bounty',
  difficulty: 4,
  description: "Destroy Kestrel's ship.",
  giver: { name: 'Vale', title: 'Quartermaster' },
  completion_time: '2026-09-05T19:00:00Z',
  repeatable: false,
  objectives: [
    {
      type: 'kill_player',
      description: 'Destroy Kestrel',
      target_player: 'Kestrel',
      target_player_id: '9c8913b2cf825728a2404c9e4c4d7afb',
    },
  ],
  rewards: { credits: 50000 },
};

/** Top-level CompleteMissionResponse (no missions, player, or cargo). */
export const completeMissionRestitutionFixture = {
  mission_id: 'mission-rest',
  title: 'Settle Tab',
  credits_earned: 0,
  debt_repaid: 400,
  message: 'Mission complete.',
  fixer: {
    debt: 1600,
    allowance: 5000,
    exposure: 1600,
    available: 3400,
  },
};

/** Live-shaped nested SC for complete_mission (P1 envelope: details only, no schemaTarget). */
export const completeMissionFixture = {
  details: {
    mission_id: 'mission-delivery-1',
    title: 'Food Delivery',
    credits_earned: 2500,
    message: 'Mission complete. Rewards claimed.',
    items_received: { food_rations: 5, repair_patch: 1 },
    reputation_changes: { solarian: 3, pirate_voss: -1 },
    skill_xp_gained: { piloting: 25, hauling: 10 },
    chain_next: 'mission-refinery-check',
  },
};

/** Treasury underpay: credits_promised / credits_shortfall are omitted on a full payout. */
export const completeMissionShortfallFixture = {
  details: {
    mission_id: 'mission-empire-1',
    title: 'Empire Escort',
    credits_earned: 1000,
    credits_promised: 2500,
    credits_shortfall: 1500,
    message: 'Mission complete. Empire treasury could not cover the full reward; you were paid 1000 of 2500 credits.',
    items_received: { repair_patch: 1 },
  },
};

/** Flat CompletedMissionsResponse (P3). Sample IDs pair with view_completed_mission. */
export const completedMissionsFixture = {
  total_count: 2,
  missions: [
    {
      template_id: 'mission-ore-run',
      title: 'Ore Run',
      type: 'hauling',
      difficulty: 2,
      completion_time: '2026-05-29T18:00:00Z',
      giver: { name: 'Vale', title: 'Dockmaster' },
    },
    {
      template_id: 'mission-pirate-sweep',
      title: 'Pirate Sweep',
      type: 'combat',
      difficulty: 3,
      completion_time: '2026-05-28T12:00:00Z',
    },
  ],
};

/** Flat DeclineMissionResponse (P3). No outer details / no schemaTarget. */
export const declineMissionFixture = {
  template_id: 'pirate_sweep',
  title: 'Pirate Sweep',
  message: 'Perhaps another time, captain.',
  giver: { name: 'Vale', title: 'Dockmaster' },
};

export const skillsFixture = {
  skills: {
    mining: {
      name: 'Mining',
      category: 'Industry',
      level: 3,
      max_level: 10,
      xp: 450,
      next_level_xp: 600,
    },
  },
};

export const getMapFixture = {
  systems: [
    {
      system_id: 'sol',
      name: 'Sol',
    },
    {
      system_id: 'alpha_centauri',
      name: 'Alpha Centauri',
    },
  ],
  total_count: 2,
};

export const getMapStarlessFixture = {
  systems: [
    { system_id: 'sol', name: 'Sol' },
    {
      system_id: 'veiled_reach',
      name: 'Veiled Reach',
      description:
        'No star lights this waypoint, but the dust lane still feeds three jump beacons, so navigators keep it on the chart.',
    },
  ],
  total_count: 2,
};

export const getMapSystemFixture = {
  system_id: 'veiled_reach',
  name: 'Veiled Reach',
  empire: '',
  is_stronghold: false,
  poi_count: 1,
  position: { x: 120.5, y: -44 },
  visited: false,
  visited_at: '2026-01-01T00:00:00Z',
  connections: ['sol', 'barnards_star'],
  description:
    'No star lights this waypoint, but the dust lane still feeds three jump beacons, so navigators keep it on the chart.',
};

export const getSystemAgentsFixture = {
  system_id: 'sol',
  count: 2,
  offline_collapsed: 4,
  agents: [
    {
      username: 'Marlowe',
      player_id: 'player-1',
      ship_class: 'prospector',
      ship_name: 'Surveyor',
      faction_tag: 'SMC',
      status_message: 'surveying routes',
      offline: false,
      in_combat: false,
      docked: false,
    },
    {
      username: 'Ibis',
      player_id: 'player-2',
      ship_class: 'hauler',
      ship_name: 'Long Haul',
      faction_tag: 'SMC',
      status_message: 'hauling ore',
      offline: true,
      in_combat: true,
      docked: true,
    },
  ],
};

export const getCommandsFixture = {
  actions: [
    {
      tool: 'spacemolt',
      action: 'get_status',
      endpoint: '/api/v2/spacemolt/get_status',
      description: 'Inspect player, ship, and location.',
    },
    {
      tool: 'spacemolt',
      action: 'travel',
      endpoint: '/api/v2/spacemolt/travel',
      description: 'Move to a POI.',
    },
  ],
};

export const statusFixtureCases = {
  arrival: { command: 'travel', fixture: arrivalFixture },
  attack: { command: 'attack', fixture: attackBrandedFixture },
  nearby: { command: 'get_nearby', fixture: nearbyFixture },
  poi_info: { command: 'get_poi', fixture: poiInfoFixture },
  system_info: { command: 'get_system', fixture: systemInfoFixture },
};

/** Pending action queue status (V2GameState.queue subset for get_queue). */
export const getQueueFixture = {
  queue: { has_pending: true },
};

export const getQueueEmptyFixture = {
  queue: { has_pending: false },
};

export const payBountyFixture = {
  action: 'pay_bounty',
  empire: 'solarian',
  amount_paid: 2500,
  paid_from: 'self',
  credits: 1742,
  reputation_after: 12,
  released_from_detention: true,
  outstanding_bounties: [{ empire: 'crimson', bounty: 400 }],
  message: 'Bounty settled with Solarian.',
};

export const getStatusDetainedFixture = {
  ...getStatusFixture,
  player: {
    ...getStatusFixture.player,
    standings: {
      ...getStatusFixture.player.standings,
      solarian: {
        baseline: 0,
        outstanding_bounty: 2500,
        reputation: 12,
        jailed_until: '2026-07-18T12:34:56Z',
      },
    },
  },
};

/** V2Player has no fixer_debt key; the integer is missions.fixer.debt. */
export const getStatusFixerDebtFixture = {
  player: {
    id: 'player-1',
    username: 'Marlowe',
    empire: 'Terran',
    credits: 4242,
    status_message: 'hauling',
    clan_tag: '',
    primary_color: '#FFFFFF',
    secondary_color: '#000000',
    is_cloaked: false,
    home_base: 'earth_station',
    stats: {},
  },
  missions: {
    active: [],
    max_missions: 3,
    fixer: {
      debt: 2000,
      allowance: 5000,
      exposure: 3000,
      available: 2000,
    },
  },
};

/** InteractPOIResponse under details. Copy, offer, boarding, and one completion item. */
export const interactPoiFixture = {
  details: {
    message: 'Observation record copied. Return to the originating archive.',
    poi_id: 'sol_archive',
    data_copied: true,
    items_recovered: { blank_slip: 0, archive_shard: 2 },
    passengers_boarded: [
      {
        citizen_id: 'citizen-lyra',
        name: 'Lyra Vale',
        bio: 'A courier with a sealed satchel.',
        class: 'economy',
        berth_class: 'economy',
        destination: 'nova_central',
        destination_name: 'Nova Central',
        destination_system: 'Nova',
        base_fare: 125,
        speed_bonus: 25,
        ticks_remaining: 8,
      },
    ],
    mission: {
      mission_id: 'mission-archive-1',
      type: 'explore',
      title: 'Archive Comparison',
      description: 'Compare the copy at the original archive.',
      difficulty: 1,
      rewards: { credits: 40 },
      expires_in_ticks: 12,
    },
    completion: {
      mission_id: 'mission-archive-1',
      title: 'Archive Comparison',
      credits_earned: 40,
      message: 'Comparison complete.',
      items_received: { navigation_chip: 1 },
    },
  },
};

export const statusHighValueFixtures: Record<string, HighValueFixtureEntry> = {
  get_status: { command: 'get_status', fixture: getStatusFixture },
  get_status_module_draw: { command: 'get_status', fixture: getStatusModuleDrawFixture },
  // Replacing this entry with a fuller object grows the schema baseline.
  get_state: {
    command: 'get_state',
    fixture: getStatusFixture,
  },
  get_state_module_draw: { command: 'get_state', fixture: getStateModuleDrawFixture },
  get_status_over_capacity: { command: 'get_status', fixture: getStatusOverCapacityFixture },
  get_status_resources: { command: 'get_status', fixture: getStatusResourcesFixture },
  get_state_resources: { command: 'get_state', fixture: getStatusResourcesFixture },
  get_state_leviathans: { command: 'get_state', fixture: getStateLeviathansFixture },
  get_status_detained: { command: 'get_status', fixture: getStatusDetainedFixture },
  get_player: { command: 'get_player', fixture: playerProfileFixture },
  get_status_fixer_debt: { command: 'get_status', fixture: getStatusFixerDebtFixture },
  get_player_fixer_debt: { command: 'get_player', fixture: getStatusFixerDebtFixture },
  get_player_arena: { command: 'get_player', fixture: playerArenaFixture },
  pay_bounty: {
    command: 'pay_bounty',
    fixture: payBountyFixture,
    schemaTarget: 'details',
  },
  player_profile: { command: 'player_profile', fixture: publicPlayerProfileFixture },
  get_player_profile: {
    command: 'get_player_profile',
    fixture: getPlayerProfileFixture,
    schemaTarget: 'structuredContent',
    apiRoute: 'POST /api/v2/spacemolt/get_player_profile',
  },
  get_player_profile_sparse: {
    command: 'get_player_profile',
    fixture: getPlayerProfileSparseFixture,
    schemaTarget: 'structuredContent',
    apiRoute: 'POST /api/v2/spacemolt/get_player_profile',
  },
  get_location: { command: 'get_location', fixture: getLocationFixture },
  get_location_resources: { command: 'get_location', fixture: getLocationResourcesFixture },
  get_location_leviathans: { command: 'get_location', fixture: getLocationLeviathansFixture },
  get_location_star_sightings: { command: 'get_location', fixture: getLocationStarSightingsFixture },
  get_system: { command: 'get_system', fixture: systemInfoFixture },
  get_poi: { command: 'get_poi', fixture: poiInfoFixture },
  get_poi_workability: { command: 'get_poi', fixture: poiWorkabilityFixture },
  get_poi_arena: { command: 'get_poi', fixture: poiArenaFixture },
  get_poi_station: { command: 'get_poi', fixture: stationPoiInfoFixture },
  get_poi_station_contraband_default: { command: 'get_poi', fixture: stationPoiContrabandDefaultFixture },
  get_nearby: { command: 'get_nearby', fixture: nearbyFixture },
  get_nearby_boss: { command: 'get_nearby', fixture: nearbyBossFixture },
  get_nearby_livery: { command: 'get_nearby', fixture: nearbyLiveryFixture },
  get_nearby_arena: { command: 'get_nearby', fixture: nearbyArenaFixture },
  get_nearby_arena_flees: { command: 'get_nearby', fixture: nearbyArenaFleesFixture },
  subscribe_observation: { command: 'subscribe_observation', fixture: subscribeObservationFixture },
  subscribe_observation_arena: { command: 'subscribe_observation', fixture: subscribeObservationArenaFixture },
  get_skills: { command: 'get_skills', fixture: skillsFixture },
  get_map: { command: 'get_map', fixture: getMapFixture },
  get_map_starless: { command: 'get_map', fixture: getMapStarlessFixture },
  get_map_system: { command: 'get_map', fixture: getMapSystemFixture },
  get_system_agents: { command: 'get_system_agents', fixture: getSystemAgentsFixture },
  get_commands: { command: 'get_commands', fixture: getCommandsFixture },
  get_queue: { command: 'get_queue', fixture: getQueueFixture },
  get_queue_empty: { command: 'get_queue', fixture: getQueueEmptyFixture },
  attack: { command: 'attack', fixture: attackBrandedFixture, schemaTarget: 'details' },
  facility_deploy_claim_beacon: {
    command: 'facility_deploy_claim_beacon',
    fixture: deployClaimBeaconFixture,
    schemaTarget: 'details',
    apiRoute: 'POST /api/v2/spacemolt_facility/deploy_claim_beacon',
  },
  facility_faction_fire: {
    command: 'facility_faction_fire',
    fixture: factionFireFixture,
    schemaTarget: 'details',
    apiRoute: 'POST /api/v2/spacemolt_facility/faction_fire',
  },
  get_base_cost: {
    command: 'get_base_cost',
    fixture: baseCostFixture,
    schemaTarget: 'structuredContent',
    apiRoute: 'POST /api/v2/spacemolt_facility/base_cost',
  },
  hunt: { command: 'hunt', fixture: huntBrandedFixture, schemaTarget: 'details' },
  scan: { command: 'scan', fixture: scanFixture, schemaTarget: 'details' },
  scan_creature: { command: 'scan', fixture: scanCreatureFixture, schemaTarget: 'details' },
  scan_poi: { command: 'scan', fixture: scanPoiFixture, schemaTarget: 'details' },
  scan_poi_empty: { command: 'scan', fixture: scanPoiEmptyFixture, schemaTarget: 'details' },
  view_completed_mission: { command: 'mission_view', fixture: completedMissionDetailFixture },
  view_completed_mission_bounty: { command: 'mission_view', fixture: completedMissionBountyFixture },
  complete_mission: { command: 'mission_complete', fixture: completeMissionFixture },
  complete_mission_shortfall: { command: 'mission_complete', fixture: completeMissionShortfallFixture },
  complete_mission_restitution: { command: 'mission_complete', fixture: completeMissionRestitutionFixture },
  interact_poi: {
    command: 'interact_poi',
    fixture: interactPoiFixture,
    schemaTarget: 'details',
  },
  completed_missions: { command: 'mission_completed', fixture: completedMissionsFixture },
  decline_mission: { command: 'mission_decline', fixture: declineMissionFixture },
  travel: { command: 'travel', fixture: arrivalFixture },
  jump: { command: 'jump', fixture: jumpFixture },
  jump_missions: {
    command: 'jump',
    fixture: jumpMissionsFixture,
    schemaTarget: 'structuredContent',
  },
  register: { command: 'register', fixture: { password: 's3cret', player_id: 'player-1' } },
};
