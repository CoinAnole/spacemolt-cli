import { type CommandParseError, convertPayloadTypes, normalizeParsedPayload, validateRequiredArgs } from './args.ts';
import type { CliWriter } from './cli-context.ts';
import { BUNDLED_COMMAND_REGISTRY, type CommandRegistrySnapshot } from './command-registry.ts';
import type { CommandError, PreparedPayload } from './command-types.ts';
import { displayMissingArgument, displayUnknownCommand, printJsonError, showCommandHelp } from './help.ts';
import {
  type CachedIdResolveResult,
  cachedIdAmbiguityMessage,
  formatCachedIdAmbiguity,
  formatCachedIdResolution,
  type IdKind,
  type IdResolutionPolicy,
  idKindForCommandField,
  loadIdCacheSync,
  resolveCachedId,
  STRICT_ID_RESOLUTION_POLICY,
  softIdResolutionPolicy,
} from './id-cache.ts';
import { parseApiJson } from './json-number.ts';
import { wantsMachineReadableErrorOutput } from './output-state.ts';
import { colorsForPlain } from './output-style.ts';
import type { GlobalOptions } from './types.ts';

type PayloadResolveResult =
  | { type: 'payload'; payload: Record<string, unknown> }
  | { type: 'ambiguous'; field: string; result: Extract<CachedIdResolveResult, { type: 'ambiguous' }> };

type PayloadCommandRegistry = Pick<CommandRegistrySnapshot, 'commands'> &
  Partial<Pick<CommandRegistrySnapshot, 'allCommands' | 'commandGroups'>>;

const EMPIRE_RECIPIENT_ALIASES = new Set([
  'solarian',
  'solarian_confederacy',
  'confederacy',
  'voidborn',
  'voidborn_collective',
  'collective',
  'crimson',
  'crimson_pact',
  'pact',
  'nebula',
  'nebula_trade_federation',
  'trade_federation',
  'outerrim',
  'outer_rim',
  'outer_rim_explorers',
  'explorers',
]);

export function preparePayload(
  command: string,
  rawPayload: Record<string, unknown>,
  options: GlobalOptions,
  sessionPath?: string,
  writer?: CliWriter,
  registry: PayloadCommandRegistry = BUNDLED_COMMAND_REGISTRY,
  display?: {
    command?: string;
    registry?: PayloadCommandRegistry;
  },
): PreparedPayload {
  const displayCommand = display?.command ?? command;
  const displayRegistry = display?.registry ?? registry;

  if (!registry.commands[command]) {
    if (wantsMachineReadableErrorOutput(options)) {
      printJsonError('unknown_command', `Unknown command: ${displayCommand}`, writer);
      return { type: 'exit', exitCode: 1 };
    }
    displayUnknownCommand(
      displayCommand,
      writer,
      { plain: options.plain },
      {
        allCommands: displayRegistry.allCommands ?? displayRegistry.commands,
        commandGroups: displayRegistry.commandGroups,
      },
    );
    return { type: 'exit', exitCode: 1 };
  }

  if (rawPayload.help === 'true' || rawPayload.help === '1') {
    showCommandHelp(displayCommand, writer, displayRegistry.commands, { plain: options.plain });
    return { type: 'exit', exitCode: 0 };
  }

  const missingArg = validateRequiredArgs(command, rawPayload, registry);
  if (missingArg) {
    if (wantsMachineReadableErrorOutput(options)) {
      printJsonError('missing_required_argument', `Missing required argument: ${missingArg}`, writer);
      return { type: 'exit', exitCode: 1 };
    }
    displayMissingArgument(displayCommand, missingArg, writer, displayRegistry.commands, options);
    return { type: 'exit', exitCode: 1 };
  }

  const requestPayload = restoreCommandLocalSearch(
    command,
    normalizeParsedPayload(command, rawPayload, registry),
    options,
    registry,
  );
  const resolvedPayload = resolveCachedIdsForPayload(
    command,
    requestPayload,
    sessionPath,
    options,
    writer,
    displayCommand,
  );
  if (resolvedPayload.type === 'ambiguous') {
    return rejectAmbiguousCachedId(displayCommand, resolvedPayload, options, writer);
  }

  // Always materialize defaults — even for empty payloads. Bare `storage view` must still
  // apply target=self (materializePayloadDefaults); skipping empty payloads would regress that.
  const converted =
    Object.keys(resolvedPayload.payload).length > 0
      ? convertPayloadTypes(resolvedPayload.payload, command, registry)
      : {};
  const convertedPayload: PayloadResolveResult =
    command === 'reload'
      ? resolveReloadWeaponsAmmo(converted, sessionPath, options, writer, displayCommand)
      : { type: 'payload', payload: converted };
  if (convertedPayload.type === 'ambiguous') {
    return rejectAmbiguousCachedId(displayCommand, convertedPayload, options, writer);
  }
  const payload = materializePayloadDefaults(command, convertedPayload.payload);
  return { type: 'payload', payload };
}

