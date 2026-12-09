import type { HighValueFixtureEntry } from './formatter-fixtures.ts';

export const catalogItemsFixture = {
  items: [
    {
      base_value: 500,
      category: 'ammo',
      description: 'The most destructive single projectile in known space.',
      id: 'antimatter_torpedoes',
      name: 'Antimatter Torpedoes',
      rarity: 'exotic',
      size: 1,
      stackable: true,
      tradeable: true,
      effect: {
        type: 'ammo',
        ammo: {
          damage_mod: 0.5,
          splash_pct: 0.6,
          hull_damage_mod: 1.0,
        },
      },
    },
    {
      base_value: 85,
      category: 'ammo',
      description: 'Ghost rounds are untraceable when used exclusively.',
      id: 'ghost_rounds_box',
      name: 'Ghost Rounds Box',
      rarity: 'rare',
      size: 1,
      stackable: true,
      tradeable: true,
      effect: {
        type: 'ammo',
        ammo: {
          damage_mod: 0.9,
          armor_bypass: 0.3,
          untraceable: true,
        },
      },
    },
    {
      base_value: 600,
      category: 'ore',
      compression: 'ore',
      description: 'Unstable particles that exist in multiple states simultaneously.',
      extracted_by: 'mining',
      id: 'quantum_fragments',
      name: 'Quantum Fragments',
      rarity: 'legendary',
      region_lock: ['outerrim'],
      size: 3,
      stackable: true,
      tradeable: true,
    },
  ],
  message: 'Items: showing 3 of 537',
  page: 1,
  page_size: 20,
  total: 537,
  total_pages: 27,
  type: 'items',
};

export const catalogEnergyCrystalItem = {
  base_value: 120,
  category: 'ore',
  compression: 'ore',
  description: 'A charged crystal used in high-energy systems.',
  extracted_by: 'mining',
  id: 'energy_crystal',
  mining_group: 'crystal',
  name: 'Energy Crystal',
  rarity: 'rare',
  size: 1,
  stackable: true,
  tradeable: true,
};

export const catalogItemsMiningGroupFixture = {
  items: [catalogEnergyCrystalItem],
  message: 'Items: showing 1 of 1',
  page: 1,
  page_size: 20,
  total: 1,
  total_pages: 1,
  type: 'items',
};

export const catalogItemsModulesFixture = {
  items: [
    {
      base_value: 4500,
      category: 'module',
      description: 'Prevents target from jumping to hyperspace.',
      id: 'warp_scrambler',
      name: 'Warp Scrambler',
      rarity: 'uncommon',
      size: 10,
      slot: 'utility',
      stackable: false,
      tradeable: true,
      type: 'utility',
      type_id: 'warp_scrambler',
      reach: 3,
      scramble_power: 2,
      combat_effects: {},
      cpu_usage: 6,
      power_usage: 8,
    },
    {
      base_value: 21000,
      category: 'module',
      description:
        'Adds 60 maximum shield points and 10% flat/adaptive damage reduction. Flat and adaptive reductions add and cap at 75%, applied after typed resistance.',
      id: 'adaptive_shield_i',
      name: 'Adaptive Shield I',
      rarity: 'rare',
      size: 10,
      slot: 'defense',
      stackable: false,
      tradeable: true,
      type: 'defense',
      type_id: 'adaptive_shield_i',
      shield_bonus: 60,
      damage_reduction: 10,
      special: 'adaptive_resistance_10',
      combat_effects: {},
      cpu_usage: 5,
      power_usage: 10,
    },
    {
      base_value: 85,
      category: 'ammo',
      description: 'Ghost rounds are untraceable when used exclusively.',
      id: 'ghost_rounds_box',
      name: 'Ghost Rounds Box',
      rarity: 'rare',
      size: 1,
      stackable: true,
      tradeable: true,
      effect: {
        type: 'ammo',
        ammo: {
          damage_mod: 0.9,
          armor_bypass: 0.3,
          untraceable: true,
        },
      },
    },
  ],
  message: 'Items: showing 3 of 12',
  page: 1,
  page_size: 20,
  total: 12,
  total_pages: 1,
  type: 'items',
};

export const catalogRecipesFixture = {
  items: [],
  message: 'Recipes: showing 1 of 24',
  page: 1,
  page_size: 20,
  recipes: [
    {
      category: 'refining',
      crafting_time: 3,
      description: 'Smelt iron ore into reinforced plates.',
      id: 'refine_iron_plates',
      inputs: [
        { item_id: 'ore_iron', quantity: 4 },
        { item_id: 'fuel_cell', quantity: 1 },
      ],
      name: 'Refine Iron Plates',
      outputs: [{ item_id: 'iron_plate', quantity: 2 }],
    },
  ],
  total: 24,
  total_pages: 2,
  type: 'recipes',
};

export const catalogSkillsFixture = {
  items: [
    {
      id: 'crafting',
      name: 'Crafting',
      description:
        "Manufacturing expertise. Your higher of Crafting and Refining sets Station Workshop speed: x1 at level 0 up to x5 at level 100. Facility jobs run at the facility's tier speed and ignore skill.",
      category: 'Industry',
      max_level: 100,
      xp_per_level: [60, 165, 340],
      training_source: 'Craft items at a station.',
    },
    {
      id: 'mining',
      name: 'Mining',
      description:
        'Ore extraction and resource harvesting. Increases mining yield by 1% per level across all resource types, and biases which deposit a mining cycle selects toward rarer ores as the skill grows — see mining.rare_ore_rarity_weight_per_level in the catalog for the exact weighting.',
      category: 'Industry',
      max_level: 100,
      bonus_per_level: { miningYield: 1 },
      xp_per_level: [60, 165, 340],
      training_source: 'Mine at asteroid belts, ice fields, or gas clouds.',
    },
    {
      id: 'solarian_doctrine',
      name: 'Solarian Doctrine',
      description: 'Solarian scientific discipline. Increases accuracy by 1% per level.',
      category: 'Empire',
      max_level: 100,
      bonus_per_level: { accuracy: 1 },
      xp_per_level: [60, 165, 340],
      empire_restriction: 'solarian',
      training_source: 'Earned by completing Solarian empire missions (Solarian empire only).',
    },
  ],
  message: 'Skills: showing 3 of 30',
  page: 1,
  page_size: 20,
  total: 30,
  total_pages: 2,
  type: 'skills',
};

export const catalogSkillsOneFixture = {
  items: [
    {
      id: 'refining',
      name: 'Refining',
      description:
        "Material processing and refinement. Your higher of Refining and Crafting sets Station Workshop speed: x1 at level 0 up to x5 at level 100. Facility jobs run at the facility's tier speed and ignore skill.",
      category: 'Industry',
      max_level: 100,
      xp_per_level: [60, 165, 340],
      training_source: 'Refine ores, process gases, or refine ice at a station.',
    },
  ],
  message: 'Skills: showing 1 of 1',
  page: 1,
  page_size: 20,
  total: 1,
  total_pages: 1,
  type: 'skills',
};

