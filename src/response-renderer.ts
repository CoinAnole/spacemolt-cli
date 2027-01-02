import { defaultClient, type SpaceMoltClient } from './api.ts';
import { defaultCatalogDumpCacheDir, loadCatalogDump } from './catalog-dump-cache.ts';
import { catalogTruncationWarning } from './catalog-pagination.ts';
import type { CliRuntimeContext } from './cli-context.ts';
import { buildRequestUrl, type CommandConfig, sanitizeListBattlesPayload } from './commands.ts';
import { displayResult } from './display/index.ts';
import { displayError, printJsonResponse } from './help.ts';
import {
  cacheIdsFromResponse,
  commandResolvesCachedIds,
  loadIdCacheSync,
  printCachedIdSuggestions,
} from './id-cache.ts';
import { stringifyApiJson } from './json-number.ts';
import { presentResponseNotifications } from './notification-summary.ts';
import { displayNotifications } from './notifications.ts';
import { hasOutputSearch } from './output-search.ts';
import { colorsForPlain } from './output-style.ts';
import { createCommandConfigDryRunResponse, createDryRunResponse, getServerPreviewCommand } from './preview.ts';
import { getStructuredResult, isRecord } from './response.ts';
import { FETCH_TIMEOUT_MS } from './runtime.ts';
import { tryGetSessionPath } from './session.ts';
import { enrichStorageViewStructuredContent } from './storage-view-display.ts';
import type { APIResponse, GlobalOptions } from './types.ts';

export interface CommandRunResult {
  command: string;
  displayCommand: string;
  commandConfig?: CommandConfig;
  payload?: Record<string, unknown>;
  response: APIResponse;
}

function stripClientOnlyFields(
  payload: Record<string, unknown>,
  commandConfig?: Pick<CommandConfig, 'clientOnlyFields'>,
): Record<string, unknown> {
  if (!commandConfig?.clientOnlyFields?.length) return payload;
  const stripped = { ...payload };
  for (const field of commandConfig.clientOnlyFields) delete stripped[field];
  return stripped;
}

export async function runCommand(
  command: string,
  payload: Record<string, unknown>,
  options: GlobalOptions,
  client: SpaceMoltClient = defaultClient,
  commandConfig?: CommandConfig,
  context?: CliRuntimeContext,
): Promise<CommandRunResult> {
  const requestPayload = stripClientOnlyFields(payload, commandConfig);
  const serverPreviewCommand = options.dryRun ? getServerPreviewCommand(command, requestPayload) : null;
  if (options.dryRun) {
    const response = serverPreviewCommand
      ? await client.execute(serverPreviewCommand, requestPayload)
      : commandConfig
        ? createCommandConfigDryRunResponse(command, commandConfig, requestPayload)
        : createDryRunResponse(command, requestPayload);
    return {
      command,
      displayCommand: serverPreviewCommand || command,
      commandConfig,
      payload,
      response,
    };
  }

  if (command === 'catalog_dump' && commandConfig?.route) {
    const response = await loadCatalogDump({
      url: buildRequestUrl(client.config.apiBase, commandConfig.route),
      refresh: payload.refresh === true,
      cacheDir: defaultCatalogDumpCacheDir(context?.env as NodeJS.ProcessEnv | undefined),
      userAgent: client.config.userAgent,
      now: context?.clock.now() ?? new Date(),
      writer: context?.writer,
      debug: context?.output?.debug ?? options.debug,
      quiet: context?.output?.quiet ?? options.quiet,
      timeoutMs: FETCH_TIMEOUT_MS,
    });
    return { command, displayCommand: command, commandConfig, payload, response };
  }

  const response =
    commandConfig && typeof client.executeCommandConfig === 'function'
      ? await client.executeCommandConfig(command, commandConfig, requestPayload)
      : await client.execute(command, requestPayload);

  return {
    command,
    displayCommand: command,
    commandConfig,
    payload,
    response,
  };
}

