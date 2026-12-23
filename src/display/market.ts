import { emitGiftEntries } from './gifts.ts';
import {
  c,
  commandNameEquals,
  emitLine,
  finiteNumber,
  firstArray,
  formatDeepCoreMark,
  formatDepletionRemainingSuffix,
  formatFiniteNumberAsSent,
  formatHazardTypeSeverity,
  formatIntegerText,
  formatter,
  isRecord,
  namedFormatter,
  printCompactTable,
  printItemTable,
  sumNumericField,
} from './helpers.ts';
import { formatCompactTable, rowValue } from './tables.ts';

interface BestPriceDepth {
  price: number;
  quantity: number;
  orders: number;
}

function orderPrice(order: Record<string, unknown>): number | undefined {
  if (typeof order.price_each === 'bigint') return undefined;
  const price = Number(order.price_each);
  return Number.isFinite(price) ? price : undefined;
}

function orderQuantity(order: Record<string, unknown>): number | undefined {
  if (typeof order.quantity === 'bigint') return undefined;
  const quantity = Number(order.quantity);
  return Number.isFinite(quantity) ? quantity : 0;
}

function bestPriceDepth(
  orders: Array<Record<string, unknown>> | undefined,
  side: 'buy' | 'sell',
): BestPriceDepth | undefined {
  if (!orders?.length) return undefined;
  const prices = orders.map(orderPrice).filter((price): price is number => price !== undefined);
  if (!prices.length) return undefined;
  const bestPrice = side === 'buy' ? Math.max(...prices) : Math.min(...prices);
  const ordersAtBest = orders.filter((order) => orderPrice(order) === bestPrice);
  if (ordersAtBest.some((order) => orderQuantity(order) === undefined)) return undefined;
  return {
    price: bestPrice,
    quantity: ordersAtBest.reduce((total, order) => total + (orderQuantity(order) ?? 0), 0),
    orders: ordersAtBest.length,
  };
}

function formatPriceDepth(depth: BestPriceDepth | undefined): { price: string; depth: string } {
  if (!depth) return { price: '', depth: '' };
  return {
    price: `${depth.price.toLocaleString()} cr`,
    depth: `${depth.quantity.toLocaleString()} / ${depth.orders.toLocaleString()}`,
  };
}

function hasNonEmptyBaseId(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0;
}

function storageLocations(result: Record<string, unknown>): Array<Record<string, unknown>> | undefined {
  return Array.isArray(result.locations) ? (result.locations as Array<Record<string, unknown>>) : undefined;
}

function isStorageViewShape(result: Record<string, unknown>): boolean {
  if (!Array.isArray(result.items)) return false;
  if (storageLocations(result)) return true;
  return hasNonEmptyBaseId(result.base_id);
}

function printStorageLocationsTable(locations: Array<Record<string, unknown>>): void {
  printCompactTable('Locations', locations, [
    ['Station', ['base_name']],
    ['System', ['system_name', 'system']],
    ['Items', ['item_count']],
    ['Ships', ['ship_count']],
    ['ID', ['base_id']],
  ]);
}

function emitStorageGifts(result: Record<string, unknown>): void {
  if (!Object.hasOwn(result, 'gifts') || !Array.isArray(result.gifts)) return;
  const gifts = result.gifts;
  if (gifts.length === 0) {
    emitLine('\nGifts: none');
    return;
  }
  emitLine(`\n${c.bright}Gifts (${gifts.length}):${c.reset}\n`);
  emitGiftEntries(gifts);
}

function itemCategory(item: Record<string, unknown>): string | undefined {
  return trimmedIntelText(item.category);
}

function marketSummaryRows(items: Array<Record<string, unknown>>): Array<Record<string, unknown>> {
  return items.map((item) => {
    const buy = formatPriceDepth(bestPriceDepth(item.buy_orders as Array<Record<string, unknown>> | undefined, 'buy'));
    const sell = formatPriceDepth(
      bestPriceDepth(item.sell_orders as Array<Record<string, unknown>> | undefined, 'sell'),
    );
    const category = itemCategory(item);
    return {
      item_name: item.item_name || item.item_id || 'unknown',
      item_id: item.item_id || '',
      ...(category !== undefined ? { category } : {}),
      best_buy: buy.price,
      buy_depth: buy.depth,
      best_sell: sell.price,
      sell_depth: sell.depth,
    };
  });
}

function marketSummaryColumns(rows: Array<Record<string, unknown>>): Array<[string, string[]]> {
  const columns: Array<[string, string[]]> = [
    ['Item', ['item_name']],
    ['ID', ['item_id']],
  ];
  if (rows.some((row) => itemCategory(row) !== undefined)) {
    columns.push(['Category', ['category']]);
  }
  columns.push(
    ['Best Buy', ['best_buy']],
    ['Buy Depth', ['buy_depth']],
    ['Best Sell', ['best_sell']],
    ['Sell Depth', ['sell_depth']],
  );
  return columns;
}

type OrderSide = 'buy' | 'sell';

function createOrderSide(result: Record<string, unknown>, command?: string): OrderSide | undefined {
  if (result.action === 'create_buy_order') return 'buy';
  if (result.action === 'create_sell_order') return 'sell';
  if (command?.endsWith('create_buy_order')) return 'buy';
  if (command?.endsWith('create_sell_order')) return 'sell';
  return undefined;
}

function formatCredits(value: number | bigint): string {
  return `${value.toLocaleString()} cr`;
}

function finiteOrFillSum(primary: unknown, fills: unknown, field: string): number | bigint | undefined {
  if (typeof primary === 'bigint') return primary;
  return finiteNumber(primary) ?? sumNumericField(fills, field);
}

// Sent fill reserve_bonus numbers only. Not added to subtotal or total_earned.
function sumFillReserveBonus(fills: unknown): number | bigint | undefined {
  if (!Array.isArray(fills)) return undefined;
  const values: Array<number | bigint> = [];
  for (const fill of fills) {
    if (!isRecord(fill)) continue;
    const value = fill.reserve_bonus;
    if (typeof value === 'bigint' || (typeof value === 'number' && Number.isFinite(value))) values.push(value);
  }
  if (values.length === 0) return undefined;
  if (values.every((value) => typeof value === 'bigint' || Number.isInteger(value))) {
    return values.reduce<bigint>((total, value) => total + (typeof value === 'bigint' ? value : BigInt(value)), 0n);
  }
  return values.reduce<number>((total, value) => total + Number(value), 0);
}

function displayCount(value: unknown): string | undefined {
  const text = formatIntegerText(value);
  if (text !== undefined) return text;
  const amount = finiteNumber(value);
  return amount === undefined ? undefined : amount.toLocaleString();
}

function formatCreditsValue(value: unknown): string | undefined {
  const text = displayCount(value);
  return text === undefined ? undefined : `${text} cr`;
}

function formatCreditWords(value: unknown): string | undefined {
  const text = displayCount(value);
  return text === undefined ? undefined : `${text} credits`;
}

function firstDisplayValue(row: Record<string, unknown>, keys: string[]): unknown {
  for (const key of keys) {
    const value = row[key];
    if (!isMissingDisplayValue(value)) return value;
  }
  return undefined;
}

function isMissingDisplayValue(value: unknown): boolean {
  return value === undefined || value === null || value === '';
}

function formatDisplayNumber(value: unknown): string {
  if (isMissingDisplayValue(value)) return '';
  const number = finiteNumber(value);
  if (number !== undefined) return number.toLocaleString();
  return String(value);
}

function formatCreditCell(value: unknown): string {
  if (isMissingDisplayValue(value)) return '';
  const credits = formatCreditsValue(value);
  if (credits !== undefined) return credits;
  return String(value);
}

function formatOpenQuantity(order: Record<string, unknown>): string {
  const remaining = formatDisplayNumber(order.remaining);
  const quantity = formatDisplayNumber(order.quantity);
  if (remaining && quantity) return `${remaining}/${quantity}`;
  return remaining || quantity;
}

function formatTimestampPreview(value: unknown): string {
  if (isMissingDisplayValue(value)) return '';
  if (typeof value === 'number' && Number.isFinite(value)) {
    const milliseconds = value > 1_000_000_000_000 ? value : value * 1000;
    const date = new Date(milliseconds);
    return Number.isFinite(date.getTime()) ? date.toISOString().replace('T', ' ').slice(0, 16) : String(value);
  }
  const text = String(value);
  const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/.exec(text);
  return match ? `${match[1]} ${match[2]}` : text;
}

function formatOrderCount(value: unknown): string {
  if (isMissingDisplayValue(value)) return '';
  if (typeof value === 'bigint') {
    const text = formatIntegerText(value);
    return text === undefined ? '' : `${text} ${value === 1n ? 'order' : 'orders'}`;
  }
  const number = finiteNumber(value);
  if (number === undefined) return '';
  return `${number.toLocaleString()} ${number === 1 ? 'order' : 'orders'}`;
}

function formatOrderPage(result: Record<string, unknown>): string {
  const page = formatDisplayNumber(result.page);
  const totalPages = formatDisplayNumber(result.total_pages);
  if (!page || !totalPages) return '';
  return `page ${page}/${totalPages}`;
}

function printMarketOrders(result: Record<string, unknown>, orders: Array<Record<string, unknown>>): void {
  emitLine(`\n${c.bright}=== Orders ===${c.reset}`);
  const context = [result.base, result.scope, result.sort_by, formatOrderCount(result.total), formatOrderPage(result)]
    .filter((part): part is string => hasNonEmptyBaseId(part))
    .join(' | ');
  if (context) emitLine(context);
  if (!isMissingDisplayValue(result.hint)) emitLine(String(result.hint));

  const lines = formatCompactTable(
    'Orders',
    orders.map((order) => ({
      ...order,
      item_display: rowValue(order, ['item_name', 'item_id']),
      side_display: rowValue(order, ['side', 'type']),
      open_quantity_display: formatOpenQuantity(order),
      filled_display: formatDisplayNumber(order.filled_quantity),
      price_display: formatCreditCell(firstDisplayValue(order, ['price_each', 'price'])),
      fee_display: formatCreditCell(order.listing_fee),
      created_preview: formatTimestampPreview(order.created_at),
      id_display: rowValue(order, ['order_id', 'listing_id', 'id']),
    })),
    [
      ['Item', ['item_display']],
      ['Side', ['side_display']],
      ['Open/Qty', ['open_quantity_display']],
      ['Filled', ['filled_display']],
      ['Price', ['price_display']],
      ['Fee', ['fee_display']],
      ['Created', ['created_preview']],
      ['ID', ['id_display']],
    ],
  );

  for (const line of lines.slice(1)) emitLine(line);
}