export const catalogShipsFixture = {
  items: [
    {
      class: 'capital_refinery',
      default_modules: ['ore_processor_i', 'fuel_converter_i', 'cargo_expander_ii'],
      empire: 'outerrim',
      id: 'money_pit',
      name: 'Money Pit',
      passive_recipes: ['refine_ore_iron'],
      piloting_required: 5,
      required_reputation: 60,
      shipyard_tier: 5,
      tier: 5,
    },
    {
      class: 'luxury_liner',
      empire: 'solarian',
      id: 'concierge_liner',
      name: 'Concierge Liner',
      piloting_required: 8,
      prestige_lock: 'Locked: prestige hull reserved for pilots who have earned the "Galactic Concierge" achievement.',
      required_achievement: 'galactic_concierge',
      shipyard_tier: 3,
      tier: 4,
    },
  ],
  message: 'Ships: showing 2 of 22',
  page: 1,
  page_size: 20,
  total: 22,
  total_pages: 1,
  type: 'ships',
};

export const missionsFixture = {
  base_id: 'nova_terra_central',
  base_name: 'Nova Terra Central',
  missions: [
    {
      difficulty: 3,
      mission_id: 'pirate_sweep',
      title: 'Pirate Sweep',
      type: 'combat',
      description: 'Clear pirate contacts harassing local shipping lanes.',
      expires_in_ticks: 48,
      // Slim rewards so summarizeRewards parenthetical fits maxCellWidth 32 in get_missions table.
      rewards: {
        pirate_rep: 5,
        pirate_faction: 'pirate_kael',
      },
    },
    {
      difficulty: 5,
      mission_id: 'deep_core_prospecting',
      title: 'Deep Core Prospecting',
      type: 'mining',
      description: 'Survey deep-core deposits and return ore samples.',
      expires_in_ticks: 96,
      rewards: {
        credits: 1800,
        skill_xp: { mining: 55 },
        items: { ore_iron: 25 },
      },
    },
  ],
};

export const missionsCommunityFixture = {
  base_id: 'earth_station',
  base_name: 'Earth Station',
  missions: [
    {
      difficulty: 2,
      mission_id: 'community_ore_drive',
      title: 'Community Ore Drive',
      type: 'delivery',
      description: 'Contribute iron ore to the faction stockpile.',
      expires_in_ticks: 72,
      community: true,
      community_percent: 12.5,
      community_progress: { ore_iron: '90/720' },
      rewards: { credits: 100 },
      objectives: [
        {
          type: 'deliver_item',
          description: 'Deliver 50 iron ore',
          item_id: 'ore_iron',
          quantity: 50,
        },
      ],
    },
  ],
};

export const missionsBountyFixture = {
  base_id: 'earth_station',
  base_name: 'Earth Station',
  missions: [
    {
      difficulty: 3,
      mission_id: 'pirate_sweep',
      title: 'Pirate Sweep',
      type: 'combat',
      description: 'Clear pirate contacts harassing local shipping lanes.',
      expires_in_ticks: 48,
      rewards: { pirate_rep: 5, pirate_faction: 'pirate_kael' },
    },
    {
      difficulty: 4,
      mission_id: 'bounty-kestrel-1',
      template_id: 'faction-bounty-kestrel',
      title: 'Hunt Kestrel',
      type: 'bounty',
      description: "Destroy Kestrel's ship.",
      expires_in_ticks: 72,
      rewards: { credits: 50000 },
      objectives: [
        {
          type: 'kill_player',
          description: 'Destroy Kestrel',
          target_player: 'Kestrel',
          target_player_id: '9c8913b2cf825728a2404c9e4c4d7afb',
        },
      ],
    },
  ],
};

export const factionListMissionsFixture = {
  missions: [
    {
      template_id: 'faction-delivery-iron',
      title: 'Deliver Iron Ore',
      type: 'delivery',
      difficulty: 2,
      reward_credits: 1500,
      active_instances: 2,
      posted_by: 'FactionOfficer',
      objectives: [
        {
          type: 'deliver_item',
          description: 'Deliver 50 iron ore',
          item_id: 'iron_ore',
          quantity: 50,
        },
      ],
    },
    {
      template_id: 'faction-bounty-kestrel',
      title: 'Hunt Kestrel',
      type: 'bounty',
      difficulty: 4,
      reward_credits: 50000,
      active_instances: 1,
      posted_by: 'Marlowe',
      objectives: [
        {
          type: 'kill_player',
          description: 'Destroy Kestrel',
          target_player: 'Kestrel',
          target_player_id: '9c8913b2cf825728a2404c9e4c4d7afb',
        },
      ],
    },
    {
      template_id: 'faction-bounty-unresolved',
      title: 'Hunt Unresolved',
      type: 'bounty',
      difficulty: 3,
      reward_credits: 1000,
      active_instances: 0,
      posted_by: 'Arbiter47',
      objectives: [
        {
          type: 'kill_player',
          description: 'Destroy the named pilot',
          target_player_id: 'player_unresolved_bounty',
        },
      ],
    },
  ],
  count: 3,
  max_posted: 3,
  message: 'Your faction has 3/3 missions posted at this station.',
};

export const factionListMissionsEmptyFixture = {
  missions: [],
  count: 0,
  max_posted: 3,
  message: 'Your faction has 0/3 missions posted at this station.',
};

export const activeMissionsFixture = {
  message: 'Active missions',
  missions: {
    active: [
      {
        difficulty: 2,
        expires_in_ticks: 17,
        issuing_base: 'Markab Rescue Station',
        mission_id: 'mission-distress-combatdummy6',
        description: 'Rescue CombatDummy6 in Markab before the distress signal expires.',
        objectives: [
          {
            description: 'Rescue CombatDummy6',
            progress: { current: 0, required: 1 },
            target: { name: 'CombatDummy6', system_id: 'markab' },
            type: 'distress_rescue',
          },
        ],
        rewards: {
          credits: 0,
          skill_xp: { piloting: 25 },
        },
        title: 'Distress Call: CombatDummy6',
        type: 'distress',
      },
      {
        difficulty: 3,
        expires_in_ticks: 22,
        issuing_base: 'Electra Rescue Station',
        mission_id: 'mission-distress-wealthyminer2023',
        description: 'Rescue WealthyMiner2023 in Electra before the distress signal expires.',
        objectives: [
          {
            description: 'Rescue WealthyMiner2023',
            progress: { current: 0, required: 1 },
            target: { name: 'WealthyMiner2023', system_id: 'electra' },
            type: 'distress_rescue',
          },
        ],
        rewards: {
          skill_xp: { piloting: 50 },
        },
        title: 'Distress Call: WealthyMiner2023',
        type: 'distress',
      },
      {
        accepted_at: '2026-06-18T21:15:00Z',
        description: 'Deliver faction supplies to the contract issuer.',
        difficulty: 2,
        expires_in_ticks: 31,
        issuing_base: 'Earth Station',
        issuing_base_id: 'earth_station',
        mission_id: 'mission-faction-delivery-1',
        objectives: [
          {
            completed: false,
            current: 0,
            description: 'Deliver Food Rations',
            item_id: 'food_rations',
            required: 5,
            target_base: 'earth_station',
            type: 'deliver_item',
            in_cargo: 2,
            in_storage: 3,
          },
        ],
        percent_complete: 0,
        rewards: {
          credits: 1200,
          reputation: 2,
        },
        title: 'Faction Supply Delivery',
        type: 'delivery',
      },
    ],
    max_missions: 5,
  },
};