export async function renderResponse(
  commandRun: CommandRunResult,
  options: GlobalOptions,
  client: SpaceMoltClient = defaultClient,
  context?: CliRuntimeContext,
): Promise<number> {
  const { command, displayCommand } = commandRun;
  const renderOptions = optionsForCommandLocalSearch(commandRun, options);
  const presented = presentResponseNotifications(commandRun.response, {
    rawNotifications: renderOptions.rawNotifications,
  });
  const response = presented.response;
  const isJson = renderOptions.json || renderOptions.format === 'json';
  const hasProjection = Boolean(
    renderOptions.jq ||
      renderOptions.keys !== undefined ||
      renderOptions.field ||
      (renderOptions.fields && renderOptions.fields.length > 0) ||
      hasOutputSearch(renderOptions),
  );
  const writer = context?.writer;

  if ((isJson || renderOptions.structured) && response.error) {
    printJsonResponse(response, renderOptions.compact, writer);
    return 1;
  }

  if (
    !isJson &&
    !renderOptions.structured &&
    !hasProjection &&
    response.notifications?.length &&
    !renderOptions.quiet
  ) {
    const colors = colorsForPlain(Boolean(renderOptions.plain));
    const notificationLabel =
      presented.topLevel && presented.topLevel.summarizedCount > 0
        ? `${presented.topLevel.rawCount} -> ${presented.topLevel.shownCount} shown`
        : String(response.notifications.length);
    const header = `${colors.dim}--- Notifications (${notificationLabel}) ---${colors.reset}`;
    if (writer) writer.out(header);
    else console.log(header);
    displayNotifications(response.notifications, writer, renderOptions.quiet, {
      plain: renderOptions.plain,
      verbose: renderOptions.verboseNotifications,
      noTimestamp: renderOptions.noTimestamp,
    });
    if (writer) writer.out('');
    else console.log('');
  }

  if (!isJson && response.error) {
    displayError(displayCommand, response.error, { noTimestamp: renderOptions.noTimestamp, context });
    const sessionPath = tryGetSessionPath(client.config, context?.env);
    if (!renderOptions.quiet && shouldShowCachedIdSuggestions(command, response.error)) {
      printCachedIdSuggestions(command, undefined, sessionPath, writer, {
        quiet: renderOptions.quiet,
        plain: renderOptions.plain,
      });
    }
    return 1;
  }

  const sessionPath = tryGetSessionPath(client.config, context?.env);
  if (!options.dryRun) await cacheIdsFromResponse(command, commandRun.response, sessionPath);
  const outputResponse =
    command !== 'storage_view' ? response : applyHumanDisplayFilters(command, response, commandRun.payload);

  if ((isJson || renderOptions.structured) && !hasProjection) {
    if (renderOptions.structured && outputResponse.structuredContent) {
      const out = writer?.out.bind(writer) ?? console.log;
      const warning =
        renderOptions.quiet || isJson
          ? undefined
          : catalogTruncationWarning(displayCommand, outputResponse.structuredContent);
      if (warning) {
        const err = writer?.err.bind(writer) ?? console.error;
        err(warning);
      }
      out(stringifyApiJson(outputResponse.structuredContent, renderOptions.compact ? 0 : 2));
      return 0;
    }
    printJsonResponse(outputResponse, renderOptions.compact, writer);
    return outputResponse.error ? 1 : 0;
  }

  if (hasProjection) {
    const success = displayResult(displayCommand, outputResponse, { ...renderOptions, noTimestamp: true }, context);
    return success === false ? 1 : 0;
  }

  const displayResponse = applyHumanDisplayFilters(command, outputResponse, commandRun.payload);
  const display = prepareHumanDisplay(commandRun, displayResponse, {
    sessionPath,
    options: renderOptions,
    hasProjection: false,
    isJson,
  });
  const success = displayResult(
    display.command,
    display.response,
    display.noTimestamp || hasProjection ? { ...renderOptions, noTimestamp: true } : renderOptions,
    context,
  );
  return success === false ? 1 : 0;
}

function optionsForCommandLocalSearch(commandRun: CommandRunResult, options: GlobalOptions): GlobalOptions {
  const outputSearch = options.outputSearch;
  if (!outputSearch || commandRun.payload?.search !== outputSearch) return options;

  const config = commandRun.commandConfig;
  const declaresSearch = Boolean(config?.schema?.search) || Boolean(config?.clientOnlyFields?.includes('search'));
  return declaresSearch ? { ...options, outputSearch: undefined } : options;
}

interface HumanDisplayOptions {
  sessionPath?: string;
  options: GlobalOptions;
  hasProjection: boolean;
  isJson: boolean;
}

