import type { HighValueFixtureEntry } from './formatter-fixtures.ts';

export const browseShipsFixture = {
  base_id: 'earth_station',
  base_name: 'Earth Station',
  count: 1,
  listings: [
    {
      listing_id: 'listing-1',
      ship_id: 'ship-1',
      ship_name: 'Lucky Strike',
      class_id: 'prospector',
      price: 125000,
      scale: 1,
      tier: 2,
      category: 'Mining',
      hull: 80,
      max_hull: 100,
      shield: 20,
      seller: 'Marlowe',
      listed_at: '2026-05-29T12:00:00Z',
    },
  ],
  buy_orders: [
    {
      order_id: 'ship-order-1',
      class_id: 'prospector',
      class_name: 'Prospector',
      price: 115000,
      tax_escrow: 5750,
      buyer: 'Ibis',
      being_built: true,
    },
  ],
};

export const viewShipBuyOrdersFixture = {
  count: 1,
  orders: [
    {
      order_id: 'ship-order-1',
      base_id: 'earth_station',
      base_name: 'Earth Station',
      class_id: 'prospector',
      class_name: 'Prospector',
      price: 115000,
      tax_escrow: 5750,
      buyer: 'Ibis',
      being_built: true,
      created_at: '2026-07-03T12:00:00Z',
    },
  ],
};

export const viewMarketFixture = {
  action: 'view_market',
  base: 'Earth Station',
  base_id: 'earth_station',
  current_tick: 900690,
  categories: ['ore', 'fuel'],
  message: 'Market at Earth Station',
  items: [
    {
      item_id: 'ore_iron',
      item_name: 'Iron Ore',
      category: 'ore',
      best_buy: 15,
      best_buy_qty: 575,
      best_sell: 18,
      best_sell_qty: 15,
      buy_quantity: 1475,
      buy_price: 15,
      sell_quantity: 1015,
      sell_price: 18,
      buy_orders: [
        { price_each: 15, quantity: 500, source: 'station' },
        { price_each: 15, quantity: 75, source: 'player' },
        { price_each: 12, quantity: 900, source: 'player' },
      ],
      sell_orders: [
        { price_each: 18, quantity: 5 },
        { price_each: 18, quantity: 10 },
        { price_each: 75, quantity: 1000 },
      ],
    },
    {
      item_id: 'fuel_cell',
      item_name: 'Fuel Cell',
      category: 'fuel',
      best_buy: 0,
      best_buy_qty: 0,
      best_sell: 0,
      best_sell_qty: 0,
      buy_quantity: 0,
      buy_price: 0,
      sell_quantity: 0,
      sell_price: 0,
      buy_orders: [],
      sell_orders: [],
    },
  ],
};

export const viewMarketSingleItemFixture = {
  action: 'view_market',
  base_id: 'earth_station',
  items: [viewMarketFixture.items[0]],
};

export const subscribeMarketFixture = {
  action: 'subscribe_market',
  base_id: 'haven_exchange',
  base_name: 'Haven Exchange',
  message: 'Subscribed to market updates.',
  items: [
    {
      item_id: 'ore_iron',
      item_name: 'Iron Ore',
      category: 'ore',
      sell_orders: [{ price_each: 12, quantity: 40, source: 'station' }],
      buy_orders: [{ price_each: 9, quantity: 25 }],
    },
  ],
};

// Shared view-storage structured payload for goldens. High-value fixture cases
// (`storage` / `storage_view`) render with command identity `storage_view` (flat
// group key; UX is `storage view`). Table body should stay visually stable across
// that identity change; machine formats may include the command name in metadata.
export const storageFixture = {
  action: 'view_storage',
  base_id: 'earth_station',
  hint: '12 items in storage at earth_station',
  items: [{ item_id: 'fuel_cell', name: 'Fuel Cell', quantity: 12, size: 1 }],
  ships: [
    {
      ship_id: 'ship-1',
      class_id: 'prospector',
      class_name: 'Prospector',
      modules: 3,
      cargo_used: 10,
    },
  ],
  locations: [
    {
      base_id: 'earth_station',
      base_name: 'Earth Station',
      system: 'sol',
      system_name: 'Sol',
      item_count: 12,
      ship_count: 1,
    },
  ],
};