function formatTradeItems(items: unknown): string[] {
  if (!Array.isArray(items)) return [];
  return items.filter(isRecord).map((item) => `${item.quantity ?? '?'}x ${item.item_id ?? '?'}`);
}

function formatTradeTerms(items: unknown, credits: unknown): string {
  const parts = formatTradeItems(items);
  if (typeof credits === 'bigint') {
    if (credits !== 0n) parts.push(formatCredits(credits));
  } else {
    const creditValue = finiteNumber(credits);
    if (creditValue !== undefined && creditValue !== 0) parts.push(formatCredits(creditValue));
  }
  return parts.join(', ') || 'nothing';
}

function tradeIdText(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const line = value.split(/\r?\n/, 1)[0]?.trim() ?? '';
  return line.length > 0 ? line : undefined;
}

function tradeIntegerCredits(value: unknown): string | undefined {
  if (typeof value === 'bigint') return formatCredits(value);
  if (typeof value === 'number' && Number.isFinite(value)) return formatCredits(value);
  return undefined;
}

function emitTradeStationSale(trade: Record<string, unknown>): void {
  const stationId = tradeIdText(trade.station_id);
  if (stationId !== undefined) emitLine(`    Station: ${stationId}`);
  const seller = tradeIdText(trade.seller_faction_id);
  if (seller !== undefined) emitLine(`    Seller faction: ${seller}`);
  const buyer = tradeIdText(trade.buyer_faction_id);
  if (buyer !== undefined) emitLine(`    Buyer faction: ${buyer}`);
  const labor = tradeIntegerCredits(trade.labor_cost);
  if (labor !== undefined) emitLine(`    Labor cost: ${labor}`);
  const tax = tradeIntegerCredits(trade.transfer_tax);
  if (tax !== undefined) emitLine(`    Transfer tax: ${tax}`);
}

function pendingTradeNote(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  return trimmedIntelText(value.replace(/[\r\n]+/g, ' '));
}

function emitPendingTradeOffer(trade: Record<string, unknown>): void {
  const note = pendingTradeNote(trade.note);
  if (note !== undefined) emitLine(`    Note: ${note}`);
  // Tolls expire by expires_tick. expires_at is not that expiry.
  if (trade.offer_safe_passage === true) {
    emitLine('    Toll');
    const tick = formatIntegerText(trade.expires_tick);
    if (tick !== undefined) emitLine(`    Expires tick: ${tick}`);
  } else if (trade.expires_at) {
    emitLine(`    Expires: ${trade.expires_at}`);
  }
  if (trade.hold === true) emitLine('    Hold: true');
}

function formatOptionalNumber(value: unknown): string {
  return displayCount(value) ?? '?';
}

function formatFillCounterparties(fills: unknown): string {
  if (!Array.isArray(fills)) return '';
  const counterparties: string[] = [];
  const seen = new Set<string>();
  for (const fill of fills) {
    if (!isRecord(fill)) continue;
    const counterparty = trimmedIntelText(fill.counterparty);
    if (counterparty === undefined || seen.has(counterparty)) continue;
    counterparties.push(counterparty);
    seen.add(counterparty);
  }
  return counterparties.length ? ` from ${counterparties.join(', ')}` : '';
}

function emitAutoListed(value: unknown): void {
  const order = isRecord(value) ? value : undefined;
  if (!order) return;
  const quantity = displayCount(order.quantity);
  const priceEach = formatCreditsValue(order.price_each);
  const listingFee = formatCreditsValue(order.listing_fee);
  const escrow = formatCreditsValue(order.escrow);

  if (quantity !== undefined && priceEach !== undefined) {
    emitLine(`Auto-listed: ${quantity} @ ${priceEach}`);
  } else if (quantity !== undefined) {
    emitLine(`Auto-listed: ${quantity}`);
  }
  if (escrow !== undefined) emitLine(`Escrow: ${escrow}`);
  if (listingFee !== undefined) emitLine(`Listing fee: ${listingFee}`);
  if (order.order_id) emitLine(`Order ID: ${order.order_id}`);
}

function hasAnyField(record: Record<string, unknown>, fields: string[]): boolean {
  return fields.some((field) => record[field] !== undefined);
}

function hasMarketItem(record: Record<string, unknown>): boolean {
  return hasAnyField(record, ['item', 'item_name', 'item_id']);
}

function isDirectMarketSellShape(record: Record<string, unknown>): boolean {
  return (
    hasMarketItem(record) && hasAnyField(record, ['quantity_sold', 'total_earned', 'fills', 'unsold', 'auto_listed'])
  );
}

function positiveUnitCount(value: unknown): string | undefined {
  if (typeof value === 'bigint') {
    if (value <= 0n) return undefined;
    return formatIntegerText(value);
  }
  if (typeof value === 'number' && Number.isInteger(value) && value > 0) return value.toLocaleString();
  return undefined;
}

function emitSellSources(result: Record<string, unknown>): void {
  const fromCargo = positiveUnitCount(result.from_cargo);
  const fromStorage = positiveUnitCount(result.from_storage);
  if (fromCargo !== undefined) emitLine(`From cargo: ${fromCargo}`);
  if (fromStorage !== undefined) emitLine(`From storage: ${fromStorage}`);
}

function isDirectMarketBuyShape(record: Record<string, unknown>): boolean {
  return (
    hasMarketItem(record) &&
    hasAnyField(record, [
      'quantity',
      'total_cost',
      'fills',
      'unfilled',
      'delivered_to_cargo',
      'delivered_to_storage',
      'auto_listed',
    ])
  );
}

function bulkInteger(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isInteger(value) ? value : undefined;
}

function bulkNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

function bulkText(value: unknown): string | undefined {
  return typeof value === 'string' && trimmedIntelText(value) !== undefined ? value : undefined;
}

function bulkItem(result: Record<string, unknown>): string {
  const name = bulkText(result.item);
  const id = bulkText(result.item_id);
  if (name && id && name !== id) return `${name} (${id})`;
  return name ?? id ?? '';
}

function bulkFilledListed(result: Record<string, unknown>): string {
  const filled = bulkInteger(result.quantity_filled);
  const listed = bulkInteger(result.quantity_listed);
  if (filled !== undefined && listed !== undefined) return `${filled.toLocaleString()}/${listed.toLocaleString()}`;
  if (filled !== undefined) return `filled ${filled.toLocaleString()}`;
  if (listed !== undefined) return `listed ${listed.toLocaleString()}`;
  return '';
}

function bulkBucket(result: Record<string, unknown>): string {
  const bucket = bulkText(result.bucket) ?? '';
  if (typeof result.consolidated !== 'boolean') return bucket;
  const mode = result.consolidated ? 'consolidated' : 'separate';
  return bucket ? `${bucket} (${mode})` : mode;
}

function bulkFinancial(result: Record<string, unknown>, side: OrderSide): string {
  const parts: string[] = [];
  const add = (label: string, value: unknown) => {
    if (typeof value === 'bigint') {
      parts.push(`${label} ${formatCredits(value)}`);
      return;
    }
    const amount = bulkNumber(value);
    if (amount !== undefined) parts.push(`${label} ${formatCredits(amount)}`);
  };

  if (side === 'buy') {
    add('spent', result.total_spent);
    add('escrow', result.total_escrowed);
    add('refund', result.escrow_refunded);
  } else {
    add('earned', result.total_earned);
  }
  add('fee', result.listing_fee);
  return parts.join('; ');
}

function bulkOrderOrError(result: Record<string, unknown>): string {
  if (result.success === true) return bulkText(result.order_id) ?? bulkText(result.message) ?? '';

  const code = bulkText(result.error_code);
  const message = bulkText(result.error) ?? bulkText(result.message);
  if (code && message) return `${code}: ${message}`;
  return code ?? message ?? '';
}

function formatSmugglingXp(value: unknown): string | undefined {
  if (typeof value === 'bigint') return formatIntegerText(value);
  const xp = bulkInteger(value);
  if (xp !== undefined) return xp.toLocaleString();
  return undefined;
}

function emitSmugglingAward(result: Record<string, unknown>): void {
  const xp = formatSmugglingXp(result.smuggling_xp);
  if (xp !== undefined) emitLine(`Smuggling XP: ${xp}`);
  if (result.smuggling_level_up === true) emitLine('Smuggling level up: yes');
}

function renderFactionBulkOrders(result: Record<string, unknown>, command?: string): boolean {
  const side = createOrderSide(result, command);
  const expectedAction = side === 'buy' ? 'faction_create_buy_order' : 'faction_create_sell_order';
  if (!side || result.kind !== 'bulk' || result.mode !== 'bulk' || result.action !== expectedAction) return false;
  const summary = result.summary;
  const resultsValue = result.results;
  if (!isRecord(summary) || !Array.isArray(resultsValue)) return false;

  const total = bulkInteger(summary.total);
  const succeeded = bulkInteger(summary.succeeded);
  const failed = bulkInteger(summary.failed);
  if (total === undefined || succeeded === undefined || failed === undefined) return false;
  if (
    !resultsValue.every(
      (entry) => isRecord(entry) && bulkInteger(entry.index) !== undefined && typeof entry.success === 'boolean',
    )
  ) {
    return false;
  }

  const results = resultsValue as Array<Record<string, unknown>>;
  const title = side === 'buy' ? 'Faction Buy Orders' : 'Faction Sell Orders';
  emitLine(`\n${c.bright}=== ${title} ===${c.reset}`);
  emitLine(
    `${total.toLocaleString()} requested | ${succeeded.toLocaleString()} succeeded | ${failed.toLocaleString()} failed`,
  );
  if (results.length === 0) {
    emitLine('No order results.');
    return true;
  }

  const rows = results.map((entry) => ({
    index: (entry.index as number).toLocaleString(),
    status: entry.success ? 'created' : 'failed',
    item_display: bulkItem(entry),
    quantity_display: bulkInteger(entry.quantity)?.toLocaleString() ?? '',
    filled_listed: bulkFilledListed(entry),
    price_display:
      typeof entry.price_each === 'bigint'
        ? formatCredits(entry.price_each)
        : bulkNumber(entry.price_each) === undefined
          ? ''
          : formatCredits(entry.price_each as number),
    bucket_display: bulkBucket(entry),
    financial_display: bulkFinancial(entry, side),
    outcome_display: bulkOrderOrError(entry),
  }));

  printCompactTable(
    'Results',
    rows,
    [
      ['#', ['index']],
      ['Status', ['status']],
      ['Item', ['item_display']],
      ['Qty', ['quantity_display']],
      ['Filled/Listed', ['filled_listed']],
      ['Price', ['price_display']],
      ['Bucket', ['bucket_display']],
      ['Financial', ['financial_display']],
      ['Order / Error', ['outcome_display']],
    ],
    { maxCellWidth: 64 },
  );
  return true;
}