export const activeMissionsCommunityFixture = {
  message: 'Active missions',
  missions: {
    active: [
      {
        accepted_at: '2026-09-12T18:00:00Z',
        community: true,
        community_percent: 12.5,
        community_progress: { ore_iron: '90/720' },
        description: 'Contribute iron ore to the faction stockpile.',
        difficulty: 2,
        expires_in_ticks: 40,
        issuing_base: 'Earth Station',
        mission_id: 'mission-community-ore-1',
        percent_complete: 12.5,
        title: 'Community Ore Drive',
        type: 'delivery',
        rewards: { credits: 100, reputation: 1 },
        objectives: [
          {
            type: 'deliver_item',
            description: 'Deliver Iron Ore',
            item_id: 'ore_iron',
            current: 40,
            required: 40,
            completed: true,
          },
        ],
      },
    ],
    max_missions: 5,
  },
};

export const activeMissionsBountyFixture = {
  message: 'Active missions',
  missions: {
    active: [
      {
        accepted_at: '2026-09-05T18:00:00Z',
        description: "Destroy Kestrel's ship.",
        difficulty: 4,
        expires_in_ticks: 40,
        issuing_base: 'Earth Station',
        mission_id: 'mission-bounty-kestrel-1',
        percent_complete: 0,
        title: 'Hunt Kestrel',
        type: 'bounty',
        rewards: { credits: 50000 },
        objectives: [
          {
            type: 'kill_player',
            description: 'Destroy Kestrel',
            target_player: 'Kestrel',
            target_player_id: '9c8913b2cf825728a2404c9e4c4d7afb',
            current: 0,
            required: 1,
            completed: false,
          },
        ],
      },
    ],
    max_missions: 5,
  },
};

export const EXCHANGE_MISSION_DESCRIPTION =
  'Your order counts toward this mission only after a counterparty fills it, not when you place it. Credits held in escrow for a buy order are not cargo.';

export const activeMissionsExchangeFixture = {
  message: 'Active missions',
  missions: {
    active: [
      {
        mission_id: 'mission-exchange-buy-1',
        type: 'exchange',
        title: 'Station Buy Order',
        description: EXCHANGE_MISSION_DESCRIPTION,
        difficulty: 1,
        percent_complete: 0,
        rewards: { credits: 250 },
        expires_in_ticks: 20,
        accepted_at: '2026-09-18T18:00:00Z',
        issuing_base: 'Earth Station',
        objectives: [
          {
            type: 'place_buy_order',
            description: 'Place buy order',
            item_id: 'ore_iron',
            current: 0,
            required: 1,
            completed: false,
          },
        ],
      },
    ],
    max_missions: 5,
  },
};

export const missionsExchangeFixture = {
  base_id: 'earth_station',
  base_name: 'Earth Station',
  missions: [
    {
      mission_id: 'mission-exchange-buy-1',
      type: 'exchange',
      title: 'Station Buy Order',
      description: EXCHANGE_MISSION_DESCRIPTION,
      difficulty: 1,
      rewards: { credits: 250 },
      expires_in_ticks: 20,
    },
  ],
};

export const acceptMissionPostActionFixture = {
  details: {
    mission_id: 'mission-delivery-1',
    template_id: 'delivery-food',
    title: 'Food Delivery',
    type: 'delivery',
    expires_at: '2026-06-16T18:00:00Z',
    message: 'Mission accepted.',
  },
  player: { credits: 975 },
  cargo: [{ item_id: 'food_rations', item_name: 'Food Rations', quantity: 5 }],
  missions: {
    active: [
      {
        mission_id: 'mission-delivery-1',
        title: 'Food Delivery',
        type: 'delivery',
        description: 'Deliver Food Rations to the contract issuer.',
        objectives: [{ description: 'Deliver Food Rations', item_id: 'food_rations', quantity: 5 }],
      },
    ],
    max_missions: 5,
  },
};

export const abandonMissionPostActionFixture = {
  details: {
    mission_id: 'mission-delivery-1',
    title: 'Food Delivery',
    message: 'Mission abandoned.',
  },
  missions: {
    active: [
      {
        mission_id: 'mission-survey-2',
        title: 'Survey Run',
        type: 'survey',
        description: 'Chart the listed survey systems.',
      },
    ],
    max_missions: 5,
  },
  queue: { has_pending: false },
};

/** Nested P1 live-shaped SC: details = DistressSignalResponse (no schemaTarget). */
export const distressSignalFixture = {
  details: {
    action: 'distress_signal',
    distress_type: 'fuel',
    system: 'sol',
    system_name: 'Sol',
    poi: 'earth_station',
    poi_name: 'Earth Station',
    mission_id: 'a3f9c21e8b04',
    responders_reached: 3,
    expires_seconds: 10800,
    message: 'MAYDAY: Phoenix is stranded at Earth Station in Sol with 0/120 fuel! Any pilots nearby, please help!',
  },
};

export const distressSignalNoRespondersFixture = {
  details: {
    action: 'distress_signal',
    distress_type: 'fuel',
    system: 'sol',
    system_name: 'Sol',
    poi: 'earth_station',
    poi_name: 'Earth Station',
    mission_id: '',
    responders_reached: 0,
    expires_seconds: 10800,
    message: 'MAYDAY: Phoenix is stranded at Earth Station in Sol with 0/120 fuel! Any pilots nearby, please help!',
  },
};

export const craftQueuedFixture = {
  details: {
    action: 'craft',
    effective_time_per_run: 3.5,
    escrowed: {
      inputs: [
        { item_id: 'circuit_board', name: 'Circuit Board', quantity: 2 },
        { item_id: 'energy_crystal', name: 'Energy Crystal', quantity: 3 },
        { item_id: 'copper_wiring', name: 'Copper Wiring', quantity: 2 },
      ],
    },
    est_completion_tick: 1131729,
    facility_id: 'workshop:player-1:nova_terra_central',
    job_id: 'craft-job-1',
    message: 'Crafting queued: 1 run(s) of Build Power Cell at Station Workshop, making 1 Power Cell.',
    mode: 'craft',
    produces: [{ item_id: 'power_cell', name: 'Power Cell', quantity: 1 }],
    recipe: 'Build Power Cell',
    runs: 1,
    venue: 'Station Workshop',
    venue_type: 'workshop',
  },
};

export const craftRetargetFixture = {
  details: {
    action: 'job_retarget',
    kind: 'retarget',
    job_id: 'craft-job-1',
    previous_deliver_to: 'storage',
    deliver_to: 'faction:Workshop',
    runs_remaining: 12,
    auto_docked: true,
    message: 'Crafting job craft-job-1 will deliver its remaining output to faction:Workshop.',
  },
};

