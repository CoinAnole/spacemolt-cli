import { formatNameId } from './display/dock-state.ts';
import { formatIntegerText } from './display/helpers.ts';
import {
  formatCountMap,
  formatCreditsAmount,
  headlinePreview,
  nonEmptyString,
  optionalCount,
  type PreviewHandler,
  records,
  safeScalar,
  summaryCount,
} from './notification-format-kernel.ts';
import { formatShipCommissionReceipt } from './ship-commission-receipt.ts';

type TagColor = 'green' | 'green-bright' | 'red' | 'red-bright' | 'yellow' | 'cyan' | 'blue' | 'magenta';

function formatDepth(label: string, value: unknown): string | undefined {
  const levels = records(value);
  if (!levels.length) return undefined;
  const preview = levels
    .slice(0, 2)
    .map((level) => `${level.quantity ?? '?'} @ ${level.price_each ?? '?'}`)
    .join(', ');
  const suffix = levels.length > 2 ? `, +${levels.length - 2} more` : '';
  return `${label} ${preview}${suffix}`;
}

function formatMarketUpdateMessage(data: Record<string, unknown>): string {
  const station = formatNameId(nonEmptyString(data.base_name), nonEmptyString(data.base_id)) ?? 'current station';
  const items = records(data.items);
  const plural = items.length === 1 ? '' : 's';
  const tick = data.tick === undefined || data.tick === null ? '' : ` tick ${data.tick}`;
  const firstItem = items[0];
  if (!firstItem) return `${station}${tick}: 0 item updates`;

  const category = nonEmptyString(firstItem.category);
  const itemName = firstItem.item_name ?? firstItem.item_id ?? 'unknown item';
  const itemLabel = category !== undefined ? `${itemName} (${category})` : `${itemName}`;
  const sell = formatDepth('sell', firstItem.sell_orders);
  const buy = formatDepth('buy', firstItem.buy_orders);
  const depth = [sell, buy].filter(Boolean).join(', ') || 'book emptied';
  const remaining = items.length > 1 ? `; +${items.length - 1} more` : '';
  return `${station}${tick}: ${items.length} item update${plural}; ${itemLabel} ${depth}${remaining}`;
}

function formatOutputPackagePreview(job: Record<string, unknown>): string | undefined {
  const outLabel = safeScalar(job.output_package_label);
  const outId = safeScalar(job.output_package_id);
  if (outLabel !== undefined && outId !== undefined) return `out ${outLabel} (${outId})`;
  if (outLabel !== undefined || outId !== undefined) return `out ${outLabel ?? outId}`;
  return undefined;
}

function formatCraftingJobPreview(job: Record<string, unknown>): string {
  const recipe = safeScalar(job.recipe) ?? safeScalar(job.job_id) ?? safeScalar(job.id) ?? 'job';
  const parts = [String(recipe)];
  if (job.external === true) parts.push('rental');
  const escrow = formatCreditsAmount(job.escrowed_credits);
  if (escrow !== undefined) parts.push(`${escrow} escrowed`);
  const remainingText = formatIntegerText(job.runs_remaining);
  if (remainingText !== undefined) {
    const oneRun = typeof job.runs_remaining === 'bigint' ? job.runs_remaining === 1n : job.runs_remaining === 1;
    parts.push(`${remainingText} run${oneRun ? '' : 's'} left`);
  }
  if (job.completed === true) parts.push('completed');
  const outPackage = formatOutputPackagePreview(job);
  if (outPackage !== undefined) parts.push(outPackage);
  return parts.join(', ');
}

function formatCraftingUpdateMessage(data: Record<string, unknown>): string {
  const jobs = records(data.jobs);
  if (jobs.length) {
    const previews = jobs.slice(0, 3).map(formatCraftingJobPreview);
    const more = jobs.length > 3 ? `; +${jobs.length - 3} more` : '';
    const tick = data.tick === undefined || data.tick === null ? '' : ` tick ${data.tick}`;
    return `${jobs.length} job${jobs.length === 1 ? '' : 's'}${tick}: ${previews.join('; ')}${more}`;
  }

  const parts: string[] = [];
  const message = safeScalar(data.message);
  if (message !== undefined) parts.push(String(message));
  if (data.external === true) parts.push('rental facility');
  const escrow = formatCreditsAmount(data.escrowed_credits);
  if (escrow !== undefined) parts.push(`${escrow} still escrowed`);
  const outPackage = formatOutputPackagePreview(data);
  if (outPackage !== undefined) parts.push(outPackage);
  if (data.tick !== undefined && data.tick !== null) parts.push(`tick ${data.tick}`);
  return parts.join('; ') || 'Crafting update';
}