function isPlayerBulkSellShape(result: Record<string, unknown>): boolean {
  return (
    result.action === 'create_sell_order' &&
    result.kind === 'bulk' &&
    result.mode === 'bulk' &&
    Array.isArray(result.results)
  );
}

function renderPlayerBulkSellOrders(result: Record<string, unknown>, command?: string): boolean {
  if (!commandNameEquals(command, 'market_create_sell_order') || !isPlayerBulkSellShape(result)) return false;
  const summary = result.summary;
  const resultsValue = result.results;
  if (!isRecord(summary) || !Array.isArray(resultsValue)) return false;

  const total = bulkInteger(summary.total);
  const succeeded = bulkInteger(summary.succeeded);
  const failed = bulkInteger(summary.failed);
  if (total === undefined || succeeded === undefined || failed === undefined) return false;
  if (
    !resultsValue.every(
      (entry) => isRecord(entry) && bulkInteger(entry.index) !== undefined && typeof entry.success === 'boolean',
    )
  ) {
    return false;
  }

  const results = resultsValue as Array<Record<string, unknown>>;
  emitLine(`\n${c.bright}=== Sell Orders ===${c.reset}`);
  emitLine(
    `${total.toLocaleString()} requested | ${succeeded.toLocaleString()} succeeded | ${failed.toLocaleString()} failed`,
  );
  if (results.length === 0) {
    emitLine('No order results.');
    return true;
  }

  const rows = results.map((entry) => ({
    index: (entry.index as number).toLocaleString(),
    status: entry.success ? 'created' : 'failed',
    item_display: bulkItem(entry),
    quantity_display: bulkInteger(entry.quantity)?.toLocaleString() ?? '',
    filled_listed: bulkFilledListed(entry),
    price_display:
      typeof entry.price_each === 'bigint'
        ? formatCredits(entry.price_each)
        : bulkNumber(entry.price_each) === undefined
          ? ''
          : formatCredits(entry.price_each as number),
    financial_display: bulkFinancial(entry, 'sell'),
    smuggling_xp_display: formatSmugglingXp(entry.smuggling_xp) ?? '',
    level_up_display: entry.smuggling_level_up === true ? 'yes' : '',
    outcome_display: bulkOrderOrError(entry),
  }));

  printCompactTable(
    'Results',
    rows,
    [
      ['#', ['index']],
      ['Status', ['status']],
      ['Item', ['item_display']],
      ['Qty', ['quantity_display']],
      ['Filled/Listed', ['filled_listed']],
      ['Price', ['price_display']],
      ['Financial', ['financial_display']],
      ['Smuggling XP', ['smuggling_xp_display']],
      ['Level up', ['level_up_display']],
      ['Order / Error', ['outcome_display']],
    ],
    { maxCellWidth: 64 },
  );
  return true;
}

function isPlayerBulkBuyShape(result: Record<string, unknown>): boolean {
  return (
    result.action === 'create_buy_order' &&
    result.kind === 'bulk' &&
    result.mode === 'bulk' &&
    Array.isArray(result.results)
  );
}

function renderPlayerBulkBuyOrders(result: Record<string, unknown>, command?: string): boolean {
  if (!commandNameEquals(command, 'market_create_buy_order')) return false;
  if (result.action !== 'create_buy_order' || result.kind !== 'bulk' || result.mode !== 'bulk') return false;
  const summary = result.summary;
  const resultsValue = result.results;
  if (!isRecord(summary) || !Array.isArray(resultsValue)) return false;

  const total = bulkInteger(summary.total);
  const succeeded = bulkInteger(summary.succeeded);
  const failed = bulkInteger(summary.failed);
  if (total === undefined || succeeded === undefined || failed === undefined) return false;
  if (
    !resultsValue.every(
      (entry) => isRecord(entry) && bulkInteger(entry.index) !== undefined && typeof entry.success === 'boolean',
    )
  ) {
    return false;
  }

  const results = resultsValue as Array<Record<string, unknown>>;
  emitLine(`\n${c.bright}=== Buy Orders ===${c.reset}`);
  emitLine(
    `${total.toLocaleString()} requested | ${succeeded.toLocaleString()} succeeded | ${failed.toLocaleString()} failed`,
  );
  if (results.length === 0) {
    emitLine('No order results.');
    return true;
  }

  const rows = results.map((entry) => ({
    index: (entry.index as number).toLocaleString(),
    status: entry.success ? 'created' : 'failed',
    item_display: bulkItem(entry),
    quantity_display: bulkInteger(entry.quantity)?.toLocaleString() ?? '',
    filled_listed: bulkFilledListed(entry),
    price_display:
      typeof entry.price_each === 'bigint'
        ? formatCredits(entry.price_each)
        : bulkNumber(entry.price_each) === undefined
          ? ''
          : formatCredits(entry.price_each as number),
    financial_display: bulkFinancial(entry, 'buy'),
    outcome_display: bulkOrderOrError(entry),
  }));

  printCompactTable(
    'Results',
    rows,
    [
      ['#', ['index']],
      ['Status', ['status']],
      ['Item', ['item_display']],
      ['Qty', ['quantity_display']],
      ['Filled/Listed', ['filled_listed']],
      ['Price', ['price_display']],
      ['Financial', ['financial_display']],
      ['Order / Error', ['outcome_display']],
    ],
    { maxCellWidth: 64 },
  );
  return true;
}

function formatYesNoBoolean(value: unknown): string | undefined {
  if (value === true) return 'yes';
  if (value === false) return 'no';
  return undefined;
}

function scalarDisplayString(value: unknown): string | undefined {
  if (hasNonEmptyBaseId(value)) return value;
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return undefined;
}

function emitCommissionCredit(label: string, value: unknown): void {
  if (isRecord(value) || Array.isArray(value) || isMissingDisplayValue(value)) return;
  if (typeof value === 'number' && !Number.isFinite(value)) return;
  const text = formatCreditCell(value);
  if (!text) return;
  emitLine(`${label}: ${text}`);
}

function printCommissionMaterials(title: string, value: unknown): void {
  if (!Array.isArray(value)) return;
  const rows = value.filter(isRecord);
  if (!rows.length) return;
  printCompactTable(title, rows, [
    ['Item', ['name', 'item_id']],
    ['Qty', ['quantity', 'amount']],
    ['Size', ['size']],
  ]);
}

function commissionsHaveBoolean(rows: Array<Record<string, unknown>>, field: string): boolean {
  return rows.some((row) => typeof row[field] === 'boolean');
}

function projectCommissionStatusRow(commission: Record<string, unknown>): Record<string, unknown> {
  return {
    ...commission,
    bare_hull_display: formatYesNoBoolean(commission.bare_hull) ?? '',
    sourcing_display: formatYesNoBoolean(commission.source_missing_materials) ?? '',
    materials_provided_display: formatYesNoBoolean(commission.materials_provided) ?? '',
  };
}

function commissionStatusColumns(records: Array<Record<string, unknown>>): Array<[string, string[]]> {
  const columns: Array<[string, string[]]> = [
    ['Ship', ['ship_name', 'ship_class_id']],
    ['Status', ['status']],
    ['Station', ['base_name', 'base_id']],
    ['Ticks', ['ticks_remaining']],
    ['Materials', ['materials_provided_display']],
  ];
  if (commissionsHaveBoolean(records, 'bare_hull')) columns.push(['Bare hull', ['bare_hull_display']]);
  if (commissionsHaveBoolean(records, 'source_missing_materials')) {
    columns.push(['Sourcing', ['sourcing_display']]);
  }
  columns.push(['ID', ['commission_id']]);
  return columns;
}

function integerQuantityMap(value: unknown): Map<string, number> | undefined {
  if (!isRecord(value)) return undefined;
  const map = new Map<string, number>();
  for (const [itemId, raw] of Object.entries(value)) {
    if (!itemId) continue;
    if (typeof raw !== 'number' || !Number.isInteger(raw) || raw < 0) continue;
    map.set(itemId, raw);
  }
  return map;
}

function mapQuantity(map: Map<string, number> | undefined, itemId: string): number | undefined {
  if (!map) return undefined;
  return map.get(itemId) ?? 0;
}

function commissionStatusMaterialsTitle(commission: Record<string, unknown>): string {
  const shipName = scalarDisplayString(commission.ship_name);
  const commissionId = scalarDisplayString(commission.commission_id);
  const shipClassId = scalarDisplayString(commission.ship_class_id);
  if (shipName && commissionId && shipName !== commissionId) return `${shipName} (${commissionId})`;
  if (shipClassId && commissionId && shipClassId !== commissionId) return `${shipClassId} (${commissionId})`;
  return commissionId ?? shipName ?? shipClassId ?? 'unknown';
}

function projectCommissionStatusMaterialRow(joined: {
  item_id: string;
  required: number | undefined;
  supplied: number | undefined;
  gathered: number | undefined;
}): Record<string, unknown> {
  return {
    item_id: joined.item_id,
    required_display: formatDisplayNumber(joined.required),
    supplied_display: formatDisplayNumber(joined.supplied),
    gathered_display: formatDisplayNumber(joined.gathered),
  };
}

function printCommissionStatusMaterials(commission: Record<string, unknown>): void {
  const required = integerQuantityMap(commission.required_materials);
  const supplied = integerQuantityMap(commission.materials_initially_supplied);
  const gathered = integerQuantityMap(commission.materials_gathered);
  const ids = [
    ...new Set([
      ...(required ? required.keys() : []),
      ...(supplied ? supplied.keys() : []),
      ...(gathered ? gathered.keys() : []),
    ]),
  ];
  ids.sort();
  const joined = ids
    .filter((itemId) => itemId)
    .map((item_id) => ({
      item_id,
      required: mapQuantity(required, item_id),
      supplied: mapQuantity(supplied, item_id),
      gathered: mapQuantity(gathered, item_id),
    }));
  if (!joined.length) return;

  const columns: Array<[string, string[]]> = [['Item', ['item_id']]];
  if (joined.some((row) => row.required !== undefined)) columns.push(['Required', ['required_display']]);
  if (joined.some((row) => row.supplied !== undefined)) columns.push(['Supplied', ['supplied_display']]);
  if (joined.some((row) => row.gathered !== undefined)) columns.push(['Gathered', ['gathered_display']]);

  printCompactTable(
    `Materials: ${commissionStatusMaterialsTitle(commission)}`,
    joined.map(projectCommissionStatusMaterialRow),
    columns,
    { maxCellWidth: 48 },
  );
}