export const craftQueueFixture = {
  details: {
    action: 'queue',
    jobs: [
      {
        job_id: 'craft-job-1',
        recipe: 'Refine Steel',
        mode: 'craft',
        runs_done: 2,
        runs_remaining: 8,
        runs_total: 10,
        produces: [{ item_id: 'steel_plate', name: 'Steel Plate', quantity: 10 }],
        deliver_to: 'faction:Workshop',
        venue: 'Station Workshop',
        facility_id: 'workshop:player-1:nova_terra_central',
        eta_ticks: 14,
        status: 'running',
        position: 0,
      },
      {
        job_id: 'recycle-job-1',
        recipe: 'Recycle Power Cell',
        mode: 'recycle',
        runs_done: 0,
        runs_remaining: 3,
        runs_total: 3,
        produces: [{ item_id: 'circuit_board', name: 'Circuit Board', quantity: 3 }],
        deliver_to: 'storage',
        venue: 'Faction Recycler',
        facility_id: 'recycler-facility-1',
        eta_ticks: 9,
        status: 'queued',
        position: 1,
      },
      {
        job_id: 'legacy-job-1',
        recipe: 'Build Power Cell',
        mode: 'craft',
        runs_done: 0,
        runs_remaining: 1,
        runs_total: 1,
        produces: [{ item_id: 'power_cell', name: 'Power Cell', quantity: 1 }],
        venue: 'Station Workshop',
        facility_id: 'workshop:player-1:nova_terra_central',
        eta_ticks: 3,
        status: 'queued',
        position: 2,
      },
    ],
    total_jobs: 3,
  },
};

/** Facility job_list queue: one paused craft job, and a recycle job that omits produces. */
export const facilityJobListFixture = {
  action: 'job_list',
  facility_id: 'fac-1',
  venue: 'Iron Refinery',
  total_jobs: 2,
  message: 'Showing the soonest jobs.',
  jobs: [
    {
      job_id: 'craft-job',
      recipe: 'Refine Steel',
      mode: 'craft',
      runs_total: 2,
      runs_done: 1,
      runs_remaining: 1,
      progress: 0.25,
      eta_ticks: 4,
      position: 0,
      orderer: 'self',
      status: 'active',
      facility_id: 'fac-1',
      venue: 'Iron Refinery',
      produces: [{ item_id: 'steel_plate', name: 'Steel Plate', quantity: 2 }],
      pause_reason: 'storage_full',
    },
    {
      job_id: 'recycle-job',
      recipe: 'Recycle Power Cell',
      mode: 'recycle',
      runs_total: 2,
      runs_done: 0,
      runs_remaining: 2,
      progress: 0,
      eta_ticks: 6,
      position: 1,
      orderer: 'self',
      status: 'queued',
      facility_id: 'fac-1',
      venue: 'Iron Refinery',
    },
  ],
};

/** Packaged craft dry-run (kind=packaged_quote): gates/ready + output package preview. */
export const craftPackagedQuoteFixture = {
  details: {
    action: 'craft',
    kind: 'packaged_quote',
    dry_run: true,
    recipe: 'Iron Plates',
    mode: 'craft',
    quantity: 10,
    runs: 10,
    venue: 'Station Workshop',
    venue_type: 'workshop',
    facility_id: 'workshop:player-1:nova_terra_central',
    cost: {
      inputs: [{ item_id: 'iron_ore', name: 'Iron Ore', quantity: 20 }],
      fee: 0,
      labor: 0,
    },
    credits_total: 0,
    effective_time_per_run: 2,
    est_completion_tick: 1131800,
    ready: false,
    package_ids: ['pkg-ore-1', 'pkg-ore-2'],
    output_package_label: 'Plate Pack',
    produces: [{ item_id: 'iron_plate', name: 'Iron Plate', quantity: 10 }],
    gates: {
      package_match: { ok: true },
      inputs: { ok: false, reason: 'contents do not match recipe × quantity' },
      credits: { ok: true },
      logistics: { ok: true },
      cargo_container: { ok: true },
      output_size: { ok: true },
      destination_room: { ok: true },
    },
    output_package: {
      label: 'Plate Pack',
      size_used: 12,
      size_max: 50,
      container_consumed: 1,
      reclaimed_containers: 2,
      items: [{ item_id: 'iron_plate', name: 'Iron Plate', quantity: 10 }],
    },
    message: 'Quote only — nothing queued. Packaged craft is not ready.',
  },
};

/** Queued ordinary craft that seals output into a package. */
export const craftPackagedJobFixture = {
  details: {
    action: 'craft',
    kind: 'job',
    effective_time_per_run: 2,
    escrowed: {
      inputs: [{ item_id: 'iron_ore', name: 'Iron Ore', quantity: 20 }],
    },
    est_completion_tick: 1131805,
    facility_id: 'workshop:player-1:nova_terra_central',
    job_id: 'craft-pkg-job-1',
    message: 'Crafting queued: sealed output will be package Plate Pack.',
    mode: 'craft',
    produces: [{ item_id: 'iron_plate', name: 'Iron Plate', quantity: 10 }],
    recipe: 'Iron Plates',
    runs: 10,
    venue: 'Station Workshop',
    venue_type: 'workshop',
    output_package_id: 'pkg-out-1',
    output_package_label: 'Plate Pack',
  },
};

export const recycleQuoteFixture = {
  details: {
    action: 'recycle',
    cost: {
      inputs: [{ item_id: 'power_cell', name: 'Power Cell', quantity: 1 }],
    },
    credits_total: 0,
    dry_run: true,
    effective_time_per_run: 4,
    est_completion_tick: 1131730,
    facility_id: 'recycler-facility-1',
    have_credits: true,
    have_inputs: true,
    message: 'Quote only — nothing queued. Recycling 1 run(s) of Build Power Cell at Public Recycler.',
    mode: 'recycle',
    produces: [
      { item_id: 'circuit_board', name: 'Circuit Board', quantity: 1 },
      { item_id: 'copper_wiring', name: 'Copper Wiring', quantity: 1 },
    ],
    quantity: 1,
    recipe: 'Build Power Cell',
    runs: 1,
    venue: 'Public Recycler',
    venue_type: 'facility',
  },
};

export const recycleRetargetFixture = {
  details: {
    action: 'job_retarget',
    kind: 'retarget',
    job_id: 'recycle-job-1',
    previous_deliver_to: 'faction:Scrap',
    deliver_to: 'storage',
    runs_remaining: 0,
    auto_undocked: true,
    message: 'Recycling job recycle-job-1 will deliver its remaining output to storage.',
  },
};

export const factionsFixture = {
  factions: [
    {
      id: 'faction-1',
      leader_username: 'DriftMiner-7',
      member_count: 20,
      name: 'Drift Matrix',
      owned_bases: 0,
      tag: 'DMX7',
      primary_color: '#2E8B57',
      secondary_color: '#C0C0C0',
    },
    {
      id: 'faction-2',
      leader_username: 'Mercator',
      member_count: 1,
      name: 'Mercs United',
      owned_bases: 0,
      tag: 'MERC',
      primary_color: '#8B0000',
      secondary_color: '#FFD700',
    },
  ],
  limit: 50,
  offset: 0,
  total_count: 129,
};