function rejectAmbiguousCachedId(
  displayCommand: string,
  resolved: Extract<PayloadResolveResult, { type: 'ambiguous' }>,
  options: GlobalOptions,
  writer?: CliWriter,
): PreparedPayload {
  if (wantsMachineReadableErrorOutput(options)) {
    printJsonError(
      'ambiguous_cached_id',
      `${displayCommand}.${resolved.field} ${cachedIdAmbiguityMessage(resolved.result)}`,
      writer,
    );
    return { type: 'exit', exitCode: 1 };
  }
  const writeErr = writer?.err.bind(writer) ?? console.error;
  for (const line of formatCachedIdAmbiguity(displayCommand, resolved.field, resolved.result, {
    plain: options.plain,
  })) {
    writeErr(line);
  }
  return { type: 'exit', exitCode: 1 };
}

function materializePayloadDefaults(command: string, payload: Record<string, unknown>): Record<string, unknown> {
  if (command === 'storage_view' && payload.target === undefined) {
    return { ...payload, target: 'self' };
  }
  return payload;
}

function restoreCommandLocalSearch(
  command: string,
  payload: Record<string, unknown>,
  options: GlobalOptions,
  registry: Pick<CommandRegistrySnapshot, 'commands'>,
): Record<string, unknown> {
  const search = options.outputSearch;
  if (!search || payload.search !== undefined) return payload;

  const config = registry.commands[command];
  const declaresSearch = Boolean(config?.schema?.search) || Boolean(config?.clientOnlyFields?.includes('search'));
  if (!declaresSearch) return payload;

  return { ...payload, search };
}

// Party-id arrays. Key=value JSON is still a string in this pass, before convertPayloadTypes.
// Keep these fields aligned with COMMAND_ID_RESOLVER_RULES. Do not add public, accept, or list.
const TREATY_FACTION_ID_ARRAY_FIELDS: Record<string, readonly string[]> = {
  faction_treaty_amend: ['add_faction_ids'],
  faction_treaty_counter: ['drop_faction_ids'],
  faction_treaty_declare: ['co_signer_ids'],
  faction_treaty_propose: ['target_faction_ids'],
  faction_treaty_withdraw: ['drop_faction_ids'],
};

function isTreatyFactionIdArrayField(command: string, field: string): boolean {
  return TREATY_FACTION_ID_ARRAY_FIELDS[command]?.includes(field) ?? false;
}

function cachedIdArrayValue(command: string, field: string, value: unknown): unknown[] | undefined {
  if (Array.isArray(value)) return value;
  if (!isTreatyFactionIdArrayField(command, field) || typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed.startsWith('[')) return undefined;
  try {
    const parsed = parseApiJson(trimmed);
    return Array.isArray(parsed) ? parsed : undefined;
  } catch {
    return undefined;
  }
}

