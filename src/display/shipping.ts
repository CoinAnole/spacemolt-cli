import {
  c,
  commandNameEquals,
  emitLine,
  emitLines,
  formatIntegerText,
  formatter,
  isRecord,
  printCompactTable,
} from './helpers.ts';
import { claimLawListLines } from './local-laws.ts';
import { formatCompactTable } from './tables.ts';

type ValueFormatter = (value: unknown) => string | undefined;

function text(value: unknown): string | undefined {
  if (typeof value === 'string') return presentString(value) ? value : undefined;
  if (typeof value === 'number' && Number.isFinite(value)) return value.toLocaleString();
  return undefined;
}

function formatCredits(value: unknown): string | undefined {
  const text = formatIntegerText(value);
  return text === undefined ? undefined : `${text} cr`;
}

function formatTicks(value: unknown): string | undefined {
  const grouped = formatGroupedInteger(value);
  return grouped === undefined ? undefined : `${grouped} ticks`;
}

function formatBoolean(value: unknown): string | undefined {
  if (value === true) return 'yes';
  if (value === false) return 'no';
  return undefined;
}

// Finite numbers only, including 0, with grouping. Same integer style as Route hops.
function formatGroupedInteger(value: unknown): string | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value)) return undefined;
  return value.toLocaleString();
}

// Omitted is not 0. Finite numbers and bigints print as sent, with no grouping or unit.
function formatExactNumber(value: unknown): string | undefined {
  if (typeof value === 'bigint') return value.toString();
  if (typeof value === 'number' && Number.isFinite(value)) return Object.is(value, -0) ? '0' : String(value);
  return undefined;
}

function presentString(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  return value.trim() ? value : undefined;
}