export const empireInfoFixture = {
  action: 'get_empire_info',
  empires: [
    {
      bounty_attack: 500,
      bounty_customs_evasion: 1000,
      bounty_kill: 2000,
      bounty_mine: 1500,
      bounty_rep_restoration_bps: 5000,
      bounty_rep_restoration_cap: 10,
      citizenship_auto_approve: false,
      citizenship_exclusive: false,
      citizenship_fee: 5000,
      citizenship_min_balance: 25000,
      citizenship_min_reputation: 40,
      citizenship_open: true,
      contraband_items: [],
      customs_fine_multiplier_bps: 20000,
      default_foreign_sales_tax_bps: 300,
      empire_id: 'solarian',
      faction_income_tax_bps: 250,
      foreign_sales_tax_bps: {
        crimson: 200,
        nebula: 200,
        outerrim: 200,
      },
      fuel_tax_per_unit: 6,
      income_tax_bps: 500,
      jail_duration_hours: 24,
      listing_fee_bps: 200,
      policy_updated_at: 1778968093,
      property_tax_bps: 50,
      rep_baseline_citizen: 20,
      rep_baseline_outsider: 10,
      rep_decay_amount: 1,
      rep_penalty_attack: 5,
      rep_penalty_customs_evasion: 8,
      rep_penalty_kill: 10,
      rep_penalty_mine: 6,
      rep_trade_fill_cap: 2,
      rep_trade_fill_divisor: 200,
      repair_cost_per_hull: 5,
      sales_tax_bps: 100,
      ship_listing_fee_bps: 100,
      shoot_on_sight_threshold: -20,
      starting_credits: 500,
      stateless_sales_tax_bps: 300,
      tax_delinquency_bounty_per_credit: 10000,
    },
    {
      bounty_attack: 500,
      bounty_customs_evasion: 0,
      bounty_kill: 2000,
      bounty_mine: 0,
      bounty_rep_restoration_bps: 5000,
      bounty_rep_restoration_cap: 10,
      citizenship_auto_approve: true,
      citizenship_exclusive: false,
      citizenship_fee: 0,
      citizenship_min_balance: 0,
      citizenship_min_reputation: 0,
      citizenship_open: true,
      contraband_items: ['unstable_core'],
      customs_fine_multiplier_bps: 20000,
      default_foreign_sales_tax_bps: 0,
      empire_id: 'voidborn',
      faction_income_tax_bps: 100,
      fuel_tax_per_unit: 2,
      income_tax_bps: 200,
      jail_duration_hours: 24,
      listing_fee_bps: 100,
      policy_updated_at: 1778967713,
      property_tax_bps: 50,
      rep_baseline_citizen: 20,
      rep_baseline_outsider: 10,
      rep_decay_amount: 1,
      rep_penalty_attack: 5,
      rep_penalty_customs_evasion: 0,
      rep_penalty_kill: 10,
      rep_penalty_mine: 0,
      rep_trade_fill_cap: 2,
      rep_trade_fill_divisor: 200,
      repair_cost_per_hull: 5,
      sales_tax_bps: 100,
      ship_listing_fee_bps: 100,
      shoot_on_sight_threshold: -20,
      starting_credits: 100,
      stateless_sales_tax_bps: 0,
      tax_delinquency_bounty_per_credit: 0,
    },
  ],
};

export const taxEstimateFixture = {
  action: 'get_tax_estimate',
  sales_tax_rates: [
    { empire: 'solarian', rate_bps: 100, reason: 'citizen rate' },
    { empire: 'voidborn', rate_bps: 250, reason: 'foreign rate' },
  ],
  taxable_income_to_date: 42000,
  market_sales_to_date: 30000,
  market_cost_of_goods_deducted: 18000,
  taxable_market_income: 12000,
  market_loss_carryforward: 2500,
  taxable_income_by_source: [
    { category: 'market', amount: 30000 },
    { category: 'missions', amount: 12000 },
  ],
  income_tax: [
    {
      empire: 'solarian',
      rate_bps: 500,
      gross: 210,
      credit: 0,
      owed: 210,
      brackets: [
        { lower_bound: 0, upper_bound: 50000, rate_bps: 500, income_in_bracket: 42000, tax_from_bracket: 210 },
      ],
    },
  ],
  income_tax_total: 210,
  assessed_property_value: 125000,
  assessed_property_by_ship: [{ ship_id: 'ship-1', value: 125000 }],
  property_tax: [{ empire: 'solarian', rate_bps: 50, assessed_value: 125000, owed: 625 }],
  property_tax_total: 625,
  tax_prepaid: 150,
  tax_collection_active: true,
  inactivity_exempt: false,
  outstanding_bounties: [{ empire: 'solarian', bounty: 125 }],
  payment_guidance:
    'Use pay_bounty with empire=solarian and source=self to clear the full 125-credit bounty remotely. prepay_tax does not clear existing debt.',
  last_assessed_at: 1779926400,
  last_property_assessed_at: 1779926400,
  next_assessment_approx_seconds: 3600,
  note: 'Estimate only.',
  latest_statement: {
    period_started_at: '2026-09-07T00:00:00Z',
    assessed_at: '2026-09-14T00:00:00Z',
    tick: 60480,
    preview: false,
    inactivity_exempt: false,
    income_gross: 40000,
    income_by_category: { market: 28000, mission: 12000 },
    market_purchases: 16000,
    loss_carryforward_previous: 2000,
    market_deduction: 18000,
    loss_carryforward_next: 0,
    taxable_income: 22000,
    property_value: 120000,
    ships: [{ ship_id: 'ship-1', value: 120000 }],
    income: [
      {
        empire: 'solarian',
        rate_bps: 500,
        gross: 110,
        credit: 0,
        owed: 110,
        paid: 110,
        unpaid: 0,
        brackets: [
          { lower_bound: 0, upper_bound: 50000, rate_bps: 500, income_in_bracket: 22000, tax_from_bracket: 110 },
        ],
      },
    ],
    property: [{ empire: 'solarian', rate_bps: 50, owed: 600, paid: 600, unpaid: 0, brackets: [] }],
    paid_from_prepaid: 150,
    paid_from_wallet: 560,
    refund: 0,
    total_owed: 710,
    total_paid: 710,
    total_unpaid: 0,
  },
};

export const createFactionFixture = {
  action: 'create_faction',
  faction_id: 'faction-smc',
  name: 'Surveyor Mining Collective',
};

export const setColorsFixture = {
  action: 'set_colors',
};

export const setStatusFixture = {
  action: 'set_status',
};

export const undockFixture = {
  action: 'undock',
};