export const storageViewGiftsFixture = {
  ...storageFixture,
  gifts: [
    {
      sender: 'Ada',
      sender_id: 'player-ada',
      timestamp: '2026-09-23T14:05:00Z',
      credits: 1500,
      message: 'for the fuel',
      items: [{ item_id: 'fuel_cell', name: 'Fuel Cell', quantity: 12 }],
    },
    {
      sender: 'Bo',
      sender_id: 'player-bo',
      timestamp: '2026-09-23T15:10:00Z',
      ships: [
        {
          ship_id: 'ship-9',
          class_id: 'prospector',
          class_name: 'Prospector',
          custom_name: 'Rock Skipper',
        },
      ],
    },
    {
      sender: 'Cleo',
      sender_id: 'player-cleo',
      timestamp: '2026-09-23T16:00:00Z',
      credits: 40,
    },
  ],
};

export const storageViewUndockedFixture = {
  action: 'view_storage',
  base_id: '',
  hint: 'Holdings at 2 stations',
  items: [],
  ships: [],
  locations: [
    {
      base_id: 'earth_station',
      base_name: 'Earth Station',
      system: 'sol',
      system_name: 'Sol',
      item_count: 12,
      ship_count: 1,
    },
    {
      base_id: 'nova_terra_central',
      base_name: 'Nova Terra Central',
      system: 'sirius',
      system_name: 'Sirius',
      item_count: 3,
      ship_count: 0,
    },
  ],
};

export const marketOrdersFixture = {
  action: 'view_orders',
  base: 'Earth Station',
  scope: 'personal',
  orders: [
    {
      order_id: 'order-1',
      order_type: 'limit',
      side: 'buy',
      item_id: 'ore_iron',
      item_name: 'Iron Ore',
      quantity: 100,
      remaining: 75,
      filled_quantity: 25,
      price_each: 12,
      listing_fee: 25,
      created_at: '2026-05-29T00:00:00Z',
    },
  ],
  total: 1,
  page: 1,
  page_size: 20,
  total_pages: 1,
  has_more: false,
  hint: 'Showing personal market orders.',
  sort_by: 'newest',
};

export const buyFixture = {
  details: {
    action: 'buy',
    item: 'Fuel Cell',
    item_id: 'fuel_cell',
    quantity: 10,
    total_cost: 21,
    unfilled: 3,
    delivered_to_cargo: 7,
    fills: [
      { quantity: 4, price_each: 3, subtotal: 12, source: 'station' },
      { quantity: 3, price_each: 3, subtotal: 9, source: 'player' },
    ],
    auto_listed: {
      order_id: 'auto-buy-1',
      quantity: 3,
      price_each: 4,
      escrow: 12,
      listing_fee: 1,
    },
    level_up: false,
    message: 'Bought items.',
  },
};

export const sellFixture = {
  details: {
    action: 'sell',
    item: 'Iron Ore',
    item_id: 'ore_iron',
    quantity_sold: 6,
    total_earned: 90,
    unsold: 4,
    from_cargo: 5,
    from_storage: 1,
    fills: [
      { quantity: 5, price_each: 15, subtotal: 75, source: 'station' },
      { quantity: 1, price_each: 15, subtotal: 15, source: 'player' },
    ],
    auto_listed: {
      order_id: 'auto-sell-1',
      quantity: 4,
      price_each: 20,
      listing_fee: 2,
    },
    level_up: false,
    message: 'Sold items.',
  },
};

export const createSellOrderFixture = {
  details: {
    action: 'create_sell_order',
    from_storage: 1,
    item: 'Nickel Ore',
    item_id: 'nickel_ore',
    quantity: 1,
    price_each: 999999,
    listing_fee: 10000,
    order_id: 'order-sell-1',
    message: 'Sell order created. 1x Nickel Ore listed at 999999 credits each. Listing fee: 10000 credits.',
  },
};

