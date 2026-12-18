import type { HighValueFixtureEntry } from './formatter-fixtures.ts';

export const cargoFixture = {
  credits: 12345,
  cargo: [{ item_id: 'ore_iron', item_name: 'Iron Ore', quantity: 50 }],
  ship: {
    cargo_used: 50,
    cargo_capacity: 100,
  },
  bay_used: 1,
  bay_capacity: 2,
  carried_ships: [
    {
      ship_id: 'ship-carried-1',
      class_id: 'prospector',
      class_name: 'Prospector',
      name: 'Rock Skipper',
    },
  ],
};

export const cargoOverCapacityFixture = {
  ...cargoFixture,
  ship: {
    ...cargoFixture.ship,
    cargo_used: 120,
  },
};

export const emptyCargoFixture = {
  message: 'Cargo contents',
  credits: 12345,
  ship: {
    cargo_capacity: 385,
    cargo_used: 0,
  },
};

export const shipFixture = {
  message: 'Ship status',
  credits: 12345,
  modules: [
    {
      cpu_usage: 2,
      module_id: 'module-1',
      name: 'Cargo Expander III',
      power_usage: 2,
      size: 10,
      slot: 'utility',
      type: 'utility',
      type_id: 'cargo_expander_iii',
    },
    {
      cpu_usage: 3,
      module_id: 'module-2',
      name: 'Pulse Laser III',
      power_usage: 8,
      size: 10,
      slot: 'weapon',
      type: 'weapon',
      type_id: 'pulse_laser_iii',
    },
  ],
  ship: {
    armor: 18,
    berths: {
      economy: { total: 4, free: 3 },
      business: { total: 1, free: 1 },
      first: { total: 0, free: 0 },
    },
    cargo_capacity: 1250,
    cargo_used: 0,
    class_id: 'deep_survey',
    class_name: 'Deep Survey',
    cpu_capacity: 34,
    cpu_used: 16,
    custom_name: 'Asteroid Accessory',
    defense_slots: 1,
    fuel: 240,
    hull: 420,
    id: 'ship-1',
    max_fuel: 240,
    max_hull: 420,
    max_shield: 300,
    name: 'Deep Survey',
    power_capacity: 75,
    power_used: 23,
    shield: 300,
    shield_recharge: 4,
    utility_slots: 5,
    weapon_slots: 1,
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
};

export const shipIncapacitatedFixture = {
  ...shipFixture,
  ship: {
    ...shipFixture.ship,
    personnel: {
      fit_crew: 0,
      injured_crew: 2,
      fit_marines: 0,
      injured_marines: 1,
    },
    crew_efficiency: 0,
    operational_speed: 0,
    speed: 12,
    incapacitated: true,
    personnel_recovery_ticks_remaining: 5,
    personnel_recovery_tick: 12600,
  },
};

export const shipOverCapacityFixture = {
  ...shipFixture,
  ship: {
    ...shipFixture.ship,
    cpu_used: 40,
    power_used: 80,
    cargo_used: 1300,
  },
};

export const shipModuleDrawFixture = {
  ...shipFixture,
  ship: {
    ...shipFixture.ship,
    module_cpu: 18,
    module_power: 0,
  },
};

export const baseFixture = {
  base: {
    armor: 400,
    description: 'A busy trade station.',
    empire: 'solarian',
    facilities: ['fuel_grid', 'trade_nexus', 'fleet_yards'],
    fuel: 290750,
    hull: 8000,
    id: 'nova_terra_central',
    max_fuel: 0,
    max_hull: 10000,
    max_shield: 3000,
    name: 'Nova Terra Central',
    poi_id: 'nova_terra_central',
    public_access: true,
    shield: 2500,
    type: 'outpost',
    weapon_dps: 120,
    weapon_reach: 2,
    wrecked: false,
  },
  condition: {
    condition: 'critical',
    condition_text: 'Critical infrastructure failure.',
    satisfaction_pct: 16,
    satisfied_count: 2,
    total_service_infra: 12,
  },
  construction: {
    pending: [
      {
        definition_id: 'life_support_mk2',
        name: 'Life Support Mk II',
        category: 'infrastructure',
        status: 'gathering_materials',
        materials: [
          {
            item_id: 'circuit_board',
            name: 'Circuit Board',
            quantity_required: 40,
            quantity_in_storage: 12,
            quantity_missing: 28,
          },
        ],
      },
    ],
    under_construction: [
      {
        definition_id: 'battery_bank_mk1',
        name: 'Battery Bank Mk I',
        category: 'infrastructure',
        status: 'building',
        ticks_until_complete: 9,
      },
    ],
  },
  fuel_price: 6,
  power: {
    supply: 120,
    current_draw: 95,
    battery_stored: 420,
    battery_capacity: 600,
    efficiency: 0.85,
  },
  life_support: {
    supply: 40,
    demand: 35,
    plants: 2,
    maintenance_cycle_ticks: 100,
    maintenance: [
      { item_id: 'oxygen', name: 'Oxygen', quantity_per_cycle: 100 },
      { item_id: 'water_ice', name: 'Water Ice', quantity_per_cycle: 200 },
    ],
    starved: [{ item_id: 'oxygen', name: 'Oxygen', quantity_per_cycle: 100 }],
    remediation: 'Restock Oxygen to keep life support online.',
  },
  services: ['crafting', 'market', 'missions', 'refuel'],
};

export const baseContrabandCustomFixture = {
  ...baseFixture,
  base: {
    ...baseFixture.base,
    contraband_mode: 'custom',
    contraband_items: ['ore_copper', 'ore_iron'],
  },
};

export const sovereignMintBlockedInputs = {
  status: 'blocked_inputs',
  output_item_id: 'trade_authenticator',
  output_name: 'Trade Authenticator',
  shortages: [
    {
      buy_order_available: true,
      item_id: 'trade_crystal',
      name: 'Trade Crystal',
      quantity_in_storage: 2,
      quantity_missing: 8,
      quantity_required: 10,
    },
  ],
  remediation:
    'Sell listed inputs with buy_order_available=true to the station through its public market. Check current prices and order depth before acquiring supplies. The station must arrange procurement for inputs with buy_order_available=false.',
};

export const sovereignMintBlockedInternal = {
  status: 'blocked_internal',
  output_item_id: 'trade_authenticator',
  output_name: 'Trade Authenticator',
  internal_blockers: [
    {
      stage: 'sovereign_mint',
      item_id: 'trade_authenticator',
      name: 'Trade Authenticator',
      status: 'unavailable',
      facility_id: 'fac-mint-1',
      facility_name: 'Sovereign Mint',
      remediation: 'Restore the sovereign mint; Trade Authenticators cannot be produced until this stage is online.',
    },
  ],
};

export const baseSovereignMintInputsFixture = {
  ...baseFixture,
  sovereign_mint: sovereignMintBlockedInputs,
};

export const baseSovereignMintInternalFixture = {
  ...baseFixture,
  sovereign_mint: sovereignMintBlockedInternal,
};

export const sovereignMintPriceLimited = {
  status: 'price_limited',
  output_item_id: 'trade_authenticator',
  output_name: 'Trade Authenticator',
  shortages: [
    {
      buy_order_available: true,
      item_id: 'trade_crystal',
      name: 'Trade Crystal',
      quantity_in_storage: 2,
      quantity_missing: 8,
      quantity_required: 10,
    },
  ],
  price_limits: [
    {
      item_id: 'trade_crystal',
      lowest_sell_price: 550,
      name: 'Trade Crystal',
      station_buy_price: 372,
    },
  ],
  remediation:
    'Sell listed inputs with buy_order_available=true to the station through its public market. Available sell prices exceed the station buy price. Check current prices and order depth before acquiring supplies. The station must arrange procurement for inputs with buy_order_available=false.',
};

export const baseSovereignMintPriceLimitedFixture = {
  ...baseFixture,
  sovereign_mint: sovereignMintPriceLimited,
};

const baseRepairsNextBlocked = {
  instance_id: 'fac-ls-1',
  definition_id: 'life_support_mk1',
  name: 'Life Support Mk I',
  category: 'infrastructure',
  status: 'waiting',
  materials: [
    {
      item_id: 'circuit_board',
      name: 'Circuit Board',
      quantity_required: 40,
      quantity_in_storage: 12,
      quantity_missing: 28,
    },
    {
      item_id: 'steel_plate',
      name: 'Steel Plate',
      quantity_required: 10,
      quantity_in_storage: 5,
      quantity_missing: 5,
    },
  ],
};

export const baseRepairsFixture = {
  base: {
    armor: 400,
    description: 'A raided frontier cache.',
    empire: 'solarian',
    facilities: ['fuel_grid', 'life_support_mk1'],
    fuel: 800,
    hull: 4200,
    id: 'frontier_cache',
    max_fuel: 2400,
    max_hull: 10000,
    max_shield: 3000,
    name: 'Frontier Cache',
    poi_id: 'frontier_cache',
    public_access: true,
    shield: 0,
    type: 'outpost',
    weapon_dps: 40,
    weapon_reach: 1,
    wrecked: true,
  },
  condition: {
    condition: 'critical',
    condition_text: 'Critical infrastructure failure.',
    satisfaction_pct: 16,
    satisfied_count: 2,
    total_service_infra: 12,
  },
  services: ['market', 'storage'],
  repairs: {
    wrecked: true,
    // damaged_count is the automatic-repair set size (3 facilities), not the number of
    // status === 'damaged' rows. After this teaching case there is no damaged-status row:
    // 2 waiting + 1 repairing = 3. Do not "fix" damaged_count to 0.
    damaged_count: 3,
    repairing_count: 1,
    waiting_count: 2,
    supply_method: 'example',
    hull_current: 4200,
    hull_required: 10000,
    hull_missing: 5800,
    remediation: 'Sell Steel Plate into this station market to unblock the next repair.',
    next_blocked: baseRepairsNextBlocked,
    materials: [
      {
        item_id: 'circuit_board',
        name: 'Circuit Board',
        quantity_required: 40,
        quantity_in_storage: 12,
        quantity_missing: 28,
      },
      {
        item_id: 'steel_plate',
        name: 'Steel Plate',
        quantity_required: 20,
        quantity_in_storage: 5,
        quantity_missing: 15,
      },
    ],
    facilities: [
      baseRepairsNextBlocked,
      {
        instance_id: 'fac-fg-2',
        definition_id: 'fuel_grid',
        name: 'Fuel Grid',
        category: 'infrastructure',
        status: 'repairing',
        ticks_until_complete: 4,
      },
      {
        instance_id: 'fac-st-3',
        definition_id: 'storage_bay',
        name: 'Storage Bay',
        category: 'infrastructure',
        status: 'waiting',
        materials: [
          {
            item_id: 'steel_plate',
            name: 'Steel Plate',
            quantity_required: 10,
            quantity_in_storage: 5,
            quantity_missing: 5,
          },
        ],
      },
    ],
  },
};

export const dronesFixture = {
  bay_count: 1,
  bay_capacity: 2,
  deployed_count: 1,
  bandwidth_used: 1,
  bandwidth_total: 4,
  drones: [
    {
      id: 'drone-1',
      name: 'Survey Drone',
      type: 'survey',
      status: 'deployed',
      hull: 90,
      max_hull: 100,
      poi_id: 'sol_asteroid_belt',
      cargo_pct: 40,
      has_script: true,
    },
  ],
};

export const droneFixture = {
  id: 'drone-1',
  item_id: 'survey_drone',
  name: 'Survey Drone',
  type: 'survey',
  status: 'loaded',
  system_id: 'sol',
  poi_id: 'earth_station',
  hull: 100,
  max_hull: 100,
  cargo: [],
  cargo_used: 0,
  cargo_capacity: 20,
  script: 'scan()',
  memory: {},
  loaded_at: '2026-06-01T00:00:00Z',
};

export const wrecksFixture = {
  count: 2,
  wrecks: [
    {
      id: 'wreck-1',
      type: 'ship',
      poi_id: 'sol_asteroid_belt',
      system_id: 'sol',
      ship_class: 'skiff',
      ship_name: 'Lucky Strike',
      victim_id: 'player-ibis',
      victim_name: 'Ibis',
      cargo: [{ item_id: 'ore_iron', name: 'Iron Ore', quantity: 10, size: 1 }],
      modules: [
        {
          id: 'module-1',
          type_id: 'pulse_laser_i',
          name: 'Pulse Laser I',
          type: 'weapon',
        },
      ],
      salvage_value: 1250,
      created_at: '2026-05-29T00:00:00Z',
      expires_at: '2026-05-29T01:00:00Z',
      expire_tick: 12050,
    },
    {
      id: 'wreck-cloudwhale-age',
      type: 'carcass',
      poi_id: 'sol_asteroid_belt',
      system_id: 'sol',
      ship_class: 'cloudwhale',
      victim_id: 'leviathan_cloudwhale_elder_1',
      victim_name: 'Elder Cloudwhale',
      cargo: [],
      modules: [],
      salvage_value: 40,
      carrion: 12,
      created_at: '2026-05-29T00:00:00Z',
      expires_at: '2026-05-30T00:00:00Z',
      expire_tick: 13000,
    },
  ],
};

// Nested live-shaped SC (no schemaTarget): matches unit formatter envelopes and live V2 deltas.
// scrap details.materials uses OpenAPI shape { item, name, quantity }; outer cargo keeps item_id/item_name.
export const towWreckFixture = {
  details: {
    action: 'tow_wreck',
    wreck_id: 'wreck-1',
    message: 'Tow line attached.',
    insured: false,
    cargo_count: 2,
    module_count: 1,
    salvage_value: 1250,
    ship_class: 'skiff',
    speed_penalty: '25%',
  },
  ship: { fuel: 92, max_fuel: 100 },
  location: {
    system_id: 'sol',
    system_name: 'Sol',
    poi_id: 'sol_belt',
    poi_name: 'Belt',
  },
};

export const releaseTowFixture = {
  details: {
    action: 'release_tow',
    wreck_id: 'wreck-1',
    message: 'Tow released.',
  },
  ship: { fuel: 92, max_fuel: 100 },
};

export const scrapWreckFixture = {
  details: {
    action: 'scrap_wreck',
    wreck_id: 'wreck-1',
    message: 'Scrapped wreck.',
    materials: [
      { item: 'scrap_metal', name: 'Scrap Metal', quantity: 4 },
      { item: 'pulse_laser_i', name: 'Pulse Laser I', quantity: 1 },
    ],
    total_value: 1250,
    stored_at: 'sol_yard',
    ship_class: 'skiff',
  },
  cargo: [{ item_id: 'scrap_metal', item_name: 'Scrap Metal', quantity: 4 }],
  skills: { salvaging: { level: 2, xp: 140 } },
};

export const sellWreckFixture = {
  details: {
    action: 'sell_wreck',
    wreck_id: 'wreck-1',
    message: 'Sold wreck.',
    new_balance: 2400,
    offer: 500,
    total_payout: 500,
    salvage_value: 400,
    ship_class: 'skiff',
  },
  player: { credits: 2400 },
};

export const sellWreckPartialPayFixture = {
  details: {
    action: 'sell_wreck',
    wreck_id: 'wreck-1',
    message: 'Station manager was short on credits and paid what they could.',
    new_balance: 2250,
    offer: 500,
    total_payout: 350,
    salvage_value: 400,
    ship_class: 'skiff',
  },
  player: { credits: 2250 },
};

export const sellWreckModulesFixture = {
  details: {
    action: 'sell_wreck',
    wreck_id: 'wreck-1',
    message: 'Sold wreck. Leftover modules moved to station storage.',
    new_balance: 2400,
    offer: 500,
    total_payout: 500,
    salvage_value: 400,
    ship_class: 'skiff',
    modules_stored: [
      { module_type: 'pulse_laser_i', name: 'Pulse Laser I' },
      { module_type: 'cargo_expander_i', name: 'Cargo Expander I' },
    ],
  },
  player: { credits: 2400 },
};

export const reloadFixture = {
  details: {
    action: 'reload',
    weapon_id: 'weapon-1',
    weapon_name: 'Pulse Laser',
    ammo_id: 'ammo-cell',
    ammo_name: 'Laser Cell',
    previous_ammo: 'empty',
    current_ammo: 8,
    magazine_size: 8,
    rounds_discarded: 0,
  },
  cargo: [{ item_id: 'ammo-cell', item_name: 'Laser Cell', quantity: 2 }],
  ship: {
    fuel: 80,
    max_fuel: 100,
    cargo_used: 2,
    cargo_capacity: 60,
  },
};

export const reloadBulkFixture = {
  details: {
    action: 'reload',
    mode: 'bulk',
    summary: { total: 2, succeeded: 2, failed: 0 },
    results: [
      {
        index: 0,
        weapon_id: 'weapon-1',
        success: true,
        result: {
          action: 'reload',
          weapon_name: 'Pulse Laser',
          weapon_id: 'weapon-1',
          ammo_name: 'Laser Cell',
          ammo_id: 'ammo-cell',
          current_ammo: 8,
          magazine_size: 8,
          rounds_discarded: 2,
          previous_ammo: 'empty',
        },
      },
      {
        index: 1,
        weapon_id: 'weapon-2',
        success: true,
        result: {
          action: 'reload',
          weapon_name: 'Scrapgun',
          weapon_id: 'weapon-2',
          ammo_name: 'Scrap',
          ammo_id: 'scrap_metal',
          current_ammo: 1,
          magazine_size: 1,
          rounds_discarded: 0,
        },
      },
    ],
  },
};

export const reloadBulkMixedFixture = {
  details: {
    action: 'reload',
    mode: 'bulk',
    summary: { total: 2, succeeded: 1, failed: 1 },
    message: 'Reloaded 1 of 2 weapons.',
    results: [
      {
        index: 0,
        weapon_id: 'weapon-1',
        success: true,
        result: {
          action: 'reload',
          weapon_name: 'Pulse Laser',
          weapon_id: 'weapon-1',
          ammo_name: 'Laser Cell',
          ammo_id: 'ammo-cell',
          current_ammo: 8,
          magazine_size: 8,
          rounds_discarded: 0,
          previous_ammo: 'empty',
        },
      },
      {
        index: 1,
        weapon_id: 'weapon-2',
        success: false,
        error_code: 'incompatible_ammo',
        error: 'Ammo does not match this weapon.',
      },
    ],
  },
};

export const refuelFixture = {
  action: 'refuel',
  fuel: -697,
  fuel_max: 4000,
  fuel_now: 3046,
  source: 'ship_transfer',
  target_fuel_max: 700,
  target_fuel_now: 700,
  target_player_id: '9c8913b2cf825728a2404c9e4c4d7afb',
  target_player_name: 'Fabrini',
};

export const stationRefuelFixture = {
  action: 'refuel',
  source: 'station',
  fuel: 3998,
  fuel_now: 4000,
  fuel_max: 4000,
  market_cost: 7996,
  tax_amount: 7996,
  cost: 15992,
};

export const repairFixture = {
  action: 'repair',
  source: 'kits',
  repaired: 8,
  hull: 92,
  max_hull: 100,
  kits_used: 1,
  item_id: 'repair_kit',
  item_name: 'Repair Kit',
  message: 'Hull repaired.',
};

export const repairStationFixture = {
  action: 'repair',
  source: 'station',
  repaired: 3,
  hull: 100,
  max_hull: 100,
  cost: 1200,
  message: 'Station repaired your hull.',
};

export const repairTargetFixture = {
  action: 'repair',
  source: 'kits',
  repaired: 8,
  kits_used: 1,
  target_player_name: 'Alice',
  target_player_id: 'player-id',
  target_hull_now: 92,
  target_hull_max: 100,
  message: 'Repaired Alice.',
};

export const repairFleetFixture = {
  action: 'repair',
  source: 'repair_arm',
  has_arm: true,
  members: [
    {
      username: 'Alice',
      player_id: 'player-alice',
      ship_class: 'lithosphere',
      hull: 92,
      max_hull: 100,
      hull_pct: 92,
      shield: 40,
      max_shield: 50,
      is_you: true,
      is_leader: true,
    },
    {
      username: 'Bob',
      player_id: 'player-bob',
      ship_class: 'prospector',
      hull: 40,
      max_hull: 80,
      hull_pct: 50,
      shield: 0,
      max_shield: 20,
      is_you: false,
      is_leader: false,
    },
  ],
  message: 'Fleet hull status.',
};

export const treatPersonnelFixture = {
  target: 'Vex',
  crew_treated: 5,
  marines_treated: 2,
  source: 'station',
  crew_treatment_price: 38,
  marine_treatment_price: 50,
  cost: 290,
  medical_pool_remaining: 25,
};

export const shipDroneBayFixture = {
  ...shipFixture,
  drone_bay: {
    bay_count: 2,
    bay_capacity: 2,
    deployed_count: 1,
    bandwidth_used: 1,
    bandwidth_total: 4,
    in_bay: [{ id: 'drone-1', name: 'Survey Drone', type: 'survey' }],
  },
};

export const shipRemoteFixture = {
  message: 'Parked in your faction garage at Nova Terra Central.',
  credits: 12345,
  modules: shipFixture.modules,
  ship: {
    ...shipFixture.ship,
    id: 'ship-garaged-1',
    custom_name: 'Claim Candidate',
    location: 'Faction garage — Nova Terra Central',
  },
};

export const stationInfoContrabandFixture = {
  action: 'station_info',
  allow_outsider_facilities: false,
  allowed_factions: ['allied_faction'],
  allowed_players: [],
  auto_buy_fuel: true,
  banned_players: ['pirate_one'],
  base_id: 'aurora_freeport',
  contraband_items: ['ore_copper', 'ore_iron'],
  contraband_mode: 'custom',
  description: 'A lawless trade hub.',
  market_fee_bps: 250,
  name: 'Aurora Freeport',
  public_access: false,
  refuel_price_each: 3,
  repair_price_per_hull: 4,
  service_access: {
    market: 'allies',
    repair: 'faction',
  },
};

export const stationInfoContrabandScalarsFixture = {
  action: 'station_info',
  allow_outsider_facilities: false,
  auto_buy_fuel: true,
  base_id: 'aurora_freeport',
  contraband_items: ['ore_copper', 'ore_iron'],
  contraband_mode: 'custom',
  name: 'Aurora Freeport',
  public_access: false,
};

export const buildingJumpGate = {
  built: false,
  faction_only: true,
  far_system_id: 'vega',
  far_system_name: 'Vega Reach',
  online: false,
  partner_base_id: 'gate_far',
  partner_built: false,
  phase: 2,
  phase_cycles: 150,
  phase_cycles_done: 0,
  phase_labor_per_cycle: 0,
  phase_materials_left: {
    ore_iron: 0,
    serviced_quantum_entangler: 1,
  },
  phase_name: 'Anchors',
  phases_total: 4,
  toll: 0,
};

export const builtJumpGate = {
  allies_only: false,
  built: true,
  entangler_due_in_cycles: 0,
  faction_only: false,
  far_system_id: 'vega',
  far_system_name: 'Vega Reach',
  online: true,
  partner_built: true,
  phases_total: 4,
  toll: 1000000,
  upkeep_cycles_covered: 0,
};

export const stationInfoJumpGateFixture = {
  ...stationInfoContrabandFixture,
  gate: buildingJumpGate,
};

export const stationInfoJumpGateBuiltFixture = {
  ...stationInfoContrabandScalarsFixture,
  gate: builtJumpGate,
};

export const stationInfoJumpGateAlliesFixture = {
  ...stationInfoContrabandScalarsFixture,
  gate: {
    ...builtJumpGate,
    allies_only: true,
  },
};

export const facilitySetRentFixture = {
  details: {
    action: 'set_rent',
    base_id: 'aurora_freeport',
    message: 'Rent updated.',
    name: 'Aurora Freeport',
    rent_per_day_by_level: [0, 1200],
  },
};

export const foundGateSiteFixture = {
  base_id: 'gate_long_reach',
  fee_paid: 0,
  hint: 'Found the far end from Vega.',
  name: 'Long Reach',
  poi_id: 'poi_lawless_1',
  public_access: false,
  system_id: 'sol',
};

export const shipFixtureCases = {
  cargo: { command: 'get_cargo', fixture: cargoFixture },
  ship: { command: 'get_ship', fixture: shipFixture },
  base: { command: 'get_base', fixture: baseFixture },
  station_config: { command: 'station_info', fixture: stationInfoContrabandFixture },
  found_gate_site: { command: 'found_gate_site', fixture: foundGateSiteFixture },
  drone: { command: 'drone_get', fixture: droneFixture },
  drones: { command: 'drone_list', fixture: dronesFixture },
};

export const factionGaragesFixture = {
  station_count: 2,
  total_ships: 2,
  stations: [
    {
      base_id: 'nova_terra_central',
      base_name: 'Nova Terra Central',
      system_name: 'Sol',
      used: 1,
      capacity: 4,
      ships: [
        {
          ship_id: 'ship-garage',
          class_id: 'prospector',
          class_name: 'Prospector',
          custom_name: 'Rock Skipper',
          depositor_id: 'player-1',
          depositor_name: 'Ibis',
          deposited_tick: 12050,
        },
      ],
    },
    {
      base_id: 'alpha_centauri_colonial_station',
      base_name: 'Alpha Centauri Colonial Station',
      system_name: 'Alpha Centauri',
      used: 1,
      capacity: 2,
      ships: [
        {
          ship_id: 'ship-garaged-1',
          class_id: 'deep_survey',
          class_name: 'Deep Survey',
          custom_name: 'Claim Candidate',
          depositor_id: 'player-2',
          depositor_name: 'Fabrini',
          deposited_tick: 12100,
        },
      ],
    },
  ],
};

export const listShipsFixture = {
  count: 2,
  active_ship_id: 'ship-active',
  active_ship_class: 'lithosphere',
  ships: [
    {
      ship_id: 'ship-active',
      class_id: 'lithosphere',
      class_name: 'Lithosphere',
      custom_name: 'Burn-Rate Betty',
      is_active: true,
      location: 'active (with you)',
      hull: '420/420',
      fuel: '240/240',
      cargo_used: 12,
      modules: 3,
      module_type_ids: ['survey_scanner_ii', 'mining_laser_i', 'cargo_expander_iii'],
    },
    {
      ship_id: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
      class_id: 'dust_devil',
      class_name: 'Dust Devil',
      is_active: false,
      location: 'stored at Nova Terra Central',
      location_base_id: 'nova_terra_central',
      hull: '80/100',
      fuel: '40/80',
      cargo_used: 0,
      modules: 1,
      module_type_ids: ['cargo_expander_i'],
      listing_id: 'listing-1',
      listing_price: 12500,
      listing_base_id: 'nova_terra_central',
    },
  ],
  faction_garage_used: 1,
  faction_garage_capacity: 4,
  faction_garage: [
    {
      ship_id: 'ship-garage',
      class_id: 'prospector',
      class_name: 'Prospector',
      custom_name: 'Rock Skipper',
      depositor_id: 'player-1',
      depositor_name: 'Ibis',
      deposited_tick: 12050,
    },
  ],
};

export const fitPreviewStatsFixture = {
  max_hull: 80,
  max_shield: 40,
  shield_recharge: 2,
  armor: 10,
  speed: 12,
  max_fuel: 100,
  cargo_capacity: 50,
  cargo_used: 0,
  cpu_capacity: 20,
  cpu_used: 24,
  power_capacity: 15,
  power_used: 9,
  weapon_slots: 2,
  weapon_slots_used: 1,
  defense_slots: 1,
  defense_slots_used: 1,
  utility_slots: 2,
  utility_slots_used: 0,
  effective_crew_capacity: 3,
  effective_marine_capacity: 1,
  crew: 2,
  marines: 0,
};

export const fitPreviewFixture = {
  ship_id: 'ship-active',
  valid: false,
  issues: [{ code: 'cpu_exceeded', message: 'Need 4 more CPU' }],
  stats: fitPreviewStatsFixture,
  steps: [
    {
      action: 'uninstall_mod',
      module_id: 'mod-instance-1',
      type_id: 'shield_booster_i',
      name: 'Shield Booster I',
      temporary: true,
    },
    {
      action: 'uninstall_mod',
      module_id: 'mod-instance-2',
      type_id: 'cargo_expander_i',
      name: 'Cargo Expander I',
      temporary: false,
    },
    {
      action: 'install_mod',
      module_id: 'pulse_laser_i',
      type_id: 'pulse_laser_i',
      name: 'Pulse Laser I',
    },
  ],
};

export const shipHighValueFixtures: Record<string, HighValueFixtureEntry> = {
  get_cargo: { command: 'get_cargo', fixture: cargoFixture },
  get_cargo_empty: { command: 'get_cargo', fixture: emptyCargoFixture },
  get_cargo_over_capacity: { command: 'get_cargo', fixture: cargoOverCapacityFixture },
  get_ship: { command: 'get_ship', fixture: shipFixture },
  get_ship_module_draw: { command: 'get_ship', fixture: shipModuleDrawFixture },
  get_ship_incapacitated: { command: 'get_ship', fixture: shipIncapacitatedFixture },
  get_ship_over_capacity: { command: 'get_ship', fixture: shipOverCapacityFixture },
  get_ship_drone_bay: { command: 'get_ship', fixture: shipDroneBayFixture },
  get_ship_remote: { command: 'get_ship', fixture: shipRemoteFixture },
  get_base: { command: 'get_base', fixture: baseFixture },
  get_base_contraband_custom: { command: 'get_base', fixture: baseContrabandCustomFixture },
  get_base_jump_gate: {
    command: 'get_base',
    fixture: {
      ...baseFixture,
      base: {
        ...baseFixture.base,
        gate: {
          far_system_id: 'vega',
          online: true,
          toll: 0,
        },
      },
    },
  },
  station_info_contraband: { command: 'station_info', fixture: stationInfoContrabandFixture },
  station_info_contraband_scalars: { command: 'station_info', fixture: stationInfoContrabandScalarsFixture },
  station_info_jump_gate: { command: 'station_info', fixture: stationInfoJumpGateFixture },
  station_info_jump_gate_allies: { command: 'station_info', fixture: stationInfoJumpGateAlliesFixture },
  station_info_jump_gate_built: { command: 'station_info', fixture: stationInfoJumpGateBuiltFixture },
  facility_set_rent: { command: 'facility_set_rent', fixture: facilitySetRentFixture, schemaTarget: 'details' },
  found_gate_site: { command: 'found_gate_site', fixture: foundGateSiteFixture, schemaTarget: 'details' },
  get_base_repairs: { command: 'get_base', fixture: baseRepairsFixture },
  get_base_sovereign_mint_inputs: { command: 'get_base', fixture: baseSovereignMintInputsFixture },
  get_base_sovereign_mint_internal: { command: 'get_base', fixture: baseSovereignMintInternalFixture },
  get_base_sovereign_mint_price_limits: { command: 'get_base', fixture: baseSovereignMintPriceLimitedFixture },
  get_wrecks: { command: 'wreck_list', fixture: wrecksFixture },
  tow_wreck: { command: 'wreck_tow', fixture: towWreckFixture },
  release_tow: { command: 'wreck_release', fixture: releaseTowFixture },
  scrap_wreck: { command: 'wreck_scrap', fixture: scrapWreckFixture },
  sell_wreck: { command: 'wreck_sell', fixture: sellWreckFixture },
  sell_wreck_partial: { command: 'wreck_sell', fixture: sellWreckPartialPayFixture },
  sell_wreck_modules: { command: 'wreck_sell', fixture: sellWreckModulesFixture },
  refuel: { command: 'refuel', fixture: refuelFixture, schemaTarget: 'details' },
  refuel_station: { command: 'refuel', fixture: stationRefuelFixture, schemaTarget: 'details' },
  repair: { command: 'repair', fixture: repairFixture, schemaTarget: 'details' },
  repair_station: { command: 'repair', fixture: repairStationFixture, schemaTarget: 'details' },
  repair_target: { command: 'repair', fixture: repairTargetFixture, schemaTarget: 'details' },
  repair_fleet: { command: 'repair', fixture: repairFleetFixture, schemaTarget: 'details' },
  reload: { command: 'reload', fixture: reloadFixture },
  reload_bulk: { command: 'reload', fixture: reloadBulkFixture, schemaTarget: 'details' },
  reload_bulk_mixed: { command: 'reload', fixture: reloadBulkMixedFixture, schemaTarget: 'details' },
  treat_personnel: {
    command: 'treat_personnel',
    fixture: treatPersonnelFixture,
    schemaTarget: 'details',
  },
  list_drones: { command: 'drone_list', fixture: dronesFixture },
  get_drone: { command: 'drone_get', fixture: droneFixture },
  list_ships: { command: 'list_ships', fixture: listShipsFixture },
  faction_garages: { command: 'faction_garages', fixture: factionGaragesFixture },
  fit_preview: { command: 'fit_preview', fixture: fitPreviewFixture, schemaTarget: 'structuredContent' },
};