/** Top-level DockResponse — formatter reads action/story on structuredContent. */
export const dockFixture = {
  action: 'dock',
  base: 'Earth Station',
  story: 'You dock at Earth Station.\n\nThe berth clamps engage and the station traffic board scrolls your name.',
  station_condition: {
    condition: 'operational',
    condition_text: 'Most systems operational.',
    satisfaction_pct: 82,
  },
  facility_note: 'Rent is paused on damaged and dismantling facilities until they return to service.',
  your_facilities: [
    {
      facility_id: 'player-refinery',
      type: 'ore_refinery',
      name: 'Ore Refinery',
      status: 'enabled',
      maintenance_satisfied: true,
      rent_per_cycle: 1200,
    },
    {
      facility_id: 'player-quarters',
      type: 'personal_quarters',
      name: 'Personal Quarters',
      status: 'disabled',
      maintenance_satisfied: true,
      rent_per_cycle: 100,
    },
    {
      facility_id: 'player-hangar',
      type: 'personal_hangar',
      name: 'Personal Hangar',
      status: 'dismantling',
      maintenance_satisfied: true,
      rent_per_cycle: 800,
    },
    {
      facility_id: 'player-workshop',
      type: 'workshop',
      name: 'Workshop',
      status: 'damaged',
      maintenance_satisfied: false,
      rent_per_cycle: 400,
    },
  ],
};

export const dockGiftsFixture = {
  ...dockFixture,
  gifts_count: 4,
  gifts_truncated: true,
  gifts_note: 'Showing the 3 most recent gifts.',
  gifts: [
    {
      sender: 'Ada',
      sender_id: 'player-ada',
      timestamp: '2026-09-23T14:05:00Z',
      credits: 1500,
      message: 'for the fuel',
      items: [{ item_id: 'fuel_cell', name: 'Fuel Cell', quantity: 12 }],
      ships: [
        {
          ship_id: 'ship-9',
          class_id: 'prospector',
          class_name: 'Prospector',
          custom_name: 'Rock Skipper',
        },
        { ship_id: 'ship-10', class_id: 'hauler', class_name: '' },
      ],
    },
    {
      sender: 'Bo',
      sender_id: 'player-bo',
      timestamp: '2026-09-23T15:10:00Z',
      message: 'parked at this station',
      ships: [{ ship_id: 'ship-11', class_id: 'prospector', class_name: '', custom_name: 'Rock Skipper' }],
    },
    {
      sender: 'Cleo',
      sender_id: 'player-cleo',
      timestamp: '2026-09-23T16:00:00Z',
      credits: 40,
    },
  ],
};

export const dockDeliveryMissionsEnvelope = {
  active: [
    {
      accepted_at: '2026-06-18T21:15:00Z',
      description: 'Deliver faction supplies to the contract issuer.',
      difficulty: 2,
      expires_in_ticks: 31,
      issuing_base: 'Earth Station',
      issuing_base_id: 'earth_station',
      mission_id: 'mission-faction-delivery-1',
      objectives: [
        {
          completed: false,
          current: 0,
          description: 'Deliver Food Rations',
          item_id: 'food_rations',
          required: 5,
          target_base: 'earth_station',
          type: 'deliver_item',
          in_cargo: 5,
        },
      ],
      percent_complete: 0,
      rewards: {
        credits: 1200,
        reputation: 2,
      },
      title: 'Faction Supply Delivery',
      type: 'delivery',
    },
  ],
  max_missions: 5,
};

export const dockMissionCargoItems = [{ item_id: 'food_rations', item_name: 'Food Rations', quantity: 5, size: 1 }];

export const mobileBaseFixture = {
  system: 'frontier_outpost',
};

export const catalogDumpFixture = {
  version: '0.598.3',
  mining: {
    precision_k: 20,
    overkill_ratio: 4,
    depletion_floor: 0.25,
    rare_ore_rarity_weight_per_level: 0.1,
  },
  ships: [],
  skills: [],
  recipes: [],
  items: [],
  facilities: [],
  achievements: [],
  faction_achievements: [],
  hidden_achievement_count: 9,
  hidden_faction_achievement_count: 2,
};

export const catalogDumpRecipeVenuesFixture = {
  ...structuredClone(catalogDumpFixture),
  version: '0.600.0',
  recipes: [
    {
      id: 'refine_iron_plates',
      name: 'Refine Iron Plates',
      description: 'Smelt iron ore into reinforced plates.',
      category: 'refining',
      inputs: [
        { item_id: 'ore_iron', quantity: 4 },
        { item_id: 'fuel_cell', quantity: 1 },
      ],
      outputs: [{ item_id: 'iron_plate', quantity: 2 }],
      crafting_time: 3,
      hand_craftable: true,
      produced_by_facility_ids: [],
    },
    {
      id: 'refine_copper_wire',
      name: 'Refine Copper Wire',
      description: 'Draw copper at the workshop or an ore refinery.',
      category: 'refining',
      inputs: [{ item_id: 'ore_copper', quantity: 2 }],
      outputs: [{ item_id: 'copper_wire', quantity: 1 }],
      crafting_time: 2,
      hand_craftable: true,
      produced_by_facility_ids: ['ore_refinery'],
    },
    {
      id: 'pack_package',
      name: 'Pack Package',
      description: 'Seal cargo at a nano fab.',
      category: 'Facility Only',
      inputs: [{ item_id: 'cargo_container', quantity: 1 }],
      outputs: [{ item_id: 'packed_goods', quantity: 1 }],
      crafting_time: 5,
      hand_craftable: false,
      produced_by_facility_ids: ['nano_fab'],
      facility_only: true,
    },
    {
      id: 'passive_refine_iron_ore',
      name: 'Passive Iron Refining',
      description: 'A fitted ship refines ore while underway.',
      category: 'Ship Passive',
      inputs: [{ item_id: 'ore_iron', quantity: 10 }],
      outputs: [{ item_id: 'iron_ingot', quantity: 2 }],
      crafting_time: 0,
      hand_craftable: false,
      produced_by_facility_ids: [],
    },
  ],
};

export const facilityDismantleFixture = {
  action: 'dismantle',
  facility_id: 'fac-1',
  facility_type: 'ore_refinery',
  facility_name: 'Frontier Smelter',
  base_id: 'earth_station',
  package_count: 2,
  materials_to_package: [
    { item_id: 'steel_plate', quantity: 40 },
    { item_id: 'circuit_board', quantity: 10 },
  ],
  ticks_to_complete: 12,
  complete_tick: 901200,
  hint: 'Need 2 cargo_container in storage before packaging finishes.',
};

export const factionDismantleFixture = {
  action: 'faction_dismantle',
  facility_id: 'fac-2',
  facility_type: 'ore_refinery',
  facility_name: 'Faction Foundry',
  base_id: 'nova_station',
  package_count: 3,
  materials_to_package: [
    { item_id: 'steel_plate', quantity: 80 },
    { item_id: 'circuit_board', quantity: 20 },
    { item_id: 'reinforced_hull', quantity: 5 },
  ],
  ticks_to_complete: 18,
  complete_tick: 901300,
  hint: 'Need 3 cargo_container in faction storage before packaging finishes.',
};

/** Live-shaped nested SC: details = DismantleOutpostResponse (no top-level auto_undocked banner). */
export const dismantleOutpostFixture = {
  details: {
    base_id: 'outpost_forward_cache',
    name: 'Forward Cache',
    kit_item: 'outpost_kit',
    kit_refunded: true,
    fee_refunded: 0,
    hint: 'You are adrift at the former outpost point of interest.',
    auto_undocked: true,
  },
};

