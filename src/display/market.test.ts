import { expect, test } from 'bun:test';
import type { GlobalOptions } from '../types.ts';
import { renderStructuredResult } from './index.ts';
import {
  factionCreateSellOrderFixture,
  factionQueryIntelFixture,
  subscribeMarketFixture,
  supplyCommissionFixture,
  viewMarketFixture,
} from './market.fixtures.ts';

const options: GlobalOptions = {
  args: [],
  json: false,
  quiet: false,
  plain: true,
  allowUnknown: false,
  dryRun: false,
  noTimestamp: true,
  compact: false,
};

const context = {
  clock: {
    now() {
      return new Date('2026-06-19T00:00:00.000Z');
    },
  },
  output: {
    json: false,
    quiet: false,
    plain: true,
    format: 'table' as const,
    compact: false,
  },
};

test('sell prints a bigint total instead of a rounded fill sum', () => {
  const stdout = renderStructuredResult(
    'sell',
    {
      action: 'sell',
      item: 'Iron Ore',
      item_id: 'ore_iron',
      quantity_sold: 2,
      total_earned: 9007199254740993n,
      fills: [
        { quantity: 1, subtotal: 9007199254740991 },
        { quantity: 1, subtotal: 2 },
      ],
    },
    options,
    context,
  ).stdout.join('\n');
  const rounded = (9007199254740991 + 2).toLocaleString();

  expect(stdout).toContain('Sold: 2');
  expect(stdout).toContain('earned:');
  expect(stdout.replace(/\D/g, '')).toContain('9007199254740993');
  expect(stdout).not.toContain('9007199254740992');
  expect(stdout).not.toContain(rounded);
});