function formatCraftingSummaryMessage(data: Record<string, unknown>): string {
  const count = summaryCount(data.count);
  const updateWord = count.one ? 'update' : 'updates';
  const parts = [`${count.text} crafting progress ${updateWord} summarized`];
  const latestTick = safeScalar(data.latest_tick);
  const jobs = optionalCount(data.jobs);
  const rentalJobs = optionalCount(data.rental_jobs);
  const escrow = formatCreditsAmount(data.escrowed_credits);
  const latestMessage = safeScalar(data.latest_message);
  if (latestTick !== undefined) parts.push(`latest tick ${latestTick}`);
  if (jobs !== undefined) parts.push(`${jobs.text} active ${jobs.one ? 'job' : 'jobs'}`);
  if (rentalJobs !== undefined) {
    parts.push(`${rentalJobs.text} on rented ${rentalJobs.one ? 'facility' : 'facilities'}`);
  }
  if (escrow !== undefined) parts.push(`${escrow} still escrowed`);
  if (latestMessage !== undefined) parts.push(`latest: ${latestMessage}`);
  return parts.join('; ');
}

function formatActionResultSummaryMessage(data: Record<string, unknown>): string {
  const count = summaryCount(data.count);
  const parts = [`${count.text} action result${count.one ? '' : 's'} summarized`];
  const commands = formatCountMap(data.commands);
  if (commands) parts.push(commands);
  const latestTick = safeScalar(data.latest_tick);
  if (latestTick !== undefined) parts.push(`latest tick ${latestTick}`);
  const latestCommand = safeScalar(data.latest_command);
  if (latestCommand !== undefined) parts.push(`latest ${latestCommand}`);
  const latestMessage = safeScalar(data.latest_message);
  if (latestMessage !== undefined) parts.push(`latest: ${latestMessage}`);
  return parts.join('; ');
}

function formatSystemProgressSummaryMessage(data: Record<string, unknown>): string {
  const count = summaryCount(data.count);
  const parts = [`${count.text} travel progress update${count.one ? '' : 's'} summarized`];
  const actions = formatCountMap(data.actions);
  if (actions) parts.push(actions);
  const latestAction = safeScalar(data.latest_action);
  const latestDestination = safeScalar(data.latest_destination);
  if (latestAction !== undefined && latestDestination !== undefined) {
    parts.push(`latest ${latestAction} → ${latestDestination}`);
  } else if (latestAction !== undefined) {
    parts.push(`latest ${latestAction}`);
  } else if (latestDestination !== undefined) {
    parts.push(`latest → ${latestDestination}`);
  }
  const latestArrival = safeScalar(data.latest_arrival_tick);
  if (latestArrival !== undefined) parts.push(`arrival tick ${latestArrival}`);
  return parts.join('; ');
}

export const byType = {
  market_update: (data, _notification, options) => headlinePreview('MARKET', formatMarketUpdateMessage(data), options),

  crafting_update: (data, _notification, options) =>
    headlinePreview('CRAFTING', formatCraftingUpdateMessage(data), options),

  crafting_summary: (data, _notification, options) =>
    headlinePreview('CRAFTING', formatCraftingSummaryMessage(data), options),

  action_result_summary: (data, _notification, options) =>
    headlinePreview('ACTION RESULTS', formatActionResultSummaryMessage(data), options),

  system_progress_summary: (data, _notification, options) =>
    headlinePreview('SYSTEM', formatSystemProgressSummaryMessage(data), options),

  ship_commission_complete: (data, _notification, options) => {
    const receipt = formatShipCommissionReceipt(data);
    if (!receipt) return null;
    return headlinePreview('SHIP READY', receipt, options);
  },
} satisfies Readonly<Record<string, PreviewHandler>>;

export const tagColors = {
  MARKET: 'green',
  CRAFTING: 'green',
  'ACTION RESULTS': 'green',
  SYSTEM: 'magenta',
  'SHIP READY': 'green-bright',
} as const satisfies Readonly<Record<string, TagColor>>;