export const createSellOrderBulkFixture = {
  details: {
    action: 'create_sell_order',
    mode: 'bulk',
    kind: 'bulk',
    results: [
      {
        index: 0,
        success: true,
        item: 'Void Salt',
        item_id: 'void_salt',
        quantity: 20,
        price_each: 500,
        quantity_filled: 20,
        quantity_listed: 0,
        total_earned: 10000,
        listing_fee: 100,
        order_id: 'order-salt-1',
        smuggling_xp: 50,
        smuggling_level_up: true,
        from_cargo: 20,
        message: 'Created sell order.',
        fills: [{ quantity: 20, price_each: 500, subtotal: 10000, counterparty: 'Mara' }],
      },
      {
        index: 1,
        success: true,
        item: 'Iron Ore',
        item_id: 'ore_iron',
        quantity: 10,
        price_each: 15,
        quantity_filled: 0,
        quantity_listed: 10,
        listing_fee: 2,
        order_id: 'order-iron-1',
      },
      {
        index: 2,
        success: false,
        item: 'Fuel',
        item_id: 'fuel',
        quantity: 4,
        price_each: 3,
        error_code: 'insufficient_items',
        error: 'Not enough Fuel.',
      },
    ],
    summary: { total: 3, succeeded: 2, failed: 1 },
  },
  player: { username: 'Marlowe', credits: 198040 },
  ship: { id: 'ship-wayfarer', name: 'Wayfarer', cargo_used: 0, cargo_capacity: 500 },
  cargo: [],
};

export const createBuyOrderFixture = {
  details: {
    action: 'create_buy_order',
    item: 'Nickel Ore',
    item_id: 'nickel_ore',
    quantity: 1,
    price_each: 1,
    total_escrowed: 1,
    remaining_escrowed: 1,
    listing_fee: 1,
    order_id: 'order-buy-1',
    message:
      'Buy order created. Offering 1 credits each for 1x Nickel Ore. 1 credits escrowed. Listing fee: 1 credits.',
  },
};

export const factionCreateBuyOrderFixture = {
  details: {
    action: 'create_buy_order',
    kind: 'single',
    order_id: 'faction-buy-1',
    faction_id: 'faction-1',
    faction_tag: 'MOLT',
    item: 'Nickel Ore',
    item_id: 'nickel_ore',
    quantity: 25,
    price_each: 2,
    quantity_filled: 0,
    quantity_listed: 25,
    total_spent: 0,
    total_escrowed: 50,
    listing_fee: 1,
    message: 'Created faction buy order.',
  },
};

export const factionCreateSellOrderFixture = {
  details: {
    action: 'create_sell_order',
    kind: 'single',
    order_id: 'faction-sell-1',
    faction_id: 'faction-1',
    faction_tag: 'MOLT',
    item: 'Nickel Ore',
    item_id: 'nickel_ore',
    quantity: 25,
    price_each: 4,
    quantity_filled: 10,
    quantity_listed: 15,
    total_earned: 40,
    listing_fee: 2,
    message: 'Created faction sell order.',
  },
};

export const createBuyOrderBulkFixture = {
  details: {
    action: 'create_buy_order',
    mode: 'bulk',
    kind: 'bulk',
    results: [
      {
        index: 0,
        success: true,
        item: 'Nickel Ore',
        item_id: 'nickel_ore',
        quantity: 25,
        price_each: 2,
        quantity_filled: 10,
        quantity_listed: 15,
        total_spent: 20,
        total_escrowed: 30,
        escrow_refunded: 0,
        listing_fee: 1,
        order_id: 'order-buy-1',
        remaining_escrowed: 30,
        message: 'Created buy order.',
      },
      {
        index: 1,
        success: false,
        item: 'Fuel',
        item_id: 'fuel',
        quantity: 4,
        price_each: 3,
        error_code: 'insufficient_credits',
        error: 'Not enough credits.',
      },
    ],
    summary: { total: 2, succeeded: 1, failed: 1 },
  },
  player: { username: 'Marlowe', credits: 198000 },
  ship: { id: 'ship-wayfarer', name: 'Wayfarer', cargo_used: 0, cargo_capacity: 500 },
  cargo: [],
};

export const factionCreateBuyOrderBulkFixture = {
  details: {
    action: 'faction_create_buy_order',
    mode: 'bulk',
    kind: 'bulk',
    results: [
      {
        index: 0,
        success: true,
        item: 'Nickel Ore',
        item_id: 'nickel_ore',
        quantity: 25,
        price_each: 2,
        quantity_filled: 0,
        quantity_listed: 25,
        total_spent: 0,
        total_escrowed: 50,
        escrow_refunded: 0,
        listing_fee: 1,
        bucket: 'Procurement',
        consolidated: false,
        order_id: 'faction-buy-bulk-1',
        message: 'Created faction buy order.',
      },
      {
        index: 1,
        success: false,
        item: 'Fuel Cell',
        item_id: 'fuel_cell',
        quantity: 100,
        price_each: 20,
        error_code: 'listing_limit_reached',
        error: 'The faction listing limit has been reached.',
      },
    ],
    summary: { total: 2, succeeded: 1, failed: 1 },
  },
  player: { username: 'Marlowe', credits: 198000 },
  ship: { id: 'ship-wayfarer', name: 'Wayfarer', cargo_used: 0, cargo_capacity: 500 },
  cargo: [],
};