test('sell prints a bigint quantity_sold instead of summing fills', () => {
  const stdout = renderStructuredResult(
    'sell',
    {
      action: 'sell',
      item: 'Iron Ore',
      item_id: 'ore_iron',
      quantity_sold: 9007199254740993n,
      total_earned: 10,
      fills: [{ quantity: 9007199254740991 }, { quantity: 2 }],
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('earned: 10 cr');
  expect(stdout.replace(/\D/g, '')).toContain('9007199254740993');
  expect(stdout).toContain('Sold:');
  expect(stdout).toContain('Instant fills:');
  expect(stdout).not.toContain('9007199254740992');
  expect(stdout).not.toContain((9007199254740991 + 2).toLocaleString());
});

test('sell with no quantity_sold and fill quantities 4 and 5 prints Sold: 9 and Instant fills: 9', () => {
  const stdout = renderStructuredResult(
    'sell',
    {
      action: 'sell',
      item: 'Iron Ore',
      item_id: 'ore_iron',
      fills: [{ quantity: 4 }, { quantity: 5 }],
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Sold: 9');
  expect(stdout).toContain('Instant fills: 9');
});

test('buy prints a bigint total_cost instead of a rounded fill sum', () => {
  const stdout = renderStructuredResult(
    'buy',
    {
      action: 'buy',
      item: 'Fuel',
      item_id: 'fuel',
      quantity: 2,
      total_cost: 9007199254740993n,
      fills: [
        { quantity: 1, subtotal: 9007199254740991 },
        { quantity: 1, subtotal: 2 },
      ],
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Requested: 2');
  expect(stdout).toContain('spent:');
  expect(stdout.replace(/\D/g, '')).toContain('9007199254740993');
  expect(stdout).not.toContain('9007199254740992');
  expect(stdout).not.toContain((9007199254740991 + 2).toLocaleString());
});

test('buy prints Total cost when nothing was filled', () => {
  const stdout = renderStructuredResult(
    'buy',
    {
      action: 'buy',
      item: 'Fuel',
      item_id: 'fuel',
      total_cost: 0,
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Total cost: 0 cr');
  expect(stdout).not.toContain('Instant fills:');
});

test('buy with quantity 10 and unfilled 4 and no fills prints Filled: 6 and Instant fills: 6, not Total cost', () => {
  const stdout = renderStructuredResult(
    'buy',
    {
      action: 'buy',
      item: 'Fuel',
      item_id: 'fuel',
      quantity: 10,
      unfilled: 4,
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Filled: 6');
  expect(stdout).toContain('Instant fills: 6');
  expect(stdout).not.toContain('Total cost');
});

test('buy with equal quantity and unfilled and no fills prints Filled: 0', () => {
  const stdout = renderStructuredResult(
    'buy',
    {
      action: 'buy',
      item: 'Fuel',
      item_id: 'fuel',
      quantity: 10,
      unfilled: 10,
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Filled: 0');
});

test('buy with unfilled 0 prints Unfilled: 0', () => {
  const stdout = renderStructuredResult(
    'buy',
    {
      action: 'buy',
      item: 'Fuel',
      item_id: 'fuel',
      quantity: 4,
      unfilled: 0,
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Unfilled: 0');
});

test('create_sell_order prints bigint quantity_filled and total_earned', () => {
  const stdout = renderStructuredResult(
    'market_create_sell_order',
    {
      action: 'create_sell_order',
      item: 'Iron Ore',
      item_id: 'ore_iron',
      quantity: 4,
      quantity_filled: 9007199254740993n,
      total_earned: 9007199254740993n,
      order_id: 'order-1',
      fills: [
        { quantity: 9007199254740991, subtotal: 9007199254740991 },
        { quantity: 2, subtotal: 2 },
      ],
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Requested: 4');
  expect(stdout).toContain('Order ID: order-1');
  expect(stdout).toContain('Instant fills:');
  expect(stdout).toContain('earned:');
  expect(stdout.replace(/\D/g, '')).toContain('9007199254740993');
  expect(stdout).not.toContain('9007199254740992');
  expect(stdout).not.toContain((9007199254740991 + 2).toLocaleString());
});

test('create_sell_order with an empty order_id prints Sell Order Created and omits Order ID', () => {
  const stdout = renderStructuredResult(
    'market_create_sell_order',
    {
      action: 'create_sell_order',
      item: 'Iron Ore',
      item_id: 'ore_iron',
      order_id: '',
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('=== Sell Order Created ===');
  expect(stdout).not.toContain('Order ID');
});

test('create_sell_order bigint quantity_filled without quantity_listed omits Remaining listed', () => {
  const stdout = renderStructuredResult(
    'market_create_sell_order',
    {
      action: 'create_sell_order',
      item: 'Iron Ore',
      item_id: 'ore_iron',
      quantity: 4,
      quantity_filled: 9007199254740993n,
      order_id: 'order-1',
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain(`Instant fills: ${9007199254740993n.toLocaleString()}`);
  expect(stdout).not.toContain('Remaining listed');
});

test('create_sell_order prints a bigint quantity_listed instead of a zero remainder', () => {
  const stdout = renderStructuredResult(
    'market_create_sell_order',
    {
      action: 'create_sell_order',
      item: 'Iron Ore',
      item_id: 'ore_iron',
      quantity: 4,
      quantity_filled: 4,
      quantity_listed: 9007199254740993n,
      order_id: 'order-1',
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Remaining listed:');
  expect(stdout.replace(/\D/g, '')).toContain('9007199254740993');
  expect(stdout).not.toContain('9007199254740992');
  expect(stdout).not.toContain('Remaining listed: 0');
});

test('create_sell_order prints not-listed and self-clear lines including 0', () => {
  const stdout = renderStructuredResult(
    'market_create_sell_order',
    {
      action: 'create_sell_order',
      item: 'Iron Ore',
      item_id: 'ore_iron',
      order_id: 'order-1',
      quantity_not_listed: 2,
      self_cleared: 0,
      self_clear_refund: 0,
      self_clear_returned: 3,
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Not listed: 2');
  expect(stdout).toContain('Self-cleared own crossing order(s): 0');
  expect(stdout).toContain('Self-clear refund: 0 cr');
  expect(stdout).toContain('Self-clear returned to storage: 3');
});

test('create_sell_order escrow_refunded 0 prints Escrow refunded: 0 cr', () => {
  const stdout = renderStructuredResult(
    'market_create_sell_order',
    {
      action: 'create_sell_order',
      item: 'Iron Ore',
      item_id: 'ore_iron',
      order_id: 'order-1',
      escrow_refunded: 0,
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Escrow refunded: 0 cr');
});

test('create_sell_order listing_fee 0 prints Listing fee: 0 cr', () => {
  const stdout = renderStructuredResult(
    'market_create_sell_order',
    {
      action: 'create_sell_order',
      item: 'Iron Ore',
      item_id: 'ore_iron',
      order_id: 'order-1',
      listing_fee: 0,
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Listing fee: 0 cr');
});

test('modify_order prints listing_fee 0 and omits an absent listing_fee', () => {
  const zero = renderStructuredResult(
    'market_modify_order',
    {
      action: 'modify_order',
      kind: 'single',
      order_id: 'order-1',
      old_price: 4,
      new_price: 6,
      listing_fee: 0,
      message: 'Repriced.',
    },
    options,
    context,
  ).stdout.join('\n');
  expect(zero).toContain('Listing Fee: 0');
  expect(zero).not.toContain('Market fee');

  const omitted = renderStructuredResult(
    'market_modify_order',
    {
      action: 'modify_order',
      kind: 'single',
      order_id: 'order-1',
      old_price: 4,
      new_price: 6,
      message: 'Repriced.',
    },
    options,
    context,
  ).stdout.join('\n');
  expect(omitted).not.toContain('Listing Fee');
});

test('estimate_purchase keeps the Sales tax label for a station market fee', () => {
  const stdout = renderStructuredResult(
    'market_estimate_purchase',
    {
      action: 'estimate_purchase',
      item: 'Iron Ore',
      quantity_requested: 2,
      available: 2,
      subtotal: 10,
      sales_tax: 0,
      sales_tax_rate_bps: 0,
      total_cost: 10,
      fills: [],
      unfilled: 0,
      message: 'Estimate.',
    },
    options,
    context,
  ).stdout.join('\n');
  expect(stdout).toContain('Sales Tax: 0');
  expect(stdout).toContain('Sales Tax Rate Bps: 0');
  expect(stdout).not.toContain('Market fee');
});

const singleSellBody = {
  action: 'create_sell_order',
  kind: 'single',
  item: 'Void Salt',
  item_id: 'void_salt',
  quantity: 20,
  price_each: 500,
  quantity_filled: 20,
  quantity_listed: 0,
  total_earned: 10000,
  listing_fee: 100,
  order_id: 'order-salt-1',
  message: 'Created sell order.',
};

test('create_sell_order prints smuggling XP and level-up when present', () => {
  const stdout = renderStructuredResult(
    'market_create_sell_order',
    { ...singleSellBody, smuggling_xp: 50, smuggling_level_up: true },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('=== Sell Order Created ===');
  expect(stdout).toContain('Instant fills: 20 (earned: 10,000 cr)');
  expect(stdout.endsWith('Order ID: order-salt-1\nSmuggling XP: 50\nSmuggling level up: yes')).toBe(true);
  expect(stdout).not.toContain('Created sell order');
});

test('create_sell_order omits smuggling lines when both fields are absent', () => {
  const stdout = renderStructuredResult('market_create_sell_order', singleSellBody, options, context).stdout.join('\n');

  expect(stdout).toContain('=== Sell Order Created ===');
  expect(stdout.endsWith('Order ID: order-salt-1')).toBe(true);
  expect(stdout).not.toContain('Smuggling');
});

test('create_sell_order prints explicit smuggling XP 0 and skips a false level-up', () => {
  const stdout = renderStructuredResult(
    'market_create_sell_order',
    { ...singleSellBody, smuggling_xp: 0, smuggling_level_up: false },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout.endsWith('Order ID: order-salt-1\nSmuggling XP: 0')).toBe(true);
  expect(stdout).not.toContain('Smuggling level up');
});

test('create_sell_order prints a bigint smuggling_xp without rounding', () => {
  const stdout = renderStructuredResult(
    'market_create_sell_order',
    {
      action: 'create_sell_order',
      item: 'Iron Ore',
      item_id: 'ore_iron',
      quantity: 1,
      order_id: 'order-1',
      smuggling_xp: 9007199254740993n,
    },
    options,
    context,
  ).stdout.join('\n');
  const rounded = Number(9007199254740993n).toLocaleString();

  expect(stdout).toContain('Order ID: order-1');
  expect(stdout).toContain('Smuggling XP:');
  expect(stdout.replace(/\D/g, '')).toContain('9007199254740993');
  expect(stdout).not.toContain('9007199254740992');
  expect(stdout).not.toContain(rounded);
});

const directSellBody = {
  action: 'sell',
  item: 'Void Salt',
  item_id: 'void_salt',
  quantity_sold: 8,
  total_earned: 4000,
  unsold: 2,
  fills: [{ quantity: 8, price_each: 500, subtotal: 4000, counterparty: 'Mara' }],
  smuggling_xp: 40,
  level_up: false,
  message: 'Sold items.',
};

test('sell prints smuggling XP without a level-up line', () => {
  const stdout = renderStructuredResult('sell', directSellBody, options, context).stdout.join('\n');

  expect(stdout).toContain('=== Sell Complete ===');
  expect(stdout).toContain('Item: Void Salt (void_salt)');
  expect(stdout).toContain('Sold: 8');
  expect(stdout).toContain('Instant fills: 8 (earned: 4,000 cr) from Mara');
  expect(stdout.endsWith('Unsold: 2\nSmuggling XP: 40')).toBe(true);
  expect(stdout).not.toContain('Smuggling level up');
  expect(stdout).not.toContain('Sold items.');
  expect(stdout).not.toContain('Level up');
  expect(stdout).not.toContain('XP gained');
  expect(stdout).not.toContain('Skill level');
  expect(stdout).not.toContain('From cargo');
  expect(stdout).not.toContain('From storage');
});

test('sell with unsold 0 prints Unsold: 0', () => {
  const stdout = renderStructuredResult(
    'sell',
    {
      action: 'sell',
      item: 'Void Salt',
      item_id: 'void_salt',
      unsold: 0,
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Unsold: 0');
});

test('sell fills Mara, Mara, a blank, a non-record, and Ibis print from Mara, Ibis', () => {
  const stdout = renderStructuredResult(
    'sell',
    {
      ...directSellBody,
      fills: [
        { quantity: 8, price_each: 500, subtotal: 4000, counterparty: 'Mara' },
        { quantity: 1, price_each: 500, subtotal: 500, counterparty: 'Mara' },
        { quantity: 1, price_each: 500, subtotal: 500, counterparty: '   ' },
        'not-a-record',
        { quantity: 1, price_each: 500, subtotal: 500, counterparty: 'Ibis' },
      ],
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Instant fills: 8 (earned: 4,000 cr) from Mara, Ibis');
  expect(stdout).not.toContain('from Mara, Mara');
});

test('sell quantity-only auto-listed prints Auto-listed: 4 without an @ price', () => {
  const stdout = renderStructuredResult(
    'sell',
    {
      action: 'sell',
      item: 'Void Salt',
      item_id: 'void_salt',
      auto_listed: { quantity: 4 },
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Auto-listed: 4');
  expect(stdout).not.toContain('@');
});

test('sell with an empty auto-listed order_id prints Auto-listed: 4 and omits Order ID', () => {
  const stdout = renderStructuredResult(
    'sell',
    {
      action: 'sell',
      item: 'Void Salt',
      item_id: 'void_salt',
      auto_listed: { quantity: 4, order_id: '' },
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Auto-listed: 4');
  expect(stdout).not.toContain('Order ID');
});

test('sell auto-listed price_each 0 prints Auto-listed: 4 @ 0 cr', () => {
  const stdout = renderStructuredResult(
    'sell',
    {
      action: 'sell',
      item: 'Void Salt',
      item_id: 'void_salt',
      auto_listed: { quantity: 4, price_each: 0 },
    },
    options,
    context,
  ).stdout.join('\n');
  const lines = stdout.split('\n');

  expect(lines).toContain('Auto-listed: 4 @ 0 cr');
  expect(lines).not.toContain('Auto-listed: 4');
});

test('sell auto-listed escrow 0 prints Escrow: 0 cr', () => {
  const stdout = renderStructuredResult(
    'sell',
    {
      action: 'sell',
      item: 'Void Salt',
      item_id: 'void_salt',
      auto_listed: { quantity: 4, escrow: 0 },
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Escrow: 0 cr');
});

test('sell prints cargo and storage counts after fills and before unsold', () => {
  const stdout = renderStructuredResult(
    'sell',
    { ...directSellBody, from_cargo: 5, from_storage: 1 },
    options,
    context,
  ).stdout.join('\n');
  const fillsAt = stdout.indexOf('Instant fills:');
  const cargoAt = stdout.indexOf('From cargo: 5');
  const storageAt = stdout.indexOf('From storage: 1');
  const unsoldAt = stdout.indexOf('Unsold: 2');
  const xpAt = stdout.indexOf('Smuggling XP: 40');

  expect(stdout).toContain('From cargo: 5');
  expect(stdout).toContain('From storage: 1');
  expect(fillsAt).toBeGreaterThan(-1);
  expect(cargoAt).toBeGreaterThan(fillsAt);
  expect(storageAt).toBeGreaterThan(cargoAt);
  expect(unsoldAt).toBeGreaterThan(storageAt);
  expect(xpAt).toBeGreaterThan(unsoldAt);
});

test('sell prints only a positive storage count when cargo contributed nothing', () => {
  const stdout = renderStructuredResult('sell', { ...directSellBody, from_storage: 4 }, options, context).stdout.join(
    '\n',
  );
  const fillsAt = stdout.indexOf('Instant fills:');
  const storageAt = stdout.indexOf('From storage: 4');
  const unsoldAt = stdout.indexOf('Unsold: 2');

  expect(stdout).toContain('From storage: 4');
  expect(stdout).not.toContain('From cargo');
  expect(fillsAt).toBeGreaterThan(-1);
  expect(storageAt).toBeGreaterThan(fillsAt);
  expect(unsoldAt).toBeGreaterThan(storageAt);
});

test('sell omits a zero source count and still prints smuggling XP 0', () => {
  for (const counts of [
    { from_cargo: 0, from_storage: 0 },
    { from_cargo: 0n, from_storage: 0n },
    { from_cargo: 0, from_storage: 0n },
    { from_cargo: 0n, from_storage: 0 },
  ]) {
    const stdout = renderStructuredResult(
      'sell',
      { ...directSellBody, ...counts, smuggling_xp: 0, smuggling_level_up: false },
      options,
      context,
    ).stdout.join('\n');

    expect(stdout).toContain('Smuggling XP: 0');
    expect(stdout).not.toContain('Smuggling level up');
    expect(stdout).not.toContain('From cargo');
    expect(stdout).not.toContain('From storage');
  }

  const cargoOnly = renderStructuredResult(
    'sell',
    { ...directSellBody, from_cargo: 3, from_storage: 0 },
    options,
    context,
  ).stdout.join('\n');
  expect(cargoOnly).toContain('From cargo: 3');
  expect(cargoOnly).not.toContain('From storage');

  const storageOnly = renderStructuredResult(
    'sell',
    { ...directSellBody, from_cargo: 0n, from_storage: 4 },
    options,
    context,
  ).stdout.join('\n');
  expect(storageOnly).toContain('From storage: 4');
  expect(storageOnly).not.toContain('From cargo');
});

test('sell omits non-positive source values and still formats the receipt', () => {
  for (const value of [-1, 1.5, '6', null, true, false, Number.NaN, Number.POSITIVE_INFINITY, -1n, [6], { n: 6 }]) {
    const stdout = renderStructuredResult(
      'sell',
      { ...directSellBody, from_cargo: value, from_storage: value },
      options,
      context,
    ).stdout.join('\n');

    expect(stdout).toContain('=== Sell Complete ===');
    expect(stdout).not.toContain('=== Response ===');
    expect(stdout).not.toContain('From cargo');
    expect(stdout).not.toContain('From storage');
  }
});

test('sell prints a bigint from_cargo without rounding', () => {
  const stdout = renderStructuredResult(
    'sell',
    {
      action: 'sell',
      item: 'Iron Ore',
      item_id: 'ore_iron',
      quantity_sold: 1,
      total_earned: 1,
      from_cargo: 9007199254740993n,
    },
    options,
    context,
  ).stdout.join('\n');
  const rounded = Number(9007199254740993n).toLocaleString();

  expect(stdout).toContain('From cargo:');
  expect(stdout.replace(/\D/g, '')).toContain('9007199254740993');
  expect(stdout).not.toContain('9007199254740992');
  expect(stdout).not.toContain(rounded);
  expect(stdout).not.toContain('From storage');
});

test('sell --format text prints the same source lines as the table', () => {
  const body = { ...directSellBody, from_cargo: 5, from_storage: 1 };
  const table = renderStructuredResult('sell', body, options, context).stdout.join('\n');
  const text = renderStructuredResult('sell', body, { ...options, format: 'text' }, context).stdout.join('\n');

  expect(text).toBe(table);
  expect(text).toContain('From cargo: 5');
  expect(text).toContain('From storage: 1');
});

test('sell --json keeps zero, negative, and string source fields', () => {
  const body = {
    action: 'sell',
    item: 'Void Salt',
    from_cargo: 0,
    from_storage: -3,
    note: 'keep',
  };
  const stdout = renderStructuredResult('sell', body, { ...options, format: 'json' }, context).stdout.join('\n');

  expect(JSON.parse(stdout)).toEqual(body);
  expect(stdout).not.toContain('=== Sell Complete ===');
});

test('sell source lines follow total earned when nothing was sold', () => {
  const stdout = renderStructuredResult(
    'sell',
    {
      action: 'sell',
      item: 'Void Salt',
      item_id: 'void_salt',
      total_earned: 40,
      unsold: 2,
      from_cargo: 1,
      from_storage: 2,
    },
    options,
    context,
  ).stdout.join('\n');
  const earnedAt = stdout.indexOf('Total earned:');
  const cargoAt = stdout.indexOf('From cargo: 1');
  const storageAt = stdout.indexOf('From storage: 2');
  const unsoldAt = stdout.indexOf('Unsold: 2');

  expect(earnedAt).toBeGreaterThan(-1);
  expect(cargoAt).toBeGreaterThan(earnedAt);
  expect(storageAt).toBeGreaterThan(cargoAt);
  expect(unsoldAt).toBeGreaterThan(storageAt);
  expect(stdout).not.toContain('Sold:');
  expect(stdout).not.toContain('Instant fills:');
});

test('sell does not format source counts without a sell receipt shape', () => {
  const stdout = renderStructuredResult(
    'sell',
    { item: 'Iron Ore', item_id: 'ore_iron', from_cargo: 5, from_storage: 1 },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).not.toContain('=== Sell Complete ===');
  expect(stdout).not.toContain('From cargo:');
  expect(stdout).not.toContain('From storage:');
});

test('create_sell_order does not print direct sell source lines', () => {
  const withSmuggling = renderStructuredResult(
    'market_create_sell_order',
    { ...singleSellBody, from_cargo: 20, from_storage: 1, smuggling_xp: 50, smuggling_level_up: true },
    options,
    context,
  ).stdout.join('\n');
  const orderOnly = renderStructuredResult(
    'market_create_sell_order',
    { ...singleSellBody, from_cargo: 20, from_storage: 1 },
    options,
    context,
  ).stdout.join('\n');

  expect(withSmuggling).toContain('=== Sell Order Created ===');
  expect(withSmuggling.endsWith('Order ID: order-salt-1\nSmuggling XP: 50\nSmuggling level up: yes')).toBe(true);
  expect(withSmuggling).not.toContain('From cargo');
  expect(withSmuggling).not.toContain('From storage');
  expect(orderOnly.endsWith('Order ID: order-salt-1')).toBe(true);
  expect(orderOnly).not.toContain('From cargo');
  expect(orderOnly).not.toContain('From storage');
});

test('sell does not print trading level_up as smuggling', () => {
  const stdout = renderStructuredResult(
    'sell',
    { ...directSellBody, level_up: true, skill_level: 4, xp_gained: 12 },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Smuggling XP: 40');
  expect(stdout).not.toContain('Smuggling level up');
  expect(stdout).not.toContain('Level up');
  expect(stdout).not.toContain('XP gained');
  expect(stdout).not.toContain('Skill level');
  expect(stdout).not.toContain('Sold items.');
});

test('faction_create_sell_order does not print player smuggling lines', () => {
  const fixture = structuredClone(factionCreateSellOrderFixture);
  Object.assign(fixture.details, { smuggling_xp: 50, smuggling_level_up: true });
  const stdout = renderStructuredResult('faction_create_sell_order', fixture, options, context).stdout.join('\n');

  expect(stdout).toContain('=== Sell Order Created ===');
  expect(stdout).toContain('Order ID: faction-sell-1');
  expect(stdout).not.toContain('Smuggling XP');
  expect(stdout).not.toContain('Smuggling level up');
});

test('single create_buy_order still prints delivery lines and no smuggling', () => {
  const stdout = renderStructuredResult(
    'market_create_buy_order',
    {
      action: 'create_buy_order',
      item: 'Iron Ore',
      item_id: 'iron_ore',
      quantity: 10,
      price_each: 5,
      quantity_filled: 4,
      quantity_listed: 6,
      total_spent: 20,
      delivered_to_cargo: 4,
      delivered_to_storage: 3,
      order_id: 'order-buy-1',
      smuggling_xp: 50,
      smuggling_level_up: true,
      message: 'Created buy order.',
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('=== Buy Order Created ===');
  expect(stdout).toContain('Delivered to cargo: 4');
  expect(stdout).toContain('Delivered to storage: 3');
  expect(stdout).not.toContain('Smuggling');
  expect(stdout).not.toContain('Created buy order.');
});

test('faction_query_intel appends [deep core] when the POI is tagged', () => {
  const stdout = renderStructuredResult(
    'faction_query_intel',
    structuredClone(factionQueryIntelFixture),
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Sol Gas Cloud (gas_cloud) [deep core] sol_gas_cloud');
  expect(stdout).not.toContain('Deep core: yes');
  expect(stdout).not.toContain('=== Response ===');
});

function overlayIntelPoi(
  fixture: typeof factionQueryIntelFixture,
  value: unknown | undefined,
): typeof factionQueryIntelFixture {
  const poi = fixture.entries[0]?.pois[0] as Record<string, unknown> | undefined;
  if (!poi) throw new Error('expected intel POI');
  if (value === undefined) delete poi.deep_core;
  else poi.deep_core = value;
  return fixture;
}

test('faction_query_intel omits [deep core] when the tag is false or missing', () => {
  const omitted = overlayIntelPoi(structuredClone(factionQueryIntelFixture), undefined);
  const falsy = overlayIntelPoi(structuredClone(factionQueryIntelFixture), false);
  const coerced = overlayIntelPoi(structuredClone(factionQueryIntelFixture), 'true');

  for (const fixture of [omitted, falsy, coerced]) {
    const stdout = renderStructuredResult('faction_query_intel', fixture, options, context).stdout.join('\n');
    expect(stdout).toContain('Sol Gas Cloud (gas_cloud) sol_gas_cloud');
    expect(stdout).not.toContain('[deep core]');
    expect(stdout).not.toContain('Deep core:');
  }
});

interface IntelResult {
  count?: number;
  current_tick?: unknown;
  message?: unknown;
  live_systems?: unknown;
  entries: Array<{
    system_id: string;
    name?: string;
    submitted_at_tick?: unknown;
    submitter_name?: string;
    description?: unknown;
    pois: Array<Record<string, unknown>>;
  }>;
  [key: string]: unknown;
}

function cloneIntelFixture(): IntelResult {
  return structuredClone(factionQueryIntelFixture) as unknown as IntelResult;
}

function firstIntelEntry(fixture: IntelResult): IntelResult['entries'][number] {
  const entry = fixture.entries[0];
  if (!entry) throw new Error('expected intel entry');
  return entry;
}

function firstIntelPoi(fixture: IntelResult): Record<string, unknown> {
  const poi = firstIntelEntry(fixture).pois[0];
  if (!poi) throw new Error('expected intel POI');
  return poi;
}

function renderIntel(fixture: IntelResult, extra?: Partial<GlobalOptions>): string {
  return renderStructuredResult('faction_query_intel', fixture, { ...options, ...extra }, context).stdout.join('\n');
}

function stdoutLine(stdout: string, needle: string): string | undefined {
  return stdout.split('\n').find((line) => line.includes(needle));
}

test('faction_query_intel prints the trimmed message and an unverified read', () => {
  const stdout = renderIntel(cloneIntelFixture());

  expect(stdout).toContain('Showing intel for 1 system');
  expect(stdout).not.toContain('Message:');
  expect(stdout).not.toContain('Live systems');
  expect(stdout).toContain('    Read at tick: unverified');
  expect(stdout).not.toContain('Read at tick: 0');
  expect(stdout).toContain('Sol Gas Cloud (gas_cloud) [deep core] sol_gas_cloud');
  expect(stdout).toContain('hydrogen_gas');
  expect(stdout).toContain('argon_gas');
  expect(stdout).toContain('(40.00% remaining)');
  expect(stdout).toContain('Intel tick: 900685 by Marlowe, age 5 ticks');
  expect(stdout).not.toContain('=== Response ===');
  expect(stdout).not.toContain('Description');

  const spaced = renderStructuredResult(
    'faction query_intel',
    structuredClone(factionQueryIntelFixture),
    options,
    context,
  ).stdout.join('\n');
  expect(spaced).toContain('Showing intel for 1 system');
  expect(spaced).toContain('    Read at tick: unverified');
});

test('faction_query_intel prints an intel tick with neither submitter_name nor submitted_by', () => {
  const fixture = cloneIntelFixture();
  const entry = firstIntelEntry(fixture);
  delete entry.submitter_name;
  delete (entry as { submitted_by?: string }).submitted_by;
  const stdout = renderIntel(fixture);

  expect(stdout).toContain('Intel tick: 900685, age 5 ticks');
  expect(stdout).not.toContain(' by ');
});

test('faction_query_intel prints submitted_by when submitter_name is absent', () => {
  const fixture = cloneIntelFixture();
  const entry = firstIntelEntry(fixture);
  delete entry.submitter_name;
  const stdout = renderIntel(fixture);

  expect(stdout).toContain('by p-123');
});

test('faction_query_intel prints a trimmed message and skips blank or non-string messages', () => {
  const padded = cloneIntelFixture();
  padded.message = '  Showing intel for 1 system  ';
  expect(stdoutLine(renderIntel(padded), 'Showing intel')).toBe('Showing intel for 1 system');

  for (const message of ['  ', 4, '', null]) {
    const fixture = cloneIntelFixture();
    fixture.message = message;
    const stdout = renderIntel(fixture);
    expect(stdout).toContain('Systems: 1\n\nSol (sol)');
    expect(stdout).not.toContain('Showing intel');
  }
});

test('faction_query_intel omits Live systems when the field is null or not an array', () => {
  for (const live_systems of [null, 'sol', { id: 'sol' }]) {
    const fixture = cloneIntelFixture();
    fixture.live_systems = live_systems;
    const stdout = renderIntel(fixture);
    expect(stdout).not.toContain('Live systems');
    expect(stdout).toContain('    Read at tick: unverified');
  }
});

test('faction_query_intel prints Live systems: (none) when the array has no strings', () => {
  for (const live_systems of [[], [1, false, null]]) {
    const fixture = cloneIntelFixture();
    fixture.live_systems = live_systems;
    const stdout = renderIntel(fixture);
    expect(stdout).toContain('Live systems: (none)');
    expect(stdout).not.toContain('Live systems: 1');
    expect(stdout).toContain('    Read at tick: unverified');
  }
});

test('faction_query_intel keeps duplicate live system ids and skips non-strings', () => {
  const fixture = cloneIntelFixture();
  fixture.live_systems = ['sol', 1, 'sol'];
  const stdout = renderIntel(fixture);

  expect(stdout).toContain('Live systems: sol, sol');
  expect(stdout).not.toContain('Live systems: sol, 1');
  expect(stdout).toContain('    Read at tick: unverified');
  expect(stdout).not.toContain(', live');
});

test('faction_query_intel prints explicit read_at_tick 0 as a snapshot, not unverified', () => {
  const fixture = cloneIntelFixture();
  firstIntelPoi(fixture).read_at_tick = 0;
  const stdout = renderIntel(fixture);

  expect(stdout).toContain('    Read at tick: 0, snapshot, age 900690 ticks');
  expect(stdout).not.toContain('unverified');
  expect(stdout).not.toContain(', live');
  expect(stdout).not.toContain('Live systems');
});

test('faction_query_intel prints live when the tick matches a listed system', () => {
  const fixture = cloneIntelFixture();
  fixture.live_systems = ['sol'];
  firstIntelPoi(fixture).read_at_tick = fixture.current_tick;
  const stdout = renderIntel(fixture);
  const readLine = stdoutLine(stdout, 'Read at tick:');

  expect(readLine).toBe('    Read at tick: 900690, live');
  expect(readLine).not.toContain('age');
  expect(stdout).toContain('Systems: 1\nShowing intel for 1 system\nLive systems: sol\n');
  expect(stdout).not.toContain('snapshot');
  expect(stdout).toContain('Intel tick: 900685 by Marlowe, age 5 ticks');
});

test('faction_query_intel keeps an older POI in a live system as a snapshot', () => {
  const fixture = cloneIntelFixture();
  fixture.live_systems = ['sol'];
  firstIntelPoi(fixture).read_at_tick = fixture.current_tick;
  firstIntelEntry(fixture).pois.push({
    id: 'sol_belt',
    type: 'asteroid',
    name: 'Sol Belt',
    read_at_tick: 900680,
    resources: [
      { resource_id: 'iron_ore', richness: 3, remaining: 10, max_remaining: 40, depletion_percent: 75 },
      { resource_id: 'copper_ore', richness: 1, remaining: 5, max_remaining: 10, depletion_percent: 50 },
    ],
  });
  const stdout = renderIntel(fixture);
  const liveAt = stdout.indexOf('    Read at tick: 900690, live');
  const hydrogenAt = stdout.indexOf('hydrogen_gas');
  const argonAt = stdout.indexOf('argon_gas');
  const snapAt = stdout.indexOf('    Read at tick: 900680, snapshot, age 10 ticks');
  const ironAt = stdout.indexOf('iron_ore');
  const copperAt = stdout.indexOf('copper_ore');

  expect(liveAt).toBeGreaterThan(-1);
  expect(hydrogenAt).toBeGreaterThan(liveAt);
  expect(argonAt).toBeGreaterThan(hydrogenAt);
  expect(snapAt).toBeGreaterThan(argonAt);
  expect(ironAt).toBeGreaterThan(snapAt);
  expect(copperAt).toBeGreaterThan(ironAt);
  expect(stdout).toContain('Intel tick: 900685 by Marlowe, age 5 ticks');
});

test('faction_query_intel prints a depleted resource line when remaining is 0', () => {
  const fixture = cloneIntelFixture();
  firstIntelPoi(fixture).resources = [{ resource_id: 'iron_ore', richness: 3, remaining: 0 }];
  const stdout = renderIntel(fixture);

  expect(stdoutLine(stdout, 'iron_ore')).toBe('    - iron_ore: richness 3, depleted');
  expect(stdout).not.toContain('=== Response ===');
});

test('faction_query_intel prints richness ? when richness is omitted', () => {
  const fixture = cloneIntelFixture();
  firstIntelPoi(fixture).resources = [{ resource_id: 'iron_ore', remaining: 120, remaining_display: '120 units' }];
  const stdout = renderIntel(fixture);

  expect(stdout).toContain('richness ?');
});

test('faction_query_intel prints depleted when remaining_display is depleted and remaining is 10', () => {
  const fixture = cloneIntelFixture();
  firstIntelPoi(fixture).resources = [
    {
      resource_id: 'iron_ore',
      richness: 3,
      remaining: 10,
      max_remaining: 40,
      remaining_display: 'depleted',
    },
  ];
  const stdout = renderIntel(fixture);

  expect(stdoutLine(stdout, 'iron_ore')).toBe('    - iron_ore: richness 3, depleted');
  expect(stdout).not.toContain('10/40');
});

test('faction_query_intel prints remaining_display for an omitted max_remaining', () => {
  const fixture = cloneIntelFixture();
  firstIntelPoi(fixture).resources = [
    { resource_id: 'iron_ore', richness: 3, remaining: 120, remaining_display: '120 units' },
  ];
  const stdout = renderIntel(fixture);

  expect(stdout).toContain('iron_ore: richness 3, 120 units');
  expect(stdout).not.toContain('120/');
});

test('faction_query_intel prints resource id when resource_id is absent', () => {
  const fixture = cloneIntelFixture();
  const id = 'iron_ore';
  firstIntelPoi(fixture).resources = [{ id }];
  const stdout = renderIntel(fixture);

  expect(stdout).toContain(id);
  expect(stdout).not.toContain('unknown:');
});

test('faction_query_intel prints remaining_display when max_remaining is 0', () => {
  const fixture = cloneIntelFixture();
  firstIntelPoi(fixture).resources = [
    { resource_id: 'iron_ore', richness: 3, remaining: 10, max_remaining: 0, remaining_display: '10 units' },
  ];
  const stdout = renderIntel(fixture);

  expect(stdout).toContain('iron_ore: richness 3, 10 units');
  expect(stdout).not.toContain('10/0');
});

test('faction_query_intel prints ?/max when remaining is omitted', () => {
  const fixture = cloneIntelFixture();
  firstIntelPoi(fixture).resources = [{ resource_id: 'iron_ore', richness: 3, max_remaining: 40 }];
  const stdout = renderIntel(fixture);

  expect(stdout).toContain('?/40');
});

test('faction_query_intel prints read_at_tick when resources are missing or empty', () => {
  const fixture = cloneIntelFixture();
  firstIntelEntry(fixture).pois = [
    { id: 'sol_empty', name: 'Empty Wreck', read_at_tick: 900680 },
    { name: 'Bare Rock', resources: [] },
  ];
  const stdout = renderIntel(fixture);

  expect(stdout).toContain('Empty Wreck');
  expect(stdout).toContain('    Read at tick: 900680, snapshot, age 10 ticks');
  expect(stdout).toContain('Bare Rock');
  expect(stdout).toContain('    Read at tick: unverified');
  expect(stdout).not.toContain('hydrogen_gas');
  expect(stdout).not.toContain('=== Response ===');
});

test('faction_query_intel prints a faction-intel POI with no type', () => {
  const fixture = cloneIntelFixture();
  firstIntelEntry(fixture).pois = [{ name: 'Bare Rock', resources: [] }];
  const stdout = renderIntel(fixture);

  expect(stdout).toContain('  Bare Rock');
  expect(stdout).not.toContain('Bare Rock (');
});

test('faction_query_intel prints Hazard before Read at tick when type and severity are both present', () => {
  const fixture = cloneIntelFixture();
  const poi = firstIntelPoi(fixture);
  poi.description = 'A thin cloud';
  poi.hazard = { type: 'radiation', severity: 0, hull_percent: 25 };
  firstIntelEntry(fixture).pois.push({
    id: 'sol_belt',
    type: 'asteroid',
    name: 'Sol Belt',
    description: 'A quiet belt',
    read_at_tick: 900680,
    hazard: { type: 'debris' },
  });
  const stdout = renderIntel(fixture);
  const nameAt = stdout.indexOf('Sol Gas Cloud');
  const descriptionAt = stdout.indexOf('    Description: A thin cloud');
  const hazardAt = stdout.indexOf('    Hazard: radiation 0');
  const readAt = stdout.indexOf('    Read at tick: unverified');
  const beltAt = stdout.indexOf('Sol Belt');
  const beltReadAt = stdout.indexOf('    Read at tick: 900680, snapshot, age 10 ticks');

  expect(nameAt).toBeGreaterThan(-1);
  expect(descriptionAt).toBeGreaterThan(nameAt);
  expect(hazardAt).toBeGreaterThan(descriptionAt);
  expect(readAt).toBeGreaterThan(hazardAt);
  expect(beltAt).toBeGreaterThan(readAt);
  expect(beltReadAt).toBeGreaterThan(beltAt);
  expect(stdout.split('Hazard:')).toHaveLength(2);
  expect(stdout).not.toContain('hull');
  expect(stdout).not.toContain('25');
  expect(stdout).not.toContain('scan penalty');
  expect(stdout).not.toMatch(/\blow\b/);
  expect(stdout).not.toMatch(/\blethal\b/);
  expect(stdout).not.toContain('=== Response ===');
});

test('faction_query_intel prints hazard type and severity as sent', () => {
  const spaced = cloneIntelFixture();
  firstIntelPoi(spaced).hazard = { type: ' gravity_well ', severity: ' high ' };
  expect(stdoutLine(renderIntel(spaced), 'Hazard:')).toBe('    Hazard:  gravity_well   high ');

  const textZero = cloneIntelFixture();
  firstIntelPoi(textZero).hazard = { type: 'ion_storm', severity: '0' };
  expect(stdoutLine(renderIntel(textZero), 'Hazard:')).toBe('    Hazard: ion_storm 0');

  const bigintZero = cloneIntelFixture();
  firstIntelPoi(bigintZero).hazard = { type: 'scar_dust', severity: 0n };
  expect(stdoutLine(renderIntel(bigintZero), 'Hazard:')).toBe('    Hazard: scar_dust 0');
});

test('faction_query_intel prints nothing for an omitted or partial POI hazard', () => {
  const omitted = renderIntel(cloneIntelFixture());
  expect(omitted).toContain('    Read at tick: unverified');
  expect(omitted).not.toContain('Hazard:');

  for (const hazard of [
    undefined,
    null,
    'radiation',
    0,
    [],
    { type: 'radiation' },
    { severity: 0 },
    { type: ' ', severity: 2 },
    { type: 'radiation', severity: '' },
    { type: 'radiation', severity: '   ' },
    { type: 1, severity: 2 },
    { severity: '4' },
  ]) {
    const fixture = cloneIntelFixture();
    const poi = firstIntelPoi(fixture);
    if (hazard === undefined) delete poi.hazard;
    else poi.hazard = hazard;
    const stdout = renderIntel(fixture);
    expect(stdout).not.toContain('Hazard:');
    expect(stdout).toContain('    Read at tick: unverified');
    expect(stdout).toContain('Sol Gas Cloud (gas_cloud) [deep core] sol_gas_cloud');
  }
});

test('faction_query_intel prints the POI id when name is absent', () => {
  const fixture = cloneIntelFixture();
  const id = 'sol_bare';
  firstIntelEntry(fixture).pois = [{ id }];
  const stdout = renderIntel(fixture);

  expect(stdout).toContain(id);
  expect(stdout).not.toContain('unknown');
});

test('faction_query_intel prints age 0 snapshot when the tick matches but the system is not listed', () => {
  const omitted = cloneIntelFixture();
  firstIntelPoi(omitted).read_at_tick = omitted.current_tick;
  const omittedOut = renderIntel(omitted);
  expect(stdoutLine(omittedOut, 'Read at tick:')).toBe('    Read at tick: 900690, snapshot, age 0 ticks');
  expect(omittedOut).not.toContain('Live systems');
  expect(omittedOut).not.toContain(', live');
  expect(omittedOut).toContain('Intel tick: 900685 by Marlowe, age 5 ticks');

  const other = cloneIntelFixture();
  other.live_systems = ['proxima'];
  firstIntelPoi(other).read_at_tick = other.current_tick;
  const otherOut = renderIntel(other);
  expect(stdoutLine(otherOut, 'Read at tick:')).toBe('    Read at tick: 900690, snapshot, age 0 ticks');
  expect(otherOut).toContain('Live systems: proxima');
  expect(otherOut).not.toContain(', live');
});

test('faction_query_intel treats null and empty-string read_at_tick as unverified', () => {
  for (const read_at_tick of [null, '']) {
    const fixture = cloneIntelFixture();
    fixture.live_systems = ['sol'];
    firstIntelPoi(fixture).read_at_tick = read_at_tick;
    expect(stdoutLine(renderIntel(fixture), 'Read at tick:')).toBe('    Read at tick: unverified');
  }
});

test('faction_query_intel prints a bigint live tick without rounding', () => {
  const fixture = cloneIntelFixture();
  const tick = 9007199254740993n;
  fixture.current_tick = tick;
  fixture.live_systems = ['sol'];
  firstIntelPoi(fixture).read_at_tick = tick;
  const stdout = renderIntel(fixture);
  const readLine = stdoutLine(stdout, 'Read at tick:');

  expect(readLine).toContain('9007199254740993');
  expect(readLine).toContain('live');
  expect(readLine).not.toContain('age');
  expect(stdout).not.toContain('9007199254740992');
});

test('faction_query_intel prints an exact bigint snapshot age', () => {
  const fixture = cloneIntelFixture();
  fixture.current_tick = 9007199254740993n;
  firstIntelPoi(fixture).read_at_tick = 9007199254740991n;
  const stdout = renderIntel(fixture);

  expect(stdout).toContain('    Read at tick: 9007199254740991, snapshot, age 2 ticks');
  expect(stdout).not.toContain('9007199254740992');
  expect(stdout).not.toContain(', live');
});

test('faction_query_intel prints a bigint Intel tick age', () => {
  const fixture = cloneIntelFixture();
  fixture.current_tick = 9007199254740993n;
  firstIntelEntry(fixture).submitted_at_tick = 9007199254740992n;
  const stdout = renderIntel(fixture);

  expect(stdoutLine(stdout, 'Intel tick:')).toBe('Intel tick: 9007199254740992 by Marlowe, age 1 ticks');
  expect(stdout).not.toContain('9007199254740994');
});

test('faction_query_intel omits a negative Intel tick age', () => {
  const fixture = cloneIntelFixture();
  firstIntelEntry(fixture).submitted_at_tick = 900700;
  const stdout = renderIntel(fixture);

  expect(stdoutLine(stdout, 'Intel tick:')).toBe('Intel tick: 900700 by Marlowe');
  expect(stdout).toContain('    Read at tick: unverified');
});

test('faction_query_intel omits age when read_at_tick is in the future', () => {
  const fixture = cloneIntelFixture();
  firstIntelPoi(fixture).read_at_tick = 900700;
  const stdout = renderIntel(fixture);
  const readLine = stdoutLine(stdout, 'Read at tick:');

  expect(readLine).toBe('    Read at tick: 900700, snapshot');
  expect(readLine).not.toContain('age');
  expect(readLine).not.toContain('live');
  expect(stdout).toContain('Intel tick: 900685 by Marlowe, age 5 ticks');
});

test('faction_query_intel prints a snapshot without age when current_tick is missing', () => {
  const fixture = cloneIntelFixture();
  delete fixture.current_tick;
  firstIntelPoi(fixture).read_at_tick = 900680;
  fixture.live_systems = ['sol'];
  const stdout = renderIntel(fixture);

  expect(stdout).not.toContain('Current tick:');
  expect(stdoutLine(stdout, 'Read at tick:')).toBe('    Read at tick: 900680, snapshot');
  expect(stdout).not.toContain('age');
  expect(stdout).not.toContain(', live');
  expect(stdout).toContain('Live systems: sol');
});

test('faction_query_intel keeps a non-integer current tick raw and omits age', () => {
  const fixture = cloneIntelFixture();
  fixture.current_tick = 1.5;
  fixture.live_systems = ['sol'];
  firstIntelPoi(fixture).read_at_tick = 900680;
  const stdout = renderIntel(fixture);

  expect(stdout).toContain('Current tick: 1.5');
  expect(stdoutLine(stdout, 'Read at tick:')).toBe('    Read at tick: 900680, snapshot');
  expect(stdout).not.toContain('age');
  expect(stdout).not.toContain(', live');
  expect(stdout).toContain('Live systems: sol');
});

test('faction_query_intel prints current_tick 0 as Current tick: 0', () => {
  const fixture = cloneIntelFixture();
  fixture.current_tick = 0;
  const stdout = renderIntel(fixture);

  expect(stdout).toContain('Current tick: 0');
});

test('faction_query_intel prints non-integer read_at_tick values with no status word', () => {
  const cases: Array<[unknown, string]> = [
    [1.5, '    Read at tick: 1.5'],
    ['900690', '    Read at tick: 900690'],
    [false, '    Read at tick: false'],
    [{ tick: 1 }, '    Read at tick: [object Object]'],
  ];
  for (const [read_at_tick, line] of cases) {
    const fixture = cloneIntelFixture();
    fixture.live_systems = ['sol'];
    firstIntelPoi(fixture).read_at_tick = read_at_tick;
    const stdout = renderIntel(fixture);
    expect(stdoutLine(stdout, 'Read at tick:')).toBe(line);
    expect(stdout).not.toContain('Read at tick: 1.5, snapshot');
    expect(stdout).toContain('Intel tick: 900685 by Marlowe, age 5 ticks');
  }
});

test('faction_query_intel search keeps unlisted live systems and a live read', () => {
  const fixture = cloneIntelFixture();
  fixture.live_systems = ['sol', 'proxima'];
  firstIntelPoi(fixture).read_at_tick = fixture.current_tick;
  const stdout = renderIntel(fixture, { outputSearch: 'hydrogen' });
  const readLine = stdoutLine(stdout, 'Read at tick:');

  expect(stdout).toContain('Live systems: sol, proxima');
  expect(readLine).toBe('    Read at tick: 900690, live');
  expect(readLine).not.toContain('age');
  expect(stdout).not.toContain('snapshot');
  expect(stdout).not.toContain('argon_gas');
  expect(stdout).toContain('hydrogen_gas');
  expect(stdout).toContain('Intel tick: 900685 by Marlowe, age 5 ticks');
});

test('faction_query_intel prints message and live systems when entries is empty', () => {
  const fixture = cloneIntelFixture();
  fixture.entries = [];
  fixture.count = 0;
  fixture.live_systems = [];
  const stdout = renderIntel(fixture);

  expect(stdout).toContain('Systems: 0\nShowing intel for 1 system\nLive systems: (none)');
  expect(stdout).not.toContain('Sol');
  expect(stdout).not.toContain('=== Response ===');
});

test('faction_query_intel omits Systems when count is absent', () => {
  const fixture = cloneIntelFixture();
  delete fixture.count;
  const stdout = renderIntel(fixture);

  expect(stdout).not.toContain('Systems:');
});

test('faction_query_intel prints trimmed system and POI descriptions in field order', () => {
  const fixture = cloneIntelFixture();
  firstIntelEntry(fixture).description = '  Birthplace system  ';
  firstIntelPoi(fixture).description = '  Dense mining field  ';
  const stdout = renderIntel(fixture);
  const poiHeader = '  Sol Gas Cloud (gas_cloud) [deep core] sol_gas_cloud';
  const tickAt = stdout.indexOf('Intel tick: 900685 by Marlowe, age 5 ticks');
  const systemDescAt = stdout.indexOf('Description: Birthplace system');
  const poiAt = stdout.indexOf(poiHeader);
  const poiDescAt = stdout.indexOf('    Description: Dense mining field');
  const readAt = stdout.indexOf('    Read at tick: unverified');
  const hydrogenAt = stdout.indexOf('hydrogen_gas');

  expect(stdoutLine(stdout, 'Description: Birthplace system')).toBe('Description: Birthplace system');
  expect(stdoutLine(stdout, '    Description: Dense mining field')).toBe('    Description: Dense mining field');
  expect(tickAt).toBeGreaterThan(-1);
  expect(systemDescAt).toBeGreaterThan(tickAt);
  expect(poiAt).toBeGreaterThan(systemDescAt);
  expect(poiDescAt).toBeGreaterThan(poiAt);
  expect(readAt).toBeGreaterThan(poiDescAt);
  expect(hydrogenAt).toBeGreaterThan(readAt);
  expect(stdout).toContain('Showing intel for 1 system');
  expect(stdoutLine(stdout, poiHeader)).toBe(poiHeader);
  expect(stdoutLine(stdout, poiHeader)).not.toContain('Description');
  expect(stdoutLine(stdout, poiHeader)).not.toContain('Dense mining field');
});

test('faction_query_intel omits missing, blank, and non-string descriptions', () => {
  for (const description of [undefined, '', '  \n\t  ', null, 4, false, { text: 'no' }]) {
    const fixture = cloneIntelFixture();
    const entry = firstIntelEntry(fixture);
    const poi = firstIntelPoi(fixture);
    if (description === undefined) {
      delete entry.description;
      delete poi.description;
    } else {
      entry.description = description;
      poi.description = description;
    }
    const stdout = renderIntel(fixture);
    expect(stdout).toContain('Showing intel for 1 system');
    expect(stdout).toContain('    Read at tick: unverified');
    expect(stdout).toContain('Sol Gas Cloud');
    expect(stdout).not.toContain('Description');
  }

  expect(renderIntel(cloneIntelFixture())).not.toContain('Description');
});

test('faction_query_intel skips a description whose trimmed text equals the printed message', () => {
  const fixture = cloneIntelFixture();
  const message = 'Showing intel for 1 system';
  firstIntelEntry(fixture).description = '  Showing intel for 1 system  ';
  firstIntelPoi(fixture).description = message;
  firstIntelEntry(fixture).pois.push({
    id: 'sol_belt',
    type: 'asteroid',
    name: 'Sol Belt',
    description: 'Dense mining field',
  });
  const stdout = renderIntel(fixture);
  const beltAt = stdout.indexOf('  Sol Belt (asteroid) sol_belt');
  const descAt = stdout.indexOf('    Description: Dense mining field');
  const readAt = stdout.indexOf('    Read at tick: unverified', descAt);

  expect(stdout.split('\n').filter((line) => line === message)).toHaveLength(1);
  expect(stdout).not.toContain('Description: Showing intel for 1 system');
  expect(beltAt).toBeGreaterThan(-1);
  expect(descAt).toBeGreaterThan(beltAt);
  expect(readAt).toBeGreaterThan(descAt);
});

test('faction_query_intel prints a description when the message was not printed', () => {
  const blank = cloneIntelFixture();
  blank.message = '   ';
  firstIntelEntry(blank).description = '   ';
  expect(renderIntel(blank)).not.toContain('Description');

  const numeric = cloneIntelFixture();
  numeric.message = 4;
  firstIntelEntry(numeric).description = 'Birthplace system';
  const stdout = renderIntel(numeric);
  expect(stdoutLine(stdout, 'Description: Birthplace system')).toBe('Description: Birthplace system');
  expect(stdout).not.toContain('Showing intel');
});

test('faction_query_intel prints every POI description with no 12 cap', () => {
  const fixture = cloneIntelFixture();
  firstIntelEntry(fixture).description = 'System lore';
  firstIntelEntry(fixture).pois = Array.from({ length: 13 }, (_, index) => {
    const n = index + 1;
    return {
      id: `belt_${n}`,
      type: 'asteroid',
      name: `Belt ${n}`,
      description: 'Belt lore',
    };
  });
  const stdout = renderIntel(fixture);
  const lines = stdout.split('\n');

  expect(lines.filter((line) => line === 'Description: System lore')).toHaveLength(1);
  expect(lines.filter((line) => line === '    Description: Belt lore')).toHaveLength(13);
  expect(stdout).not.toMatch(/and \d+ more/);
  expect(stdout).toContain('Belt 13');
});

test('faction_query_intel prints descriptions when intel tick is omitted', () => {
  const fixture = cloneIntelFixture();
  delete firstIntelEntry(fixture).submitted_at_tick;
  firstIntelEntry(fixture).description = 'Birthplace system';
  firstIntelPoi(fixture).description = 'Dense mining field';
  const stdout = renderIntel(fixture);
  const policeAt = stdout.indexOf('Police: 3');
  const descAt = stdout.indexOf('Description: Birthplace system');
  const poiAt = stdout.indexOf('  Sol Gas Cloud (gas_cloud) [deep core] sol_gas_cloud');

  expect(policeAt).toBeGreaterThan(-1);
  expect(descAt).toBeGreaterThan(policeAt);
  expect(poiAt).toBeGreaterThan(descAt);
  expect(stdout).toContain('    Description: Dense mining field');
  expect(stdout).not.toContain('Intel tick:');
});

test('faction_query_intel prints Police: 0', () => {
  const fixture = cloneIntelFixture();
  const entry = firstIntelEntry(fixture) as IntelResult['entries'][number] & { police_level?: number };
  entry.police_level = 0;
  const stdout = renderIntel(fixture);

  expect(stdout).toContain('Police: 0');
});

type IntelSystemEntry = IntelResult['entries'][number] & {
  name?: string;
  empire?: string;
  police_level?: number;
  position?: unknown;
};

function intelSystem(fixture: IntelResult): IntelSystemEntry {
  return firstIntelEntry(fixture) as IntelSystemEntry;
}

test('faction_query_intel prints Position after Police and before Intel tick', () => {
  const fixture = cloneIntelFixture();
  const entry = intelSystem(fixture);
  entry.position = { x: 0, y: -44.5, z: 9 };
  fixture.entries.push({
    system_id: 'proxima',
    name: 'Proxima',
    pois: [{ id: 'px', name: 'Rock', type: 'asteroid', position: { x: 9, y: 9 } }],
  });
  const stdout = renderIntel(fixture);
  const lines = stdout.split('\n');
  const police = lines.indexOf('Police: 3');
  const position = lines.indexOf('Position: (0, -44.5)');
  const tick = lines.findIndex((line) => line.startsWith('Intel tick:'));
  const proxima = lines.findIndex((line) => line.includes('Proxima') && line.includes('(proxima)'));

  expect(position).toBe(police + 1);
  expect(tick).toBe(position + 1);
  expect(stdout).toContain('Position: (0, -44.5)');
  expect(stdout).not.toContain('(12, -4)');
  expect(stdout).not.toContain('(9, 9)');
  expect(stdout).not.toContain('Galactic');
  expect(stdout).not.toContain('unknown');
  expect(lines.filter((line) => line.startsWith('Position:'))).toEqual(['Position: (0, -44.5)']);
  expect(proxima).toBeGreaterThan(tick);
});

test('faction_query_intel prints ungrouped negative and zero positions without a unit', () => {
  const grouped = cloneIntelFixture();
  intelSystem(grouped).position = { x: 1000000, y: -2000000.5 };
  expect(renderIntel(grouped).split('\n')).toContain('Position: (1000000, -2000000.5)');

  const zeros = cloneIntelFixture();
  intelSystem(zeros).position = { x: -0, y: 0 };
  const zeroLines = renderIntel(zeros).split('\n');
  expect(zeroLines).toContain('Position: (0, 0)');
  expect(zeroLines.indexOf('Position: (0, 0)')).toBe(zeroLines.indexOf('Police: 3') + 1);
});

test('faction_query_intel prints Position after the heading when Police is omitted', () => {
  const withEmpire = cloneIntelFixture();
  const empireEntry = intelSystem(withEmpire);
  delete empireEntry.police_level;
  empireEntry.position = { x: -3, y: 4 };
  const empireLines = renderIntel(withEmpire).split('\n');
  const empireHeading = empireLines.findIndex((line) => line.includes('Sol') && line.includes('(sol)'));
  const empire = empireLines.indexOf('Empire: solarian');
  const empirePosition = empireLines.indexOf('Position: (-3, 4)');
  const empireTick = empireLines.findIndex((line) => line.startsWith('Intel tick:'));

  expect(empire).toBe(empireHeading + 1);
  expect(empirePosition).toBe(empire + 1);
  expect(empireTick).toBe(empirePosition + 1);

  const bare = cloneIntelFixture();
  const bareEntry = intelSystem(bare);
  bareEntry.empire = '';
  delete bareEntry.police_level;
  bareEntry.position = { x: 1, y: 2 };
  const bareLines = renderIntel(bare).split('\n');
  const bareHeading = bareLines.findIndex((line) => line.includes('Sol') && line.includes('(sol)'));
  expect(bareLines.indexOf('Position: (1, 2)')).toBe(bareHeading + 1);
  expect(bareLines.findIndex((line) => line.startsWith('Intel tick:'))).toBe(bareHeading + 2);
  expect(bareLines).not.toContain('Empire:');
  expect(bareLines).not.toContain('Police:');
});

test('faction_query_intel omits Position when coordinates are missing or not finite numbers', () => {
  const omitted = renderIntel(cloneIntelFixture());
  expect(omitted).not.toContain('Position:');
  expect(omitted).not.toContain('(12, -4)');
  expect(omitted).toContain('Sol Gas Cloud');

  const badValues: unknown[] = [
    null,
    'nope',
    4,
    [],
    [1, 2],
    {},
    { x: 1 },
    { y: 2 },
    { x: 1, y: null },
    { x: null, y: 2 },
    { x: '1', y: 2 },
    { x: 1, y: '2' },
    { x: Number.NaN, y: 1 },
    { x: 1, y: Number.POSITIVE_INFINITY },
    { x: Number.NEGATIVE_INFINITY, y: 0 },
    { x: true, y: 1 },
    { x: 1n, y: 2n },
  ];
  for (const position of badValues) {
    const fixture = cloneIntelFixture();
    intelSystem(fixture).position = position;
    const stdout = renderIntel(fixture);
    expect(stdout).not.toContain('Position:');
    expect(stdout).not.toContain('(12, -4)');
    expect(stdout).toContain('Police: 3');
    expect(stdout).toContain('Intel tick:');
    expect(stdout).not.toContain('unknown');
  }
});

test('faction_query_intel with an empty empire prints the system heading and omits Empire:', () => {
  const fixture = cloneIntelFixture();
  const entry = firstIntelEntry(fixture) as IntelResult['entries'][number] & { empire?: string };
  entry.empire = '';
  const stdout = renderIntel(fixture);

  expect(stdout).toContain('Sol (sol)');
  expect(stdout).not.toContain('Empire:');
});

test('faction_query_intel --format text uses the description lines', () => {
  const fixture = cloneIntelFixture();
  firstIntelEntry(fixture).description = '  Birthplace system  ';
  firstIntelPoi(fixture).description = '  Dense mining field  ';
  const stdout = renderIntel(fixture, { format: 'text' });

  expect(stdoutLine(stdout, 'Description: Birthplace system')).toBe('Description: Birthplace system');
  expect(stdoutLine(stdout, '    Description: Dense mining field')).toBe('    Description: Dense mining field');
  expect(stdout).not.toContain('=== Response ===');
});

test('faction_query_intel json keeps description and does not add the label', () => {
  const fixture = cloneIntelFixture();
  firstIntelEntry(fixture).description = 'Birthplace system';
  firstIntelPoi(fixture).description = 'Dense mining field';
  const jsonStdout = renderStructuredResult(
    'faction_query_intel',
    fixture,
    { ...options, format: 'json' },
    context,
  ).stdout.join('\n');
  const parsed = JSON.parse(jsonStdout) as IntelResult;

  expect(parsed.entries[0]?.description).toBe('Birthplace system');
  expect(parsed.entries[0]?.pois[0]?.description).toBe('Dense mining field');
  expect(jsonStdout).not.toContain('Description:');
  expect(jsonStdout).not.toContain('=== Faction Intel ===');

  const yamlStdout = renderStructuredResult(
    'faction_query_intel',
    fixture,
    { ...options, format: 'yaml' },
    context,
  ).stdout.join('\n');
  expect(yamlStdout).toContain('Birthplace system');
  expect(yamlStdout).toContain('Dense mining field');
  expect(yamlStdout).not.toContain('=== Faction Intel ===');
});

test('faction_query_intel search keeps descriptions on the matched row', () => {
  const fixture = cloneIntelFixture();
  fixture.live_systems = ['sol', 'proxima'];
  firstIntelPoi(fixture).read_at_tick = fixture.current_tick;
  firstIntelEntry(fixture).description = 'System lore';
  firstIntelPoi(fixture).description = 'Dense mining field';
  firstIntelEntry(fixture).pois.push({
    id: 'sol_belt',
    type: 'asteroid',
    name: 'Sol Belt',
    description: 'Other belt',
    resources: [{ resource_id: 'iron_ore', richness: 3, remaining: 10, max_remaining: 40, depletion_percent: 75 }],
  });
  const stdout = renderIntel(fixture, { outputSearch: 'hydrogen' });

  expect(stdoutLine(stdout, 'Description: System lore')).toBe('Description: System lore');
  expect(stdoutLine(stdout, '    Description: Dense mining field')).toBe('    Description: Dense mining field');
  expect(stdout).toContain('Live systems: sol, proxima');
  expect(stdout).toContain('hydrogen_gas');
  expect(stdout).not.toContain('Sol Belt');
  expect(stdout).not.toContain('Other belt');
  expect(stdout).not.toContain('argon_gas');
});

test('faction_query_intel keeps an internal newline and repeated spaces in a description', () => {
  const fixture = cloneIntelFixture();
  firstIntelEntry(fixture).description = '  line one\nline  two  ';
  firstIntelPoi(fixture).description = '  belt  one\nline two  ';
  const stdout = renderIntel(fixture);
  const lines = stdout.split('\n');
  const systemAt = lines.indexOf('Description: line one');
  const poiAt = lines.indexOf('    Description: belt  one');

  expect(stdout).toContain('Description: line one\nline  two');
  expect(stdout).toContain('    Description: belt  one\nline two');
  expect(systemAt).toBeGreaterThan(-1);
  expect(lines[systemAt + 1]).toBe('line  two');
  expect(poiAt).toBeGreaterThan(-1);
  expect(lines[poiAt + 1]).toBe('line two');
  expect(stdout).not.toContain('Description: line one line');
  expect(stdout).not.toContain('    line  two');
  expect(stdout).not.toContain('    line two');
});

function intelMineLines(stdout: string): string[] {
  return stdout.split('\n').filter((line) => line.startsWith('      -') || line === '      -');
}

test('faction_query_intel prints mine readings as sent', () => {
  const fixture = cloneIntelFixture();
  firstIntelPoi(fixture).mines = [
    null,
    'nope',
    false,
    { mine_type: 'scrap_mine', count: 4, ours: 1 },
    { mine_type: 'plasma', count: 0 },
    { mine_type: '  spaced  ', count: 0, ours: 0 },
    { mine_type: 'neg', count: -3, ours: -0 },
    { mine_type: 'big', count: Number.POSITIVE_INFINITY, ours: 2 },
    { mine_type: 'text', count: '9', ours: null },
    { mine_type: 'wide', count: 1000, ours: 7n },
    { mine_type: 'count_bigint', count: 9n, ours: 3 },
    { mine_type: 'unknown_future_mine', count: 8, ours: 0 },
    { mine_type: '', count: 1 },
    { count: 5, ours: 1 },
    {},
    [],
  ];
  const stdout = renderIntel(fixture);

  expect(intelMineLines(stdout)).toEqual([
    '      - type: scrap_mine, count: 4, ours: 1',
    '      - type: plasma, count: 0',
    '      - type:   spaced  , count: 0, ours: 0',
    '      - type: neg, count: -3, ours: 0',
    '      - type: big, ours: 2',
    '      - type: text',
    '      - type: wide, count: 1000',
    '      - type: count_bigint, ours: 3',
    '      - type: unknown_future_mine, count: 8, ours: 0',
    '      - type: , count: 1',
    '      - count: 5, ours: 1',
    '      -',
  ]);
  expect(stdout).not.toContain('nope');
  expect(stdout).not.toContain('Scrap Mine');
  expect(stdout).not.toContain('1,000');
  expect(stdout).not.toContain('ours: 7');
  expect(stdout).not.toContain('count: 9');
  expect(stdout).not.toContain('Yours');
  expect(stdout).not.toContain('=== Mines ===');
  expect(stdout).toContain('    The mine list is unverified.');
  expect(stdout).not.toContain('Mines read at tick');
  expect(stdout).not.toContain('Mines scan power');
  expect(stdout).not.toContain('read_at_tick:');
  expect(stdout.indexOf('argon_gas')).toBeLessThan(stdout.indexOf('    Mines:'));
  expect(stdout.indexOf('    Mines:')).toBeLessThan(stdout.indexOf('    The mine list is unverified.'));
  expect(stdout.indexOf('    Read at tick: unverified')).toBeLessThan(stdout.indexOf('    Mines:'));
});

test('faction_query_intel prints mines read at tick including 0 and bigint', () => {
  for (const tick of [0, -0, 0n, 900680n, -1, 9007199254740993n]) {
    const fixture = cloneIntelFixture();
    firstIntelPoi(fixture).mines = [{ mine_type: 'scrap_mine', count: 1, ours: 1 }];
    firstIntelPoi(fixture).mines_read_at_tick = tick;
    const stdout = renderIntel(fixture);

    expect(stdoutLine(stdout, 'Mines read at tick:')).toBe(`    Mines read at tick: ${tick.toString()}`);
    expect(stdout).toContain('type: scrap_mine, count: 1, ours: 1');
    expect(stdout).not.toContain('read_at_tick:');
    expect(stdout).not.toContain('Mines scan power');
    expect(stdout).not.toContain('The mine list is unverified.');
    expect(stdout).not.toContain('snapshot');
    expect(stdout).not.toContain(', live');
  }
});

test('faction_query_intel prints a mine tick without a list and skips a bad tick', () => {
  const foundNone = cloneIntelFixture();
  firstIntelPoi(foundNone).mines_read_at_tick = 0;
  const foundNoneStdout = renderIntel(foundNone);
  expect(foundNoneStdout).toContain('    Mines read at tick: 0');
  expect(foundNoneStdout).not.toContain('    Mines:');
  expect(foundNoneStdout).not.toContain('The mine list is unverified.');
  expect(foundNoneStdout).toContain('    Read at tick: unverified');

  for (const mines of [undefined, [], null, 'scrap_mine', [null, 'nope', 4], { mine_type: 'nested' }]) {
    const fixture = cloneIntelFixture();
    const poi = firstIntelPoi(fixture);
    if (mines === undefined) delete poi.mines;
    else poi.mines = mines;
    poi.mines_read_at_tick = 12;
    poi.poi = { mines: [{ mine_type: 'nested_mine', count: 9, ours: 9 }] };
    const stdout = renderIntel(fixture);
    expect(stdout).toContain('    Mines read at tick: 12');
    expect(stdout).not.toContain('    Mines:');
    expect(stdout).not.toContain('The mine list is unverified.');
    expect(stdout).not.toContain('nested');
    expect(stdout).not.toContain('nope');
  }

  for (const tick of [null, '0', 1.5, Number.NaN, Number.POSITIVE_INFINITY, true, { tick: 1 }]) {
    const fixture = cloneIntelFixture();
    firstIntelPoi(fixture).mines = [{ mine_type: 'scrap_mine', count: 2 }];
    firstIntelPoi(fixture).mines_read_at_tick = tick;
    const stdout = renderIntel(fixture);
    expect(stdout).toContain('type: scrap_mine, count: 2');
    expect(stdout).not.toContain('ours:');
    expect(stdout).not.toContain('Mines read at tick');
    expect(stdout).not.toContain('The mine list is unverified.');
  }

  const absent = renderIntel(cloneIntelFixture());
  expect(absent).not.toContain('Mines');
  expect(absent).not.toContain('The mine list is unverified.');
  expect(absent).toContain('    Read at tick: unverified');

  const skipped = cloneIntelFixture();
  firstIntelPoi(skipped).mines = [null, 'nope', 4];
  const skippedStdout = renderIntel(skipped);
  expect(skippedStdout).not.toContain('    Mines:');
  expect(skippedStdout).not.toContain('The mine list is unverified.');
  expect(skippedStdout).not.toContain('Mines read at tick');
  expect(skippedStdout).not.toContain('nope');
});

test('faction_query_intel keeps each POI mine list separate', () => {
  const fixture = cloneIntelFixture();
  const first = firstIntelPoi(fixture);
  first.mines = [{ mine_type: 'scrap_mine', count: 2, ours: 1 }];
  first.mines_read_at_tick = 3;
  firstIntelEntry(fixture).pois.push({
    id: 'sol_belt',
    name: 'Sol Belt',
    type: 'asteroid',
    resources: [{ resource_id: 'iron_ore', richness: 1, remaining: 4, max_remaining: 8 }],
    mines: [{ mine_type: 'marker', count: 0 }],
  });
  const stdout = renderIntel(fixture);
  const scrapAt = stdout.indexOf('type: scrap_mine, count: 2, ours: 1');
  const tickAt = stdout.indexOf('    Mines read at tick: 3');
  const beltAt = stdout.indexOf('Sol Belt');
  const markerAt = stdout.indexOf('type: marker, count: 0');
  const unverifiedAt = stdout.indexOf('    The mine list is unverified.');

  expect(scrapAt).toBeGreaterThan(-1);
  expect(tickAt).toBeGreaterThan(scrapAt);
  expect(beltAt).toBeGreaterThan(tickAt);
  expect(markerAt).toBeGreaterThan(beltAt);
  expect(unverifiedAt).toBeGreaterThan(markerAt);
  expect(stdout.split('Mines read at tick').length).toBe(2);
  expect(stdout).not.toContain('type: marker, count: 0, ours');
  expect(stdout.indexOf('iron_ore')).toBeLessThan(markerAt);
});

test('faction_query_intel prints mine scan power and per-type read ticks', () => {
  const fixture = cloneIntelFixture();
  const poi = firstIntelPoi(fixture);
  poi.mines_read_at_tick = 40;
  poi.mines_scan_power = 12;
  poi.mines = [
    { mine_type: 'scrap_mine', count: 2, ours: 1, read_at_tick: 10 },
    { mine_type: 'fresh', count: 1, ours: 0 },
    { mine_type: 'zero', count: 0, read_at_tick: 0 },
    { mine_type: 'big', count: 3, read_at_tick: 9007199254740993n },
    { mine_type: 'neg', count: 1, read_at_tick: -1n },
    { mine_type: 'bad', count: 4, read_at_tick: 1.5 },
    { read_at_tick: 7 },
    { mine_type: 'kept', count: 8, ours: 2 },
  ];
  const stdout = renderIntel(fixture);

  expect(intelMineLines(stdout)).toEqual([
    '      - type: scrap_mine, count: 2, ours: 1, read_at_tick: 10',
    '      - type: fresh, count: 1, ours: 0',
    '      - type: zero, count: 0, read_at_tick: 0',
    '      - type: big, count: 3, read_at_tick: 9007199254740993',
    '      - type: neg, count: 1, read_at_tick: -1',
    '      - type: bad, count: 4',
    '      - read_at_tick: 7',
    '      - type: kept, count: 8, ours: 2',
  ]);
  expect(stdout).toContain('    Mines read at tick: 40');
  expect(stdout).toContain('    Mines scan power: 12');
  expect(stdout).not.toContain('The mine list is unverified.');
  const minesAt = stdout.indexOf('    Mines:');
  const tickAt = stdout.indexOf('    Mines read at tick: 40');
  const powerAt = stdout.indexOf('    Mines scan power: 12');
  expect(minesAt).toBeGreaterThan(-1);
  expect(tickAt).toBeGreaterThan(minesAt);
  expect(powerAt).toBeGreaterThan(tickAt);
  expect(stdout).not.toContain('type: fresh, count: 1, ours: 0, read_at_tick');
  expect(stdout).not.toContain('type: kept, count: 8, ours: 2, read_at_tick');
});

test('faction_query_intel prints mines scan power including 0 and skips an omitted power', () => {
  for (const power of [0, -0, 0n, 900680n, -1, 9007199254740993n]) {
    const fixture = cloneIntelFixture();
    firstIntelPoi(fixture).mines_scan_power = power;
    const stdout = renderIntel(fixture);

    expect(stdoutLine(stdout, 'Mines scan power:')).toBe(`    Mines scan power: ${power.toString()}`);
    expect(stdout).not.toContain('    Mines:');
    expect(stdout).not.toContain('The mine list is unverified.');
    expect(stdout).toContain('    Read at tick: unverified');
  }

  const withList = cloneIntelFixture();
  const poi = firstIntelPoi(withList);
  poi.mines = [{ mine_type: 'scrap_mine', count: 1 }];
  poi.mines_scan_power = 0;
  const listed = renderIntel(withList);
  expect(listed).toContain('type: scrap_mine, count: 1');
  expect(listed).toContain('    The mine list is unverified.');
  expect(listed).toContain('    Mines scan power: 0');
  expect(listed.indexOf('    The mine list is unverified.')).toBeLessThan(listed.indexOf('    Mines scan power: 0'));
  expect(listed).not.toContain('read_at_tick:');
  expect(listed).not.toContain('Mines read at tick');

  for (const power of [null, '0', 1.5, Number.NaN, Number.POSITIVE_INFINITY, true, { power: 1 }]) {
    const fixture = cloneIntelFixture();
    const bad = firstIntelPoi(fixture);
    bad.mines = [{ mine_type: 'scrap_mine', count: 2, read_at_tick: '3' }];
    bad.mines_read_at_tick = 9;
    bad.mines_scan_power = power;
    const stdout = renderIntel(fixture);
    expect(stdout).toContain('type: scrap_mine, count: 2');
    expect(stdout).not.toContain('read_at_tick:');
    expect(stdout).toContain('    Mines read at tick: 9');
    expect(stdout).not.toContain('Mines scan power');
    expect(stdout).not.toContain('The mine list is unverified.');
  }

  const omitted = cloneIntelFixture();
  const omittedPoi = firstIntelPoi(omitted);
  omittedPoi.mines = [{ mine_type: 'scrap_mine', count: 1, ours: 1, read_at_tick: null }];
  omittedPoi.mines_read_at_tick = 4;
  const omittedStdout = renderIntel(omitted);
  expect(omittedStdout).toContain('type: scrap_mine, count: 1, ours: 1');
  expect(omittedStdout).toContain('    Mines read at tick: 4');
  expect(omittedStdout).not.toContain('Mines scan power');
  expect(omittedStdout).not.toContain('read_at_tick:');
});

function renderSupplyCommission(fixture: Record<string, unknown>) {
  return renderStructuredResult('commission_supply', structuredClone(fixture), options, context);
}

test('supply_commission prints material names with needed and gathered progress', () => {
  const stdout = renderSupplyCommission(supplyCommissionFixture).stdout.join('\n');

  expect(stdout).toContain('=== Commission Supplied ===');
  expect(stdout).toContain('Materials supplied.');
  expect(stdout).toContain('ID: commission-1');
  expect(stdout).toContain('Donated: Nanite Hull Coating (nanite_hull_coating) x1');
  expect(stdout).toContain('Status: pending');
  expect(stdout).toContain('All sourced: no');
  expect(stdout).toContain('Credits: 5,000 cr');
  expect(stdout).toContain('=== Materials ===');
  expect(stdout).toContain('Steel Plate');
  expect(stdout).toContain('Nanite Hull Coating');
  expect(stdout).toMatch(/Steel Plate\s+\|\s+12\s+\|\s+12\s+\|\s+yes/);
  expect(stdout).toMatch(/Nanite Hull Coating\s+\|\s+1\s+\|\s+0\s+\|\s+no/);
  expect(stdout).not.toContain('Materials: 2 item(s)');
  expect(stdout).not.toContain('=== Response ===');
});

test('supply_commission omits the materials table when materials is empty', () => {
  const stdout = renderSupplyCommission({ ...supplyCommissionFixture, materials: [] }).stdout.join('\n');

  expect(stdout).toContain('=== Commission Supplied ===');
  expect(stdout).toContain('ID: commission-1');
  expect(stdout).toContain('Donated: Nanite Hull Coating (nanite_hull_coating) x1');
  expect(stdout).not.toContain('=== Materials ===');
  expect(stdout).not.toContain('(None)');
  expect(stdout).not.toContain('=== Response ===');
});

test('supply_commission omits the materials table when materials has no records', () => {
  const stdout = renderSupplyCommission({
    ...supplyCommissionFixture,
    materials: ['not-a-record', 4, null],
  }).stdout.join('\n');

  expect(stdout).toContain('=== Commission Supplied ===');
  expect(stdout).not.toContain('=== Materials ===');
  expect(stdout).not.toContain('(None)');
});

test('supply_commission falls back to item_id when material name is missing or empty', () => {
  for (const name of [undefined, '', null]) {
    const stdout = renderSupplyCommission({
      ...supplyCommissionFixture,
      materials: [{ item_id: 'steel_plate', name, needed: 12, gathered: 8, complete: false }],
    }).stdout.join('\n');

    expect(stdout).toContain('=== Materials ===');
    expect(stdout).toContain('steel_plate');
    expect(stdout).toMatch(/steel_plate\s+\|\s+12\s+\|\s+8\s+\|\s+no/);
    expect(stdout).not.toContain('Steel Plate');
  }
});

test('supply_commission omits credits when absent and prints all sourced yes', () => {
  const { credits: _credits, ...withoutCredits } = supplyCommissionFixture;
  const stdout = renderSupplyCommission({ ...withoutCredits, all_sourced: true }).stdout.join('\n');

  expect(stdout).toContain('All sourced: yes');
  expect(stdout).not.toContain('Credits:');
  expect(stdout).not.toContain('All sourced: no');
});

test('supply_commission formats an all-sourced receipt without a materials array', () => {
  const { materials: _materials, credits: _credits, ...receipt } = supplyCommissionFixture;
  const stdout = renderSupplyCommission({
    ...receipt,
    all_sourced: true,
  }).stdout.join('\n');

  expect(stdout).toContain('=== Commission Supplied ===');
  expect(stdout).toContain('Donated: Nanite Hull Coating (nanite_hull_coating) x1');
  expect(stdout).toContain('All sourced: yes');
  expect(stdout).not.toContain('=== Materials ===');
  expect(stdout).not.toContain('Credits:');
  expect(stdout).not.toContain('=== Response ===');
});

test('supply_commission donated supplied of 0 prints x0', () => {
  const stdout = renderSupplyCommission({ ...supplyCommissionFixture, supplied: 0 }).stdout.join('\n');

  expect(stdout).toContain('x0');
  expect(stdout).not.toContain('=== Response ===');
});

test('one-item view_market book with no buy or sell orders prints (no orders)', () => {
  const stdout = renderStructuredResult(
    'market_view',
    {
      action: 'view_market',
      base_id: 'earth_station',
      items: [
        {
          item_id: 'ore_iron',
          item_name: 'Iron Ore',
          buy_orders: [],
          sell_orders: [],
        },
      ],
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('(no orders)');
});

test('market view display name hits the same item-exchange book as market_view', () => {
  const fixture = {
    action: 'view_market',
    base_id: 'earth_station',
    items: [
      {
        item_id: 'ore_iron',
        item_name: 'Iron Ore',
        buy_orders: [],
        sell_orders: [],
      },
    ],
  };
  const flat = renderStructuredResult('market_view', fixture, options, context).stdout.join('\n');
  const spaced = renderStructuredResult('market view', fixture, options, context).stdout.join('\n');
  expect(spaced).toBe(flat);
  expect(spaced).toContain('(no orders)');
  expect(spaced).not.toContain('=== Response ===');
});

test('two-item view_market summary blanks Best Buy and Buy Depth when best buy quantity is a bigint', () => {
  const stdout = renderStructuredResult(
    'market_view',
    {
      action: 'view_market',
      base_id: 'earth_station',
      items: [
        {
          item_id: 'ore_iron',
          item_name: 'Iron Ore',
          buy_orders: [{ price_each: 15, quantity: 500n }],
          sell_orders: [],
        },
        {
          item_id: 'fuel_cell',
          item_name: 'Fuel Cell',
          buy_orders: [{ price_each: 22, quantity: 7 }],
          sell_orders: [],
        },
      ],
    },
    options,
    context,
  ).stdout.join('\n');

  const iron = stdout.split('\n').find((line) => line.includes('ore_iron'));
  const fuel = stdout.split('\n').find((line) => line.includes('fuel_cell'));

  expect(iron).toMatch(/ore_iron\s+\|\s+\|\s+\|/);
  expect(fuel).toContain('22 cr');
  expect(fuel).toContain('7 / 1');
  expect(stdout).not.toContain('15 cr');
  expect(stdout).not.toContain('500');
  expect(stdout).not.toContain('=== Response ===');
});

test('view_market with action, base_id, and items [] prints (empty)', () => {
  const stdout = renderStructuredResult(
    'market_view',
    {
      action: 'view_market',
      base_id: 'earth_station',
      items: [],
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('(empty)');
  expect(stdout).not.toContain('=== Items ===');
  expect(stdout).not.toContain('=== Response ===');
});

function renderViewMarket(result: Record<string, unknown>): string {
  return renderStructuredResult('market_view', result, options, context).stdout.join('\n');
}

test('view_market prints a non-blank message as sent and skips (empty)', () => {
  const message = '  No orders in this category. ';
  const stdout = renderViewMarket({
    action: 'view_market',
    base_id: 'earth_station',
    items: [],
    message,
  });

  expect(stdout).toContain(message);
  expect(stdout).not.toContain('(empty)');
  expect(stdout).not.toContain('nothing matches');
  expect(stdout).not.toContain('=== Items ===');
  expect(stdout).not.toContain('=== Response ===');
});

test('view_market keeps (empty) when message is omitted, blank, or not a string', () => {
  const omitted = renderViewMarket({
    action: 'view_market',
    base_id: 'earth_station',
    items: [],
  });
  expect(omitted).toContain('(empty)');

  for (const message of ['', '   ', '\n\t', 4]) {
    const stdout = renderViewMarket({
      action: 'view_market',
      base_id: 'earth_station',
      items: [],
      message,
    });
    expect(stdout).toBe(omitted);
  }
});

test('view_market prints message on a populated book and keeps fuel and sold-out rows', () => {
  const message = 'Category ore.';
  const stdout = renderViewMarket({ ...viewMarketFixture, message });

  expect(stdout).toContain(message);
  expect(stdout).toContain('Fuel Cell');
  expect(stdout).toContain('fuel_cell');
  expect(stdout).toContain('Iron Ore');
  expect(stdout).not.toContain('(empty)');
  expect(stdout).not.toContain('=== Response ===');
});

test('view_market omits a blank message on a populated book', () => {
  const { message: _message, ...withoutMessage } = viewMarketFixture;
  const omitted = renderViewMarket(withoutMessage);
  const blank = renderViewMarket({ ...viewMarketFixture, message: '  \n ' });

  expect(blank).toBe(omitted);
  expect(blank).not.toContain('Market at Earth Station');
  expect(blank).toContain('Fuel Cell');
});

test('subscribe_market does not print its message as a market view line', () => {
  const stdout = renderStructuredResult('market_subscribe', subscribeMarketFixture, options, context).stdout.join('\n');

  expect(stdout).toContain('Iron Ore');
  expect(stdout).not.toContain('Subscribed to market updates.');
});

test('one-item view_market tags a non-player buy source', () => {
  const stdout = renderStructuredResult(
    'market_view',
    {
      action: 'view_market',
      base_id: 'earth_station',
      items: [
        {
          item_id: 'ore_iron',
          item_name: 'Iron Ore',
          buy_orders: [{ price_each: 15, quantity: 500, source: 'npc' }],
          sell_orders: [],
        },
      ],
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('15 cr x 500 [npc]');
  expect(stdout).not.toContain('[station]');
  expect(stdout).not.toContain('[player]');
});

test('empty view_insurance policies array prints No active policies.', () => {
  for (const command of ['insurance_view', 'insurance view']) {
    const stdout = renderStructuredResult(command, { policies: [] }, options, context).stdout.join('\n');
    expect(stdout, command).toContain('No active policies.');
    expect(stdout, command).not.toContain('=== Response ===');
  }
});

test('view_insurance risk factors without policy id use the ship class', () => {
  const stdout = renderStructuredResult(
    'insurance_view',
    {
      policies: [
        {
          ship_class: 'prospector',
          risk_factors: [{ name: 'Recent deaths', multiplier: 1.4, detail: 'One loss in the last 7 days' }],
        },
      ],
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('=== Risk Factors (prospector) ===');
});

test('view_insurance risk factors with neither policy id nor ship class use policy', () => {
  const stdout = renderStructuredResult(
    'insurance_view',
    {
      policies: [
        {
          risk_factors: [{ name: 'Recent deaths', multiplier: 1.4, detail: 'One loss in the last 7 days' }],
        },
      ],
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('=== Risk Factors (policy) ===');
});

test('a view_insurance policy without risk_factors prints the policies table and omits Risk Factors and (None)', () => {
  const stdout = renderStructuredResult(
    'insurance_view',
    {
      policies: [
        {
          ship_class: 'prospector',
          policy_id: 'policy-1',
          coverage: 85000,
        },
      ],
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('=== Policies ===');
  expect(stdout).toContain('prospector');
  expect(stdout).not.toContain('Risk Factors');
  expect(stdout).not.toContain('(None)');
});

test('get_insurance_quote with quote.refused true prints Refused: yes', () => {
  const stdout = renderStructuredResult(
    'insurance_quote',
    {
      quote: {
        refused: true,
      },
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Refused: yes');
  expect(stdout).not.toContain('Refused: no');
  expect(stdout).not.toContain('=== Response ===');
});

test('a get_insurance_quote with no factors prints the quote heading and omits Risk Factors', () => {
  const stdout = renderStructuredResult(
    'insurance_quote',
    {
      quote: {
        premium: 1200,
        coverage: 85000,
      },
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('=== Insurance Quote ===');
  expect(stdout).not.toContain('Risk Factors');
});

test('get_insurance_quote with risk_score 0 prints Risk score: 0 and not the raw response', () => {
  const stdout = renderStructuredResult(
    'insurance_quote',
    {
      quote: {
        risk_score: 0,
      },
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Risk score: 0');
  expect(stdout).not.toContain('=== Response ===');
});

test('get_insurance_quote with premium 0 prints Premium: 0 cr and not the raw response', () => {
  const stdout = renderStructuredResult(
    'insurance_quote',
    {
      quote: {
        premium: 0,
      },
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Premium: 0 cr');
  expect(stdout).not.toContain('=== Response ===');
});

test('get_insurance_quote with fitted_value 0 prints Fitted value: 0 cr', () => {
  const stdout = renderStructuredResult(
    'insurance_quote',
    {
      quote: {
        fitted_value: 0,
      },
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Fitted value: 0 cr');
  expect(stdout).not.toContain('=== Response ===');
});

test('get_insurance_quote with coverage 0 prints Coverage: 0 cr and not the raw response', () => {
  const stdout = renderStructuredResult(
    'insurance_quote',
    {
      quote: {
        coverage: 0,
      },
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Coverage: 0 cr');
  expect(stdout).not.toContain('=== Response ===');
});

test('get_insurance_quote with expires_in 0 prints Expires in: 0 and not the raw response', () => {
  const stdout = renderStructuredResult(
    'insurance_quote',
    {
      quote: {
        expires_in: 0,
      },
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Expires in: 0');
  expect(stdout).not.toContain('=== Response ===');
});

function policyTableCells(stdout: string): { header: string[]; row: string[] } {
  const lines = stdout.split('\n');
  const header = lines.find((line) => line.includes('Payout now'));
  const row = lines.find((line) => line.includes('prospector'));
  const cells = (line: string | undefined) => line?.split('|').map((cell) => cell.trim()) ?? [];
  return { header: cells(header), row: cells(row) };
}

test('insurance view prints payout_now as sent, including 0 and bigint, and leaves other values blank', () => {
  const policy = {
    ship_class: 'prospector',
    coverage: 85000,
    premium: 1200,
    risk_score: 1.4,
    policy_id: 'policy-1',
  };
  const zero = renderStructuredResult(
    'insurance view',
    { policies: [{ ...policy, payout_now: 0 }] },
    options,
    context,
  ).stdout.join('\n');
  expect(policyTableCells(zero).header).toContain('Payout now');
  expect(policyTableCells(zero).row[3]).toBe('0');
  expect(zero).not.toContain('=== Response ===');

  const bigint = renderStructuredResult(
    'insurance_view',
    { policies: [{ ...policy, payout_now: 9007199254740993n }] },
    options,
    context,
  ).stdout.join('\n');
  expect(policyTableCells(bigint).row[3]).toBe('9007199254740993');
  expect(bigint).not.toContain('9007199254740992');

  const omitted = renderStructuredResult('insurance_view', { policies: [policy] }, options, context).stdout.join('\n');
  expect(policyTableCells(omitted).header).toContain('Payout now');
  expect(policyTableCells(omitted).row[1]).toBe('85000');
  expect(policyTableCells(omitted).row[3]).toBe('');

  for (const payoutNow of ['0', Number.NaN, Number.POSITIVE_INFINITY, true, null]) {
    const stdout = renderStructuredResult(
      'insurance view',
      { policies: [{ ...policy, payout_now: payoutNow }] },
      options,
      context,
    ).stdout.join('\n');
    expect(policyTableCells(stdout).row[3], String(payoutNow)).toBe('');
  }
});

test('insurance quote prints refund when it is a finite number or bigint and omits an absent key', () => {
  const quote = { fitted_value: 85000, coverage: 40000, premium: 1200 };
  const zero = renderStructuredResult(
    'insurance quote',
    { quote: { ...quote, refund: 0 } },
    options,
    context,
  ).stdout.join('\n');
  expect(zero).toContain('Refund: 0');
  expect(zero).not.toContain('Refund: 0 cr');
  expect(zero).not.toContain('=== Response ===');

  const bigint = renderStructuredResult(
    'insurance_quote',
    { quote: { ...quote, refund: 9007199254740993n } },
    options,
    context,
  ).stdout.join('\n');
  expect(bigint).toContain('Refund: 9007199254740993');
  expect(bigint).not.toContain('9007199254740992');

  const omitted = renderStructuredResult('insurance_quote', { quote }, options, context).stdout.join('\n');
  expect(omitted).not.toContain('Refund');
  expect(omitted).toContain('Premium: 1,200 cr');

  for (const refund of ['0', Number.NaN, Number.POSITIVE_INFINITY, true, null]) {
    const stdout = renderStructuredResult(
      'insurance quote',
      { quote: { ...quote, refund } },
      options,
      context,
    ).stdout.join('\n');
    expect(stdout, String(refund)).not.toContain('Refund');
  }
});

test('insurance buy prints refunded under the quote rule and keeps the policy fields', () => {
  const body = {
    policy_id: 'policy-1',
    coverage: 85000,
    premium: 1200,
    expires_at: '2026-07-21T12:00:00Z',
    remaining_credits: 40000,
    message: 'Insurance purchased.',
    factors: [{ name: 'Recent deaths', multiplier: 1.4, detail: 'One loss' }],
  };
  const required = [
    'Policy Id: policy-1',
    'Coverage: 85000',
    'Premium: 1200',
    'Expires At: 2026-07-21T12:00:00Z',
    'Remaining Credits: 40000',
    'Message: Insurance purchased.',
  ];

  const zero = renderStructuredResult('insurance buy', { ...body, refunded: 0 }, options, context).stdout.join('\n');
  expect(zero).toContain('Refunded: 0');
  for (const line of required) expect(zero).toContain(line);
  expect(zero).not.toContain('=== Response ===');

  const bigint = renderStructuredResult(
    'insurance_buy',
    { ...body, refunded: 9007199254740993n },
    options,
    context,
  ).stdout.join('\n');
  expect(bigint).toContain('Refunded: 9007199254740993');
  expect(bigint).not.toContain('9007199254740992');
  for (const line of required) expect(bigint).toContain(line);
  expect(bigint).not.toContain('=== Response ===');

  const omitted = renderStructuredResult('insurance buy', body, options, context).stdout.join('\n');
  expect(omitted).not.toContain('Refunded');
  for (const line of required) expect(omitted).toContain(line);

  for (const refunded of ['0', Number.NaN, Number.POSITIVE_INFINITY, true, null]) {
    const stdout = renderStructuredResult('insurance_buy', { ...body, refunded }, options, context).stdout.join('\n');
    expect(stdout, String(refunded)).not.toContain('Refunded');
    expect(stdout, String(refunded)).toContain('Policy Id: policy-1');
  }
});

test('ship buy order with being_built false prints Building: no', () => {
  const stdout = renderStructuredResult(
    'ship_market buy_orders',
    {
      orders: [
        {
          order_id: 'ship-order-1',
          base_name: 'Earth Station',
          class_id: 'prospector',
          class_name: 'Prospector',
          being_built: false,
        },
      ],
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Building: no');
});

test('ship_market_buy_orders row without being_built omits Building', () => {
  const stdout = renderStructuredResult(
    'ship_market_buy_orders',
    {
      orders: [
        {
          order_id: 'ship-order-1',
          base_name: 'Earth Station',
          class_id: 'prospector',
          class_name: 'Prospector',
        },
      ],
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).not.toContain('Building');
});

test('ship_market_browse listing with ship_id, a numeric price, hull, and shield 0 prints the hull line', () => {
  const stdout = renderStructuredResult(
    'ship_market_browse',
    {
      base_name: 'Earth Station',
      listings: [
        {
          ship_id: 'ship-1',
          ship_name: 'Lucky Strike',
          class_id: 'prospector',
          price: 125000,
          hull: 80,
          max_hull: 100,
          shield: 0,
          listing_id: 'listing-1',
        },
      ],
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Hull: 80/100');
  expect(stdout).not.toContain('Shield');
});

test('ship_market_browse listing with price 0 prints Price: 0 credits', () => {
  const stdout = renderStructuredResult(
    'ship_market_browse',
    {
      base_name: 'Earth Station',
      listings: [
        {
          ship_id: 'ship-1',
          ship_name: 'Lucky Strike',
          class_id: 'prospector',
          price: 0,
          listing_id: 'listing-1',
        },
      ],
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Price: 0 credits');
  expect(stdout).not.toContain('=== Response ===');
});

test('ship_market_browse listing with scale 0 prints the ship name and omits (Scale', () => {
  const stdout = renderStructuredResult(
    'ship_market_browse',
    {
      base_name: 'Earth Station',
      listings: [
        {
          ship_id: 'ship-1',
          ship_name: 'Lucky Strike',
          class_id: 'prospector',
          price: 125000,
          scale: 0,
          listing_id: 'listing-1',
        },
      ],
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Lucky Strike');
  expect(stdout).not.toContain('(Scale');
});

test('ship buy order at a different station prints Station: Luna Station', () => {
  const stdout = renderStructuredResult(
    'ship_market_buy_orders',
    {
      base_name: 'Earth Station',
      orders: [
        {
          order_id: 'ship-order-1',
          base_name: 'Luna Station',
          class_id: 'prospector',
          class_name: 'Prospector',
        },
      ],
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('  Station: Luna Station');
});

test('commission_status count mismatch prints count 0 when the array is non-empty', () => {
  const stdout = renderStructuredResult(
    'commission_status',
    {
      commissions: [
        {
          commission_id: 'commission-1',
          ship_name: 'Lucky Strike',
        },
      ],
      count: 0,
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('count 0');
  expect(stdout).not.toContain('=== Response ===');
});

test('commission_quote with shipyard_tier_here and no required tier prints Shipyard tier: 2/?', () => {
  const stdout = renderStructuredResult(
    'commission_quote',
    {
      ship_class: 'prospector',
      can_commission: true,
      shipyard_tier_here: 2,
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Shipyard tier: 2/?');
  expect(stdout).not.toContain('=== Response ===');
});

test('commission_quote with build_time 0 prints Build time: 0 ticks and not the raw response', () => {
  const stdout = renderStructuredResult(
    'commission_quote',
    {
      ship_class: 'prospector',
      can_commission: true,
      build_time: 0,
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Build time: 0 ticks');
  expect(stdout).not.toContain('=== Response ===');
});

test('commission_status materials title uses viper (commission-9) when ship_name is absent', () => {
  const stdout = renderStructuredResult(
    'commission_status',
    {
      commissions: [
        {
          commission_id: 'commission-9',
          ship_class_id: 'viper',
          required_materials: { hull_plate: 2 },
        },
      ],
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('=== Materials: viper (commission-9) ===');
});

test('empty get_trades listings prints (No listings at this market)', () => {
  const stdout = renderStructuredResult(
    'get_trades',
    {
      listings: [],
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('(No listings at this market)');
});

test('get_trades incoming offer without offerer_name prints someone', () => {
  const stdout = renderStructuredResult(
    'get_trades',
    {
      incoming: [
        {
          trade_id: 'trade-1',
        },
      ],
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('someone offers');
});

test('get_trades incoming offer expires_at prints Expires', () => {
  const stdout = renderStructuredResult(
    'get_trades',
    {
      incoming: [
        {
          trade_id: 'trade-1',
          expires_at: '2026-11-01T00:00:00Z',
        },
      ],
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Expires: 2026-11-01T00:00:00Z');
  expect(stdout).not.toContain('=== Response ===');
});

test('get_trades prints a note, a toll, its tick, and a hold, and skips expires_at on that toll', () => {
  const stdout = renderStructuredResult(
    'get_trades',
    {
      incoming: [
        {
          trade_id: 'trade-toll',
          offerer_name: 'Ada',
          offer_items: [],
          request_items: [],
          request_credits: 500,
          note: '  lane fee\nnow',
          offer_safe_passage: true,
          hold: true,
          expires_tick: 15,
          expires_at: '2026-11-01T00:00:00Z',
        },
      ],
      outgoing: [
        {
          trade_id: 'trade-out',
          target_name: 'Bo',
          offer_items: [],
          request_items: [],
          note: '',
          offer_safe_passage: false,
          hold: false,
          expires_tick: 99,
          expires_at: '2026-11-02T00:00:00Z',
        },
      ],
    },
    options,
    context,
  ).stdout.join('\n');

  const incoming = stdout.split('Incoming:')[1] ?? '';
  const outgoing = stdout.split('Outgoing:')[1]?.split('Incoming:')[0] ?? '';
  expect(incoming).toContain('Note: lane fee now');
  expect(incoming).toContain('Toll');
  expect(incoming).toContain(`Expires tick: ${(15).toLocaleString()}`);
  expect(incoming).toContain('Hold: true');
  expect(incoming).not.toContain('Expires: 2026-11-01T00:00:00Z');
  expect(incoming.indexOf('Toll')).toBeLessThan(incoming.indexOf('Expires tick:'));
  expect(incoming.indexOf('Expires tick:')).toBeLessThan(incoming.indexOf('Hold: true'));
  expect(outgoing).toContain('Expires: 2026-11-02T00:00:00Z');
  expect(outgoing).not.toContain('Note:');
  expect(outgoing).not.toContain('Toll');
  expect(outgoing).not.toContain('Hold:');
  expect(outgoing).not.toContain('Expires tick:');
  expect(stdout).not.toContain('=== Response ===');
});

test('get_trades outgoing offer with an empty target_name prints pending offers and omits To', () => {
  const stdout = renderStructuredResult(
    'get_trades',
    {
      outgoing: [
        {
          trade_id: 'trade-out',
          target_name: '',
        },
      ],
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('=== Pending Trade Offers ===');
  expect(stdout).not.toContain('To:');
});

test('get_trades omits an empty note, a false hold, and a toll tick that was not sent', () => {
  const stdout = renderStructuredResult(
    'get_trades',
    {
      incoming: [
        {
          trade_id: 'trade-plain',
          offerer_name: 'Ada',
          note: '   ',
          offer_safe_passage: true,
          hold: false,
          expires_at: '2026-11-01T00:00:00Z',
        },
      ],
      outgoing: [],
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Toll');
  expect(stdout).not.toContain('Note:');
  expect(stdout).not.toContain('Hold:');
  expect(stdout).not.toContain('Expires tick:');
  expect(stdout).not.toContain('Expires:');
});

test('get_trades buy price modifier prints buy and sell price modifiers', () => {
  const stdout = renderStructuredResult(
    'get_trades',
    {
      listings: [
        {
          item_id: 'ore_iron',
          quantity: 1,
          price_each: 10,
          listing_id: 'listing-1',
          seller_name: 'Ada',
        },
      ],
      buy_price_modifier: 1.1,
      sell_price_modifier: 0.9,
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Buy price modifier:');
  expect(stdout).toContain('Sell price modifier:');
  expect(stdout).toContain('Buy price modifier: 1.1x');
  expect(stdout).toContain('Sell price modifier: 0.9x');
});

test('get_trades buy_price_modifier 0 prints no buy or sell price modifier lines', () => {
  const stdout = renderStructuredResult(
    'get_trades',
    {
      listings: [
        {
          item_id: 'ore_iron',
          quantity: 1,
          price_each: 10,
          listing_id: 'listing-1',
          seller_name: 'Ada',
        },
      ],
      buy_price_modifier: 0,
      sell_price_modifier: 0,
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('ore_iron: 1 @ 10 each');
  expect(stdout).not.toContain('Buy price modifier:');
  expect(stdout).not.toContain('Sell price modifier:');
});

test('get_trades listing with no seller prints Seller: NPC', () => {
  const stdout = renderStructuredResult(
    'get_trades',
    {
      listings: [
        {
          item_id: 'ore_iron',
          quantity: 1,
          price_each: 10,
          listing_id: 'listing-1',
        },
      ],
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Seller: NPC');
});

test('get_trades listing seller_name prints Seller: Ada', () => {
  const stdout = renderStructuredResult(
    'get_trades',
    {
      listings: [
        {
          item_id: 'ore_iron',
          quantity: 1,
          price_each: 10,
          listing_id: 'listing-1',
          seller_name: 'Ada',
        },
      ],
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Seller: Ada');
});

test('get_trades listing with seller_name and seller prints Seller: Ada', () => {
  const stdout = renderStructuredResult(
    'get_trades',
    {
      listings: [
        {
          item_id: 'ore_iron',
          quantity: 1,
          price_each: 10,
          listing_id: 'listing-1',
          seller_name: 'Ada',
          seller: 'Bob',
        },
      ],
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Seller: Ada');
  expect(stdout).not.toContain('Seller: Bob');
});

test('get_trades listing with seller and no seller_name prints Seller: Bob', () => {
  const stdout = renderStructuredResult(
    'get_trades',
    {
      listings: [
        {
          item_id: 'ore_iron',
          quantity: 1,
          price_each: 10,
          listing_id: 'listing-1',
          seller: 'Bob',
        },
      ],
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Seller: Bob');
});

test('get_trades listing with only seller_id prints Seller: seller-9', () => {
  const stdout = renderStructuredResult(
    'get_trades',
    {
      listings: [
        {
          item_id: 'ore_iron',
          quantity: 1,
          price_each: 10,
          listing_id: 'listing-1',
          seller_id: 'seller-9',
        },
      ],
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Seller: seller-9');
});

test('faction storage prints a bigint credit balance without grouping', () => {
  const stdout = renderStructuredResult(
    'storage_view',
    {
      target: 'faction',
      base_id: 'earth_station',
      items: [],
      credits: 9007199254740993n,
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Faction credits: 9007199254740993');
  expect(stdout).not.toContain('9,007,199,254,740,993');
});

test('ship_market_browse listing with no seller fields prints Seller: Unknown', () => {
  const stdout = renderStructuredResult(
    'ship_market_browse',
    {
      base_name: 'Earth Station',
      listings: [
        {
          ship_id: 'ship-1',
          ship_name: 'Lucky Strike',
          class_id: 'prospector',
          price: 125000,
          listing_id: 'listing-1',
        },
      ],
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Seller: Unknown');
});

test('ship_market_browse listing with only seller_id prints Seller: seller-9', () => {
  const stdout = renderStructuredResult(
    'ship_market_browse',
    {
      base_name: 'Earth Station',
      listings: [
        {
          ship_id: 'ship-1',
          ship_name: 'Lucky Strike',
          class_id: 'prospector',
          price: 125000,
          listing_id: 'listing-1',
          seller_id: 'seller-9',
        },
      ],
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Seller: seller-9');
});

test('ship_market_browse listing with seller and seller_name prints Seller: Marlowe', () => {
  const stdout = renderStructuredResult(
    'ship_market_browse',
    {
      base_name: 'Earth Station',
      listings: [
        {
          ship_id: 'ship-1',
          ship_name: 'Lucky Strike',
          class_id: 'prospector',
          price: 125000,
          listing_id: 'listing-1',
          seller: 'Marlowe',
          seller_name: 'Ada',
        },
      ],
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Seller: Marlowe');
  expect(stdout).not.toContain('Seller: Ada');
});

test('ship_market_browse listing with seller_name and no seller prints Seller: Ada', () => {
  const stdout = renderStructuredResult(
    'ship_market_browse',
    {
      base_name: 'Earth Station',
      listings: [
        {
          ship_id: 'ship-1',
          ship_name: 'Lucky Strike',
          class_id: 'prospector',
          price: 125000,
          listing_id: 'listing-1',
          seller_name: 'Ada',
        },
      ],
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Seller: Ada');
});

test('ship_market_browse listing with ship_id and a numeric price but no class_id prints (Unknown)', () => {
  const stdout = renderStructuredResult(
    'ship_market_browse',
    {
      base_name: 'Earth Station',
      listings: [
        {
          ship_id: 'ship-1',
          ship_name: 'Lucky Strike',
          price: 125000,
          listing_id: 'listing-1',
        },
      ],
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('(Unknown)');
});

test('ship_market_browse listing with class_id and no ship_name prints prospector (prospector)', () => {
  const stdout = renderStructuredResult(
    'ship_market_browse',
    {
      base_name: 'Earth Station',
      listings: [
        {
          ship_id: 'ship-1',
          class_id: 'prospector',
          price: 125000,
          listing_id: 'listing-1',
        },
      ],
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('prospector (prospector)');
});

test('ship_market_buy_orders price of 0 prints Price: 0 credits', () => {
  const stdout = renderStructuredResult(
    'ship_market_buy_orders',
    {
      orders: [
        {
          order_id: 'ship-order-1',
          base_name: 'Earth Station',
          class_id: 'prospector',
          class_name: 'Prospector',
          price: 0,
        },
      ],
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Price: 0 credits');
});

test('ship_market_buy_orders tax escrow 0 prints Tax escrow: 0 credits', () => {
  const stdout = renderStructuredResult(
    'ship_market_buy_orders',
    {
      orders: [
        {
          order_id: 'ship-order-1',
          base_name: 'Earth Station',
          class_id: 'prospector',
          class_name: 'Prospector',
          tax_escrow: 0,
        },
      ],
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Tax escrow: 0 credits');
});

test('ship_market_buy_orders row with class_id and no class_name prints prospector (prospector)', () => {
  const stdout = renderStructuredResult(
    'ship_market_buy_orders',
    {
      orders: [
        {
          order_id: 'ship-order-1',
          base_name: 'Earth Station',
          class_id: 'prospector',
        },
      ],
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('prospector (prospector)');
});

test('empty-string ship buy-order buyer omits Buyer', () => {
  const stdout = renderStructuredResult(
    'ship_market_buy_orders',
    {
      orders: [
        {
          order_id: 'ship-order-1',
          base_name: 'Earth Station',
          class_id: 'prospector',
          buyer: '',
        },
      ],
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).not.toContain('Buyer:');
});

test('faction storage credits 0 prints Faction credits: 0', () => {
  const stdout = renderStructuredResult(
    'storage_view',
    {
      target: 'faction',
      base_id: 'earth_station',
      items: [],
      credits: 0,
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Faction credits: 0');
});

test('faction storage prints deposits blocked yes and the reason as sent', () => {
  const stdout = renderStructuredResult(
    'storage_view',
    {
      target: 'faction',
      base_id: 'earth_station',
      items: [],
      credits: 10,
      faction_fuel_reserve: 1,
      faction_fuel_capacity: 2,
      deposits_blocked: true,
      deposits_blocked_reason: 'dismantling',
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Deposits blocked: yes');
  expect(stdout).toContain('Deposits blocked reason: dismantling');
  expect(stdout).not.toContain('being dismantled');
  expect(stdout.indexOf('Deposits blocked: yes')).toBeGreaterThan(stdout.indexOf('Faction credits: 10'));
  expect(stdout.indexOf('Fuel bunker: 1 / 2 units')).toBeGreaterThan(
    stdout.indexOf('Deposits blocked reason: dismantling'),
  );
});

test('faction storage prints deposits blocked no and skips an empty reason', () => {
  const stdout = renderStructuredResult(
    'storage_view',
    {
      target: 'faction',
      base_id: 'earth_station',
      items: [],
      deposits_blocked: false,
      deposits_blocked_reason: '',
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Deposits blocked: no');
  expect(stdout).not.toContain('Deposits blocked reason:');

  const locationsOnly = renderStructuredResult(
    'storage_view',
    {
      target: 'faction',
      items: [],
      locations: [],
      deposits_blocked: false,
    },
    options,
    context,
  ).stdout.join('\n');
  expect(locationsOnly).toContain('=== Storage Locations ===');
  expect(locationsOnly).toContain('Deposits blocked: no');
});

test('faction storage omits an absent deposits blocked key and still prints a sent reason', () => {
  const omitted = renderStructuredResult(
    'storage_view',
    {
      target: 'faction',
      base_id: 'earth_station',
      items: [],
      credits: 1,
    },
    options,
    context,
  ).stdout.join('\n');
  expect(omitted).toContain('Faction credits: 1');
  expect(omitted).not.toContain('Deposits blocked');

  const reasonOnly = renderStructuredResult(
    'storage_view',
    {
      action: 'view_faction_storage',
      base_id: 'earth_station',
      items: [],
      deposits_blocked_reason: ' no_storage_facility ',
    },
    options,
    context,
  ).stdout.join('\n');
  expect(reasonOnly).toContain('Deposits blocked reason:  no_storage_facility ');
  expect(reasonOnly).not.toContain('Deposits blocked: no');
  expect(reasonOnly).not.toContain('Deposits blocked: yes');
  expect(reasonOnly).not.toContain('no storage facility here');
});

test('view_faction_storage action prints deposits blocked without a faction target', () => {
  const stdout = renderStructuredResult(
    'storage_view',
    {
      action: 'view_faction_storage',
      target: 'self',
      base_id: 'earth_station',
      items: [],
      credits: 4,
      deposits_blocked: true,
      deposits_blocked_reason: 'no_storage_facility',
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('=== Storage at earth_station ===');
  expect(stdout).not.toContain('Faction credits:');
  expect(stdout).toContain('Deposits blocked: yes');
  expect(stdout).toContain('Deposits blocked reason: no_storage_facility');
});

test('personal storage does not print a deposit block', () => {
  const stdout = renderStructuredResult(
    'storage_view',
    {
      action: 'view_storage',
      target: 'self',
      base_id: 'earth_station',
      items: [],
      deposits_blocked: true,
      deposits_blocked_reason: 'dismantling',
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).not.toContain('Deposits blocked');
});

test('storage_view with storage_title across 3 stations prints that heading and not at earth_station', () => {
  const stdout = renderStructuredResult(
    'storage_view',
    {
      base_id: 'earth_station',
      storage_title: 'across 3 stations',
      items: [{ item_id: 'ore_iron', quantity: 1 }],
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('=== Storage across 3 stations ===');
  expect(stdout).not.toContain('at earth_station');
});

test('storage_view with empty storage_title prints Storage and not at earth_station', () => {
  const stdout = renderStructuredResult(
    'storage_view',
    {
      base_id: 'earth_station',
      storage_title: '',
      items: [{ item_id: 'ore_iron', quantity: 1 }],
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('=== Storage ===');
  expect(stdout).not.toContain('at earth_station');
});

test('storage_view ship with modules 0 and cargo_used 0 prints both zeros', () => {
  const stdout = renderStructuredResult(
    'storage_view',
    {
      base_id: 'earth_station',
      items: [],
      ships: [
        {
          ship_id: 'ship-1',
          class_id: 'prospector',
          modules: 0,
          cargo_used: 0,
        },
      ],
    },
    options,
    context,
  ).stdout.join('\n');

  const lines = stdout.split('\n');
  const header = lines.find((line) => line.includes('Ship Name') && line.includes('Mods') && line.includes('Cargo'));
  const cells = header?.split('|').map((cell) => cell.trim()) ?? [];
  const row =
    lines
      .find((line) => line.includes('ship-1'))
      ?.split('|')
      .map((cell) => cell.trim()) ?? [];

  expect(row[cells.indexOf('Mods')]).toBe('0');
  expect(row[cells.indexOf('Cargo')]).toBe('0');
});

test('storage_view ship_name Surveyor and class_name Prospector prints Surveyor in the Ship Name cell', () => {
  const stdout = renderStructuredResult(
    'storage_view',
    {
      base_id: 'earth_station',
      items: [],
      ships: [
        {
          ship_id: 'ship-1',
          ship_name: 'Surveyor',
          class_name: 'Prospector',
        },
      ],
    },
    options,
    context,
  ).stdout.join('\n');

  const lines = stdout.split('\n');
  const header = lines.find((line) => line.includes('Ship Name'));
  const cells = header?.split('|').map((cell) => cell.trim()) ?? [];
  const row =
    lines
      .find((line) => line.includes('ship-1'))
      ?.split('|')
      .map((cell) => cell.trim()) ?? [];

  expect(row[cells.indexOf('Ship Name')]).toBe('Surveyor');
});

test('faction storage ignores a non-boolean deposits blocked value', () => {
  const stdout = renderStructuredResult(
    'storage_view',
    {
      target: 'faction',
      base_id: 'earth_station',
      items: [],
      deposits_blocked: 'true',
      deposits_blocked_reason: 1,
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).not.toContain('Deposits blocked');
});

test('one-item view_market buy price 0 prints 0 cr', () => {
  const stdout = renderStructuredResult(
    'market_view',
    {
      action: 'view_market',
      base_id: 'earth_station',
      items: [
        {
          item_id: 'ore_iron',
          item_name: 'Iron Ore',
          buy_orders: [{ price_each: 0, quantity: 1 }],
          sell_orders: [],
        },
      ],
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('0 cr x 1');
});

test('two-item view_market summary prints buy depth 0 when quantity is 0', () => {
  const stdout = renderStructuredResult(
    'market_view',
    {
      action: 'view_market',
      base_id: 'earth_station',
      items: [
        {
          item_id: 'ore_iron',
          item_name: 'Iron Ore',
          buy_orders: [{ price_each: 15, quantity: 0 }],
          sell_orders: [],
        },
        {
          item_id: 'fuel_cell',
          item_name: 'Fuel Cell',
          buy_orders: [{ price_each: 22, quantity: 7 }],
          sell_orders: [],
        },
      ],
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('0 / 1');
});

test('view_orders created_at unix seconds prints the UTC minute', () => {
  const stdout = renderStructuredResult(
    'market_orders',
    {
      orders: [
        {
          created_at: 1716940800,
        },
      ],
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('2024-05-29 00:00');
});

test('view_orders created_at unix milliseconds prints the UTC minute', () => {
  const stdout = renderStructuredResult(
    'market_orders',
    {
      orders: [
        {
          created_at: 1716940800000,
        },
      ],
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('2024-05-29 00:00');
});

test('view_orders page 0 prints page 0/1', () => {
  const stdout = renderStructuredResult(
    'market_orders',
    {
      orders: [],
      page: 0,
      total_pages: 1,
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('page 0/1');
});

test('view_orders empty-string hint matches the same orders payload with the hint omitted', () => {
  const orders = {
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
    sort_by: 'newest',
  };
  const stdout = renderStructuredResult('market_orders', { ...orders, hint: '' }, options, context).stdout.join('\n');
  const omitted = renderStructuredResult('market_orders', orders, options, context).stdout.join('\n');

  expect(stdout).toEqual(omitted);
});

test('view_orders bigint total prints the exact order count', () => {
  const total = 9007199254740993n;
  const stdout = renderStructuredResult(
    'market_orders',
    {
      orders: [],
      total,
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain(`${total.toLocaleString()} orders`);
  expect(stdout).not.toContain('9007199254740992');
});

test('view_orders total 1n prints 1 order', () => {
  const stdout = renderStructuredResult(
    'market_orders',
    {
      orders: [],
      total: 1n,
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('1 order');
  expect(stdout).not.toContain('1 orders');
});

test('view_orders remaining 0 and quantity 100 prints 0/100', () => {
  const stdout = renderStructuredResult(
    'market_orders',
    {
      orders: [
        {
          remaining: 0,
          quantity: 100,
        },
      ],
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('0/100');
});

test('view_orders filled_quantity 0 prints 0 in the Filled cell', () => {
  const stdout = renderStructuredResult(
    'market_orders',
    {
      orders: [
        {
          filled_quantity: 0,
        },
      ],
    },
    options,
    context,
  ).stdout.join('\n');

  const lines = stdout.split('\n');
  const header = lines.find((line) => line.includes('Filled'));
  const cells = header?.split('|').map((cell) => cell.trim()) ?? [];
  const row = lines
    .find((line) => line.includes('|') && line !== header && !line.includes('-+-'))
    ?.split('|')
    .map((cell) => cell.trim());

  expect(row?.[cells.indexOf('Filled')]).toContain('0');
});

test('view_orders quantity without remaining prints the quantity alone', () => {
  const stdout = renderStructuredResult(
    'market_orders',
    {
      orders: [
        {
          quantity: 100,
        },
      ],
    },
    options,
    context,
  ).stdout.join('\n');

  const openCell = stdout.split('\n').find((line) => line.includes('100'));

  expect(openCell).toContain('100');
  expect(openCell).not.toContain('/');
});

test('view_orders listing_fee 0 prints 0 cr in the Fee cell', () => {
  const stdout = renderStructuredResult(
    'market_orders',
    {
      orders: [
        {
          listing_fee: 0,
        },
      ],
    },
    options,
    context,
  ).stdout.join('\n');

  const lines = stdout.split('\n');
  const header = lines.find((line) => line.includes('Fee'));
  const cells = header?.split('|').map((cell) => cell.trim()) ?? [];
  const row = lines
    .find((line) => line.includes('0 cr'))
    ?.split('|')
    .map((cell) => cell.trim());

  expect(row?.[cells.indexOf('Fee')]).toContain('0 cr');
  expect(stdout).not.toContain('=== Response ===');
});

test('ship_market_browse listing with hull 0 omits Hull', () => {
  const stdout = renderStructuredResult(
    'ship_market_browse',
    {
      base_name: 'Earth Station',
      listings: [
        {
          ship_id: 'ship-1',
          ship_name: 'Lucky Strike',
          class_id: 'prospector',
          price: 125000,
          hull: 0,
          max_hull: 100,
          shield: 20,
          listing_id: 'listing-1',
        },
      ],
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).not.toContain('Hull');
  expect(stdout).toContain('Shield: 20');
});

test('ship_market_browse listing with category and no tier prints Mining', () => {
  const stdout = renderStructuredResult(
    'ship_market_browse',
    {
      base_name: 'Earth Station',
      listings: [
        {
          ship_id: 'ship-1',
          ship_name: 'Lucky Strike',
          class_id: 'prospector',
          price: 125000,
          category: 'Mining',
          listing_id: 'listing-1',
        },
      ],
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Mining');
  expect(stdout).not.toContain('Mining -');
});

test('ship_market_browse listing with tier and no category prints T2', () => {
  const stdout = renderStructuredResult(
    'ship_market_browse',
    {
      base_name: 'Earth Station',
      listings: [
        {
          ship_id: 'ship-1',
          ship_name: 'Lucky Strike',
          class_id: 'prospector',
          price: 125000,
          tier: 2,
          listing_id: 'listing-1',
        },
      ],
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('T2');
  expect(stdout).not.toContain(' - ');
});

test('ship_market_browse listing with tier 0 prints the ship name and omits T0', () => {
  const stdout = renderStructuredResult(
    'ship_market_browse',
    {
      base_name: 'Earth Station',
      listings: [
        {
          ship_id: 'ship-1',
          ship_name: 'Lucky Strike',
          class_id: 'prospector',
          price: 125000,
          tier: 0,
          listing_id: 'listing-1',
        },
      ],
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Lucky Strike');
  expect(stdout).not.toContain('T0');
});

function renderBrowseShips(result: Record<string, unknown>): string {
  return renderStructuredResult('ship_market browse', result, options, context).stdout.join('\n');
}

test('ship_market_browse all_stations prints each listing station and does not invent a header station', () => {
  const stdout = renderBrowseShips({
    base_id: '',
    base_name: '',
    count: 7,
    can_fly: true,
    page: 0,
    page_size: 0,
    total: 0,
    total_pages: 0,
    listings: [
      {
        ship_id: 'ship-1',
        ship_name: 'Lucky Strike',
        class_id: 'prospector',
        price: 125000,
        listing_id: 'listing-1',
        base_name: 'Luna Station',
        base_id: 'luna_station',
      },
      {
        ship_id: 'ship-2',
        ship_name: 'Same Name',
        class_id: 'hauler',
        price: 10,
        listing_id: 'listing-2',
        base_name: 'Earth Station',
        base_id: 'Earth Station',
      },
      {
        ship_id: 'ship-3',
        ship_name: 'Id Only',
        class_id: 'courier',
        price: 11,
        listing_id: 'listing-3',
        base_name: '',
        base_id: 'sol_station',
      },
      {
        ship_id: 'ship-4',
        ship_name: 'Name Only',
        class_id: 'fighter',
        price: 12,
        listing_id: 'listing-4',
        base_name: 'Haven',
        base_id: '',
      },
    ],
    buy_orders: [
      {
        order_id: 'ship-order-1',
        base_name: 'Luna Station',
        base_id: 'luna_station',
        class_id: 'prospector',
        class_name: 'Prospector',
        price: 1000,
      },
    ],
  });

  expect(stdout).toContain('=== Ships for Sale ===');
  expect(stdout).not.toContain('@ Station');
  expect(stdout).not.toContain('Ships for Sale @');
  expect(stdout).toContain('Station: Luna Station (luna_station)');
  expect(stdout).toContain('Station: Earth Station');
  expect(stdout).not.toContain('Earth Station (Earth Station)');
  expect(stdout).toContain('Station: sol_station');
  expect(stdout).toContain('Station: Haven');
  expect(stdout).toContain('Page: 0');
  expect(stdout).toContain('Page size: 0');
  expect(stdout).toContain('Total: 0');
  expect(stdout).toContain('Total pages: 0');
  expect(stdout).toContain('=== Ship Buy Orders ===');
  expect(stdout).not.toContain('Ship Buy Orders @');
  expect(stdout.toLowerCase()).not.toContain('count');
  expect(stdout).not.toContain('can_fly');
  expect(stdout).not.toContain('=== Response ===');
});

test('ship_market_browse with omitted base fields prints Ships for Sale @ Station', () => {
  const stdout = renderBrowseShips({
    listings: [
      {
        ship_id: 'ship-1',
        ship_name: 'Lucky Strike',
        class_id: 'prospector',
        price: 125000,
        listing_id: 'listing-1',
      },
    ],
  });

  expect(stdout).toContain('=== Ships for Sale @ Station ===');
  expect(stdout).toContain('@ Station');
});

test('ship_market_browse with base_id and no base_name prints Ships for Sale @ earth_station', () => {
  const stdout = renderBrowseShips({
    base_id: 'earth_station',
    listings: [
      {
        ship_id: 'ship-1',
        ship_name: 'Lucky Strike',
        class_id: 'prospector',
        price: 125000,
        listing_id: 'listing-1',
      },
    ],
  });

  expect(stdout).toContain('=== Ships for Sale @ earth_station ===');
  expect(stdout).not.toContain('=== Response ===');
});

test('ship_market_browse with a legacy base prints Ships for Sale @ Legacy Yard before order stations', () => {
  const stdout = renderBrowseShips({
    base: 'Legacy Yard',
    listings: [
      {
        ship_id: 'ship-1',
        ship_name: 'Lucky Strike',
        class_id: 'prospector',
        price: 125000,
        listing_id: 'listing-1',
      },
    ],
    buy_orders: [
      {
        order_id: 'ship-order-1',
        class_id: 'prospector',
        class_name: 'Prospector',
        base_name: 'Earth Station',
      },
    ],
  });

  expect(stdout).toContain('=== Ships for Sale @ Legacy Yard ===');
  expect(stdout).not.toContain('@ Earth Station');
  expect(stdout).not.toContain('@ Station');
});

test('ship_market_browse omits an absent page key and keeps a single-station header name', () => {
  const stdout = renderBrowseShips({
    base_id: 'earth_station',
    base_name: 'Earth Station',
    count: 1,
    page_size: 50,
    listings: [
      {
        ship_id: 'ship-1',
        ship_name: 'Lucky Strike',
        class_id: 'prospector',
        price: 125000,
        listing_id: 'listing-1',
        base_name: 'Earth Station',
        base_id: 'earth_station',
      },
    ],
  });

  expect(stdout).toContain('=== Ships for Sale @ Earth Station ===');
  expect(stdout).not.toContain('Ships for Sale @ Earth Station (earth_station)');
  expect(stdout).toContain('Station: Earth Station (earth_station)');
  expect(stdout).toContain('Page size: 50');
  expect(stdout).not.toContain('Page:');
  expect(stdout).not.toContain('Total');
  expect(stdout).not.toContain('=== Response ===');
});

test('ship_market_browse with no matches prints page fields, including a bigint 0, and omits total', () => {
  const stdout = renderBrowseShips({
    base_id: '',
    base_name: '',
    count: 0,
    listings: [],
    page: 2,
    page_size: 0n,
    total_pages: 1,
  });

  expect(stdout).toContain('=== Ships for Sale ===');
  expect(stdout).not.toContain('@');
  expect(stdout).toContain('Page: 2');
  expect(stdout).toContain('Page size: 0');
  expect(stdout).toContain('Total pages: 1');
  expect(stdout).not.toContain('Total:');
  expect(stdout.toLowerCase()).not.toContain('count');
  expect(stdout).not.toContain('=== Response ===');
});

test('ship_market_browse leaves a non-numeric page key and an omitted listing station unprinted', () => {
  const stdout = renderBrowseShips({
    base_name: 'Earth Station',
    page: '1',
    total: null,
    listings: [
      {
        ship_id: 'ship-1',
        ship_name: 'Lucky Strike',
        class_id: 'prospector',
        price: 125000,
        listing_id: 'listing-1',
        base_name: '',
        base_id: '',
      },
    ],
  });

  expect(stdout).toContain('=== Ships for Sale @ Earth Station ===');
  expect(stdout).not.toContain('Station:');
  expect(stdout).not.toContain('Page:');
  expect(stdout).not.toContain('Total');
  expect(stdout).not.toContain('=== Response ===');
});

test('two-item view_market summary blanks Best Buy when price_each is an unsafe bigint', () => {
  const stdout = renderStructuredResult(
    'market_view',
    {
      action: 'view_market',
      base_id: 'earth_station',
      items: [
        {
          item_id: 'ore_iron',
          item_name: 'Iron Ore',
          buy_orders: [{ price_each: 9007199254740993n, quantity: 1 }],
          sell_orders: [],
        },
        {
          item_id: 'fuel_cell',
          item_name: 'Fuel Cell',
          buy_orders: [{ price_each: 22, quantity: 7 }],
          sell_orders: [],
        },
      ],
    },
    options,
    context,
  ).stdout.join('\n');

  const iron = stdout.split('\n').find((line) => line.includes('ore_iron'));

  expect(iron).toMatch(/ore_iron\s+\|\s+\|\s+\|/);
  expect(stdout).not.toContain('9007199254740992');
});

test('two-item view_market summary treats a non-finite buy quantity string as depth 0', () => {
  const stdout = renderStructuredResult(
    'market_view',
    {
      action: 'view_market',
      base_id: 'earth_station',
      items: [
        {
          item_id: 'ore_iron',
          item_name: 'Iron Ore',
          buy_orders: [{ price_each: 15, quantity: 'bad' }],
          sell_orders: [],
        },
        {
          item_id: 'fuel_cell',
          item_name: 'Fuel Cell',
          buy_orders: [{ price_each: 22, quantity: 7 }],
          sell_orders: [],
        },
      ],
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('15 cr');
  expect(stdout).toContain('0 / 1');
  expect(stdout).not.toContain('NaN');
});

test('faction bulk buy prints filled 0 when quantity_listed is absent', () => {
  const stdout = renderStructuredResult(
    'faction_create_buy_order',
    {
      action: 'faction_create_buy_order',
      kind: 'bulk',
      mode: 'bulk',
      summary: { total: 1, succeeded: 1, failed: 0 },
      results: [
        {
          index: 0,
          success: true,
          item: 'Nickel Ore',
          item_id: 'nickel_ore',
          quantity: 25,
          quantity_filled: 0,
        },
      ],
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('filled 0');
  expect(stdout).not.toContain('0/');
});

test('faction bulk buy prints listed 0 when quantity_filled is absent', () => {
  const stdout = renderStructuredResult(
    'faction_create_buy_order',
    {
      action: 'faction_create_buy_order',
      kind: 'bulk',
      mode: 'bulk',
      summary: { total: 1, succeeded: 1, failed: 0 },
      results: [
        {
          index: 0,
          success: true,
          item: 'Nickel Ore',
          item_id: 'nickel_ore',
          quantity: 25,
          quantity_listed: 0,
        },
      ],
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('listed 0');
  expect(stdout).not.toContain('/0');
});

test('faction bulk buy prints separate when consolidated is false and bucket is absent', () => {
  const stdout = renderStructuredResult(
    'faction_create_buy_order',
    {
      action: 'faction_create_buy_order',
      kind: 'bulk',
      mode: 'bulk',
      summary: { total: 1, succeeded: 1, failed: 0 },
      results: [
        {
          index: 0,
          success: true,
          item: 'Nickel Ore',
          item_id: 'nickel_ore',
          quantity: 25,
          consolidated: false,
        },
      ],
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('separate');
  expect(stdout).not.toContain('(separate)');
});

test('faction bulk buy prints consolidated when consolidated is true and bucket is absent', () => {
  const stdout = renderStructuredResult(
    'faction_create_buy_order',
    {
      action: 'faction_create_buy_order',
      kind: 'bulk',
      mode: 'bulk',
      summary: { total: 1, succeeded: 1, failed: 0 },
      results: [
        {
          index: 0,
          success: true,
          item: 'Nickel Ore',
          item_id: 'nickel_ore',
          quantity: 25,
          consolidated: true,
        },
      ],
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('consolidated');
  expect(stdout).not.toContain('(consolidated)');
});

test('faction bulk buy prints Sales when the bucket is Sales and consolidated is absent', () => {
  const stdout = renderStructuredResult(
    'faction_create_buy_order',
    {
      action: 'faction_create_buy_order',
      kind: 'bulk',
      mode: 'bulk',
      summary: { total: 1, succeeded: 1, failed: 0 },
      results: [
        {
          index: 0,
          success: true,
          item: 'Nickel Ore',
          item_id: 'nickel_ore',
          quantity: 25,
          bucket: 'Sales',
        },
      ],
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Sales');
  expect(stdout).not.toContain('(consolidated)');
  expect(stdout).not.toContain('(separate)');
});

test('faction bulk buy bigint price_each prints the exact locale digits', () => {
  const priceEach = 9007199254740993n;
  const stdout = renderStructuredResult(
    'faction_create_buy_order',
    {
      action: 'faction_create_buy_order',
      kind: 'bulk',
      mode: 'bulk',
      summary: { total: 1, succeeded: 1, failed: 0 },
      results: [
        {
          index: 0,
          success: true,
          item: 'Nickel Ore',
          item_id: 'nickel_ore',
          quantity: 25,
          price_each: priceEach,
        },
      ],
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain(`${priceEach.toLocaleString()} cr`);
  expect(stdout).not.toContain('9007199254740992');
});

test('analyze_market with skill_level 0 prints Trading skill: 0', () => {
  const stdout = renderStructuredResult(
    'market_analyze',
    {
      insights: [],
      skill_level: 0,
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Trading skill: 0');
  expect(stdout).not.toContain('=== Response ===');
});

test('sell prints one Reserve bonus line from sent fill values and leaves earned unchanged', () => {
  const stdout = renderStructuredResult(
    'sell',
    {
      action: 'sell',
      item: 'Iron Ore',
      item_id: 'ore_iron',
      quantity_sold: 6,
      total_earned: 90,
      fills: [
        { quantity: 5, price_each: 15, subtotal: 75, reserve_bonus: 30 },
        { quantity: 1, price_each: 15, subtotal: 15, reserve_bonus: 10 },
        { quantity: 1, price_each: 15, subtotal: 15, reserve_bonus: '4' },
        { quantity: 1, price_each: 15, subtotal: 15 },
      ],
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Instant fills: 6 (earned: 90 cr)');
  expect(stdout).toContain('Reserve bonus: 40 cr');
  expect(stdout.match(/Reserve bonus:/g)).toHaveLength(1);
  expect(stdout).not.toContain('earned: 130 cr');
  expect(stdout).not.toContain('earned: 44 cr');
  expect(stdout.indexOf('Instant fills:')).toBeLessThan(stdout.indexOf('Reserve bonus:'));
});

test('sell prints Reserve bonus 0 when a fill sends 0 and omits the line when none do', () => {
  const zero = renderStructuredResult(
    'sell',
    {
      action: 'sell',
      item: 'Iron Ore',
      item_id: 'ore_iron',
      quantity_sold: 1,
      total_earned: 15,
      fills: [{ quantity: 1, price_each: 15, subtotal: 15, reserve_bonus: 0 }],
    },
    options,
    context,
  ).stdout.join('\n');
  expect(zero).toContain('earned: 15 cr');
  expect(zero).toContain('Reserve bonus: 0 cr');

  const omitted = renderStructuredResult(
    'sell',
    {
      action: 'sell',
      item: 'Iron Ore',
      item_id: 'ore_iron',
      quantity_sold: 1,
      total_earned: 15,
      fills: [{ quantity: 1, price_each: 15, subtotal: 15 }],
    },
    options,
    context,
  ).stdout.join('\n');
  expect(omitted).toContain('earned: 15 cr');
  expect(omitted).not.toContain('Reserve bonus');
});

test('sell prints an exact bigint Reserve bonus sum', () => {
  const bonus = 9007199254740993n;
  const stdout = renderStructuredResult(
    'sell',
    {
      action: 'sell',
      item: 'Iron Ore',
      item_id: 'ore_iron',
      quantity_sold: 2,
      total_earned: 2,
      fills: [
        { quantity: 1, subtotal: 1, reserve_bonus: bonus },
        { quantity: 1, subtotal: 1, reserve_bonus: 2 },
      ],
    },
    options,
    context,
  ).stdout.join('\n');
  expect(stdout).toContain('earned: 2 cr');
  expect(stdout).toContain(`Reserve bonus: ${(bonus + 2n).toLocaleString()} cr`);
  expect(stdout).not.toContain('9,007,199,254,740,992');
});