function formatCommissionShipyardTier(here: unknown, required: unknown): string | undefined {
  const hereTier =
    isRecord(here) || Array.isArray(here) || isMissingDisplayValue(here) ? undefined : finiteNumber(here);
  const requiredTier =
    isRecord(required) || Array.isArray(required) || isMissingDisplayValue(required)
      ? undefined
      : finiteNumber(required);
  if (hereTier === undefined && requiredTier === undefined) return undefined;
  return `${hereTier ?? '?'}/${requiredTier ?? '?'}`;
}

function formatCommissionShip(r: Record<string, unknown>): boolean {
  if (!hasAnyField(r, ['commission_id', 'ship_class'])) return false;

  emitLine(`\n${c.bright}=== Commission Created ===${c.reset}`);
  if (hasNonEmptyBaseId(r.message)) emitLine(r.message);
  const shipName = scalarDisplayString(r.ship_name);
  const shipClass = scalarDisplayString(r.ship_class);
  if (shipName || shipClass) {
    emitLine(`Ship: ${shipName ?? shipClass}${shipClass && shipName ? ` (${shipClass})` : ''}`);
  }
  const commissionId = scalarDisplayString(r.commission_id);
  if (commissionId) emitLine(`ID: ${commissionId}`);
  if (hasNonEmptyBaseId(r.status)) emitLine(`Status: ${r.status}`);
  const bareHull = formatYesNoBoolean(r.bare_hull);
  if (bareHull) emitLine(`Bare hull: ${bareHull}`);
  const sourcing = formatYesNoBoolean(r.source_missing_materials);
  if (sourcing) emitLine(`Source missing materials: ${sourcing}`);
  if (!isMissingDisplayValue(r.build_time)) {
    const buildTime = finiteNumber(r.build_time);
    if (buildTime !== undefined) emitLine(`Build time: ${buildTime.toLocaleString()} ticks`);
  }
  emitCommissionCredit('Materials', r.material_cost);
  emitCommissionCredit('Labor', r.labor_cost);
  emitCommissionCredit('Yard fee', r.yard_margin);
  emitCommissionCredit('Sales tax', r.sales_tax);
  emitCommissionCredit('Sourcing cost', r.sourcing_material_cost);
  emitCommissionCredit('Credits paid', r.credits_paid);
  emitCommissionCredit('Credits left', r.credits_left);
  const autoDocked = formatYesNoBoolean(r.auto_docked);
  if (autoDocked) emitLine(`Auto-docked: ${autoDocked}`);
  const autoUndocked = formatYesNoBoolean(r.auto_undocked);
  if (autoUndocked) emitLine(`Auto-undocked: ${autoUndocked}`);
  printCommissionMaterials('Materials Supplied', r.materials_supplied);
  printCommissionMaterials('Materials To Source', r.materials_to_source);
  return true;
}

function formatAnalyzeMarket(r: Record<string, unknown>): boolean {
  if (!Array.isArray(r.insights) || !r.insights.every(isRecord)) return false;

  const title = hasNonEmptyBaseId(r.station) ? `Market Analysis: ${r.station}` : 'Market Analysis';
  emitLine(`\n${c.bright}=== ${title} ===${c.reset}`);
  const skill = finiteNumber(r.skill_level);
  if (skill !== undefined) emitLine(`Trading skill: ${skill}`);
  if (hasNonEmptyBaseId(r.message)) emitLine(`${c.dim}${r.message}${c.reset}`);
  printCompactTable(
    'Insights',
    r.insights,
    [
      ['Pri', ['priority']],
      ['Category', ['category']],
      ['Item', ['item', 'item_id']],
      ['ID', ['item_id']],
      ['Insight', ['message']],
    ],
    { maxCellWidth: 72 },
  );
  return true;
}

function projectSupplyMaterialRow(row: Record<string, unknown>): Record<string, unknown> {
  return {
    item: scalarDisplayString(row.name) ?? row.item_id,
    needed_display: formatDisplayNumber(row.needed),
    gathered_display: formatDisplayNumber(row.gathered),
    done_display: formatYesNoBoolean(row.complete) ?? '',
  };
}

function printSupplyCommissionMaterials(value: unknown): void {
  if (!Array.isArray(value)) return;
  const rows = value.filter(isRecord);
  if (!rows.length) return;
  printCompactTable('Materials', rows.map(projectSupplyMaterialRow), [
    ['Item', ['item']],
    ['Needed', ['needed_display']],
    ['Gathered', ['gathered_display']],
    ['Done', ['done_display']],
  ]);
}

function formatDonatedSupplyItem(r: Record<string, unknown>): string | undefined {
  const name = scalarDisplayString(r.item_name);
  const id = scalarDisplayString(r.item_id);
  const item = name && id && name !== id ? `${name} (${id})` : (name ?? id);
  if (!item) return undefined;
  const supplied = formatDisplayNumber(r.supplied);
  return supplied ? `${item} x${supplied}` : item;
}

function formatSupplyCommission(r: Record<string, unknown>): boolean {
  if (!hasAnyField(r, ['commission_id'])) return false;
  if (!Array.isArray(r.materials) && (r.item_id === undefined || r.supplied === undefined)) return false;

  emitLine(`\n${c.bright}=== Commission Supplied ===${c.reset}`);
  if (hasNonEmptyBaseId(r.message)) emitLine(r.message);
  const commissionId = scalarDisplayString(r.commission_id);
  if (commissionId) emitLine(`ID: ${commissionId}`);
  const donated = formatDonatedSupplyItem(r);
  if (donated) emitLine(`Donated: ${donated}`);
  if (hasNonEmptyBaseId(r.commission_status)) {
    emitLine(`Status: ${r.commission_status}`);
  }
  const allSourced = formatYesNoBoolean(r.all_sourced);
  if (allSourced) emitLine(`All sourced: ${allSourced}`);
  emitCommissionCredit('Credits', r.credits);
  printSupplyCommissionMaterials(r.materials);
  return true;
}

/** Print a finite number or bigint as sent, including 0. Do not group or add a unit. */
function exactSentCount(value: unknown): string | undefined {
  if (typeof value === 'bigint') return value.toString();
  if (typeof value === 'number' && Number.isFinite(value)) return Object.is(value, -0) ? '0' : String(value);
  return undefined;
}

const CANCEL_COMMISSION_KEYS = [
  'message',
  'refund',
  'refunded_to',
  'credits_total',
  'materials_returned',
  'materials_note',
] as const;

function hasCancelCommissionField(result: Record<string, unknown>): boolean {
  return CANCEL_COMMISSION_KEYS.some((key) => Object.hasOwn(result, key));
}

/** Cargo columns are name, item id, and quantity. Size is not a column. Empty or omitted prints nothing. */
function cancelCommissionMaterialRows(value: unknown): Array<Record<string, string>> | undefined {
  if (!Array.isArray(value) || value.length === 0) return undefined;
  const rows: Array<Record<string, string>> = [];
  for (const entry of value) {
    if (!isRecord(entry)) continue;
    rows.push({
      name: typeof entry.name === 'string' ? entry.name : '',
      item_id: typeof entry.item_id === 'string' ? entry.item_id : '',
      quantity: exactSentCount(entry.quantity) ?? '',
    });
  }
  return rows.length > 0 ? rows : undefined;
}

function formatCancelCommission(result: Record<string, unknown>): boolean {
  if (!hasCancelCommissionField(result)) return false;

  // Message and refunded_to print as sent. Do not compare refunded_to to the caller.
  if (typeof result.message === 'string' && hasNonEmptyBaseId(result.message)) emitLine(result.message);
  const refund = exactSentCount(result.refund);
  if (refund !== undefined) emitLine(`Refund: ${refund}`);
  if (typeof result.refunded_to === 'string') emitLine(`Refunded to: ${result.refunded_to}`);
  const credits = exactSentCount(result.credits_total);
  if (credits !== undefined) emitLine(`Your credits: ${credits}`);

  const materials = cancelCommissionMaterialRows(result.materials_returned);
  if (materials) {
    printCompactTable(
      'Materials returned',
      materials,
      [
        ['Name', ['name']],
        ['Item ID', ['item_id']],
        ['Quantity', ['quantity']],
      ],
      { maxCellWidth: 120 },
    );
  }

  if (typeof result.materials_note === 'string' && hasNonEmptyBaseId(result.materials_note)) {
    emitLine(`Materials note: ${result.materials_note}`);
  }
  return true;
}