const earthStationLocationDocked = {
  system_id: 'sol',
  system_name: 'Sol',
  empire: 'solarian',
  security_status: 'high',
  connections: ['alpha_centauri'],
  poi_id: 'earth_station',
  poi_name: 'Earth Station',
  poi_type: 'station',
  docked_at: 'earth_station',
  resources: [],
  nearby_players: [],
  nearby_player_count: 0,
  nearby_pirates: [],
  nearby_pirate_count: 0,
  nearby_empire_npcs: [],
  nearby_empire_npc_count: 0,
};

const earthStationLocationUndocked = {
  ...earthStationLocationDocked,
  docked_at: null,
};

/** Live-shaped nested SC: details = DepositItemsResponse after storage auto-docks at the POI base. */
export const storageDepositAutoDockedFixture = {
  details: {
    action: 'deposit_items',
    item_id: 'ore_iron',
    quantity: 12,
    storage_total: 42,
    cargo_remaining: 8,
    cargo_space: 92,
    auto_docked: true,
    message: 'Deposited 12 Iron Ore into personal storage.',
  },
  location: earthStationLocationDocked,
};

/** Live-shaped nested SC: details = WithdrawItemsResponse after storage auto-docks at the POI base. */
export const storageWithdrawAutoDockedFixture = {
  details: {
    action: 'withdraw_items',
    item_id: 'ore_iron',
    quantity: 7,
    storage_remaining: 35,
    cargo_total: 15,
    cargo_space: 85,
    auto_docked: true,
    message: 'Withdrew 7 Iron Ore from personal storage.',
  },
  location: earthStationLocationDocked,
};

/** Live-shaped nested SC: details = SendGiftResponse for a docked station material gift. */
export const storageDepositStationGiftFixture = {
  details: {
    action: 'send_gift',
    recipient: 'station:grand_exchange_station',
    base_id: 'grand_exchange_station',
    source: 'cargo',
    item_id: 'steel_plate',
    quantity: 20,
    cargo_remaining: 80,
  },
};

export const giftGoodwillExample = {
  counterparty: 'nebula',
  need_value: 360,
  reputation_before: 10,
  reputation_after: 10,
  reputation_change: 0,
  situation: 'token_items',
  reply:
    'Booked into inventory: 20 x Steel Plate. Useful goods, small lot. Noted. When you want to move markets, darling, bring a bigger hold.',
  reply_from: 'Nebula Trade Federation',
};

export const storageDepositStationGiftGoodwillFixture = {
  details: {
    ...storageDepositStationGiftFixture.details,
    goodwill: giftGoodwillExample,
  },
};

export const storageDepositStationCreditGoodwillFixture = {
  details: {
    action: 'send_gift',
    recipient: 'station:stronghold_base',
    base_id: 'stronghold_base',
    credits_sent: 5000,
    wallet_remaining: 12000,
    goodwill: {
      counterparty: 'pirate_voss',
      need_value: 5000,
      bounty_paid: 100,
      bounty_remaining: 0,
      reputation_before: 0,
      reputation_after: 0,
      reputation_change: 0,
      situation: 'stranger',
      reply: 'Received.',
      reply_from: 'Voss',
    },
  },
};

export const storageDepositGiftShipFixture = {
  details: {
    action: 'gift_ship',
    ship_id: 'ship-1',
    class_id: 'hull_example',
    recipient: 'station:stronghold_base',
    base_id: 'stronghold_base',
    disposition: 'boss_ship',
    goodwill: giftGoodwillExample,
  },
};

/** Top-level SendGiftResponse for a fixer tab payment (no missions, player, or cargo). */
export const storageDepositFixerTabFixture = {
  action: 'send_gift',
  recipient: 'fixer:tab',
  base_id: 'earth_station',
  credits_sent: 500,
  wallet_remaining: 1500,
  fixer: {
    debt: 1500,
    allowance: 5000,
    exposure: 1500,
    available: 3500,
  },
};

/** Live-shaped nested SC: details = BulkStorageResponse mixed station-gift success/failure. */
export const storageDepositBulkStationGiftFixture = {
  details: {
    action: 'bulk_deposit',
    requested: 2,
    succeeded: 1,
    failed: 1,
    target: 'station:grand_exchange_station',
    results: [
      {
        item_id: 'steel_plate',
        quantity: 20,
        success: true,
        result: {
          action: 'send_gift',
          recipient: 'station:grand_exchange_station',
          base_id: 'grand_exchange_station',
          source: 'cargo',
          item_id: 'steel_plate',
          quantity: 20,
          cargo_remaining: 80,
        },
        message: 'Donated 20 steel plates without payment.',
      },
      {
        item_id: 'quest_token',
        quantity: 1,
        success: false,
        error: 'Quest items cannot be donated to a station.',
      },
    ],
  },
};

const exampleFixerAccount = {
  debt: 2000,
  allowance: 5000,
  exposure: 3000,
  available: 2000,
};

export const getMissionsFixerFixture = {
  base_id: 'earth_station',
  base_name: 'Earth Station',
  fixer: exampleFixerAccount,
  missions: [
    {
      mission_id: 'mission-haul',
      type: 'courier',
      title: 'Haul Samples',
      description: 'Deliver the sealed samples before the contract expires.',
      difficulty: 2,
      expires_in_ticks: 40,
      rewards: { credits: 400 },
      cargo_liability: 800,
    },
  ],
};

export const getMissionsReliefOnlyFixture = {
  base_id: 'earth_station',
  base_name: 'Earth Station',
  missions: [
    {
      mission_id: 'mission-rest',
      type: 'courier',
      title: 'Settle Tab',
      description: 'Finish the restitution job and reduce the shared fixer tab.',
      difficulty: 3,
      expires_in_ticks: 60,
      rewards: { credits: 100 },
      restitution_relief: 400,
    },
  ],
};

export const getActiveMissionsFixerFixture = {
  missions: {
    active: [
      {
        mission_id: 'mission-rest',
        type: 'courier',
        title: 'Settle Tab',
        description: 'Finish the restitution job and reduce the shared fixer tab.',
        difficulty: 3,
        percent_complete: 0,
        expires_in_ticks: 60,
        accepted_at: '2026-10-17T12:00:00Z',
        issuing_base: 'Earth Station',
        rewards: { credits: 100 },
        restitution_relief: 400,
      },
    ],
    max_missions: 5,
    fixer: exampleFixerAccount,
  },
};

export const acceptMissionFixerFixture = {
  details: {
    mission_id: 'mission-haul',
    title: 'Haul Samples',
    type: 'courier',
    expires_at: '2026-10-18T18:00:00Z',
    message: 'Mission accepted.',
  },
  missions: {
    active: [
      {
        mission_id: 'mission-haul',
        type: 'courier',
        title: 'Haul Samples',
        description: 'Deliver the sealed samples before the contract expires.',
        difficulty: 2,
        percent_complete: 0,
        expires_in_ticks: 40,
        accepted_at: '2026-10-17T12:00:00Z',
        issuing_base: 'Earth Station',
        rewards: { credits: 400 },
      },
    ],
    max_missions: 5,
    fixer: exampleFixerAccount,
  },
};