export const factionCreateSellOrderBulkFixture = {
  details: {
    action: 'faction_create_sell_order',
    mode: 'bulk',
    kind: 'bulk',
    results: [
      {
        index: 0,
        success: false,
        item: 'Steel Plate',
        item_id: 'steel_plate',
        quantity: 10,
        price_each: 40,
        error_code: 'insufficient_storage',
        error: 'Faction storage does not contain enough Steel Plate.',
      },
      {
        index: 1,
        success: true,
        item: 'Nickel Ore',
        item_id: 'nickel_ore',
        quantity: 25,
        price_each: 4,
        quantity_filled: 10,
        quantity_listed: 15,
        total_earned: 40,
        listing_fee: 2,
        bucket: 'Sales',
        consolidated: true,
        order_id: 'faction-sell-bulk-1',
        message: 'Created faction sell order.',
      },
    ],
    summary: { total: 2, succeeded: 1, failed: 1 },
  },
  player: { username: 'Marlowe', credits: 198040 },
  ship: { id: 'ship-wayfarer', name: 'Wayfarer', cargo_used: 0, cargo_capacity: 500 },
  cargo: [],
};

export const commissionStatusFixture = {
  commissions: [
    {
      commission_id: 'commission-1',
      ship_class_id: 'prospector',
      ship_name: 'Lucky Strike',
      status: 'building',
      base_name: 'Earth Station',
      ticks_remaining: 12,
      materials_provided: true,
      bare_hull: false,
    },
  ],
  count: 1,
};

export const emptyCommissionStatusFixture = {
  commissions: [],
  count: 0,
};

export const commissionStatusSourcingFixture = {
  commissions: [
    {
      commission_id: 'commission-2',
      ship_class_id: 'viper',
      ship_name: 'Bare Fang',
      status: 'pending',
      base_id: 'earth_station',
      base_name: 'Earth Station',
      ticks_remaining: 48,
      materials_provided: false,
      bare_hull: true,
      source_missing_materials: true,
      required_materials: { circuit_board: 20, hull_plate: 40 },
      materials_initially_supplied: { hull_plate: 40 },
      materials_gathered: { hull_plate: 40, circuit_board: 5 },
    },
  ],
  count: 1,
};

// credits_only = material + labor + yard + tax; provide_materials = labor + yard + tax;
// partial_sourcing = labor + yard + tax + sourcing
export const commissionQuoteFixture = {
  message: 'Commission quote ready.',
  ship_class: 'prospector',
  ship_name: 'Lucky Strike',
  can_commission: true,
  credits_only_total: 127500,
  provide_materials_total: 57500,
  credits_only_available: true,
  can_afford_credits_only: true,
  can_afford_provide_materials: true,
  can_afford_partial_sourcing: true,
  bare_hull: false,
  source_missing_materials: true,
  faction_funded_only: false,
  material_cost: 70000,
  labor_cost: 40000,
  yard_margin: 15000,
  sales_tax: 2500,
  sourcing_material_cost: 18000,
  partial_sourcing_total: 75500,
  build_time: 48,
  player_credits: 200000,
  shipyard_tier_here: 2,
  shipyard_tier_required: 1,
  blockers: [],
  build_materials: [
    { item_id: 'hull_plate', name: 'Hull Plate', quantity: 40, size: 2 },
    { item_id: 'circuit_board', name: 'Circuit Board', quantity: 20, size: 1 },
  ],
  materials_supplied: [{ item_id: 'hull_plate', name: 'Hull Plate', quantity: 40, size: 2 }],
  materials_to_source: [{ item_id: 'circuit_board', name: 'Circuit Board', quantity: 20, size: 1 }],
};