function resolveCachedIdsForPayload(
  command: string,
  payload: Record<string, unknown>,
  sessionPath: string | undefined,
  options: GlobalOptions,
  writer?: CliWriter,
  displayCommand: string = command,
): PayloadResolveResult {
  const resolvedPayload: Record<string, unknown> = { ...payload };
  const hints = loadIdCacheSync(sessionPath);
  const fuzzyIds = Boolean(options.fuzzyIds);
  const policyFor = (kind: IdKind): IdResolutionPolicy => {
    // The same id is a module instance id when it is not an exact cached item. Do not prefix-match it.
    if (command === 'use_item') return STRICT_ID_RESOLUTION_POLICY;
    return fuzzyIds ? softIdResolutionPolicy(kind) : STRICT_ID_RESOLUTION_POLICY;
  };
  const reportResolution = (
    field: string,
    query: string,
    resolved: Extract<CachedIdResolveResult, { type: 'resolved' }>,
  ) => {
    if (options.quiet || resolved.match === 'exact') return;
    const writeErr = writer?.err.bind(writer) ?? console.error;
    writeErr(formatCachedIdResolution(displayCommand, field, query, resolved, { plain: options.plain }));
  };

  for (const [field, value] of Object.entries(payload)) {
    const kind = idKindForCommandField(command, field);
    if (!kind) continue;
    const policy = policyFor(kind);

    // Key=value JSON is still a string here; convertPayloadTypes runs after this pass.
    // A bare string on a treaty party array is not a list and is left unchanged.
    const arrayValue = cachedIdArrayValue(command, field, value);
    if (arrayValue !== undefined) {
      const resolvedArray: unknown[] = [];
      for (const item of arrayValue) {
        if (typeof item === 'string') {
          const reservedValue = reservedIdValue(command, field, item, kind);
          if (reservedValue !== undefined) {
            resolvedArray.push(reservedValue);
            continue;
          }
          const resolved = resolveCachedId(kind, item, hints, policy);
          if (resolved.type === 'ambiguous') return { type: 'ambiguous', field, result: resolved };
          if (resolved.type === 'resolved') {
            const wireValue = resolvedStationBaseId(command, kind, resolved);
            reportResolution(field, item, { ...resolved, value: wireValue });
            resolvedArray.push(wireValue);
          }
          // Use resolver-normalized unresolved values (e.g. package:id → bare package_id).
          else resolvedArray.push(resolved.value !== item ? resolved.value : item);
        } else {
          resolvedArray.push(item);
        }
      }
      resolvedPayload[field] = resolvedArray;
    } else if (typeof value === 'string' && !isTreatyFactionIdArrayField(command, field)) {
      const reservedValue = reservedIdValue(command, field, value, kind);
      if (reservedValue !== undefined) {
        resolvedPayload[field] = reservedValue;
        continue;
      }
      const resolved = resolveCachedId(kind, value, hints, policy);
      if (resolved.type === 'ambiguous') return { type: 'ambiguous', field, result: resolved };
      if (resolved.type === 'resolved') {
        const wireValue = resolvedStationBaseId(command, kind, resolved);
        reportResolution(field, value, { ...resolved, value: wireValue });
        resolvedPayload[field] = wireValue;
      }
      // Apply package: prefix stripping even when the id is not in cache.
      else if (resolved.value !== value) resolvedPayload[field] = resolved.value;
    }
  }

  return { type: 'payload', payload: resolvedPayload };
}

function resolveReloadWeaponsAmmo(
  payload: Record<string, unknown>,
  sessionPath: string | undefined,
  options: GlobalOptions,
  writer: CliWriter | undefined,
  displayCommand: string,
): PayloadResolveResult {
  const weapons = payload.weapons;
  if (!Array.isArray(weapons)) return { type: 'payload', payload };

  const hints = loadIdCacheSync(sessionPath);
  const fuzzyIds = Boolean(options.fuzzyIds);
  const policy = fuzzyIds ? softIdResolutionPolicy('item') : STRICT_ID_RESOLUTION_POLICY;
  const resolvedWeapons: unknown[] = [];
  for (let index = 0; index < weapons.length; index++) {
    const entry = weapons[index];
    if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) {
      resolvedWeapons.push(entry);
      continue;
    }
    const record = entry as Record<string, unknown>;
    const ammoItemId = record.ammo_item_id;
    if (typeof ammoItemId !== 'string') {
      resolvedWeapons.push(entry);
      continue;
    }

    const field = `weapons[${index}].ammo_item_id`;
    const reservedValue = reservedIdValue('reload', 'ammo_item_id', ammoItemId, 'item');
    if (reservedValue !== undefined) {
      resolvedWeapons.push({ ...record, ammo_item_id: reservedValue });
      continue;
    }

    const resolved = resolveCachedId('item', ammoItemId, hints, policy);
    if (resolved.type === 'ambiguous') return { type: 'ambiguous', field, result: resolved };
    if (resolved.type === 'resolved') {
      if (!options.quiet && resolved.match !== 'exact') {
        const writeErr = writer?.err.bind(writer) ?? console.error;
        writeErr(formatCachedIdResolution(displayCommand, field, ammoItemId, resolved, { plain: options.plain }));
      }
      resolvedWeapons.push({ ...record, ammo_item_id: resolved.value });
      continue;
    }
    resolvedWeapons.push(resolved.value !== ammoItemId ? { ...record, ammo_item_id: resolved.value } : entry);
  }

  return { type: 'payload', payload: { ...payload, weapons: resolvedWeapons } };
}