function prepareHumanDisplay(
  commandRun: CommandRunResult,
  response: APIResponse,
  displayOptions: HumanDisplayOptions,
): { command: string; response: APIResponse; noTimestamp?: boolean } {
  if (shouldUseGetStatusSummary(commandRun, displayOptions)) {
    return { command: 'get_status_summary', response, noTimestamp: true };
  }

  const displayResponse = enrichStorageViewDisplayResponse(commandRun, response, commandRun.response);

  if (!isStorageCarrierLoad(commandRun, displayResponse)) {
    return {
      command: commandRun.displayCommand,
      response: attachBattleListQuery(
        commandRun,
        attachListBattlesQuery(commandRun, displayResponse, displayOptions.options),
        displayOptions.options,
      ),
    };
  }

  return {
    command: 'storage_carrier_load',
    response: enrichCarrierLoadDisplayResponse(commandRun, displayResponse, displayOptions.sessionPath),
  };
}

function attachListBattlesQuery(
  commandRun: CommandRunResult,
  response: APIResponse,
  options: GlobalOptions,
): APIResponse {
  if (commandRun.command !== 'list_battles') return response;
  if (options.dryRun || options.compact || options.structured || options.json) return response;
  const format = options.format ?? 'table';
  if (format !== 'table' && format !== 'text') return response;
  const structured = getStructuredResult(response);
  if (!structured || structured.dry_run === true) return response;

  const next = structuredClone(structured);
  // An empty object still marks a live human render.
  next.list_battles_query = listBattlesHumanQuery(commandRun.payload ?? {});
  return { ...response, structuredContent: next };
}

function attachBattleListQuery(
  commandRun: CommandRunResult,
  response: APIResponse,
  options: GlobalOptions,
): APIResponse {
  if (commandRun.command !== 'battle_list') return response;
  if (options.dryRun || options.compact || options.structured || options.json) return response;
  const format = options.format ?? 'table';
  if (format !== 'table' && format !== 'text') return response;
  const structured = getStructuredResult(response);
  if (!structured || structured.dry_run === true) return response;

  const next = structuredClone(structured);
  // Echo only fields the user passed. Do not drop captured=false or inject status=all.
  next.battle_list_query = battleListHumanQuery(commandRun.payload ?? {});
  return { ...response, structuredContent: next };
}

function battleListHumanQuery(payload: Record<string, unknown>): Record<string, unknown> {
  const query: Record<string, unknown> = {};
  if (typeof payload.status === 'string') query.status = payload.status;
  if (typeof payload.category === 'string') query.category = payload.category;
  if (typeof payload.search === 'string') query.search = payload.search;
  if (typeof payload.system === 'string') query.system = payload.system;
  if (typeof payload.station === 'boolean') query.station = payload.station;
  if (typeof payload.captured === 'boolean') query.captured = payload.captured;
  if (typeof payload.limit === 'bigint' || (typeof payload.limit === 'number' && Number.isInteger(payload.limit))) {
    query.limit = payload.limit;
  }
  if (typeof payload.offset === 'bigint' || (typeof payload.offset === 'number' && Number.isInteger(payload.offset))) {
    query.offset = payload.offset;
  }
  return query;
}

function listBattlesHumanQuery(payload: Record<string, unknown>): Record<string, unknown> {
  const sanitized = sanitizeListBattlesPayload(payload);
  const query: Record<string, unknown> = {};
  if (sanitized.captured === true) query.captured = true;
  if (typeof sanitized.category === 'string') query.category = sanitized.category;
  if (typeof sanitized.search === 'string') query.search = sanitized.search;
  if (typeof sanitized.system === 'string') query.system = sanitized.system;
  if (typeof sanitized.limit === 'number' && Number.isFinite(sanitized.limit)) query.limit = sanitized.limit;
  if (typeof sanitized.offset === 'number' && Number.isFinite(sanitized.offset)) query.offset = sanitized.offset;
  return query;
}

function shouldUseGetStatusSummary(commandRun: CommandRunResult, displayOptions: HumanDisplayOptions): boolean {
  if (commandRun.command !== 'get_status') return false;
  if (commandRun.payload?.summary !== true) return false;
  if (displayOptions.isJson || displayOptions.options.structured || displayOptions.hasProjection) return false;
  if (displayOptions.options.compact) return false;

  const format = displayOptions.options.format ?? 'table';
  return format === 'table' || format === 'text';
}