export const commissionQuoteCreditsOnlyFixture = {
  message: 'Commission quote ready.',
  ship_class: 'prospector',
  ship_name: 'Prospector',
  can_commission: true,
  credits_only_total: 125000,
  provide_materials_total: 45000,
  credits_only_available: true,
  can_afford_credits_only: true,
  can_afford_provide_materials: true,
  can_afford_partial_sourcing: false,
  bare_hull: false,
  source_missing_materials: false,
  material_cost: 70000,
  labor_cost: 40000,
  yard_margin: 15000,
  build_time: 48,
  player_credits: 200000,
  shipyard_tier_here: 2,
  shipyard_tier_required: 1,
  blockers: [],
  build_materials: [
    { item_id: 'hull_plate', name: 'Hull Plate', quantity: 40, size: 2 },
    { item_id: 'circuit_board', name: 'Circuit Board', quantity: 20, size: 1 },
  ],
};

export const commissionShipDetailsFixture = {
  message: 'Commission created.',
  commission_id: 'commission-1',
  ship_class: 'prospector',
  ship_name: 'Lucky Strike',
  status: 'pending',
  credits_paid: 16700,
  credits_left: 5000,
  bare_hull: false,
  source_missing_materials: true,
  build_time: 18,
  labor_cost: 3000,
  material_cost: 8000,
  sourcing_material_cost: 4000,
  yard_margin: 1500,
  sales_tax: 200,
  materials_supplied: [{ item_id: 'hull_plate', name: 'Hull Plate', quantity: 40, size: 2 }],
  materials_to_source: [{ item_id: 'circuit_board', name: 'Circuit Board', quantity: 20, size: 1 }],
  auto_docked: true,
  auto_undocked: false,
};

export const commissionShipFixture = {
  details: { ...commissionShipDetailsFixture },
  player: { username: 'Marlowe', credits: 5000 },
};

export const commissionShipCreditsOnlyFixture = {
  details: {
    message: 'Commission created.',
    commission_id: 'commission-1',
    ship_class: 'prospector',
    ship_name: 'Prospector',
    status: 'pending',
    credits_paid: 15000,
    credits_left: 5000,
    bare_hull: false,
    source_missing_materials: false,
    build_time: 18,
    labor_cost: 3000,
    material_cost: 12000,
  },
  player: { username: 'Marlowe', credits: 5000 },
};

export const supplyCommissionFixture = {
  message: 'Materials supplied.',
  commission_id: 'commission-1',
  commission_status: 'pending',
  item_id: 'nanite_hull_coating',
  item_name: 'Nanite Hull Coating',
  supplied: 1,
  all_sourced: false,
  credits: 5000,
  materials: [
    { item_id: 'steel_plate', name: 'Steel Plate', needed: 12, gathered: 12, complete: true },
    { item_id: 'nanite_hull_coating', name: 'Nanite Hull Coating', needed: 1, gathered: 0, complete: false },
  ],
};

// player.credits stays off the receipt. credits_total is the only wallet line.
export const cancelCommissionFixture = {
  details: {
    message: '  Commission cancelled.  ',
    refund: 0,
    refunded_to: 'Voidborn Collective',
    credits_total: 0,
    materials_returned: [
      { name: 'Hull Plate', item_id: 'steel_plate', quantity: 0, size: 4 },
      { item_id: 'circuit_board', quantity: 12 },
    ],
    materials_note: 'Returned to station storage.',
  },
  player: { username: 'caller', credits: 99999 },
};

export const insuranceQuoteFixture = {
  message: 'Quote calculated from galaxy-wide loss statistics.',
  notice: 'Recent deaths dominate pricing.',
  quote: {
    fitted_value: 85000,
    coverage: 85000,
    premium: 1200,
    risk_score: 0.014,
    refused: false,
    expires_in: '7 days',
    factors: [
      { name: 'Recent deaths', multiplier: 1.4, detail: 'One loss in the last 7 days' },
      { name: 'Market adjustment', multiplier: 0.95, detail: 'Galaxy loss rate is slightly below baseline' },
    ],
  },
};

export const viewInsuranceFixture = {
  message: 'Active insurance policies.',
  policies: [
    {
      policy_id: 'policy-1',
      ship_class: 'prospector',
      coverage: 85000,
      premium: 1200,
      risk_score: 0.014,
      expires_at: '2026-07-21T12:00:00Z',
      self_destruct_excluded: true,
      risk_factors: [{ name: 'Recent deaths', multiplier: 1.4, detail: 'One loss in the last 7 days' }],
    },
  ],
};