function formatCommissionQuote(r: Record<string, unknown>): boolean {
  if (!hasAnyField(r, ['ship_class', 'credits_only_total', 'yard_margin'])) {
    return false;
  }
  if (!hasAnyField(r, ['can_commission', 'material_cost']) && !Array.isArray(r.build_materials)) {
    return false;
  }

  emitLine(`\n${c.bright}=== Commission Quote ===${c.reset}`);
  const message = scalarDisplayString(r.message);
  if (message) emitLine(message);
  const shipName = scalarDisplayString(r.ship_name);
  const shipClass = scalarDisplayString(r.ship_class);
  if (shipName || shipClass) {
    emitLine(`Ship: ${shipName ?? shipClass}${shipClass && shipName ? ` (${shipClass})` : ''}`);
  }
  const shipyardTier = formatCommissionShipyardTier(r.shipyard_tier_here, r.shipyard_tier_required);
  if (shipyardTier) emitLine(`Shipyard tier: ${shipyardTier}`);
  const bareHull = formatYesNoBoolean(r.bare_hull);
  if (bareHull) emitLine(`Bare hull: ${bareHull}`);
  const sourcing = formatYesNoBoolean(r.source_missing_materials);
  if (sourcing) emitLine(`Source missing materials: ${sourcing}`);
  const factionFundedOnly = formatYesNoBoolean(r.faction_funded_only);
  if (factionFundedOnly) emitLine(`Faction funded only: ${factionFundedOnly}`);
  if (!isMissingDisplayValue(r.build_time)) {
    const buildTime = finiteNumber(r.build_time);
    if (buildTime !== undefined) emitLine(`Build time: ${buildTime.toLocaleString()} ticks`);
  }
  emitCommissionCredit('Materials', r.material_cost);
  emitCommissionCredit('Labor', r.labor_cost);
  emitCommissionCredit('Yard fee', r.yard_margin);
  emitCommissionCredit('Sales tax', r.sales_tax);
  emitCommissionCredit('Credits-only total', r.credits_only_total);
  emitCommissionCredit('Provide-materials total', r.provide_materials_total);
  emitCommissionCredit('Sourcing cost', r.sourcing_material_cost);
  emitCommissionCredit('Partial-sourcing total', r.partial_sourcing_total);
  emitCommissionCredit('Your credits', r.player_credits);
  const canCommission = formatYesNoBoolean(r.can_commission);
  if (canCommission) emitLine(`Can commission: ${canCommission}`);
  const creditsOnlyAvailable = formatYesNoBoolean(r.credits_only_available);
  if (creditsOnlyAvailable) emitLine(`Credits-only available: ${creditsOnlyAvailable}`);
  const affordCreditsOnly = formatYesNoBoolean(r.can_afford_credits_only);
  if (affordCreditsOnly) emitLine(`Afford credits-only: ${affordCreditsOnly}`);
  const affordProvideMaterials = formatYesNoBoolean(r.can_afford_provide_materials);
  if (affordProvideMaterials) emitLine(`Afford provide-materials: ${affordProvideMaterials}`);
  const affordPartialSourcing = formatYesNoBoolean(r.can_afford_partial_sourcing);
  if (affordPartialSourcing) emitLine(`Afford partial-sourcing: ${affordPartialSourcing}`);
  if (Array.isArray(r.blockers) && r.blockers.length) {
    const blockers = r.blockers
      .filter((entry) => typeof entry === 'string' || (typeof entry === 'number' && Number.isFinite(entry)))
      .map(String);
    if (blockers.length) emitLine(`Blockers: ${blockers.join('; ')}`);
  }
  printCommissionMaterials('Build Materials', r.build_materials);
  printCommissionMaterials('Materials Supplied', r.materials_supplied);
  printCommissionMaterials('Materials To Source', r.materials_to_source);
  return true;
}

function exactTick(value: unknown): bigint | undefined {
  if (typeof value === 'bigint') return value;
  if (typeof value === 'number' && Number.isSafeInteger(value)) return BigInt(value);
  return undefined;
}

function tickAgeSuffix(current: unknown, earlier: unknown): string {
  const now = exactTick(current);
  const then = exactTick(earlier);
  if (now === undefined || then === undefined) return '';
  const age = now - then;
  if (age < 0n) return '';
  return `, age ${age.toString()} ticks`;
}

function trimmedIntelText(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const text = value.trim();
  return text === '' ? undefined : text;
}

/** Non-blank ViewMarketResponse.message, unchanged. A blank or non-string stays omitted. */
function viewMarketServerMessage(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.trim() === '') return undefined;
  return value;
}

function emitViewMarketHeader(station: string, message: string | undefined, empty: boolean): void {
  const header = `\n${c.bright}=== Market at ${station} ===${c.reset}`;
  if (empty) {
    emitLine(message !== undefined ? `${header}\n${message}` : `${header}\n  (empty)`);
    return;
  }
  emitLine(message !== undefined ? `${header}\n${message}\n` : `${header}\n`);
}

function emitIntelDescription(value: unknown, indent: string, printedMessage: string | undefined): void {
  const text = trimmedIntelText(value);
  if (text === undefined || text === printedMessage) return;
  emitLine(`${indent}Description: ${text}`);
}

/** `(x, y)` only when both coordinates are finite numbers. No grouping and no unit suffix. */
function formatIntelSystemPosition(value: unknown): string | undefined {
  if (!isRecord(value)) return undefined;
  const x = formatFiniteNumberAsSent(value.x);
  const y = formatFiniteNumberAsSent(value.y);
  if (x === undefined || y === undefined) return undefined;
  return `(${x}, ${y})`;
}

function finiteIntegerText(value: unknown): string | undefined {
  if (typeof value !== 'number' || !Number.isInteger(value)) return undefined;
  return BigInt(value).toString();
}

function finiteIntegerOrBigintText(value: unknown): string | undefined {
  if (typeof value === 'bigint') return value.toString();
  return finiteIntegerText(value);
}

function intelMineObjects(value: unknown): Array<Record<string, unknown>> | undefined {
  if (!Array.isArray(value) || value.length === 0) return undefined;
  const entries = value.filter(isRecord);
  return entries.length > 0 ? entries : undefined;
}

function emitIntelMineLine(entry: Record<string, unknown>): void {
  const parts: string[] = [];
  if (typeof entry.mine_type === 'string') parts.push(`type: ${entry.mine_type}`);
  const count = finiteIntegerText(entry.count);
  if (count !== undefined) parts.push(`count: ${count}`);
  const ours = finiteIntegerText(entry.ours);
  if (ours !== undefined) parts.push(`ours: ${ours}`);
  const readAt = finiteIntegerOrBigintText(entry.read_at_tick);
  if (readAt !== undefined) parts.push(`read_at_tick: ${readAt}`);
  emitLine(parts.length > 0 ? `      - ${parts.join(', ')}` : '      -');
}

function emitIntelMines(poi: Record<string, unknown>): void {
  const entries = intelMineObjects(poi.mines);
  if (entries) {
    emitLine('    Mines:');
    for (const entry of entries) emitIntelMineLine(entry);
  }
  const tick = finiteIntegerOrBigintText(poi.mines_read_at_tick);
  if (tick !== undefined) {
    emitLine(`    Mines read at tick: ${tick}`);
  } else if (entries && !Object.hasOwn(poi, 'mines_read_at_tick')) {
    emitLine('    The mine list is unverified.');
  }
  const power = finiteIntegerOrBigintText(poi.mines_scan_power);
  if (power !== undefined) emitLine(`    Mines scan power: ${power}`);
}

function nonEmptyStationString(value: unknown): string | undefined {
  return typeof value === 'string' && hasNonEmptyBaseId(value) ? value : undefined;
}

function shipListingStation(baseName: unknown, baseId: unknown): string | undefined {
  const name = nonEmptyStationString(baseName);
  const id = nonEmptyStationString(baseId);
  if (name && id && name !== id) return `${name} (${id})`;
  return name ?? id;
}

function subscribeMarketStation(baseName: unknown, baseId: unknown): string {
  const name = typeof baseName === 'string' ? baseName.trim() : '';
  const id = typeof baseId === 'string' ? baseId.trim() : '';
  if (name && id) return name === id ? name : `${name} (${id})`;
  return String(baseId);
}

function browseShipsHeaderStation(result: Record<string, unknown>, orderStations: unknown[]): string | undefined {
  const name = nonEmptyStationString(result.base_name);
  const id = nonEmptyStationString(result.base_id);
  if (name) return name;
  if (id) return id;
  if (result.base_name === '' && result.base_id === '') return undefined;
  const legacy = nonEmptyStationString(result.base);
  if (legacy) return legacy;
  for (const station of orderStations) {
    const text = nonEmptyStationString(station);
    if (text) return text;
  }
  return 'Station';
}

const SHIP_BROWSE_PAGE_FIELDS = [
  ['page', 'Page'],
  ['page_size', 'Page size'],
  ['total', 'Total'],
  ['total_pages', 'Total pages'],
] as const;

function shipBrowseHasPageField(result: Record<string, unknown>): boolean {
  return SHIP_BROWSE_PAGE_FIELDS.some(([key]) => Object.hasOwn(result, key));
}

function emitShipBrowsePage(result: Record<string, unknown>): void {
  for (const [key, label] of SHIP_BROWSE_PAGE_FIELDS) {
    if (!Object.hasOwn(result, key)) continue;
    const text = exactSentCount(result[key]);
    if (text === undefined) continue;
    emitLine(`${label}: ${text}`);
  }
}