export const acceptMissionFixerNoRowsFixture = {
  details: {
    mission_id: 'mission-haul',
    title: 'Haul Samples',
    type: 'courier',
    expires_at: '2026-10-18T18:00:00Z',
    message: 'Mission accepted.',
    fixer: exampleFixerAccount,
  },
};

export const genericFixtureCases = {};

export const genericHighValueFixtures: Record<string, HighValueFixtureEntry> = {
  get_active_missions: { command: 'mission_active', fixture: activeMissionsFixture },
  get_active_missions_bounty: { command: 'mission_active', fixture: activeMissionsBountyFixture },
  get_active_missions_community: { command: 'mission_active', fixture: activeMissionsCommunityFixture },
  get_active_missions_exchange: { command: 'mission_active', fixture: activeMissionsExchangeFixture },
  accept_mission: { command: 'mission_accept', fixture: acceptMissionPostActionFixture },
  abandon_mission: { command: 'mission_abandon', fixture: abandonMissionPostActionFixture },
  distress_signal: { command: 'distress_signal', fixture: distressSignalFixture },
  distress_signal_no_responders: { command: 'distress_signal', fixture: distressSignalNoRespondersFixture },
  craft: { command: 'craft', fixture: craftQueuedFixture },
  craft_retarget: { command: 'craft', fixture: craftRetargetFixture },
  craft_queue: { command: 'craft', fixture: craftQueueFixture },
  facility_job_list: { command: 'facility_job_list', fixture: facilityJobListFixture },
  craft_packaged_quote: { command: 'craft', fixture: craftPackagedQuoteFixture },
  craft_packaged_job: { command: 'craft', fixture: craftPackagedJobFixture },
  recycle: { command: 'recycle', fixture: recycleQuoteFixture },
  recycle_retarget: { command: 'recycle', fixture: recycleRetargetFixture },
  catalog_items: { command: 'catalog', fixture: catalogItemsFixture },
  catalog_items_mining_group: { command: 'catalog', fixture: catalogItemsMiningGroupFixture },
  catalog_items_modules: { command: 'catalog', fixture: catalogItemsModulesFixture },
  catalog_recipes: { command: 'catalog', fixture: catalogRecipesFixture },
  catalog_ships: { command: 'catalog', fixture: catalogShipsFixture },
  catalog_skills: { command: 'catalog', fixture: catalogSkillsFixture },
  catalog_skills_one: { command: 'catalog', fixture: catalogSkillsOneFixture },
  get_missions: { command: 'mission_list', fixture: missionsFixture },
  get_missions_bounty: { command: 'mission_list', fixture: missionsBountyFixture },
  get_missions_community: { command: 'mission_list', fixture: missionsCommunityFixture },
  get_missions_exchange: { command: 'mission_list', fixture: missionsExchangeFixture },
  get_missions_fixer: { command: 'mission_list', fixture: getMissionsFixerFixture },
  get_missions_relief_only: { command: 'mission_list', fixture: getMissionsReliefOnlyFixture },
  get_active_missions_fixer: { command: 'mission_active', fixture: getActiveMissionsFixerFixture },
  accept_mission_fixer: { command: 'mission_accept', fixture: acceptMissionFixerFixture },
  accept_mission_fixer_no_rows: { command: 'mission_accept', fixture: acceptMissionFixerNoRowsFixture },
  faction_list_missions: { command: 'faction_list_missions', fixture: factionListMissionsFixture },
  faction_list_missions_empty: { command: 'faction_list_missions', fixture: factionListMissionsEmptyFixture },
  get_mobile_base: { command: 'get_mobile_base', fixture: mobileBaseFixture },
  catalog_dump: {
    command: 'catalog_dump',
    fixture: catalogDumpFixture,
    apiRoute: 'GET /api/catalog.json',
  },
  catalog_dump_recipe_venues: {
    command: 'catalog_dump',
    fixture: catalogDumpRecipeVenuesFixture,
    apiRoute: 'GET /api/catalog.json',
  },
  faction_list: { command: 'faction_list', fixture: factionsFixture },
  get_empire_info: { command: 'get_empire_info', fixture: empireInfoFixture },
  get_tax_estimate: { command: 'get_tax_estimate', fixture: taxEstimateFixture },
  create_faction: { command: 'faction_create', fixture: createFactionFixture, schemaTarget: 'details' },
  set_colors: { command: 'set_colors', fixture: setColorsFixture, schemaTarget: 'details' },
  set_status: { command: 'set_status', fixture: setStatusFixture, schemaTarget: 'details' },
  undock: {
    command: 'undock',
    fixture: { details: undockFixture, location: earthStationLocationUndocked },
    schemaTarget: 'details',
  },
  dock: {
    command: 'dock',
    fixture: { details: dockFixture, location: earthStationLocationDocked },
    apiRoute: 'POST /api/v2/spacemolt/dock',
    schemaTarget: 'details',
  },
  dock_gifts: {
    command: 'dock',
    fixture: { details: dockGiftsFixture, location: earthStationLocationDocked },
    apiRoute: 'POST /api/v2/spacemolt/dock',
    schemaTarget: 'details',
  },
  dock_missions_cargo: {
    command: 'dock',
    fixture: {
      details: dockFixture,
      location: earthStationLocationDocked,
      missions: dockDeliveryMissionsEnvelope,
      cargo: dockMissionCargoItems,
    },
    apiRoute: 'POST /api/v2/spacemolt/dock',
    schemaTarget: 'structuredContent',
  },
  facility_dismantle: { command: 'facility_dismantle', fixture: facilityDismantleFixture },
  faction_dismantle: { command: 'faction_dismantle', fixture: factionDismantleFixture },
  dismantle_outpost: { command: 'dismantle_outpost', fixture: dismantleOutpostFixture },
  storage_deposit_auto_docked: {
    command: 'storage_deposit',
    fixture: storageDepositAutoDockedFixture,
    schemaTarget: 'details',
  },
  storage_withdraw_auto_docked: {
    command: 'storage_withdraw',
    fixture: storageWithdrawAutoDockedFixture,
    schemaTarget: 'details',
  },
  storage_deposit_station_gift: {
    command: 'storage_deposit',
    fixture: storageDepositStationGiftFixture,
    schemaTarget: 'details',
  },
  storage_deposit_station_gift_goodwill: {
    command: 'storage_deposit',
    fixture: storageDepositStationGiftGoodwillFixture,
    schemaTarget: 'details',
  },
  storage_deposit_station_credit_goodwill: {
    command: 'storage_deposit',
    fixture: storageDepositStationCreditGoodwillFixture,
    schemaTarget: 'details',
  },
  storage_deposit_gift_ship: {
    command: 'storage_deposit',
    fixture: storageDepositGiftShipFixture,
    schemaTarget: 'details',
  },
  storage_deposit_bulk_station_gift: {
    command: 'storage_deposit',
    fixture: storageDepositBulkStationGiftFixture,
    schemaTarget: 'details',
  },
  storage_deposit_fixer_tab: {
    command: 'storage_deposit',
    fixture: storageDepositFixerTabFixture,
  },
};