export const intelFixture = {
  entries: [
    {
      base_id: 'earth_station',
      station_name: 'Earth',
      system_id: 'sol',
      submitted_by: 'player-ibis',
      submitter_name: 'Ibis',
      submitted_at_tick: 12050,
      items: [
        {
          item_id: 'fuel_cell',
          item_name: 'Fuel Cell',
          best_buy: 25,
          best_sell: 31,
          buy_volume: 140,
          sell_volume: 80,
        },
      ],
    },
  ],
  intel_level: 2,
  showing: 1,
  total: 1,
};

export const factionQueryIntelFixture = {
  count: 1,
  current_tick: 900690,
  intel_level: 2,
  message: 'Showing intel for 1 system',
  total: 1,
  entries: [
    {
      system_id: 'sol',
      name: 'Sol',
      empire: 'solarian',
      police_level: 3,
      submitted_at_tick: 900685,
      submitted_by: 'p-123',
      submitter_name: 'Marlowe',
      pois: [
        {
          id: 'sol_gas_cloud',
          type: 'gas_cloud',
          name: 'Sol Gas Cloud',
          deep_core: true,
          position: { x: 12, y: -4 },
          resources: [
            {
              resource_id: 'hydrogen_gas',
              richness: 4,
              remaining: 500,
              max_remaining: 1000,
              // API: 0 = full, 100 = empty; 500/1000 remaining → 50% depleted
              depletion_percent: 50,
              remaining_display: '500 units',
            },
            {
              id: null,
              resource_id: 'argon_gas',
              richness: 2,
              remaining: 200,
              max_remaining: 500,
              // API: 0 = full, 100 = empty; 200/500 remaining → 60% depleted
              depletion_percent: 60,
              remaining_display: '200 units',
            },
          ],
        },
      ],
    },
  ],
};

export const marketListingsFixture = {
  listings: [
    {
      listing_id: 'listing-1',
      item_id: 'ore_iron',
      quantity: 100,
      price_each: 15,
      seller_name: 'Marlowe',
    },
  ],
};

export const tradeOffersFixture = {
  incoming: [],
  outgoing: [
    {
      trade_id: 'trade-1',
      offerer_name: 'BuyerBob',
      target_name: 'Marlowe',
      offer_items: [{ item_id: 'ore_iron', quantity: 50 }],
      request_items: [{ item_id: 'fuel_cell', quantity: 3 }],
      offer_credits: 0,
      request_credits: 120,
      expires_at: '2026-06-26T00:00:00Z',
    },
  ],
};

export const analyzeMarketFixture = {
  insights: [
    {
      category: 'arbitrage',
      item: 'Iron Ore',
      item_id: 'iron_ore',
      message: 'Buy here, sell at Mars',
      priority: 5,
    },
    {
      category: 'demand',
      item: 'Fuel Cell',
      item_id: 'fuel_cell',
      message: 'Station is buying fuel above regional average',
      priority: 1,
    },
  ],
  skill_level: 4,
  station: 'Earth Station',
  message: 'Top insights at Earth Station',
};

export const emptyAnalyzeMarketFixture = {
  insights: [],
  skill_level: 4,
  station: 'Earth Station',
  message: 'No insights at Earth Station',
};

export const marketFixtureCases = {
  analyze_market: { command: 'market_analyze', fixture: analyzeMarketFixture },
  create_sell_order: { command: 'market_create_sell_order', fixture: createSellOrderFixture },
  view_market: { command: 'market_view', fixture: viewMarketFixture },
  storage: { command: 'storage_view', fixture: storageFixture },
  market_orders: { command: 'market_orders', fixture: marketOrdersFixture },
  intel: { command: 'faction_query_trade_intel', fixture: intelFixture },
  faction_query_intel: { command: 'faction_query_intel', fixture: factionQueryIntelFixture },
};