function resolvedStationBaseId(
  command: string,
  kind: IdKind,
  resolved: Extract<CachedIdResolveResult, { type: 'resolved' }>,
): string {
  // Prize destinations are station base IDs; generic POI name/id hits would send hint.id.
  if (kind !== 'poi' || (command !== 'claim_prize' && command !== 'service_prize')) return resolved.value;
  const baseId = resolved.hint.context?.base_id;
  return typeof baseId === 'string' && baseId ? baseId : resolved.value;
}

function reservedIdValue(command: string, field: string, value: string, kind: string | undefined): string | undefined {
  // crew: is a private-message address, not a cached player. Send the typed text.
  if (isCrewPrivateAddress(command, field, value, kind)) return value.trim();
  if (isReservedStorageTarget(command, field, value, kind)) {
    if (value.trim().toLowerCase() === 'fixer:tab') return 'fixer:tab';
    return value.trim();
  }
  if (command === 'jump' && (field === 'id' || field === 'target_system') && isNumericJumpBearing(value)) {
    return value.trim();
  }
  if (kind === 'item') {
    const normalized = value.trim().toLowerCase();
    if (normalized === 'fuel' || normalized === 'tank_fuel') return 'fuel';
    if (
      normalized === 'credits' &&
      (command === 'storage_deposit' ||
        command === 'storage_withdraw' ||
        command === 'faction_deposit_credits' ||
        command === 'faction_withdraw_credits')
    ) {
      return 'credits';
    }
  }
  return undefined;
}

function isCrewPrivateAddress(command: string, field: string, value: string, kind: string | undefined): boolean {
  if (kind !== 'player' || field !== 'target_id') return false;
  if (command !== 'chat' && command !== 'get_chat_history') return false;
  return value.trim().toLowerCase().startsWith('crew:');
}

function isReservedStorageTarget(command: string, field: string, value: string, kind: string | undefined): boolean {
  if (command !== 'storage_deposit' || field !== 'target' || kind !== 'player') return false;
  const normalized = value.trim().toLowerCase();
  if (
    normalized === 'self' ||
    normalized === 'faction' ||
    normalized === 'fixer:tab' ||
    normalized.startsWith('faction:') ||
    normalized.startsWith('station:') ||
    normalized.startsWith('pirate:')
  ) {
    return true;
  }
  return isEmpireRecipientAlias(value);
}

function isEmpireRecipientAlias(value: string): boolean {
  const normalized = value
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');
  if (normalized.startsWith('empire:')) return true;
  return EMPIRE_RECIPIENT_ALIASES.has(normalized);
}

function isNumericJumpBearing(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  return Number.isFinite(Number(trimmed));
}

export function displayCommandParseErrors(
  errors: CommandParseError[],
  options: GlobalOptions,
  writer?: CliWriter,
): void {
  if (wantsMachineReadableErrorOutput(options)) {
    printJsonError('validation_error', errors.map((e) => e.message).join('; '), writer);
    return;
  }
  const writeErr = writer?.err.bind(writer) ?? console.error;
  const colors = colorsForPlain(Boolean(options.plain));
  for (const err of errors) {
    writeErr(`${colors.red}Error:${colors.reset} ${err.message}`);
  }
}

export function validationErrorFromParseErrors(errors: CommandParseError[]): CommandError {
  return {
    code: 'validation_error',
    message: errors.map((e) => e.message).join('; '),
    errors,
    exitCode: 1,
  };
}