function trimmedString(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function formatActor(value: unknown): string | undefined {
  if (!isRecord(value)) return undefined;
  const kind = presentString(value.kind);
  const id = presentString(value.id);
  if (!kind || !id) return undefined;
  // Keep a non-blank name as sent, including surrounding spaces. Do not look it up.
  const name = presentString(value.name);
  return name === undefined ? `${kind}:${id}` : `${name} (${kind}:${id})`;
}

function formatRoute(origin: unknown, destination: unknown): string | undefined {
  const from = presentString(origin);
  const to = presentString(destination);
  return from && to ? `${from} -> ${to}` : undefined;
}

function requiredRecordArray(value: unknown): Array<Record<string, unknown>> | undefined {
  if (!Array.isArray(value)) return undefined;
  return value.every(isRecord) ? value : undefined;
}

function emitHeading(title: string): void {
  emitLine(`\n${c.bright}=== ${title} ===${c.reset}`);
}

function emitField(label: string, value: unknown, format: ValueFormatter = text): boolean {
  const rendered = format(value);
  if (rendered === undefined) return false;
  emitLine(`${label}: ${rendered}`);
  return true;
}

function renderQuote(result: Record<string, unknown>): boolean {
  if (!isRecord(result.quote)) return false;
  const quote = result.quote;
  emitHeading('Freight Quote');
  emitField('Package', quote.package_id);
  emitField('Route', formatRoute(quote.origin_base_id, quote.destination_base_id));
  emitField('Shipper', quote.shipper, formatActor);
  emitField('Recipient', quote.recipient, formatActor);
  emitField('Invited carrier', quote.invited_carrier, formatActor);
  emitField('Service', quote.service_level);
  emitField('Visibility', quote.visibility);
  emitField('Route hops', quote.route_hops);
  // Finite number, including 0. Omitted prints nothing and is not "no limit".
  emitField('Max recent defaults', quote.max_recent_defaults, formatGroupedInteger);
  emitField('Target', quote.target_ticks, formatTicks);
  emitField('Deadline', quote.deadline_ticks, formatTicks);
  emitField('Base reward', quote.base_reward, formatCredits);
  emitField('Estimated market reward', quote.estimated_reward, formatCredits);
  emitField('Estimate samples', quote.estimate_samples);
  emitField('Maximum speed bonus', quote.max_speed_bonus, formatCredits);
  emitField('Service fee', quote.service_fee, formatCredits);
  emitField('Premium', quote.premium, formatCredits);
  emitField('Total cost', quote.total_cost, formatCredits);
  emitField('Appraised value', quote.appraised_value, formatCredits);
  emitField('Covered value', quote.covered_value, formatCredits);
  emitField('Insurance selected', quote.insurance_selected, formatBoolean);
  emitField('Insurable', quote.insurable, formatBoolean);
  emitField('Requires hazmat', quote.requires_hazmat, formatBoolean);
  emitField('Risk band', quote.risk_band);
  emitField('Required carrier tier', quote.required_carrier_tier);
  emitField('Reserved exposure', quote.reserved_exposure, formatCredits);
  emitField('Failure debt', quote.failure_debt, formatCredits);
  emitField('Uninsurable reason', quote.uninsurable_reason);
  emitField('Consequences', quote.consequences);

  const appraisal = Array.isArray(quote.appraisal_lines) ? quote.appraisal_lines.filter(isRecord) : undefined;
  if (!appraisal) return true;
  if (appraisal.length === 0) {
    emitLine('No appraisal lines.');
    return true;
  }

  const rows = appraisal.map((line) => ({
    item: text(line.item_id),
    quantity: text(line.quantity),
    unit_value: formatCredits(line.unit_value),
    total_value: formatCredits(line.total_value),
    insurable: formatBoolean(line.insurable),
    basis: [text(line.confidence), text(line.basis)].filter(Boolean).join(' / '),
    reason: text(line.uninsurable_reason),
  }));
  printCompactTable(
    'Appraisal',
    rows,
    [
      ['Item', ['item']],
      ['Qty', ['quantity']],
      ['Unit Value', ['unit_value']],
      ['Total Value', ['total_value']],
      ['Insurable', ['insurable']],
      ['Confidence / Basis', ['basis']],
      ['Reason', ['reason']],
    ],
    { maxCellWidth: 48 },
  );
  return true;
}

function renderContract(contract: Record<string, unknown>, title: string, compact = false): void {
  emitHeading(title);
  emitField('Contract', contract.id);
  emitField('Status', contract.status);
  // Non-blank strings as sent. A finite claim_station_paid, including 0, uses credit style. Omitted is not 0.
  emitField('Package recovery', contract.package_recovery, presentString);
  emitField('Recovered', contract.package_recovered_at, presentString);
  emitField('Claim station paid', contract.claim_station_paid, formatCredits);
  emitField('Package', contract.package_id);
  emitField('Route', formatRoute(contract.origin_base_id, contract.destination_base_id));
  if (compact) return;

  emitField('Shipper', contract.shipper, formatActor);
  emitField('Recipient', contract.recipient, formatActor);
  emitField('Contractor', contract.contractor, formatActor);
  emitField('Invited carrier', contract.invited_carrier, formatActor);
  emitField('Visibility', contract.visibility);
  emitField('Service', contract.service_level);
  // Full contract only. Compact tracking and settlement return above this line.
  // Finite number, including 0. Omitted prints nothing and is not "no limit".
  emitField('Max recent defaults', contract.max_recent_defaults, formatGroupedInteger);
  emitField('Base reward', contract.base_reward, formatCredits);
  // Sent reserve_bonus only. Not added to base_reward or carrier_payout.
  emitField('Reserve bonus', contract.reserve_bonus, formatCredits);
  emitField('Maximum speed bonus', contract.max_speed_bonus, formatCredits);
  emitField('Service fee', contract.service_fee, formatCredits);
  emitField('Reward escrow', contract.reward_escrow, formatCredits);
  emitField('Speed bonus escrow', contract.speed_bonus_escrow, formatCredits);
  emitField('Policy status', contract.policy_status);
  emitField('Insurable', contract.insurable, formatBoolean);
  emitField('Requires hazmat', contract.requires_hazmat, formatBoolean);
  emitField('Risk band', contract.risk_band);
  emitField('Premium', contract.premium, formatCredits);
  emitField('Covered value', contract.covered_value, formatCredits);
  emitField('Reserved exposure', contract.reserved_exposure, formatCredits);
  emitField('Failure debt', contract.failure_debt, formatCredits);
  emitField('Reputation eligible', contract.reputation_eligible, formatBoolean);
  emitField('Posted', contract.posted_at);
  emitField('Listing expires', contract.listing_expires_at);
  emitField('Accepted', contract.accepted_at);
  emitField('Accepted tick', contract.accepted_tick);
  emitField('Target tick', contract.target_tick);
  emitField('Deadline tick', contract.deadline_tick);
  emitField('Delivered', contract.delivered_at);
  emitField('Breached', contract.breached_at);
  emitField('Settled', contract.settled_at);
  emitField('Latest beacon', contract.latest_beacon_fingerprint);
  emitField('Latest beacon at', contract.latest_beacon_at);
  emitField('Terminal reason', contract.terminal_reason);
  emitField('Carrier payout', contract.carrier_payout, formatCredits);
  emitField('Claim paid', contract.claim_paid, formatCredits);
  emitField('Insurer', contract.insurer, formatActor);
  emitField('Salvage owner', contract.salvage_owner, formatActor);
}

// After the contract. An omitted key, an empty array, or an array with no object prints nothing.
function emitRouteCustoms(value: unknown): void {
  if (!Array.isArray(value)) return;
  const entries = value.filter(isRecord);
  if (entries.length === 0) return;
  emitLine(`\n${c.bright}Route customs:${c.reset}`);
  for (const entry of entries) {
    const head: string[] = [];
    const systemId = presentString(entry.system_id);
    const tag = presentString(entry.faction_tag);
    const id = presentString(entry.faction_id);
    if (systemId !== undefined) head.push(`System: ${systemId}`);
    if (tag !== undefined) head.push(`Tag: ${tag}`);
    if (id !== undefined) head.push(`ID: ${id}`);
    emitLine(head.length > 0 ? `  - ${head.join(', ')}` : '  -');
    const lawLines = claimLawListLines('Rules', entry.rules);
    if (!lawLines) continue;
    for (const line of lawLines) emitLine(`    ${line}`);
  }
}

function contractTitle(command: string | undefined): string {
  if (commandNameEquals(command, 'shipping_post')) return 'Posted Freight Contract';
  if (commandNameEquals(command, 'shipping_accept')) return 'Accepted Freight Contract';
  return 'Freight Contract';
}

function renderShippingList(result: Record<string, unknown>): boolean {
  const shipments = requiredRecordArray(result.shipments);
  if (!shipments) return false;
  if (!shipments.every((listing) => isRecord(listing.contract))) return false;
  emitHeading('Freight Contracts');
  const page = text(result.page) ?? '?';
  const total = text(result.total) ?? shipments.length.toLocaleString();
  emitLine(`${c.dim}page ${page}, ${shipments.length.toLocaleString()} of ${total}${c.reset}`);
  if (shipments.length === 0) {
    emitLine(text(result.empty_reason) ?? 'No visible freight contracts.');
    emitField('Reason', result.empty_reason_code);
    return true;
  }

  const rows: Array<Record<string, unknown>> = [];
  let hazmatSent = false;
  let warningSent = false;
  let eligibleSent = false;
  let reasonSent = false;
  let reserveSent = false;
  for (const listing of shipments) {
    if (!isRecord(listing.contract)) continue;
    const shipment = listing.contract;
    if (Object.hasOwn(shipment, 'requires_hazmat')) hazmatSent = true;
    if (Object.hasOwn(shipment, 'reserve_bonus')) reserveSent = true;
    const warning = presentString(listing.warning);
    if (warning !== undefined) warningSent = true;
    // Listing fields, not contract. Only a boolean opens Eligible; only a non-blank string opens Reason.
    if (formatBoolean(listing.eligible)) eligibleSent = true;
    const reason = trimmedString(listing.ineligible_reason);
    if (reason !== undefined) reasonSent = true;
    rows.push({
      id: text(shipment.id),
      status: text(shipment.status),
      package: text(shipment.package_id),
      route: formatRoute(shipment.origin_base_id, shipment.destination_base_id),
      service: text(shipment.service_level),
      reward: formatCredits(shipment.base_reward),
      reserve: formatCredits(shipment.reserve_bonus),
      liability: formatCredits(shipment.failure_debt),
      hazmat: formatBoolean(shipment.requires_hazmat),
      warning,
      eligible: formatBoolean(listing.eligible),
      reason,
    });
  }

  const columns: Array<[string, string[]]> = [
    ['ID', ['id']],
    ['Status', ['status']],
    ['Package', ['package']],
    ['Route', ['route']],
    ['Service', ['service']],
    ['Reward', ['reward']],
    ['Liability', ['liability']],
  ];
  if (reserveSent) {
    const rewardAt = columns.findIndex(([label]) => label === 'Reward');
    columns.splice(rewardAt + 1, 0, ['Reserve', ['reserve']]);
  }
  if (hazmatSent) columns.push(['Hazmat', ['hazmat']]);
  if (warningSent) columns.push(['Warning', ['warning']]);
  if (eligibleSent) columns.push(['Eligible', ['eligible']]);
  if (reasonSent) columns.push(['Reason', ['reason']]);

  printCompactTable('Listings', rows, columns, { maxCellWidth: 56 });
  return true;
}

function formatDestination(row: Record<string, unknown>, contract: Record<string, unknown>): string | undefined {
  const name = text(row.destination_name);
  const system = text(row.destination_system);
  if (name && system) return `${name} (${system})`;
  if (name) return name;
  return text(contract.destination_base_id);
}

function formatActiveDeadline(row: Record<string, unknown>): string | undefined {
  const ticks = formatTicks(row.ticks_to_deadline);
  if (ticks === undefined) return undefined;
  return row.late === true ? `late · ${ticks}` : ticks;
}

function renderShippingActive(result: Record<string, unknown>): boolean {
  const shipments = requiredRecordArray(result.shipments);
  if (!shipments) return false;
  if (!shipments.every((row) => isRecord(row.contract))) return false;

  emitHeading('Active Freight');
  const tickLabel = text(result.tick) ?? '?';
  emitLine(`${c.dim}tick ${tickLabel} · ${shipments.length.toLocaleString()} contracts${c.reset}`);

  const message = text(result.message);
  if (shipments.length === 0) {
    emitLine(message ?? 'No active freight contracts.');
    return true;
  }
  if (message) emitLine(message);

  const rows = shipments.map((row) => {
    const contract = row.contract as Record<string, unknown>;
    return {
      role: text(row.role),
      // Required on ShipmentContract. A non-blank string prints as sent, including surrounding spaces.
      status: presentString(contract.status),
      destination: formatDestination(row, contract),
      deadline: formatActiveDeadline(row),
      recovery: formatTicks(row.ticks_to_recovery_deadline),
      payout: formatCredits(row.payout_if_delivered_now),
      late_fee: formatCredits(row.late_fee_if_delivered_now),
      in_cargo: formatBoolean(row.package_in_your_cargo),
      // Do not parse ship or player_storage out of this string.
      last_seen: presentString(row.last_known_location),
      next_step: text(row.next_step),
      shipment: text(contract.id),
      package: text(contract.package_id),
    };
  });

  const columns: Array<[string, string[]]> = [
    ['Role', ['role']],
    ['Status', ['status']],
    ['Destination', ['destination']],
    ['Deadline', ['deadline']],
    ['Recovery', ['recovery']],
    ['Payout', ['payout']],
    ['Late fee', ['late_fee']],
    ['In cargo', ['in_cargo']],
  ];
  // An omitted key, a blank string, or a non-string stays blank and does not open the column.
  if (rows.some((row) => row.last_seen !== undefined)) columns.push(['Last seen', ['last_seen']]);
  columns.push(['Next step', ['next_step']], ['Shipment', ['shipment']], ['Package', ['package']]);

  printCompactTable('Contracts', rows, columns, { maxCellWidth: 48 });
  return true;
}

function formatLocation(event: Record<string, unknown>): string | undefined {
  const parts = [text(event.system_id), text(event.poi_id), text(event.base_id)].filter(
    (value): value is string => value !== undefined,
  );
  return parts.length ? parts.join(' / ') : undefined;
}

function renderShippingTrack(result: Record<string, unknown>): boolean {
  const events = requiredRecordArray(result.events);
  if (!isRecord(result.contract) || !events) return false;
  renderContract(result.contract, 'Freight Tracking', true);
  if (events.length === 0) {
    emitLine('No tracking events.');
    return true;
  }

  const rows = events.map((event) => ({
    observed: text(event.observed_at),
    tick: text(event.observed_tick),
    class: text(event.class),
    location: formatLocation(event),
    custodian: formatActor(event.custodian),
    reference: text(event.reference_id),
    fingerprint: text(event.fingerprint),
  }));
  printCompactTable(
    'Tracking Events',
    rows,
    [
      ['Observed', ['observed']],
      ['Tick', ['tick']],
      ['Class', ['class']],
      ['Location', ['location']],
      ['Custodian', ['custodian']],
      ['Reference', ['reference']],
      ['Fingerprint', ['fingerprint']],
    ],
    { maxCellWidth: 56 },
  );
  return true;
}

function formatCountCapacity(current: unknown, limit: unknown, unlimited: unknown): string | undefined {
  const count = text(current);
  if (count === undefined) return undefined;
  if (unlimited === true) return `${count} (unlimited)`;
  const maximum = text(limit);
  return maximum === undefined ? count : `${count} / ${maximum}`;
}

function formatLiabilityCapacity(current: unknown, limit: unknown, unlimited: unknown): string | undefined {
  const liability = formatCredits(current);
  if (liability === undefined) return undefined;
  if (unlimited === true) return `${liability} (unlimited)`;
  const maximum = formatCredits(limit);
  return maximum === undefined ? liability : `${liability} / ${maximum}`;
}

function renderCarrierSections(
  profile: Record<string, unknown>,
  capacity: Record<string, unknown>,
  progression: Record<string, unknown>,
  result: Record<string, unknown>,
): void {
  emitField('Actor', profile.actor, formatActor);
  emitField('Tier', profile.tier);
  emitField('Successful deliveries', profile.successful_deliveries);
  emitField('Priority deliveries', profile.priority_deliveries);
  emitField('Delivered value', profile.delivered_value, formatCredits);
  emitField('Returns', profile.returns);
  emitField('Breaches', profile.breaches);
  emitField('Defaults', profile.defaults);
  emitField('Active contracts', profile.active_contracts);
  emitField('Active liability', profile.active_liability, formatCredits);
  emitField('Outstanding debt', profile.outstanding_debt, formatCredits);
  emitField('Updated', profile.updated_at);
  emitField('Last consequence', profile.last_consequence_at);
  emitField('Last recovery', profile.last_recovery_at);
  // Not repeated under Tier Progression, and not hidden when at_maximum_tier is true.
  emitField('Recovery deliveries', profile.recovery_deliveries_remaining, formatGroupedInteger);
  // As sent, including a time in the past. Do not parse it or treat a past time as over.
  emitField('Acceptance blocked until', profile.acceptance_blocked_until, presentString);
  emitRecentFailures(profile.recent_failures);

  emitLine(`\n${c.bright}Capacity:${c.reset}`);
  emitField(
    'Active contracts',
    formatCountCapacity(capacity.active_contracts, capacity.active_contract_limit, capacity.active_contracts_unlimited),
  );
  emitField(
    'Aggregate liability',
    formatLiabilityCapacity(
      capacity.active_liability,
      capacity.aggregate_liability_limit,
      capacity.liability_unlimited,
    ),
  );
  if (capacity.liability_unlimited !== true) {
    emitField('Remaining aggregate liability', capacity.remaining_aggregate_liability, formatCredits);
    emitField('Single-package liability', capacity.single_package_liability_limit, formatCredits);
  }

  emitLine(`\n${c.bright}Tier Progression:${c.reset}`);
  if (progression.at_maximum_tier === true) {
    emitLine('Maximum carrier tier reached.');
  } else {
    emitField('Current tier', progression.current_tier);
    emitField('Next tier', progression.next_tier);
    emitField('Successful deliveries', progression.successful_deliveries);
    emitField('Required deliveries', progression.required_successful_deliveries);
    emitField('Remaining deliveries', progression.remaining_successful_deliveries);
    emitField('Delivered value', progression.delivered_value, formatCredits);
    emitField('Required delivered value', progression.required_delivered_value, formatCredits);
    emitField('Remaining delivered value', progression.remaining_delivered_value, formatCredits);
  }
  emitField('Acceptance blocked', result.debt_blocks_acceptance, formatBoolean);
  emitField('Block reason', result.debt_block_reason);
}

// Each kept string as sent, in server order. Skip non-strings. Do not sort or count.
function emitRecentFailures(value: unknown): void {
  if (!Array.isArray(value)) return;
  for (const entry of value) {
    const failure = presentString(entry);
    if (failure !== undefined) emitLine(`Recent failures: ${failure}`);
  }
}

function renderDebts(title: string, debts: Array<Record<string, unknown>>, emptyMessage: string): void {
  if (debts.length === 0) {
    emitLine(emptyMessage);
    return;
  }
  const rows = debts.map((debt) => ({
    id: text(debt.id),
    shipment: text(debt.shipment_id),
    original: formatCredits(debt.original),
    outstanding: formatCredits(debt.outstanding),
    // As sent, including 0. Not a credit-style rewrite and not a computed split.
    creditor_due: formatExactNumber(debt.creditor_due),
    creditor: formatActor(debt.creditor),
    debtor: formatActor(debt.debtor),
    created: text(debt.created_at),
    paid: text(debt.paid_at),
  }));
  const columns: Array<[string, string[]]> = [
    ['ID', ['id']],
    ['Shipment', ['shipment']],
    ['Original', ['original']],
    ['Outstanding', ['outstanding']],
  ];
  // An omitted or non-numeric creditor_due stays blank and does not open the column.
  if (rows.some((row) => row.creditor_due !== undefined)) columns.push(['Creditor due', ['creditor_due']]);
  columns.push(['Creditor', ['creditor']]);
  // An omitted or unprintable debtor stays blank and does not open the column.
  if (rows.some((row) => row.debtor !== undefined)) columns.push(['Debtor', ['debtor']]);
  columns.push(['Created', ['created']], ['Paid', ['paid']]);
  printCompactTable(title, rows, columns, { maxCellWidth: 48 });
}

function renderShippingProfile(result: Record<string, unknown>): boolean {
  const debts = requiredRecordArray(result.debts);
  if (!isRecord(result.profile) || !isRecord(result.capacity) || !isRecord(result.progression) || !debts) {
    return false;
  }
  emitHeading('Carrier Profile');
  renderCarrierSections(result.profile, result.capacity, result.progression, result);
  renderDebts('Outstanding Debts', debts, 'No outstanding freight debt.');
  return true;
}

function renderDebtPayment(result: Record<string, unknown>): boolean {
  const updated = requiredRecordArray(result.updated_debts);
  const outstanding = requiredRecordArray(result.outstanding_debts);
  if (
    !isRecord(result.profile) ||
    !isRecord(result.capacity) ||
    !isRecord(result.progression) ||
    updated === undefined ||
    outstanding === undefined ||
    formatIntegerText(result.amount_paid) === undefined
  ) {
    return false;
  }
  emitHeading('Freight Debt Payment');
  emitField('Amount paid', result.amount_paid, formatCredits);
  renderCarrierSections(result.profile, result.capacity, result.progression, result);
  renderDebts('Updated Debts', updated, 'No freight debts changed.');
  renderDebts('Outstanding Debts', outstanding, 'No outstanding freight debt.');
  return true;
}

function settlementTitle(command: string | undefined): string {
  if (commandNameEquals(command, 'shipping_deliver')) return 'Freight Delivered';
  if (commandNameEquals(command, 'shipping_return')) return 'Freight Returned';
  if (commandNameEquals(command, 'shipping_reclaim')) return 'Freight Reclaimed';
  return 'Freight Contract Canceled';
}

function renderSettlement(result: Record<string, unknown>, command: string | undefined): boolean {
  if (!isRecord(result.contract)) return false;
  renderContract(result.contract, settlementTitle(command), true);
  emitField('Carrier payout', result.carrier_payout, formatCredits);
  emitField('Shipper refund', result.shipper_refund, formatCredits);
  emitField('Debt created', result.debt_created, formatCredits);
  // Omitted is not 0. Do not add these on deliver or cancel unless the server sent them.
  emitField('Debt cleared', result.debt_cleared, formatCredits);
  emitField('Claim repaid', result.claim_repaid, formatCredits);
  emitField('Claim debt', result.claim_debt, formatCredits);
  emitField('Late delivery', result.late, formatBoolean);
  emitField('Terminal reason', result.contract.terminal_reason);
  emitField('Piloting XP', result.piloting_xp, formatExactNumber);
  return true;
}

// Whichever input has blocked as an array: mutation details, or the list_blocked body.
// Server order. A faction stays one actor. Name is only the actor's name.
function renderBlockedCarriers(result: Record<string, unknown>): boolean {
  if (!Array.isArray(result.blocked)) return false;
  emitHeading('Blocked Carriers');
  emitField('Action', result.action, presentString);
  emitField('Shipper', result.shipper, formatActor);
  const rows: Array<Record<string, unknown>> = [];
  for (const entry of result.blocked) {
    if (!isRecord(entry)) continue;
    const carrier = formatActor(entry);
    if (carrier === undefined) continue;
    rows.push({ carrier });
  }
  if (rows.length === 0) {
    emitLine('No blocked carriers.');
    return true;
  }
  const carrierWidth = rows.reduce((width, row) => Math.max(width, String(row.carrier).length), 1);
  emitLines(
    formatCompactTable('Blocked Carriers', rows, [['Carrier', ['carrier']]], { maxCellWidth: carrierWidth }).slice(1),
  );
  return true;
}

export const shippingFormatters = [
  formatter(renderQuote, {
    commands: ['shipping_quote'],
    suppressShapeFallbackOnDecline: true,
  }),
  formatter(
    (result, command) => {
      if (!isRecord(result.contract)) return false;
      renderContract(result.contract, contractTitle(command));
      emitRouteCustoms(result.route_customs);
      return true;
    },
    {
      commands: ['shipping_post', 'shipping_get', 'shipping_accept'],
      suppressShapeFallbackOnDecline: true,
    },
  ),
  formatter(renderShippingList, {
    commands: ['shipping_list', 'shipping_list_all'],
    suppressShapeFallbackOnDecline: true,
  }),
  formatter(renderShippingActive, {
    commands: ['shipping_active'],
    suppressShapeFallbackOnDecline: true,
  }),
  formatter(renderShippingTrack, {
    commands: ['shipping_track'],
    suppressShapeFallbackOnDecline: true,
  }),
  formatter(renderShippingProfile, {
    commands: ['shipping_profile'],
    suppressShapeFallbackOnDecline: true,
  }),
  formatter(renderBlockedCarriers, {
    commands: ['shipping_block_carrier', 'shipping_unblock_carrier', 'shipping_list_blocked'],
    suppressShapeFallbackOnDecline: true,
  }),
  formatter(renderDebtPayment, {
    commands: ['shipping_pay_debt'],
    suppressShapeFallbackOnDecline: true,
  }),
  formatter(renderSettlement, {
    commands: ['shipping_deliver', 'shipping_return', 'shipping_reclaim', 'shipping_cancel'],
    suppressShapeFallbackOnDecline: true,
  }),
];