export const marketHighValueFixtures: Record<string, HighValueFixtureEntry> = {
  analyze_market: { command: 'market_analyze', fixture: analyzeMarketFixture },
  analyze_market_empty: { command: 'market_analyze', fixture: emptyAnalyzeMarketFixture },
  browse_ships: { command: 'ship_market_browse', fixture: browseShipsFixture },
  view_ship_buy_orders: { command: 'ship_market_buy_orders', fixture: viewShipBuyOrdersFixture },
  buy: { command: 'buy', fixture: buyFixture },
  sell: { command: 'sell', fixture: sellFixture },
  create_buy_order: { command: 'market_create_buy_order', fixture: createBuyOrderFixture },
  create_buy_order_bulk: {
    command: 'market_create_buy_order',
    fixture: createBuyOrderBulkFixture,
    apiRoute: 'POST /api/v2/spacemolt_market/create_buy_order',
    schemaTarget: 'details',
  },
  create_sell_order: { command: 'market_create_sell_order', fixture: createSellOrderFixture },
  create_sell_order_bulk: {
    command: 'market_create_sell_order',
    fixture: createSellOrderBulkFixture,
    apiRoute: 'POST /api/v2/spacemolt_market/create_sell_order',
    schemaTarget: 'details',
  },
  subscribe_market: { command: 'market_subscribe', fixture: subscribeMarketFixture },
  view_market: { command: 'market_view', fixture: viewMarketFixture },
  // Case id `storage` kept for golden path stability; command is storage_view.
  storage: { command: 'storage_view', fixture: storageFixture, apiRoute: 'POST /api/v2/spacemolt_storage/view' },
  view_orders: { command: 'market_orders', fixture: marketOrdersFixture },
  commission_status: { command: 'commission_status', fixture: commissionStatusFixture },
  commission_status_empty: { command: 'commission_status', fixture: emptyCommissionStatusFixture },
  commission_status_sourcing: { command: 'commission_status', fixture: commissionStatusSourcingFixture },
  commission_quote: { command: 'commission_quote', fixture: commissionQuoteFixture },
  commission_quote_credits_only: {
    command: 'commission_quote',
    fixture: commissionQuoteCreditsOnlyFixture,
  },
  commission_ship: {
    command: 'commission_ship',
    fixture: commissionShipFixture,
    schemaTarget: 'details',
  },
  commission_ship_credits_only: {
    command: 'commission_ship',
    fixture: commissionShipCreditsOnlyFixture,
    schemaTarget: 'details',
  },
  supply_commission: { command: 'commission_supply', fixture: supplyCommissionFixture, schemaTarget: 'details' },
  cancel_commission: {
    command: 'commission_cancel',
    fixture: cancelCommissionFixture,
    schemaTarget: 'details',
  },
  get_insurance_quote: { command: 'get_insurance_quote', fixture: insuranceQuoteFixture },
  view_insurance: { command: 'view_insurance', fixture: viewInsuranceFixture },
  // gifts: [] is the human Gifts: none lock; messages: [] is schema parity only and stays unprinted.
  storage_view: {
    command: 'storage_view',
    fixture: { ...storageFixture, gifts: [], messages: [] },
    apiRoute: 'POST /api/v2/spacemolt_storage/view',
  },
  storage_view_gifts: {
    command: 'storage_view',
    fixture: storageViewGiftsFixture,
    apiRoute: 'POST /api/v2/spacemolt_storage/view',
  },
  storage_view_undocked: {
    command: 'storage_view',
    fixture: storageViewUndockedFixture,
    apiRoute: 'POST /api/v2/spacemolt_storage/view',
  },
  faction_query_trade_intel: { command: 'faction_query_trade_intel', fixture: intelFixture },
  faction_query_intel: { command: 'faction_query_intel', fixture: factionQueryIntelFixture },
  faction_create_buy_order: { command: 'faction_create_buy_order', fixture: factionCreateBuyOrderFixture },
  faction_create_buy_order_bulk: {
    command: 'faction_create_buy_order',
    fixture: factionCreateBuyOrderBulkFixture,
    apiRoute: 'POST /api/v2/spacemolt_faction_commerce/create_buy_order',
    schemaTarget: 'details',
  },
  faction_create_sell_order: { command: 'faction_create_sell_order', fixture: factionCreateSellOrderFixture },
  faction_create_sell_order_bulk: {
    command: 'faction_create_sell_order',
    fixture: factionCreateSellOrderBulkFixture,
    apiRoute: 'POST /api/v2/spacemolt_faction_commerce/create_sell_order',
    schemaTarget: 'details',
  },
  get_trades: { command: 'get_trades', fixture: tradeOffersFixture },
};