function isStorageCarrierLoad(commandRun: CommandRunResult, response: APIResponse): boolean {
  if (commandRun.command !== 'storage_deposit') return false;

  const payload = commandRun.payload ?? {};
  if (payload.target !== 'self') return false;
  if (Number(payload.quantity) !== 1) return false;

  const result = getStructuredResult(response);
  if (!result || (result.action !== 'deposit' && result.action !== 'load_ship_into_carrier_bay')) return false;

  const payloadItemId = typeof payload.item_id === 'string' ? payload.item_id : undefined;
  const responseItemId = typeof result.item_id === 'string' ? result.item_id : undefined;
  const itemId = payloadItemId ?? responseItemId;
  if (!itemId || !isUuidLike(itemId)) return false;
  if (payloadItemId && responseItemId && payloadItemId !== responseItemId) return false;

  return true;
}

function enrichStorageViewDisplayResponse(
  commandRun: CommandRunResult,
  response: APIResponse,
  sourceResponse: APIResponse = response,
): APIResponse {
  if (commandRun.command !== 'storage_view') return response;

  const result = getStructuredResult(response);
  if (!result) return response;

  const sourceResult = getStructuredResult(sourceResponse);
  const inventoryItems = Array.isArray(sourceResult?.items)
    ? (sourceResult.items as Array<Record<string, unknown>>)
    : Array.isArray(result.items)
      ? (result.items as Array<Record<string, unknown>>)
      : undefined;

  const enriched = enrichStorageViewStructuredContent(result, {
    payloadTarget: commandRun.payload?.target ?? 'self',
    requestedStationId: typeof commandRun.payload?.station_id === 'string' ? commandRun.payload.station_id : undefined,
    inventoryItems,
  });

  return { ...response, structuredContent: enriched };
}