export const marketFormatters = [
  // Ship listings — must come before market listings since both use r.listings
  formatter(
    (r, command) => {
      const listings = Array.isArray(r.listings)
        ? (r.listings as Array<Record<string, unknown>>).filter((listing) => listing.ship_id)
        : [];
      const shipBuyOrderSource = commandNameEquals(command, 'ship_market_buy_orders') ? r.orders : r.buy_orders;
      const buyOrders = Array.isArray(shipBuyOrderSource) ? shipBuyOrderSource.filter(isRecord) : [];
      const emptyChartedBrowse =
        commandNameEquals(command, 'ship_market_browse') &&
        Array.isArray(r.listings) &&
        r.listings.length === 0 &&
        listings.length === 0 &&
        buyOrders.length === 0 &&
        ((r.base_name === '' && r.base_id === '') || shipBrowseHasPageField(r));
      if (!listings.length && !buyOrders.length && !emptyChartedBrowse) return false;

      const orderStations = [...new Set(buyOrders.map((order) => order.base_name || order.base_id).filter(Boolean))];
      const headerStation = browseShipsHeaderStation(r, orderStations);
      const atStation = headerStation ? ` @ ${headerStation}` : '';
      if (listings.length || emptyChartedBrowse) {
        emitLine(`\n${c.bright}=== Ships for Sale${atStation} ===${c.reset}`);
      }
      emitShipBrowsePage(r);
      for (const listing of listings) {
        const shipClass = listing.class_id || 'Unknown';
        const shipName = listing.ship_name || shipClass;
        const price = listing.price as number;
        const formattedPrice = price.toLocaleString();
        const scale = listing.scale ? `(Scale ${listing.scale})` : '';
        const tier = listing.tier ? `T${listing.tier}` : '';
        const category = listing.category ? `${listing.category}` : '';
        const categoryTier = [category, tier].filter(Boolean).join(' - ');
        const hull = listing.hull ? `Hull: ${listing.hull}/${listing.max_hull}` : '';
        const shield = listing.shield ? `Shield: ${listing.shield}` : '';
        const stats = [hull, shield].filter(Boolean).join(', ');
        const seller = listing.seller || listing.seller_name || listing.seller_id || 'Unknown';
        const station = shipListingStation(listing.base_name, listing.base_id);
        emitLine(`\n${c.cyan}${shipName}${c.reset} (${shipClass}) ${scale}`);
        if (station) emitLine(`  Station: ${station}`);
        if (categoryTier) emitLine(`  ${categoryTier}`);
        emitLine(`  Price: ${c.yellow}${formattedPrice} credits${c.reset}`);
        if (stats) emitLine(`  ${stats}`);
        emitLine(`  Seller: ${seller}`);
        emitLine(`  Listing ID: ${listing.listing_id}`);
      }
      if (buyOrders.length) {
        emitLine(`\n${c.bright}=== Ship Buy Orders${atStation} ===${c.reset}`);
        for (const order of buyOrders) {
          const shipClass = order.class_id || 'Unknown';
          const shipName = order.class_name || shipClass;
          const price = formatCreditWords(order.price);
          const taxEscrow = formatCreditWords(order.tax_escrow);
          const orderBase = order.base_name || order.base_id;
          emitLine(`\n${c.cyan}${shipName}${c.reset} (${shipClass})`);
          if (orderBase && (orderStations.length !== 1 || orderBase !== headerStation))
            emitLine(`  Station: ${orderBase}`);
          if (price) emitLine(`  Price: ${c.yellow}${price}${c.reset}`);
          if (order.buyer) emitLine(`  Buyer: ${order.buyer}`);
          if (order.being_built !== undefined) emitLine(`  Building: ${order.being_built ? 'yes' : 'no'}`);
          if (taxEscrow) emitLine(`  Tax escrow: ${taxEscrow}`);
          emitLine(`  Order ID: ${order.order_id}`);
        }
      }
      return true;
    },
    { commands: ['ship_market_browse', 'ship_market_buy_orders'], shapeFallback: true },
  ),

  formatter(
    (r) => {
      const hasIncoming = Array.isArray(r.incoming);
      const hasOutgoing = Array.isArray(r.outgoing);
      if (!hasIncoming && !hasOutgoing) return false;

      const incoming = hasIncoming ? (r.incoming as Array<Record<string, unknown>>) : [];
      const outgoing = hasOutgoing ? (r.outgoing as Array<Record<string, unknown>>) : [];

      emitLine(`\n${c.bright}=== Pending Trade Offers ===${c.reset}`);

      if (incoming.length === 0 && outgoing.length === 0) {
        emitLine(`\n(No pending trade offers)`);
        return true;
      }

      if (outgoing.length) {
        emitLine(`\nOutgoing:`);
        for (const t of outgoing) {
          const requested = formatTradeTerms(t.request_items, t.request_credits);
          const offered = formatTradeTerms(t.offer_items, t.offer_credits);
          emitLine(`  ${t.trade_id}: offering ${offered} for ${requested}`);
          emitTradeStationSale(t);
          if (t.target_name) emitLine(`    To: ${t.target_name}`);
          emitPendingTradeOffer(t);
        }
      }

      if (incoming.length) {
        emitLine(`\nIncoming:`);
        for (const t of incoming) {
          const requested = formatTradeTerms(t.request_items, t.request_credits);
          const offered = formatTradeTerms(t.offer_items, t.offer_credits);
          emitLine(`  ${t.trade_id}: ${t.offerer_name || 'someone'} offers ${offered} for ${requested}`);
          emitTradeStationSale(t);
          emitPendingTradeOffer(t);
        }
      }
      return true;
    },
    { commands: ['get_trades'] },
  ),

  formatter(
    (r) => {
      if (!Array.isArray(r.listings)) return false;
      const listings = r.listings as Array<Record<string, unknown>>;
      emitLine(`\n${c.bright}=== Listings ===${c.reset}`);
      if (r.buy_price_modifier) {
        emitLine(`Buy price modifier: ${r.buy_price_modifier}x`);
        emitLine(`Sell price modifier: ${r.sell_price_modifier}x`);
      }
      if (!listings.length) {
        emitLine(`\n(No listings at this market)`);
      } else {
        for (const listing of listings) {
          const seller = listing.seller_name || listing.seller || listing.seller_id || 'NPC';
          emitLine(`\n  ${listing.item_id}: ${listing.quantity} @ ${listing.price_each} each`);
          emitLine(`    Listing ID: ${listing.listing_id}`);
          emitLine(`    Seller: ${seller}`);
        }
      }
      return true;
    },
    { commands: ['get_trades'], shapeFallback: true },
  ),

  // Market order book
  namedFormatter(
    'view_market',
    ['items'],
    (r) => {
      if (!['view_market', 'subscribe_market'].includes(String(r.action)) || !r.base_id) return false;
      const items = r.items as Array<Record<string, unknown>>;
      const station =
        String(r.action) === 'subscribe_market' ? subscribeMarketStation(r.base_name, r.base_id) : String(r.base_id);
      const message = String(r.action) === 'view_market' ? viewMarketServerMessage(r.message) : undefined;
      if (!items || items.length === 0) {
        emitViewMarketHeader(station, message, true);
        return true;
      }
      emitViewMarketHeader(station, message, false);
      if (items.length > 1) {
        const rows = marketSummaryRows(items);
        printCompactTable('Items', rows, marketSummaryColumns(rows));
        emitLine('');
        emitLine('Depth columns show quantity / orders at the best price.');
        emitLine('Use spacemolt market view <item_id> for full order depth.');
        return true;
      }
      for (const item of items) {
        const name = String(item.item_name || item.item_id || 'unknown');
        const category = itemCategory(item);
        const buyOrders = item.buy_orders as Array<Record<string, unknown>> | undefined;
        const sellOrders = item.sell_orders as Array<Record<string, unknown>> | undefined;
        emitLine(`${c.bright}${name}${category !== undefined ? ` (${category})` : ''}${c.reset}`);
        if (buyOrders && buyOrders.length > 0) {
          emitLine(`  Buy orders (${buyOrders.length}):`);
          for (const o of buyOrders) {
            const price = formatOptionalNumber(o.price_each);
            const qty = formatOptionalNumber(o.quantity);
            const src = o.source && o.source !== 'station' && o.source !== 'player' ? ` [${o.source}]` : '';
            emitLine(`    ${c.green}${price} cr${c.reset} x ${qty}${src}`);
          }
        }
        if (sellOrders && sellOrders.length > 0) {
          emitLine(`  Sell orders (${sellOrders.length}):`);
          for (const o of sellOrders) {
            const price = formatOptionalNumber(o.price_each);
            const qty = formatOptionalNumber(o.quantity);
            emitLine(`    ${c.red}${price} cr${c.reset} x ${qty}`);
          }
        }
        if (!buyOrders?.length && !sellOrders?.length) {
          emitLine('  (no orders)');
        }
        emitLine('');
      }
      return true;
    },
    { commands: ['market_view', 'market_subscribe'], shapeFallback: true },
  ),

  namedFormatter('analyze_market', ['insights', 'station', 'skill_level'], formatAnalyzeMarket, {
    commands: ['market_analyze'],
    suppressShapeFallbackOnDecline: true,
  }),

  // Market order creation
  namedFormatter('faction_bulk_orders', ['kind', 'results', 'summary'], renderFactionBulkOrders, {
    commands: ['faction_create_buy_order', 'faction_create_sell_order'],
    suppressShapeFallbackOnDecline: true,
  }),

  namedFormatter('player_bulk_sell_orders', ['kind', 'results', 'summary'], renderPlayerBulkSellOrders, {
    commands: ['market_create_sell_order'],
    suppressShapeFallbackOnDecline: true,
  }),
  namedFormatter('player_bulk_buy_orders', ['kind', 'results', 'summary'], renderPlayerBulkBuyOrders, {
    commands: ['market_create_buy_order'],
    suppressShapeFallbackOnDecline: true,
  }),

  namedFormatter(
    'create_market_order',
    ['listing_fee', 'order_id'],
    (r, command) => {
      const side = createOrderSide(r, command);
      if (!side) return false;
      if (r.kind !== undefined && r.kind !== 'single') return false;
      if (!hasAnyField(r, ['order_id', 'listing_fee'])) return false;

      const itemName = r.item || r.item_name || r.item_id || 'unknown';
      const itemId = r.item_id && r.item_id !== itemName ? ` (${r.item_id})` : '';
      const requestedText = displayCount(r.quantity);
      const requested = finiteNumber(r.quantity);
      const filled = finiteOrFillSum(r.quantity_filled, r.fills, 'quantity');
      const filledText = filled === undefined ? undefined : displayCount(filled);
      const listedMissing = isMissingDisplayValue(r.quantity_listed);
      const listedText = listedMissing ? undefined : displayCount(r.quantity_listed);
      const derivedRemaining =
        listedMissing && requested !== undefined && typeof filled === 'number'
          ? Math.max(0, requested - filled)
          : undefined;
      const fillTotal =
        side === 'buy'
          ? finiteOrFillSum(r.total_spent, r.fills, 'subtotal')
          : finiteOrFillSum(r.total_earned, r.fills, 'subtotal');
      const priceEach = formatCreditsValue(r.price_each);
      const listingFee = formatCreditsValue(r.listing_fee);
      const totalEscrowed = formatCreditsValue(r.total_escrowed);
      const remainingEscrowed = formatCreditsValue(r.remaining_escrowed);
      const escrowRefunded = formatCreditsValue(r.escrow_refunded);
      const notListed = displayCount(r.quantity_not_listed);
      const deliveredToCargo = displayCount(r.delivered_to_cargo);
      const deliveredToStorage = displayCount(r.delivered_to_storage);
      const selfCleared = displayCount(r.self_cleared);
      const selfClearRefund = formatCreditsValue(r.self_clear_refund);
      const selfClearReturned = displayCount(r.self_clear_returned);

      emitLine(`\n${c.bright}=== ${side === 'buy' ? 'Buy' : 'Sell'} Order Created ===${c.reset}`);
      emitLine(`Item: ${itemName}${itemId}`);
      if (requestedText !== undefined) emitLine(`Requested: ${requestedText}`);
      if (filledText !== undefined) {
        const totalLabel = side === 'buy' ? 'spent' : 'earned';
        const totalText = fillTotal === undefined ? '' : ` (${totalLabel}: ${formatCredits(fillTotal)})`;
        emitLine(`Instant fills: ${filledText}${totalText}${formatFillCounterparties(r.fills)}`);
      }
      if (deliveredToCargo !== undefined) emitLine(`Delivered to cargo: ${deliveredToCargo}`);
      if (deliveredToStorage !== undefined) emitLine(`Delivered to storage: ${deliveredToStorage}`);
      const remainingLabel = side === 'buy' ? 'Remaining open' : 'Remaining listed';
      if (listedText !== undefined) emitLine(`${remainingLabel}: ${listedText}`);
      else if (derivedRemaining !== undefined) emitLine(`${remainingLabel}: ${derivedRemaining.toLocaleString()}`);
      if (notListed !== undefined) emitLine(`Not listed: ${notListed}`);
      if (selfCleared !== undefined) emitLine(`Self-cleared own crossing order(s): ${selfCleared}`);
      if (selfClearRefund !== undefined) emitLine(`Self-clear refund: ${selfClearRefund}`);
      if (selfClearReturned !== undefined) emitLine(`Self-clear returned to storage: ${selfClearReturned}`);
      if (priceEach !== undefined) emitLine(`Price each: ${priceEach}`);
      if (totalEscrowed !== undefined) emitLine(`Total escrowed: ${totalEscrowed}`);
      if (remainingEscrowed !== undefined) emitLine(`Remaining escrowed: ${remainingEscrowed}`);
      if (escrowRefunded !== undefined) emitLine(`Escrow refunded: ${escrowRefunded}`);
      if (listingFee !== undefined) emitLine(`Listing fee: ${listingFee}`);
      if (r.order_id) emitLine(`Order ID: ${r.order_id}`);
      if (side === 'sell' && commandNameEquals(command, 'market_create_sell_order')) emitSmugglingAward(r);
      return true;
    },
    {
      commands: [
        'market_create_sell_order',
        'market_create_buy_order',
        'faction_create_sell_order',
        'faction_create_buy_order',
      ],
      shapeFallback: true,
    },
  ),

  // Station storage
  namedFormatter(
    'storage',
    ['base_id', 'items'],
    (r, _command) => {
      if (!isStorageViewShape(r)) return false;
      const items = r.items as Array<Record<string, unknown>>;
      const ships = (r.ships as Array<Record<string, unknown>>) || [];
      const locations = storageLocations(r);
      const isLocationsOnly = !hasNonEmptyBaseId(r.base_id);
      const isFactionStorage = r.target === 'faction';
      if (isLocationsOnly) {
        emitLine(`\n${c.bright}=== Storage Locations ===${c.reset}\n`);
      } else {
        const title = isFactionStorage ? 'Faction Storage' : 'Storage';
        const location = typeof r.storage_title === 'string' ? r.storage_title : r.base_id ? `at ${r.base_id}` : '';
        emitLine(`\n${c.bright}=== ${title}${location ? ` ${location}` : ''} ===${c.reset}\n`);
      }
      const factionFuelReserve = r.faction_fuel_reserve;
      const factionFuelCapacity = r.faction_fuel_capacity;
      if (isFactionStorage && hasAnyField(r, ['credits'])) {
        const credits = finiteNumber(r.credits);
        emitLine(`Faction credits: ${credits === undefined ? r.credits : credits.toLocaleString()}`);
      }
      if (r.action === 'view_faction_storage' || isFactionStorage) {
        // Omitted deposits_blocked is false in the schema. Do not print that as no.
        const depositsBlocked = formatYesNoBoolean(r.deposits_blocked);
        if (depositsBlocked !== undefined) emitLine(`Deposits blocked: ${depositsBlocked}`);
        if (typeof r.deposits_blocked_reason === 'string' && hasNonEmptyBaseId(r.deposits_blocked_reason)) {
          emitLine(`Deposits blocked reason: ${r.deposits_blocked_reason}`);
        }
      }
      if (isFactionStorage && hasAnyField(r, ['faction_fuel_reserve', 'faction_fuel_capacity'])) {
        emitLine(`Fuel bunker: ${factionFuelReserve ?? '?'} / ${factionFuelCapacity ?? '?'} units\n`);
      }
      if (hasNonEmptyBaseId(r.hint))
        emitLine(`${c.dim}${r.hint.replace(/[ \t]+(Fuel bunker here:)/g, '\n$1')}${c.reset}\n`);
      if (!isLocationsOnly) {
        printItemTable(items);
        if (ships.length) {
          const shipDisplayName = (ship: Record<string, unknown>) =>
            String(ship.custom_name || ship.ship_name || ship.class_name || ship.class_id || '');
          const nameW = Math.max(9, ...ships.map((s) => shipDisplayName(s).length));
          const classW = Math.max(5, ...ships.map((s) => String(s.class_id || '').length));
          const idW = Math.max(2, ...ships.map((s) => String(s.ship_id || '').length));
          const modsW = Math.max(4, ...ships.map((s) => String(s.modules ?? '').length));
          const cargoW = Math.max(5, ...ships.map((s) => String(s.cargo_used ?? '').length));
          emitLine(`\n${c.bright}Ships (${ships.length}):${c.reset}\n`);
          emitLine(
            `  ${'Ship Name'.padEnd(nameW)} | ${'Class'.padEnd(classW)} | ${'Mods'.padStart(modsW)} | ${'Cargo'.padStart(cargoW)} | ${'ID'.padEnd(idW)}`,
          );
          emitLine(
            `  ${'-'.repeat(nameW)}-+-${'-'.repeat(classW)}-+-${'-'.repeat(modsW)}-+-${'-'.repeat(cargoW)}-+-${'-'.repeat(idW)}`,
          );
          for (const s of ships) {
            const name = shipDisplayName(s).padEnd(nameW);
            const cls = String(s.class_id || '').padEnd(classW);
            const mods = String(s.modules ?? '').padStart(modsW);
            const cargo = String(s.cargo_used ?? '').padStart(cargoW);
            const id = String(s.ship_id || '').padEnd(idW);
            emitLine(`  ${name} | ${cls} | ${mods} | ${cargo} | ${id}`);
          }
        }
        emitStorageGifts(r);
      }
      if (isLocationsOnly) {
        printStorageLocationsTable(locations ?? []);
        emitStorageGifts(r);
      } else if (locations?.length) {
        printStorageLocationsTable(locations);
      }
      return true;
    },
    { commands: ['storage_view'], shapeFallback: true },
  ),

  namedFormatter(
    'direct_sell',
    ['quantity_sold', 'total_earned', 'fills'],
    (r, command) => {
      if ((command !== 'sell' && r.action !== 'sell') || !isDirectMarketSellShape(r)) return false;
      const itemName = r.item || r.item_name || r.item_id || 'unknown';
      const itemId = r.item_id && r.item_id !== itemName ? ` (${r.item_id})` : '';
      const sold = finiteOrFillSum(r.quantity_sold, r.fills, 'quantity');
      const soldText = sold === undefined ? undefined : formatIntegerText(sold);
      const earned = finiteOrFillSum(r.total_earned, r.fills, 'subtotal');
      const unsold = displayCount(r.unsold);

      emitLine(`\n${c.bright}=== Sell Complete ===${c.reset}`);
      emitLine(`Item: ${itemName}${itemId}`);
      if (soldText !== undefined) emitLine(`Sold: ${soldText}`);
      if (soldText !== undefined) {
        const earnedText = earned === undefined ? '' : ` (earned: ${formatCredits(earned)})`;
        emitLine(`Instant fills: ${soldText}${earnedText}${formatFillCounterparties(r.fills)}`);
      } else if (earned !== undefined) {
        emitLine(`Total earned: ${formatCredits(earned)}`);
      }
      const reserve = sumFillReserveBonus(r.fills);
      if (reserve !== undefined) emitLine(`Reserve bonus: ${formatCredits(reserve)}`);
      emitSellSources(r);
      if (unsold !== undefined) emitLine(`Unsold: ${unsold}`);
      emitAutoListed(r.auto_listed);
      emitSmugglingAward(r);
      return true;
    },
    { commands: ['sell'], shapeFallback: true },
  ),

  namedFormatter(
    'direct_buy',
    ['quantity', 'total_cost', 'fills'],
    (r, command) => {
      if ((command !== 'buy' && r.action !== 'buy') || !isDirectMarketBuyShape(r)) return false;
      const itemName = r.item || r.item_name || r.item_id || 'unknown';
      const itemId = r.item_id && r.item_id !== itemName ? ` (${r.item_id})` : '';
      const requestedText = displayCount(r.quantity);
      const requested = finiteNumber(r.quantity);
      const unfilledText = displayCount(r.unfilled);
      const unfilled = finiteNumber(r.unfilled);
      const filled =
        sumNumericField(r.fills, 'quantity') ??
        (requested !== undefined && unfilled !== undefined ? Math.max(0, requested - unfilled) : undefined);
      const spent = finiteOrFillSum(r.total_cost, r.fills, 'subtotal');
      const deliveredToCargo = displayCount(r.delivered_to_cargo);
      const deliveredToStorage = displayCount(r.delivered_to_storage);

      emitLine(`\n${c.bright}=== Buy Complete ===${c.reset}`);
      emitLine(`Item: ${itemName}${itemId}`);
      if (requestedText !== undefined) emitLine(`Requested: ${requestedText}`);
      if (filled !== undefined) emitLine(`Filled: ${filled.toLocaleString()}`);
      if (filled !== undefined) {
        const spentText = spent === undefined ? '' : ` (spent: ${formatCredits(spent)})`;
        emitLine(`Instant fills: ${filled.toLocaleString()}${spentText}${formatFillCounterparties(r.fills)}`);
      } else if (spent !== undefined) {
        emitLine(`Total cost: ${formatCredits(spent)}`);
      }
      if (deliveredToCargo !== undefined) emitLine(`Delivered to cargo: ${deliveredToCargo}`);
      if (deliveredToStorage !== undefined) emitLine(`Delivered to storage: ${deliveredToStorage}`);
      if (unfilledText !== undefined) emitLine(`Unfilled: ${unfilledText}`);
      emitAutoListed(r.auto_listed);
      return true;
    },
    { commands: ['buy'], shapeFallback: true },
  ),

  namedFormatter(
    'market_orders',
    ['orders'],
    (r) => {
      const orders = firstArray(r, ['orders']);
      if (!orders) return false;
      printMarketOrders(r, orders);
      return true;
    },
    { commands: ['market_orders'], shapeFallback: true },
  ),

  // Ship commissions
  formatter(
    (r) => {
      const commissions = firstArray(r, ['commissions']);
      if (!commissions) return false;
      const records = commissions.filter(isRecord);
      const rows = records.map(projectCommissionStatusRow);
      printCompactTable('Commissions', rows, commissionStatusColumns(records), { maxCellWidth: 32 });
      for (const commission of records) {
        printCommissionStatusMaterials(commission);
      }
      if (r.count !== undefined && commissions.length !== r.count) emitLine(`${c.dim}count ${r.count}${c.reset}`);
      return true;
    },
    { commands: ['commission_status'] },
  ),

  namedFormatter('commission_ship', ['commission_id', 'ship_class'], formatCommissionShip, {
    commands: ['commission_ship'],
  }),

  namedFormatter('commission_quote', ['ship_class', 'credits_only_total'], formatCommissionQuote, {
    commands: ['commission_quote'],
  }),

  namedFormatter('supply_commission', ['commission_id', 'materials'], formatSupplyCommission, {
    commands: ['commission_supply'],
  }),

  formatter(formatCancelCommission, { commands: ['commission_cancel'] }),

  formatter(
    (r) => {
      const quote = isRecord(r.quote) ? r.quote : undefined;
      if (!quote) return false;

      emitLine(`\n${c.bright}=== Insurance Quote ===${c.reset}`);
      if (r.message) emitLine(String(r.message));
      if (r.notice) emitLine(String(r.notice));
      if (quote.fitted_value !== undefined) emitLine(`Fitted value: ${formatCreditCell(quote.fitted_value)}`);
      if (quote.coverage !== undefined) emitLine(`Coverage: ${formatCreditCell(quote.coverage)}`);
      if (quote.premium !== undefined) emitLine(`Premium: ${formatCreditCell(quote.premium)}`);
      // Omitted refund means no current policy. Do not print 0 for it, and do not price the hull.
      const refund = exactSentCount(quote.refund);
      if (refund !== undefined) emitLine(`Refund: ${refund}`);
      if (quote.risk_score !== undefined) emitLine(`Risk score: ${quote.risk_score}`);
      if (quote.refused !== undefined) emitLine(`Refused: ${quote.refused ? 'yes' : 'no'}`);
      if (quote.expires_in !== undefined) emitLine(`Expires in: ${quote.expires_in}`);
      const factors = Array.isArray(quote.factors) ? quote.factors.filter(isRecord) : [];
      if (factors.length) {
        printCompactTable('Risk Factors', factors, [
          ['Factor', ['name']],
          ['Multiplier', ['multiplier']],
          ['Detail', ['detail']],
        ]);
      }
      return true;
    },
    { commands: ['insurance_quote'] },
  ),

  formatter(
    (r, command) => {
      if (!commandNameEquals(command, 'insurance_view')) return false;
      const policies = firstArray(r, ['policies']);
      if (!policies) return false;

      emitLine(`\n${c.bright}=== Insurance Policies ===${c.reset}`);
      if (r.message) emitLine(String(r.message));
      if (policies.length === 0) {
        emitLine('No active policies.');
        return true;
      }
      const policyRows = policies.map((policy) =>
        isRecord(policy) ? { ...policy, payout_now_display: exactSentCount(policy.payout_now) ?? '' } : policy,
      );
      printCompactTable('Policies', policyRows, [
        ['Ship', ['ship_class']],
        ['Coverage', ['coverage']],
        ['Premium', ['premium']],
        ['Payout now', ['payout_now_display']],
        ['Risk', ['risk_score']],
        ['Expires', ['expires_at']],
        ['ID', ['policy_id']],
      ]);
      for (const policy of policies) {
        const factors = Array.isArray(policy.risk_factors) ? policy.risk_factors.filter(isRecord) : [];
        if (!factors.length) continue;
        printCompactTable(`Risk Factors (${policy.policy_id ?? policy.ship_class ?? 'policy'})`, factors, [
          ['Factor', ['name']],
          ['Multiplier', ['multiplier']],
          ['Detail', ['detail']],
        ]);
      }
      return true;
    },
    { commands: ['insurance_view'] },
  ),

  namedFormatter(
    'intel',
    ['intel'],
    (r) => {
      const entries = firstArray(r, ['entries']);
      if (entries?.every((entry) => isRecord(entry) && Array.isArray(entry.items))) {
        const rows = entries.flatMap((entry) =>
          ((entry.items as unknown[]) ?? []).filter(isRecord).map((item) => ({
            system_id: entry.system_id,
            station_name: entry.station_name ?? entry.base_name ?? entry.base_id,
            item_name: item.item_name ?? item.item_id,
            best_buy: formatCreditCell(item.best_buy),
            best_sell: formatCreditCell(item.best_sell),
            buy_volume: formatDisplayNumber(item.buy_volume),
            sell_volume: formatDisplayNumber(item.sell_volume),
            submitted_tick:
              entry.submitted_at_tick === undefined ? '' : `tick ${formatDisplayNumber(entry.submitted_at_tick)}`,
            submitter: entry.submitter_name ?? entry.submitted_by,
          })),
        );
        emitLine(`\n${c.bright}=== Trade Intel ===${c.reset}`);
        if (r.intel_level !== undefined) emitLine(`Intel level: ${r.intel_level}`);
        if (hasAnyField(r, ['showing', 'total'])) {
          emitLine(`Showing: ${formatDisplayNumber(r.showing)} / ${formatDisplayNumber(r.total)}`);
        }
        printCompactTable('Items', rows, [
          ['System', ['system_id']],
          ['Station', ['station_name']],
          ['Item', ['item_name']],
          ['Best Buy', ['best_buy']],
          ['Best Sell', ['best_sell']],
          ['Buy Vol', ['buy_volume']],
          ['Sell Vol', ['sell_volume']],
          ['Updated', ['submitted_tick']],
          ['By', ['submitter']],
        ]);
        return true;
      }

      if (isPlayerBulkSellShape(r) || isPlayerBulkBuyShape(r)) return false;

      const intel = firstArray(r, ['intel', 'results', 'trade_intel']);
      if (!intel) return false;
      printCompactTable('Intel', intel, [
        ['System', ['system_name', 'system_id']],
        ['POI/Station', ['poi_name', 'poi_id', 'base_name', 'base_id']],
        ['Type', ['poi_type', 'resource_type', 'item_id']],
        ['Value', ['quantity', 'price_each', 'confidence']],
        ['Updated', ['updated_at', 'created_at']],
      ]);
      return true;
    },
    { commands: ['faction_query_trade_intel'], shapeFallback: true },
  ),

  namedFormatter(
    'faction_query_intel',
    ['entries'],
    (r) => {
      const entries = firstArray(r, ['entries']);
      if (!entries) return false;
      if (
        !entries.every((entry) => isRecord(entry) && typeof entry.system_id === 'string' && Array.isArray(entry.pois))
      ) {
        return false;
      }

      emitLine(`\n${c.bright}=== Faction Intel ===${c.reset}`);
      if (r.current_tick !== undefined) emitLine(`Current tick: ${r.current_tick}`);
      if (r.count !== undefined) emitLine(`Systems: ${r.count}`);
      const printedMessage = trimmedIntelText(r.message);
      if (printedMessage !== undefined) emitLine(printedMessage);
      const liveSystemIds = Array.isArray(r.live_systems)
        ? r.live_systems.filter((id): id is string => typeof id === 'string')
        : undefined;
      if (liveSystemIds) {
        emitLine(liveSystemIds.length === 0 ? 'Live systems: (none)' : `Live systems: ${liveSystemIds.join(', ')}`);
      }
      const liveIds = new Set(liveSystemIds ?? []);

      for (const entry of entries) {
        const systemName = String(entry.name ?? entry.system_id ?? 'unknown');
        const systemId = String(entry.system_id ?? 'unknown');
        emitLine(`\n${c.bright}${systemName}${c.reset} ${c.dim}(${systemId})${c.reset}`);
        if (entry.empire) emitLine(`Empire: ${entry.empire}`);
        if (entry.police_level !== undefined) emitLine(`Police: ${entry.police_level}`);
        const position = formatIntelSystemPosition(entry.position);
        if (position !== undefined) emitLine(`Position: ${position}`);
        if (entry.submitted_at_tick !== undefined) {
          const submitter = entry.submitter_name ?? entry.submitted_by;
          const age = tickAgeSuffix(r.current_tick, entry.submitted_at_tick);
          emitLine(`Intel tick: ${entry.submitted_at_tick}${submitter ? ` by ${submitter}` : ''}${age}`);
        }
        emitIntelDescription(entry.description, '', printedMessage);

        const pois = entry.pois as Array<Record<string, unknown>>;
        for (const poi of pois) {
          const poiName = String(poi.name ?? poi.id ?? 'unknown');
          const poiType = poi.type ? ` (${poi.type})` : '';
          const poiId = poi.id ? ` ${c.dim}${poi.id}${c.reset}` : '';
          emitLine(`  ${poiName}${poiType}${formatDeepCoreMark(poi.deep_core)}${poiId}`);
          emitIntelDescription(poi.description, '    ', printedMessage);
          const hazard = formatHazardTypeSeverity(poi.hazard);
          if (hazard !== undefined) emitLine(`    Hazard: ${hazard}`);
          const readAt = poi.read_at_tick;
          if (isMissingDisplayValue(readAt)) {
            emitLine('    Read at tick: unverified');
          } else {
            const read = exactTick(readAt);
            if (read === undefined) {
              emitLine(`    Read at tick: ${String(readAt)}`);
            } else {
              const current = exactTick(r.current_tick);
              const listed =
                current !== undefined &&
                read === current &&
                typeof entry.system_id === 'string' &&
                liveIds.has(entry.system_id);
              const status = listed ? 'live' : `snapshot${tickAgeSuffix(r.current_tick, readAt)}`;
              emitLine(`    Read at tick: ${read.toString()}, ${status}`);
            }
          }

          const resources = Array.isArray(poi.resources) ? poi.resources.filter(isRecord) : [];
          for (const resource of resources) {
            const resourceId = String(resource.resource_id ?? resource.id ?? 'unknown');
            const display = resource.remaining_display || `${resource.remaining ?? '?'} remaining`;
            if (display === 'depleted' || resource.remaining === 0) {
              emitLine(`    - ${resourceId}: richness ${resource.richness ?? '?'}, depleted`);
              continue;
            }

            const depletion =
              resource.depletion_percent !== undefined
                ? formatDepletionRemainingSuffix(resource.depletion_percent)
                : '';
            const remaining = resource.max_remaining
              ? `${resource.remaining ?? '?'}/${resource.max_remaining}`
              : display;
            emitLine(`    - ${resourceId}: richness ${resource.richness ?? '?'}, ${remaining}${depletion}`);
          }
          emitIntelMines(poi);
        }
      }

      return true;
    },
    { commands: ['faction_query_intel'] },
  ),
];