function isUuidLike(value: string): boolean {
  return /^[0-9a-f]{32}$/i.test(value) || /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

function enrichCarrierLoadDisplayResponse(
  commandRun: CommandRunResult,
  response: APIResponse,
  sessionPath?: string,
): APIResponse {
  const result = getStructuredResult(response);
  if (!result) return response;

  const nextResult = { ...result };
  const shipId =
    (typeof result.item_id === 'string' ? result.item_id : undefined) ??
    (typeof commandRun.payload?.item_id === 'string' ? commandRun.payload.item_id : undefined);
  if (shipId && nextResult.ship_id === undefined) nextResult.ship_id = shipId;

  const shipHint = shipId ? findCachedShipHint(shipId, sessionPath) : undefined;
  if (shipHint) {
    if (nextResult.ship_name === undefined && shipHint.name) nextResult.ship_name = shipHint.name;
    if (isRecord(shipHint.context)) {
      if (nextResult.class_id === undefined && typeof shipHint.context.class_id === 'string') {
        nextResult.class_id = shipHint.context.class_id;
      }
      if (nextResult.class_name === undefined && typeof shipHint.context.class_name === 'string') {
        nextResult.class_name = shipHint.context.class_name;
      }
      if (nextResult.base_id === undefined && typeof shipHint.context.location_base_id === 'string') {
        nextResult.base_id = shipHint.context.location_base_id;
      }
    }
  }

  if (nextResult.bay_slots_remaining === undefined && result.cargo_space !== undefined) {
    nextResult.bay_slots_remaining = result.cargo_space;
  }

  return { ...response, structuredContent: nextResult };
}

function findCachedShipHint(shipId: string, sessionPath?: string) {
  return loadIdCacheSync(sessionPath).find((hint) => hint.kind === 'ship' && hint.id === shipId);
}

function applyHumanDisplayFilters(
  command: string,
  response: APIResponse,
  payload?: Record<string, unknown>,
): APIResponse {
  if (command === 'get_cargo') return applyCargoDisplayFilters(response, payload ?? {});
  if (!payload || !shouldApplyItemDisplayFilters(command)) return response;
  const itemFilter = typeof payload.item_id === 'string' ? payload.item_id : undefined;
  const searchFilter = typeof payload.search === 'string' ? payload.search : undefined;
  const itemsFilter = parseItemIdFilter(payload.items);
  if (!itemFilter && !searchFilter && !itemsFilter) return response;

  const structuredContent = response.structuredContent;
  if (!structuredContent || !Array.isArray(structuredContent.items)) return response;

  const nextStructuredContent = structuredClone(structuredContent);
  const items = nextStructuredContent.items as Array<Record<string, unknown>>;
  if (nextStructuredContent.total_items === undefined) nextStructuredContent.total_items = items.length;
  nextStructuredContent.items = items.filter(
    (item) => itemIdMatches(item, itemsFilter) && storageItemMatches(item, itemFilter, searchFilter),
  );
  return { ...response, structuredContent: nextStructuredContent };
}

function shouldApplyItemDisplayFilters(command: string): boolean {
  return command === 'storage_view' || command === 'market_view';
}

function parseItemIdFilter(value: unknown): Set<string> | undefined {
  const values = Array.isArray(value) ? value : [value];
  const itemIds = values
    .flatMap((item) => (typeof item === 'string' ? item.split(',') : []))
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
  return itemIds.length ? new Set(itemIds) : undefined;
}

function itemIdMatches(item: Record<string, unknown>, itemFilter?: Set<string>): boolean {
  if (!itemFilter) return true;
  const itemId = item.item_id ?? item.id;
  return typeof itemId === 'string' && itemFilter.has(itemId.toLowerCase());
}

function storageItemMatches(item: Record<string, unknown>, itemFilter?: string, searchFilter?: string): boolean {
  const haystack = [item.item_id, item.id, item.item_name, item.name, item.display_name]
    .filter((value): value is string | number | boolean => value !== undefined && value !== null)
    .map((value) => String(value).toLowerCase());

  if (itemFilter) {
    const needle = itemFilter.toLowerCase();
    const itemId = String(item.item_id || item.id || '').toLowerCase();
    if (itemId === needle) return true;
    return haystack.some((value) => value.includes(needle));
  }

  if (searchFilter) {
    const needles = searchFilter.split(',').map(normalizeSearchText).filter(Boolean);
    const normalizedHaystack = haystack.map(normalizeSearchText);
    return needles.some((needle) => normalizedHaystack.some((value) => value.includes(needle)));
  }

  return true;
}

function normalizeSearchText(value: string): string {
  return value
    .toLowerCase()
    .replace(/[\s_-]+/g, ' ')
    .trim();
}

function applyCargoDisplayFilters(response: APIResponse, payload: Record<string, unknown>): APIResponse {
  const structuredContent = response.structuredContent;
  if (!structuredContent || !Array.isArray(structuredContent.cargo)) return response;

  const showEmpty = parseBooleanFlag(payload.show_empty);
  const top = parsePositiveInteger(payload.top);
  const itemsFilter = parseItemIdFilter(payload.items);
  const nextStructuredContent = structuredClone(structuredContent);
  const cargo = nextStructuredContent.cargo as Array<Record<string, unknown>>;
  const matchingCargo = itemsFilter ? cargo.filter((item) => itemIdMatches(item, itemsFilter)) : cargo;
  const visibleCargo = showEmpty ? matchingCargo : matchingCargo.filter((item) => quantityIsPositive(item));
  const sortedCargo = [...visibleCargo].sort(compareCargoQuantityDesc);

  nextStructuredContent.cargo = top === undefined ? sortedCargo : sortedCargo.slice(0, top);
  return { ...response, structuredContent: nextStructuredContent };
}

function numericQuantity(item: Record<string, unknown>): number | bigint {
  const value = item.quantity;
  if (typeof value === 'bigint') return value;
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return 0;
}

function quantityIsPositive(item: Record<string, unknown>): boolean {
  const quantity = numericQuantity(item);
  return typeof quantity === 'bigint' ? quantity > 0n : quantity > 0;
}

function compareCargoQuantityDesc(leftItem: Record<string, unknown>, rightItem: Record<string, unknown>): number {
  const left = numericQuantity(leftItem);
  const right = numericQuantity(rightItem);
  if (typeof left === 'bigint' || typeof right === 'bigint') {
    if (typeof left === 'bigint' && typeof right === 'bigint') {
      if (left === right) return 0;
      return left > right ? -1 : 1;
    }
    return typeof left === 'bigint' ? -1 : 1;
  }
  return right - left;
}

function parseBooleanFlag(value: unknown): boolean {
  if (typeof value === 'boolean') return value;
  if (typeof value !== 'string') return false;
  const normalized = value.toLowerCase();
  return normalized === 'true' || normalized === '1' || normalized === 'yes';
}

function parsePositiveInteger(value: unknown): number | undefined {
  if (typeof value !== 'string' && typeof value !== 'number') return undefined;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) return undefined;
  return parsed;
}

function shouldShowCachedIdSuggestions(command: string, error: { code: string; message: string }): boolean {
  if (!commandResolvesCachedIds(command)) return false;
  const text = `${error.code} ${error.message}`.toLowerCase();
  return /invalid|unknown|not_found|not found|missing/.test(text);
}
