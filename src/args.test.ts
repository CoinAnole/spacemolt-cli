import { describe, expect, test } from 'bun:test';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { reservedRoutingActionError } from './args';
import {
  applyPayloadTransforms,
  convertPayloadTypes,
  normalizeParsedPayload,
  parseArgs,
  parseGlobalOptions,
  validatePayloadAgainstSchema,
  validateRequiredArgs,
} from './client';
import { REFUSED_HOME_BASE_RESPAWN_HELP } from './command-descriptions.ts';
import { NOTIFICATION_TYPE_ENUM } from './command-overrides-query-reference';
import { BUNDLED_COMMAND_REGISTRY, type CommandRegistrySnapshot } from './command-registry';
import { COMMANDS } from './commands';
import { idKindForCommandField } from './id-cache';
import { createDryRunResponse, getServerPreviewCommand } from './preview';

const internalCommandRegistry = { commands: COMMANDS } satisfies Pick<CommandRegistrySnapshot, 'commands'>;
const unionSchemaRegistry = {
  commands: {
    union_probe: {
      args: ['structured', 'count', 'ratio', 'ambiguous', 'ambiguous_boolean', 'enabled', 'strict_count', 'mode'],
      route: { tool: 'probe', action: 'union', method: 'POST' as const },
      schema: {
        structured: { type: ['string', 'array'] },
        count: { type: ['integer', 'null'] },
        ratio: { type: ['number', 'null'] },
        ambiguous: { type: ['string', 'integer'] },
        ambiguous_boolean: { type: ['string', 'boolean'] },
        enabled: { type: ['boolean', 'null'] },
        strict_count: { type: 'integer' },
        mode: { type: ['string', 'null'], enum: ['fast'] },
      },
    },
  },
} satisfies Pick<CommandRegistrySnapshot, 'commands'>;
const internalParseOptions = { registry: internalCommandRegistry } satisfies NonNullable<
  Parameters<typeof parseArgs>[1]
>;

function parseOk(
  args: string[],
  options?: Parameters<typeof parseArgs>[1],
): Extract<ReturnType<typeof parseArgs>, { ok: true }> {
  const result = parseArgs(args, options);
  expect(result.ok).toBe(true);
  if (!result.ok) throw new Error(result.errors.map((error) => error.message).join('; '));
  return result;
}

function reservedActionError(
  command: 'craft' | 'recycle' = 'craft',
): NonNullable<ReturnType<typeof reservedRoutingActionError>> {
  const error = reservedRoutingActionError(command, { action: 'queue' });
  expect(error).toBeDefined();
  if (!error) throw new Error('expected reserved routing error');
  return error;
}

function expectReservedRoutingAction(result: ReturnType<typeof parseArgs>, command: 'craft' | 'recycle'): void {
  expect(result.ok).toBe(false);
  if (result.ok) throw new Error('expected parse failure');
  expect(result.errors).toHaveLength(1);
  expect(result.errors[0]?.field).toBe('action');
  expect(result.errors[0]?.code).toBe('reserved_routing_field');
  expect(result.errors[0]?.message).toBe(reservedActionError(command).message);
  const joined = result.errors.map((error) => error.message).join('; ');
  expect(joined).not.toContain('--allow-unknown');
  expect(joined).not.toContain('--raw');
}

function parseInternalOk(args: string[]): Extract<ReturnType<typeof parseArgs>, { ok: true }> {
  return parseOk(args, internalParseOptions);
}

function parseInternalArgs(args: string[]): ReturnType<typeof parseArgs> {
  return parseArgs(args, internalParseOptions);
}

function normalizeInternalPayload(command: string, payload: Record<string, unknown>): Record<string, unknown> {
  return normalizeParsedPayload(command, payload, internalCommandRegistry);
}

function convertInternalPayloadTypes(payload: Record<string, unknown>, command: string): Record<string, unknown> {
  return convertPayloadTypes(payload, command, internalCommandRegistry);
}

function validateInternalRequiredArgs(command: string, payload: Record<string, unknown>): string | null {
  return validateRequiredArgs(command, payload, internalCommandRegistry);
}

describe('convertPayloadTypes', () => {
  test('converts only unambiguous scalar unions and parses permitted structured values', () => {
    expect(
      convertPayloadTypes(
        {
          structured: '["a","b"]',
          count: '42',
          ambiguous: '42',
          enabled: 'true',
        },
        'union_probe',
        unionSchemaRegistry,
      ),
    ).toEqual({
      structured: ['a', 'b'],
      count: 42,
      ambiguous: '42',
      enabled: true,
    });
  });

  test('validates required scalar unions without rejecting ambiguous scalar unions', () => {
    expect(validatePayloadAgainstSchema('union_probe', { count: 'abc' }, unionSchemaRegistry)).toEqual([
      {
        field: 'count',
        message: 'Parameter "count" must be an integer, but received "abc".',
        code: 'invalid_integer',
      },
    ]);
    expect(validatePayloadAgainstSchema('union_probe', { ambiguous: 'abc' }, unionSchemaRegistry)).toEqual([]);
  });

  test('preserves ambiguous boolean unions while converting nullable booleans', () => {
    expect(
      convertPayloadTypes(
        {
          ambiguous_boolean: 'true',
          enabled: 'true',
        },
        'union_probe',
        unionSchemaRegistry,
      ),
    ).toEqual({
      ambiguous_boolean: 'true',
      enabled: true,
    });
  });

  test('accepts actual null only for nullable scalar unions without bypassing enum validation', () => {
    expect(
      validatePayloadAgainstSchema('union_probe', { count: null, ratio: null, enabled: null }, unionSchemaRegistry),
    ).toEqual([]);
    expect(validatePayloadAgainstSchema('union_probe', { strict_count: null }, unionSchemaRegistry)).toEqual([
      {
        field: 'strict_count',
        message: 'Parameter "strict_count" must be an integer, but received null.',
        code: 'invalid_integer',
      },
    ]);
    expect(validatePayloadAgainstSchema('union_probe', { mode: null }, unionSchemaRegistry)).toEqual([
      {
        field: 'mode',
        message: 'Invalid value "null" for "mode". Expected one of: fast',
        code: 'invalid_enum',
      },
    ]);
  });

  test('coerces valid and rejects invalid non-null values for nullable scalar unions', () => {
    expect(
      convertPayloadTypes({ count: '42', ratio: '2.5', enabled: 'false' }, 'union_probe', unionSchemaRegistry),
    ).toEqual({ count: 42, ratio: 2.5, enabled: false });
    expect(
      validatePayloadAgainstSchema(
        'union_probe',
        { count: 'nope', ratio: 'nope', enabled: 'maybe' },
        unionSchemaRegistry,
      ),
    ).toEqual([
      {
        field: 'count',
        message: 'Parameter "count" must be an integer, but received "nope".',
        code: 'invalid_integer',
      },
      {
        field: 'ratio',
        message: 'Parameter "ratio" must be a number, but received "nope".',
        code: 'invalid_number',
      },
      {
        field: 'enabled',
        message: 'Parameter "enabled" must be a boolean, but received "maybe".',
        code: 'invalid_boolean',
      },
    ]);
  });

  test('converts numeric fields using the command schema', () => {
    expect(convertPayloadTypes({ quantity: '10' }, 'sell').quantity).toBe(10);
    expect(convertPayloadTypes({ page_size: '20' }, 'catalog').page_size).toBe(20);
    expect(convertInternalPayloadTypes({ max_price: '10000' }, 'facility_browse_for_sale').max_price).toBe(10000);
    expect(convertInternalPayloadTypes({ price: '500' }, 'facility_list_for_sale').price).toBe(500);
  });

  test('leaves non-numeric fields as strings', () => {
    const result = convertPayloadTypes({ item_id: 'ore_iron', ship_class: 'prospector' });
    expect(result.item_id).toBe('ore_iron');
    expect(result.ship_class).toBe('prospector');
  });

  test('does not convert numeric-looking fields without a command schema', () => {
    const result = convertPayloadTypes({ quantity: '10', page_size: '20', credits: '500' });
    expect(result.quantity).toBe('10');
    expect(result.page_size).toBe('20');
    expect(result.credits).toBe('500');
  });

  test('converts boolean strings', () => {
    const result = convertPayloadTypes({ auto_list: 'false' }, 'sell');
    expect(result.auto_list).toBe(false);
  });

  test('handles mixed payload', () => {
    const result = convertPayloadTypes({ type: 'ships', page: '2', page_size: '10', search: 'mining' }, 'catalog');
    expect(result.type).toBe('ships');
    expect(result.page).toBe(2);
    expect(result.page_size).toBe(10);
    expect(result.search).toBe('mining');
  });

  test('credits is numeric (trade_offer) after alias normalization', () => {
    const normalized = normalizeInternalPayload('trade_offer', { target_id: 'abc123', credits: '500' });
    const result = convertInternalPayloadTypes(normalized, 'trade_offer');
    expect(result.target).toBe('abc123');
    expect(result.offer_credits).toBe(500);
  });

  test('unknown fields are not auto-converted globally', () => {
    const result = convertPayloadTypes({ offer_credits: '100', request_credits: '200' });
    expect(result.offer_credits).toBe('100');
    expect(result.request_credits).toBe('200');
  });

  test('craft count alias is converted using the command schema', () => {
    const result = convertPayloadTypes({ count: '5' }, 'craft');
    expect(result.count).toBe(5);
  });

  test('handles ticks and amount as numeric', () => {
    // insurance_buy is no-arg (risk-based purchase); use battle log integers for ticks-like fields
    expect(convertPayloadTypes({ tick_start: '10', limit: '25' }, 'get_battle_log')).toEqual({
      tick_start: 10,
      limit: 25,
    });
    expect(convertInternalPayloadTypes({ quantity: '2500' }, 'faction_deposit_credits').quantity).toBe(2500);
  });

  test('handles expiration_hours as numeric', () => {
    const result = convertInternalPayloadTypes({ expiration_hours: '24' }, 'faction_post_mission');
    expect(result.expiration_hours).toBe(24);
  });

  test('handles battle side_id as numeric', () => {
    const result = convertInternalPayloadTypes({ side_id: '2' }, 'battle_engage');
    expect(result.side_id).toBe(2);
  });

  test('leaves id-like fields as strings when the command schema says string', () => {
    const result = convertPayloadTypes({ id: '123' }, 'travel');
    expect(result.id).toBe('123');
  });

  test('notification types are split after type conversion', () => {
    const typed = convertPayloadTypes({ types: 'chat, combat', limit: '10', clear: 'false' }, 'get_notifications');
    const result = applyPayloadTransforms('get_notifications', typed);
    expect(result).toEqual({
      types: ['chat', 'combat'],
      limit: 10,
      clear: false,
    });
  });

  test('notification type validation accepts market subscriptions', () => {
    const { payload } = parseOk(['get_notifications', 'types=market']);
    const typed = convertPayloadTypes(payload, 'get_notifications');
    expect(applyPayloadTransforms('get_notifications', typed)).toEqual({ types: ['market'] });
  });

  test('notification commands accept observation type', () => {
    expect(parseOk(['notifications', 'types=observation']).payload).toEqual({ types: 'observation' });
    expect(parseOk(['get_notifications', 'types=observation']).payload).toEqual({ types: 'observation' });
  });

  test('notification commands reject types the server does not emit', () => {
    const expectedTypes = NOTIFICATION_TYPE_ENUM.join(', ');
    for (const command of ['get_notifications', 'notifications']) {
      for (const removedType of ['faction', 'friend', 'forum']) {
        expect(parseArgs([command, `types=${removedType}`])).toEqual({
          ok: false,
          errors: [
            {
              field: 'types',
              message: `Invalid value "${removedType}" for "types". Expected one of: ${expectedTypes}`,
              code: 'invalid_enum',
            },
          ],
        });
      }
    }
  });

  test('notification commands retain valid multi-type filters', () => {
    for (const command of ['get_notifications', 'notifications']) {
      const { payload } = parseOk([command, 'types=chat,market']);
      const typed = convertPayloadTypes(payload, command);
      expect(applyPayloadTransforms(command, typed)).toEqual({ types: ['chat', 'market'] });
    }
  });

  test('GET notifications accepts limit/clear/types without unknown_field errors', () => {
    const { payload } = parseOk(['notifications', 'limit=10', 'clear=false', 'types=chat']);
    expect(payload).toEqual({
      limit: '10',
      clear: 'false',
      types: 'chat',
    });
    const typed = convertPayloadTypes(payload, 'notifications');
    expect(applyPayloadTransforms('notifications', typed)).toEqual({
      limit: 10,
      clear: false,
      types: ['chat'],
    });
  });

  test('payload transforms do not mutate the original payload', () => {
    const original = { types: 'chat, combat', limit: 10, clear: false };
    const result = applyPayloadTransforms('get_notifications', original);

    expect(result).toEqual({
      types: ['chat', 'combat'],
      limit: 10,
      clear: false,
    });
    expect(original).toEqual({ types: 'chat, combat', limit: 10, clear: false });
    expect(result).not.toBe(original);
  });

  test('leaves non-numeric string in numeric field as string', () => {
    const result = convertPayloadTypes({ quantity: 'abc' }, 'sell');
    expect(result.quantity).toBe('abc');
  });

  test('uses generated command schema for command-specific numeric fields', () => {
    const result = convertPayloadTypes({ tier: '3', page_size: '10' }, 'catalog');
    expect(result.tier).toBe(3);
    expect(result.page_size).toBe(10);
  });
});

describe('removed storage command names', () => {
  const removedStorageCommands = [
    'view_storage',
    'view_faction_storage',
    'deposit_items',
    'withdraw_items',
    'send_gift',
  ];

  test('legacy storage command names are not bundled curated commands', () => {
    for (const command of removedStorageCommands) {
      expect(BUNDLED_COMMAND_REGISTRY.commands).not.toHaveProperty(command);
      expect(BUNDLED_COMMAND_REGISTRY.allCommands).not.toHaveProperty(command);
    }
  });

  test('storage flat commands are group-only and not top-level', () => {
    for (const command of ['storage_view', 'storage_deposit', 'storage_withdraw', 'storage_loot', 'storage_jettison']) {
      expect(BUNDLED_COMMAND_REGISTRY.commands).not.toHaveProperty(command);
      expect(BUNDLED_COMMAND_REGISTRY.allCommands).not.toHaveProperty(command);
      expect(COMMANDS).toHaveProperty(command);
    }
    expect(BUNDLED_COMMAND_REGISTRY.allCommands.storage).toBeDefined();
    expect(BUNDLED_COMMAND_REGISTRY.commandGroups.storage?.actions.view?.command).toBe('storage_view');
  });
});

describe('command metadata', () => {
  test('get_cargo display-only fields are stripped before API calls', () => {
    const config = BUNDLED_COMMAND_REGISTRY.commands.get_cargo;
    if (!config) {
      throw new Error('get_cargo command metadata is missing');
    }

    expect(config.clientOnlyFields).toEqual(expect.arrayContaining(['top', 'show_empty', 'items']));
    expect(config.aliases).toMatchObject({ limit: 'top' });
  });

  test('storage view filters are client-only metadata', () => {
    const config = BUNDLED_COMMAND_REGISTRY.commandGroups.storage?.actions.view?.config;
    if (!config) {
      throw new Error('storage_view command metadata is missing');
    }

    expect(config.clientOnlyFields).toEqual(expect.arrayContaining(['search', 'items', 'item_id']));
    expect(config.aliases).toMatchObject({
      item: 'item_id',
    });
    expect(config.route).toMatchObject({ tool: 'spacemolt_storage', action: 'view' });
    expect(config.schema?.action).toBeUndefined();
  });

  test('view_market search filter is client-only metadata', () => {
    const config = BUNDLED_COMMAND_REGISTRY.commandGroups.market?.actions.view?.config;
    if (!config) {
      throw new Error('market view command metadata is missing');
    }

    expect(config.clientOnlyFields).toEqual(expect.arrayContaining(['search']));
  });

  test('removed alliance alias is not registered as a command', () => {
    expect(COMMANDS).not.toHaveProperty('faction_set_ally');
    expect(BUNDLED_COMMAND_REGISTRY.commands).not.toHaveProperty('faction_set_ally');
  });

  test('flat grouped command tokens parse raw but are absent from bundled command registry', () => {
    expect(parseArgs(['faction_info'])).toEqual({ ok: true, command: 'faction_info', payload: {} });
    expect(BUNDLED_COMMAND_REGISTRY.commands.faction_info).toBeUndefined();
    expect(parseArgs(['faction_personnel'])).toEqual({ ok: true, command: 'faction_personnel', payload: {} });
    expect(BUNDLED_COMMAND_REGISTRY.commands.faction_personnel).toBeUndefined();
  });
});

describe('normalizeParsedPayload', () => {
  test('navigation aliases are sent as id/text', () => {
    expect(normalizeParsedPayload('travel', { target_poi: 'sol_asteroid_belt' })).toEqual({
      id: 'sol_asteroid_belt',
    });
    expect(normalizeParsedPayload('jump', { target_system: 'alpha' })).toEqual({ id: 'alpha' });
    expect(normalizeParsedPayload('search_systems', { query: 'sol' })).toEqual({ text: 'sol' });
  });

  test('chat keeps friendly channel but sends target', () => {
    expect(normalizeParsedPayload('chat', { channel: 'local', content: 'hello' })).toEqual({
      target: 'local',
      content: 'hello',
    });
  });

  test('reload uses canonical id and target fields', () => {
    expect(normalizeParsedPayload('reload', { weapon_instance_id: 'weapon_1', ammo_item_id: 'ammo_light' })).toEqual({
      id: 'weapon_1',
      target: 'ammo_light',
    });
  });

  test('reload weapons entries keep inner weapon and ammo keys', () => {
    expect(
      normalizeParsedPayload('reload', {
        weapons: [{ weapon_instance_id: 'weapon-1', ammo_item_id: 'ammo_light' }],
      }),
    ).toEqual({
      weapons: [{ weapon_instance_id: 'weapon-1', ammo_item_id: 'ammo_light' }],
    });
    expect(idKindForCommandField('reload', 'weapons')).toBeUndefined();
  });

  test('new feature command aliases normalize to API fields', () => {
    expect(normalizeInternalPayload('drone_name', { drone_id: 'drone_1', name: 'Scout One' })).toEqual({
      id: 'drone_1',
      text: 'Scout One',
    });
    expect(normalizeInternalPayload('drone_upload', { drone_id: 'drone_1', script: 'scan' })).toEqual({
      id: 'drone_1',
      text: 'scan',
    });
    expect(normalizeInternalPayload('battle_target', { target_id: 'player_1' })).toEqual({ id: 'player_1' });
    expect(normalizeInternalPayload('fleet_invite', { player_id: 'PlayerName' })).toEqual({ id: 'PlayerName' });
    expect(normalizeInternalPayload('note_delete', { note_id: 'note_1' })).toEqual({ target: 'note_1' });
    expect(normalizeInternalPayload('faction_personnel', { action: 'status' })).toEqual({
      personnel_action: 'status',
    });
    expect(normalizeInternalPayload('treat_personnel', { target: 'ally' })).toEqual({ id: 'ally' });
    expect(normalizeParsedPayload('treat_personnel', { target: 'ally' })).toEqual({ id: 'ally' });
    expect(normalizeInternalPayload('transfer_personnel', { target: 'ally' })).toEqual({ id: 'ally' });
    expect(normalizeParsedPayload('transfer_personnel', { target: 'ally', fit_crew: 2 })).toEqual({
      id: 'ally',
      fit_crew: 2,
    });
    const treatParsed = parseInternalOk(['treat_personnel', 'target=ally']);
    expect(treatParsed.payload.target).toBe('ally');
    expect(treatParsed.payload.id).toBeUndefined();
    expect(normalizeInternalPayload('treat_personnel', treatParsed.payload)).toEqual({ id: 'ally' });
    const transferParsed = parseInternalOk(['transfer_personnel', 'ally', 'fit_crew=2']);
    expect(transferParsed.payload.target).toBe('ally');
    expect(transferParsed.payload.id).toBeUndefined();
    expect(normalizeInternalPayload('transfer_personnel', transferParsed.payload)).toEqual({
      id: 'ally',
      fit_crew: '2',
    });
    expect(normalizeInternalPayload('faction_accept_invite', { faction_id: 'fac_1' })).toEqual({ id: 'fac_1' });
    expect(normalizeInternalPayload('faction_withdraw_invite', { player_id: 'PlayerName' })).toEqual({
      id: 'PlayerName',
    });
    // OpenAPI wire is id=tag, text=name; explicit aliases must not invert UX name/tag.
    expect(normalizeInternalPayload('faction_create', { name: 'Surveyors', tag: 'SMC1' })).toEqual({
      text: 'Surveyors',
      id: 'SMC1',
    });
    expect(normalizeInternalPayload('faction_create', { name: 'Surveyor Mining', tag: 'SMC1' })).toEqual({
      text: 'Surveyor Mining',
      id: 'SMC1',
    });
    expect(normalizeParsedPayload('scrap_ship', { ship_id: 'ship_1' })).toEqual({ id: 'ship_1' });
    expect(normalizeParsedPayload('get_empire_info', { empire_id: 'solarian' })).toEqual({ id: 'solarian' });
  });

  test('citizenship command aliases normalize to API fields', () => {
    expect(normalizeInternalPayload('citizenship_apply', { empire: 'solarian' })).toEqual({
      target: 'solarian',
    });
    expect(normalizeInternalPayload('citizenship_renounce', { empire: 'voidborn' })).toEqual({
      target: 'voidborn',
    });
    expect(normalizeInternalPayload('citizenship_withdraw', { empire: 'crimson' })).toEqual({
      target: 'crimson',
    });
    expect(normalizeInternalPayload('citizenship_list', { empire_id: 'nebula' })).toEqual({
      empire_id: 'nebula',
    });
  });
});

// =============================================================================
// parseArgs
// =============================================================================

describe('parseArgs - basic', () => {
  test('parses positional args for a command supplied by a registry snapshot', () => {
    const command = 'dynamic_parser_snapshot_test';
    expect(COMMANDS[command]).toBeUndefined();
    const registry = {
      commands: {
        [command]: {
          args: ['target_id', 'quantity'],
          required: ['target_id', 'quantity'],
          route: { tool: 'dynamic_parser', action: 'snapshot_test' },
          schema: {
            target_id: { type: 'string', positionalIndex: 0 },
            quantity: { type: 'integer', positionalIndex: 1 },
          },
        },
      },
    } satisfies Pick<CommandRegistrySnapshot, 'commands'>;

    const { payload } = parseOk([command, 'ship_123', '7'], { registry });

    expect(payload).toEqual({ target_id: 'ship_123', quantity: '7' });
  });

  test('no-arg command', () => {
    const { command, payload } = parseOk(['mine']);
    expect(command).toBe('mine');
    expect(payload).toEqual({});
  });

  test('single positional arg', () => {
    const { command, payload } = parseOk(['travel', 'sol_asteroid_belt']);
    expect(command).toBe('travel');
    expect(payload.target_poi).toBe('sol_asteroid_belt');
  });

  test('key=value arg', () => {
    const { command, payload } = parseOk(['travel', 'target_poi=sol_earth']);
    expect(command).toBe('travel');
    expect(payload.target_poi).toBe('sol_earth');
  });

  test('multiple positional args', () => {
    const { command, payload } = parseOk(['sell', 'ore_iron', '50']);
    expect(command).toBe('sell');
    expect(payload.item_id).toBe('ore_iron');
    expect(payload.quantity).toBe('50');
  });

  test('mixed positional and key=value args', () => {
    const { payload } = parseOk(['sell', 'ore_iron', '50', 'auto_list=true']);
    expect(payload.item_id).toBe('ore_iron');
    expect(payload.quantity).toBe('50');
    expect(payload.auto_list).toBe('true');
  });

  test('extra key=value not in arg list is parsed when present in command schema', () => {
    const { payload } = parseOk(['buy', 'ore_iron', 'deliver_to=cargo']);
    expect(payload.item_id).toBe('ore_iron');
    expect(payload.deliver_to).toBe('cargo');
  });

  test('--flag value args use command field names', () => {
    const { payload } = parseOk(['sell', '--item-id', 'ore_iron', '--quantity', '50']);
    expect(payload.item_id).toBe('ore_iron');
    expect(payload.quantity).toBe('50');
  });

  test('--flag=value args normalize dashes to underscores', () => {
    const { payload } = parseOk(['travel', '--target-poi=sol_earth']);
    expect(payload.target_poi).toBe('sol_earth');
  });

  test('boolean CLI flags default to true without consuming the next positional arg', () => {
    const { payload } = parseOk(['sell', '--auto-list', 'ore_iron', '50']);
    expect(payload.auto_list).toBe('true');
    expect(payload.item_id).toBe('ore_iron');
    expect(payload.quantity).toBe('50');
  });

  test('boolean CLI flags consume separated true and false values', () => {
    const enabled = parseOk(['sell', '--auto-list', 'true', 'ore_iron', '50']);
    expect(enabled.payload.auto_list).toBe('true');
    expect(enabled.payload.item_id).toBe('ore_iron');
    expect(enabled.payload.quantity).toBe('50');

    const disabled = parseOk(['sell', '--auto-list', 'false', 'ore_iron', '50']);
    expect(disabled.payload.auto_list).toBe('false');
    expect(disabled.payload.item_id).toBe('ore_iron');
    expect(disabled.payload.quantity).toBe('50');
  });

  test('nullable boolean CLI flags default to true without consuming the next positional arg', () => {
    const { payload } = parseOk(['union_probe', '--enabled', 'probe-target'], {
      registry: unionSchemaRegistry,
    });
    expect(payload.enabled).toBe('true');
    expect(payload.structured).toBe('probe-target');
  });

  test('nullable boolean CLI flags consume separated boolean values', () => {
    const { payload } = parseOk(['union_probe', '--enabled', 'false', 'probe-target'], {
      registry: unionSchemaRegistry,
    });
    expect(payload.enabled).toBe('false');
    expect(payload.structured).toBe('probe-target');
  });

  test('unknown CLI flags are structured parser errors with suggestions', () => {
    const result = parseArgs(['sell', '--quanity', '50']);
    expect(result).toEqual({
      ok: false,
      errors: [
        {
          field: 'quanity',
          message:
            'Unknown field "quanity" for "sell". Did you mean "quantity"? Use --allow-unknown or --raw to pass it through.',
          code: 'unknown_field',
        },
      ],
    });
  });

  test('allowUnknown passes unknown CLI flags through', () => {
    const { payload } = parseOk(['buy', '--delivery-mode', 'fast'], { allowUnknown: true });
    expect(payload.delivery_mode).toBe('fast');
  });

  test('unknown fields are structured parser errors with suggestions', () => {
    const result = parseArgs(['sell', 'ore_iron', 'quanity=50']);
    expect(result).toEqual({
      ok: false,
      errors: [
        {
          field: 'quanity',
          message:
            'Unknown field "quanity" for "sell". Did you mean "quantity"? Use --allow-unknown or --raw to pass it through.',
          code: 'unknown_field',
        },
      ],
    });
  });

  test('schema validation errors are structured parser errors', () => {
    const result = parseArgs(['cloak', 'flase']);
    expect(result).toEqual({
      ok: false,
      errors: [
        {
          field: 'enable',
          message: 'Parameter "enable" must be a boolean, but received "flase". Did you mean "false"?',
          code: 'invalid_boolean',
        },
      ],
    });
  });

  test('schema validation integer errors name the parameter, expected type, and received value', () => {
    const result = parseArgs(['sell', 'ore_iron', 'quantity=lots']);
    expect(result).toEqual({
      ok: false,
      errors: [
        {
          field: 'quantity',
          message: 'Parameter "quantity" must be an integer, but received "lots".',
          code: 'invalid_integer',
        },
      ],
    });
  });
});

describe('dry-run previews', () => {
  test('local preview normalizes route and payload without sending a request', () => {
    const response = createDryRunResponse('scrap_ship', { id: 'ship_1' });
    expect(response.structuredContent?.server_request_sent).toBe(false);
    expect(response.structuredContent?.url).toContain('/api/v2/spacemolt_ship/scrap_ship');
    expect(response.structuredContent?.payload).toEqual({ id: 'ship_1' });
  });

  test('buy and sell dry-run notes do not charge an auto_list listing fee', () => {
    const sell = createDryRunResponse('sell', { item_id: 'ore_iron', quantity: 1, auto_list: true });
    const buy = createDryRunResponse('buy', { item_id: 'ore_iron', quantity: 1, auto_list: true });
    const sellNotes = sell.structuredContent?.notes;
    const buyNotes = buy.structuredContent?.notes;
    expect(sellNotes).toEqual([
      'Sells cargo from your active ship.',
      'auto_list=true may create a player sell order for unsold quantity at the average fill price and pays no listing fee.',
    ]);
    expect(buyNotes).toEqual([
      'Buys from the current market.',
      'auto_list=true may create a buy order for unfilled quantity. It pays no listing fee and escrows sales tax or the station market fee.',
      'Use a quantity to allow server-side market estimate_purchase preview.',
    ]);
  });

  test('dry-run payload line keeps integers above 2^53', () => {
    const reward = 9007199254740993n;
    const response = createDryRunResponse('scrap_ship', { id: 'ship_1', base_reward: reward });
    const payload = response.structuredContent?.payload as { base_reward?: unknown };
    expect(payload.base_reward).toBe(reward);
    expect(String(response.result)).toContain('9007199254740993');
    expect(String(response.result)).not.toContain('9007199254740992');
    expect(String(response.result)).toContain('"base_reward":9007199254740993');
  });

  test('rootPath command previews the standalone root endpoint', () => {
    const response = createDryRunResponse('get_mobile_base', {});

    expect(response.structuredContent?.server_request_sent).toBe(false);
    expect(response.structuredContent?.url).toBe('https://game.spacemolt.com/wheres-mobile-base');
    expect(response.result).toContain('GET https://game.spacemolt.com/wheres-mobile-base');
  });

  test('catalog_dump dry-run previews GET /api/catalog.json', () => {
    const response = createDryRunResponse('catalog_dump', {});

    expect(response.structuredContent?.server_request_sent).toBe(false);
    expect(response.structuredContent?.method).toBe('GET');
    expect(response.structuredContent?.url).toBe('https://game.spacemolt.com/api/catalog.json');
    expect(response.result).toContain('GET https://game.spacemolt.com/api/catalog.json');
  });

  test('player_profile previews the public path-param endpoint', () => {
    const response = createDryRunResponse('player_profile', { name: 'Arbiter47' });

    expect(response.structuredContent?.server_request_sent).toBe(false);
    expect(response.structuredContent?.method).toBe('GET');
    expect(response.structuredContent?.url).toBe('https://game.spacemolt.com/api/players/Arbiter47');
    expect(response.structuredContent?.payload).toEqual({});
    expect(response.result).toContain('GET https://game.spacemolt.com/api/players/Arbiter47');
  });

  test('faction_profile encodes path params and strips them from residual payload', () => {
    const response = createDryRunResponse('faction_profile', { tag: 'NO/IR' });

    expect(response.structuredContent?.url).toBe('https://game.spacemolt.com/api/factions/NO%2FIR');
    expect(response.structuredContent?.payload).toEqual({});
  });

  test('list_battles dry-run previews GET /api/battles and shapes the query payload', () => {
    const raw = { captured: false, category: 'pirate ', search: '  ', limit: 20, offset: 0 };
    const response = createDryRunResponse('list_battles', raw);

    expect(raw).toEqual({ captured: false, category: 'pirate ', search: '  ', limit: 20, offset: 0 });
    expect(response.structuredContent?.server_request_sent).toBe(false);
    expect(response.structuredContent?.method).toBe('GET');
    expect(response.structuredContent?.url).toBe('https://game.spacemolt.com/api/battles');
    expect(response.structuredContent?.payload).toEqual({ category: 'pirate', limit: 20, offset: 0 });
    expect(response.structuredContent?.payload).not.toHaveProperty('captured');
    expect(response.structuredContent?.payload).not.toHaveProperty('search');
    expect(String(response.result)).toContain('GET https://game.spacemolt.com/api/battles');
    expect(String(response.result)).not.toContain('?');

    const cased = createDryRunResponse('list_battles', { category: 'PVP', captured: 'true' });
    expect(cased.structuredContent?.url).toBe('https://game.spacemolt.com/api/battles');
    expect(cased.structuredContent?.payload).toEqual({ category: 'PVP' });

    const systemFilter = createDryRunResponse('list_battles', { system: ' SoL ', captured: false, search: '  ' });
    expect(systemFilter.structuredContent?.payload).toEqual({ system: 'SoL' });
    expect(systemFilter.structuredContent?.payload).not.toHaveProperty('search');
    expect(systemFilter.structuredContent?.payload).not.toHaveProperty('captured');
  });

  test('player_profile dry-run without name returns missing path parameter error', () => {
    const response = createDryRunResponse('player_profile', {});

    expect(response.error).toEqual({
      code: 'missing_path_parameter',
      message: 'Missing path parameter: name',
    });
    expect(response.structuredContent?.server_request_sent).toBe(false);
  });

  test('get_player_profile takes one username token and does not accept name', () => {
    const quoted = parseArgs(['get_player_profile', 'Vex Caldera']);
    expect(quoted.ok).toBe(true);
    if (!quoted.ok) throw new Error(quoted.errors.map((error) => error.message).join('; '));
    expect(quoted.payload).toEqual({ username: 'Vex Caldera' });
    expect(quoted.payload.username).not.toBe('vex caldera');

    const split = parseArgs(['get_player_profile', 'Vex', 'Caldera']);
    expect(split.ok).toBe(true);
    if (!split.ok) throw new Error(split.errors.map((error) => error.message).join('; '));
    expect(split.payload.username).toBe('Vex');
    expect(split.payload.username).not.toBe('Vex Caldera');

    const missing = parseArgs(['get_player_profile']);
    expect(missing.ok).toBe(true);
    if (!missing.ok) throw new Error(missing.errors.map((error) => error.message).join('; '));
    expect(validateRequiredArgs(missing.command, missing.payload)).toBe('username');

    const publicProfile = parseArgs(['player_profile', 'Arbiter47']);
    expect(publicProfile.ok).toBe(true);
    if (!publicProfile.ok) throw new Error(publicProfile.errors.map((error) => error.message).join('; '));
    expect(publicProfile.payload).toEqual({ name: 'Arbiter47' });

    const named = parseArgs(['get_player_profile', 'name=Vex Caldera']);
    expect(named.ok).toBe(false);
    if (named.ok) throw new Error('expected name= to be rejected');
    expect(named.errors[0]).toMatchObject({ field: 'name', code: 'unknown_field' });
  });

  test('faction_build previews the faction facility build endpoint', () => {
    const response = createDryRunResponse('faction_build', { facility_type: 'ore_refinery' });
    expect(response.structuredContent?.server_request_sent).toBe(false);
    expect(response.structuredContent?.url).toContain('/api/v2/spacemolt_facility/faction_build');
    expect(response.structuredContent?.payload).toEqual({ facility_type: 'ore_refinery' });
  });

  test('facility_build preview documents that build accepts faction facility types', () => {
    const response = createDryRunResponse('facility_build', { facility_type: 'faction_lockbox' });

    expect(response.structuredContent?.url).toContain('/api/v2/spacemolt_facility/build');
    expect(response.result).toContain('faction facility types are accepted');
    expect(response.result).not.toContain('player facility');
  });

  test('buy with quantity uses the server estimate endpoint as its preview', () => {
    expect(getServerPreviewCommand('buy', { item_id: 'ore_iron', quantity: 50 })).toBe('market_estimate_purchase');
    expect(getServerPreviewCommand('buy', { item_id: 'ore_iron' })).toBeNull();
    const preview = createDryRunResponse('market_estimate_purchase', { item_id: 'fuel', quantity: 10 });
    expect(preview.structuredContent?.command).toBe('market_estimate_purchase');
    expect(String(preview.structuredContent?.url)).toContain('/api/v2/spacemolt_market/estimate_purchase');
  });

  test('refuel dry-run notes explain station top-off quantity semantics', () => {
    const response = createDryRunResponse('refuel', { quantity: 3 });

    expect(response.result).toContain('Station credit refueling ignores quantity and fills the tank to full.');
    expect(response.result).toContain('quantity applies only to fuel cells or ship-to-ship transfers.');
  });

  test('self_destruct dry-run notes name home base or empire home and a refused home base', () => {
    const response = createDryRunResponse('self_destruct', {});
    const note = `Destroys your active ship, creates a wreck, and respawns you at your home base (or empire home). ${REFUSED_HOME_BASE_RESPAWN_HELP}`;

    expect(response.error).toBeUndefined();
    expect(response.structuredContent?.server_request_sent).toBe(false);
    expect(response.structuredContent?.notes).toEqual([note]);
    expect(response.result).toContain(note);
    expect(response.result).toContain('home base (or empire home)');
    expect(response.result).toContain('an embargo, a ban, or a private station you no longer have access to');
    expect(response.result).toContain("your empire's home station");
    expect(response.result).toContain('Emergency Warp Stabilizer jump home');
    expect(response.result).toContain('does not choose the station and does not refuse the call');
    expect(response.result).not.toContain('respawns you at your home base.');
    expect(response.result).not.toContain('respawn at home station');
    expect(response.result).not.toContain('emergency_warp_stabilizer');
  });
});

describe('parseArgs - rest args', () => {
  test('rest arg captures all remaining tokens for non-chat commands', () => {
    const { command, payload } = parseInternalOk(['captains_log_add', 'hello', 'world', 'how', 'are', 'you']);
    expect(command).toBe('captains_log_add');
    expect(payload.entry).toBe('hello world how are you');
  });

  test('chat rest arg with single word', () => {
    const { payload } = parseOk(['chat', 'faction', 'hello']);
    expect(payload.channel).toBe('faction');
    expect(payload.content).toBe('hello');
  });

  test('chat positional message accepts one quoted argument', () => {
    const { payload } = parseOk(['chat', 'local', 'hello world']);
    expect(payload.channel).toBe('local');
    expect(payload.content).toBe('hello world');
  });

  test('chat positional message rejects multiple unquoted arguments', () => {
    const result = parseArgs(['chat', 'local', 'hello', 'world']);
    expect(result).toEqual({
      ok: false,
      errors: [
        {
          field: 'content',
          message: 'Chat message must be quoted or passed with --content.',
          code: 'ambiguous_chat_content',
        },
      ],
    });
  });

  test('chat --content rejects trailing unquoted message tokens', () => {
    const result = parseArgs(['chat', 'local', '--content', 'hello', 'world']);
    expect(result).toEqual({
      ok: false,
      errors: [
        {
          field: 'content',
          message: 'Chat message must be quoted or passed with --content.',
          code: 'ambiguous_chat_content',
        },
      ],
    });
  });

  test('chat --content accepts one quoted argument', () => {
    const { payload } = parseOk(['chat', 'local', '--content', 'hello world']);
    expect(payload.channel).toBe('local');
    expect(payload.content).toBe('hello world');
  });

  test('private chat positional form treats target and content as separate arguments', () => {
    const { payload } = parseOk(['chat', 'private', 'Vex Nebulon', 'Hello, wanted to reach out about the intel pact.']);
    expect(payload.channel).toBe('private');
    expect(payload.target_id).toBe('Vex Nebulon');
    expect(payload.content).toBe('Hello, wanted to reach out about the intel pact.');
  });

  test('private chat positional form requires message content', () => {
    const result = parseArgs(['chat', 'private', 'Vex Nebulon']);
    expect(result).toEqual({
      ok: false,
      errors: [
        {
          field: 'content',
          message:
            'Private chat requires both a target and message. Use: spacemolt chat private "Player Name" "Message"',
          code: 'missing_private_chat_content',
        },
      ],
    });
  });

  test('private chat rejects split --target-id values before --content', () => {
    const result = parseArgs(['chat', 'private', '--target-id', 'Vex', 'Nebulon', '--content', 'Hello']);
    expect(result).toEqual({
      ok: false,
      errors: [
        {
          field: 'target_id',
          message:
            'Ambiguous private chat target "Vex Nebulon". Quote multi-word player names, or use: spacemolt chat private "Player Name" "Message"',
          code: 'ambiguous_private_chat_target',
        },
      ],
    });
  });

  test('private chat rejects unquoted positional message after a quoted target', () => {
    const result = parseArgs(['chat', 'private', 'Vex Nebulon', 'Hello', 'there']);
    expect(result).toEqual({
      ok: false,
      errors: [
        {
          field: 'content',
          message: 'Chat message must be quoted or passed with --content.',
          code: 'ambiguous_chat_content',
        },
      ],
    });
  });

  test('rest arg via all key=value', () => {
    const { payload } = parseOk(['chat', 'channel=system', 'content=this is a message']);
    expect(payload.channel).toBe('system');
    expect(payload.content).toBe('this is a message');
  });

  test('rest arg captures free text containing equals signs', () => {
    const { payload } = parseOk(['chat', 'local', 'test with key=value pair']);
    expect(payload.channel).toBe('local');
    expect(payload.content).toBe('test with key=value pair');
  });

  test('rest arg at first position captures free text containing equals signs', () => {
    const { payload } = parseInternalOk(['captains_log_add', 'test with key=value in text']);
    expect(payload.entry).toBe('test with key=value in text');
  });

  test('rest arg after a positional captures free text containing equals signs', () => {
    const { payload } = parseInternalOk(['note_create', 'test-title', 'body with key=value text']);
    expect(payload.title).toBe('test-title');
    expect(payload.content).toBe('body with key=value text');
  });

  test('petition message captures free text containing equals signs', () => {
    const { payload } = parseOk(['petition', 'solarian', 'message with key=value text']);
    expect(payload.empire_id).toBe('solarian');
    expect(payload.message).toBe('message with key=value text');
  });
});

describe('parseArgs - tightened semantics', () => {
  test('-- terminator stops flag parsing but chat still requires one message token', () => {
    const result = parseArgs(['chat', 'local', '--', '--flag-like-message', 'hello']);
    expect(result).toEqual({
      ok: false,
      errors: [
        {
          field: 'content',
          message: 'Chat message must be quoted or passed with --content.',
          code: 'ambiguous_chat_content',
        },
      ],
    });
  });

  test('-- terminator handles empty after it', () => {
    const { command, payload } = parseOk(['mine', '--']);
    expect(command).toBe('mine');
    expect(payload).toEqual({});
  });

  test('repeated flags aggregate into arrays', () => {
    const { payload } = parseOk(['buy', '--item-id', 'ore_iron', '--item-id', 'ore_copper'], { allowUnknown: true });
    expect(payload.item_id).toEqual(['ore_iron', 'ore_copper']);
  });

  test('repeated flags with values and mixed formats', () => {
    const { payload } = parseOk(['buy', '--item-id=ore_iron', '--item-id=ore_copper'], { allowUnknown: true });
    expect(payload.item_id).toEqual(['ore_iron', 'ore_copper']);
  });

  test('@file resolves to file contents', () => {
    const tmpFile = path.join(os.tmpdir(), `spacemolt_test_${Date.now()}.txt`);
    fs.writeFileSync(tmpFile, 'hello from file payload', 'utf-8');
    try {
      const { payload } = parseOk(['chat', 'local', `@${tmpFile}`]);
      expect(payload.content).toBe('hello from file payload');
    } finally {
      if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
    }
  });

  test('@file missing file returns validation error', () => {
    const missingFile = path.join(os.tmpdir(), `spacemolt_missing_${Date.now()}.txt`);
    const result = parseArgs(['chat', 'local', `@${missingFile}`]);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors?.[0]?.code).toBe('file_read_error');
      expect(result.errors?.[0]?.message).toContain('Could not read file');
    }
  });

  test('parseArgs resolves @file values through an injected resolver', () => {
    const command = 'note_dynamic';
    const seenFiles: string[] = [];
    const registry = {
      commands: {
        [command]: {
          args: ['body'],
          required: ['body'],
          route: { tool: 'notes', action: 'create' },
          schema: {
            body: { type: 'string', positionalIndex: 0 },
          },
        },
      },
    } satisfies Pick<CommandRegistrySnapshot, 'commands'>;

    const { payload } = parseOk([command, '@note.txt'], {
      registry,
      resolveFile(filePath) {
        seenFiles.push(filePath);
        return { ok: true, value: 'from injected resolver' };
      },
    });

    expect(seenFiles).toEqual(['note.txt']);
    expect(payload.body).toBe('from injected resolver');
  });

  test('parseArgs reports injected file resolver failures as structured errors', () => {
    const command = 'note_dynamic';
    const registry = {
      commands: {
        [command]: {
          args: ['body'],
          required: ['body'],
          route: { tool: 'notes', action: 'create' },
          schema: {
            body: { type: 'string', positionalIndex: 0 },
          },
        },
      },
    } satisfies Pick<CommandRegistrySnapshot, 'commands'>;
    const args = [command, '@note.txt'];

    const result = parseArgs(args, {
      registry,
      resolveFile() {
        return { ok: false, error: 'synthetic missing file' };
      },
    });

    expect(result).toEqual({
      ok: false,
      errors: [{ field: 'body', message: 'synthetic missing file', code: 'file_read_error' }],
    });
  });

  test('--payload-json parses and merges JSON object', () => {
    const { payload } = parseOk(['buy', '--payload-json', '{"item_id": "ore_iron", "quantity": 10}']);
    expect(payload.item_id).toBe('ore_iron');
    expect(payload.quantity).toBe(10);
  });

  test('--payload-json over-writes other flags', () => {
    const { payload } = parseOk(['buy', '--item-id', 'ore_copper', '--payload-json', '{"item_id": "ore_iron"}']);
    expect(payload.item_id).toBe('ore_iron');
  });

  test('--payload-json parses JSON from @file', () => {
    const tmpFile = path.join(os.tmpdir(), `spacemolt_json_${Date.now()}.json`);
    fs.writeFileSync(tmpFile, '{"item_id": "ore_gold", "quantity": 100}', 'utf-8');
    try {
      const { payload } = parseOk(['buy', '--payload-json', `@${tmpFile}`]);
      expect(payload.item_id).toBe('ore_gold');
      expect(payload.quantity).toBe(100);
    } finally {
      if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
    }
  });

  test('--payload-json invalid JSON returns validation error', () => {
    const result = parseArgs(['buy', '--payload-json', '{invalid_json}']);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors?.[0]?.field).toBe('payload_json');
      expect(result.errors?.[0]?.code).toBe('invalid_field_type');
      expect(result.errors?.[0]?.message).toContain('Failed to parse --payload-json');
    }
  });

  test('--payload-json non-object JSON returns validation error', () => {
    const result = parseArgs(['buy', '--payload-json', '"just a string"']);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors?.[0]?.field).toBe('payload_json');
      expect(result.errors?.[0]?.code).toBe('invalid_field_type');
      expect(result.errors?.[0]?.message).toContain('value must be a JSON object');
    }
  });
});

describe('parseArgs - new and fixed commands (v0.8.0)', () => {
  test('trade_offer uses credits not offer_credits', () => {
    const { payload } = parseInternalOk(['trade_offer', 'player123', '500']);
    expect(payload.target_id).toBe('player123');
    expect(payload.credits).toBe('500');
    expect(payload.offer_credits).toBeUndefined();
    expect(payload.request_credits).toBeUndefined();
  });

  test('craft uses quantity not count', () => {
    const { payload } = parseOk(['craft', 'refine_steel', '5']);
    expect(payload.recipe_id).toBe('refine_steel');
    expect(payload.quantity).toBe('5');
    expect(payload.count).toBeUndefined();
  });

  test('craft accepts queued production options and bulk jobs JSON', () => {
    expect(parseOk(['craft']).payload).toEqual({});

    expect(parseOk(['craft', 'job_id=job-1']).payload).toEqual({ job_id: 'job-1' });
    expect(parseOk(['craft', 'job_id=job-1', 'deliver_to=faction:Workshop']).payload).toEqual({
      job_id: 'job-1',
      deliver_to: 'faction:Workshop',
    });

    const cancelManyPayload = convertPayloadTypes(parseOk(['craft', 'job_ids=["job-1","job-2"]']).payload, 'craft');
    expect(cancelManyPayload).toEqual({ job_ids: ['job-1', 'job-2'] });

    const quoted = parseOk(['craft', 'basic_iron_smelting', '50', 'dry_run=true', 'preset=cheap']);
    const quotedPayload = convertPayloadTypes(normalizeParsedPayload('craft', quoted.payload), 'craft');
    expect(quotedPayload).toEqual({
      id: 'basic_iron_smelting',
      quantity: 50,
      dry_run: true,
      preset: 'cheap',
    });

    const preferOwn = parseOk(['craft', 'basic_iron_smelting', '10', 'preset=prefer_own']);
    const preferOwnPayload = convertPayloadTypes(normalizeParsedPayload('craft', preferOwn.payload), 'craft');
    expect(preferOwnPayload).toEqual({
      id: 'basic_iron_smelting',
      quantity: 10,
      preset: 'prefer_own',
    });

    const bulk = parseOk([
      'craft',
      'jobs=[{"recipe_id":"basic_iron_smelting","quantity":100},{"recipe_id":"basic_copper_processing","quantity":50}]',
    ]);
    const bulkPayload = convertPayloadTypes(normalizeParsedPayload('craft', bulk.payload), 'craft');
    expect(bulkPayload).toEqual({
      jobs: [
        { recipe_id: 'basic_iron_smelting', quantity: 100 },
        { recipe_id: 'basic_copper_processing', quantity: 50 },
      ],
    });
  });

  test('reservedRoutingActionError rejects any action key on craft and recycle', () => {
    expect(reservedRoutingActionError('buy', { action: 'queue' })).toBeUndefined();
    expect(reservedRoutingActionError('craft', { id: 'iron_plates' })).toBeUndefined();
    expect(reservedRoutingActionError('craft', { action: 'queue' })).toEqual({
      field: 'action',
      code: 'reserved_routing_field',
      message:
        'To list queued crafting jobs, run "spacemolt craft" with no recipe. v2 reserves "action" for routing and does not accept it in the craft or recycle request body.',
    });
    const reservedMessage = reservedActionError().message;
    expect(reservedRoutingActionError('craft', { action: 'foo' })?.message).toBe(reservedMessage);
    expect(reservedRoutingActionError('recycle', { action: '' })?.message).toBe(reservedMessage);
    expect(reservedRoutingActionError('faction_personnel', { action: 'status' })).toBeUndefined();
  });

  test('craft and recycle reject leftover action without suggesting --allow-unknown', () => {
    const reservedMessage = reservedActionError().message;
    const cases: Array<{ args: string[]; options?: Parameters<typeof parseArgs>[1]; command: 'craft' | 'recycle' }> = [
      { args: ['craft', 'action=queue'], command: 'craft' },
      { args: ['craft', 'action=foo'], command: 'craft' },
      { args: ['craft', '--action=queue'], command: 'craft' },
      { args: ['craft', '--action', 'queue'], command: 'craft' },
      { args: ['craft', '--payload-json', '{"action":"queue"}'], command: 'craft' },
      { args: ['craft', 'action=queue'], options: { allowUnknown: true }, command: 'craft' },
      { args: ['recycle', 'action=queue'], command: 'recycle' },
      { args: ['recycle', 'action=foo'], command: 'recycle' },
      { args: ['recycle', '--action=queue'], command: 'recycle' },
      { args: ['recycle', '--action', 'queue'], command: 'recycle' },
      { args: ['recycle', '--payload-json', '{"action":"queue"}'], command: 'recycle' },
      { args: ['recycle', 'action=queue'], options: { allowUnknown: true }, command: 'recycle' },
      { args: ['craft', 'iron_plates', '10', 'action=queue'], command: 'craft' },
    ];

    for (const { args, options, command } of cases) {
      expectReservedRoutingAction(parseArgs(args, options), command);
    }

    expect(reservedMessage).toContain('spacemolt craft');
    expect(reservedMessage).toContain('craft or recycle request body');
    expect(reservedMessage).not.toContain('0.554.15');
  });

  test('craft accepts faction storage extension bucket destinations', () => {
    const parsed = parseOk(['craft', 'basic_iron_smelting', '50', 'deliver_to=faction:Workshop']);
    const payload = convertPayloadTypes(normalizeParsedPayload('craft', parsed.payload), 'craft');

    expect(payload).toEqual({
      id: 'basic_iron_smelting',
      quantity: 50,
      deliver_to: 'faction:Workshop',
    });
  });

  test('faction_build accepts bucket from changelog (faction storage extension source)', () => {
    const { payload } = parseInternalOk(['faction_build', 'deep_core_mine', 'bucket=BuildMat']);
    expect(payload).toEqual({ facility_type: 'deep_core_mine', bucket: 'BuildMat' });
  });

  test('faction_build keeps ranch species as a named field', () => {
    const named = parseInternalOk(['faction_build', 'wildlife_corral', 'species=ember_grazer']);
    expect(named.payload).toEqual({ facility_type: 'wildlife_corral', species: 'ember_grazer' });

    const positional = parseInternalOk(['faction_build', 'wildlife_corral', 'ember_grazer']);
    expect(positional.payload).toEqual({ facility_type: 'wildlife_corral', bucket: 'ember_grazer' });
    expect(positional.payload.species).toBeUndefined();
  });

  test('facility ranch calls leave facility_id optional', () => {
    const status = parseInternalOk(['facility_ranch_status']);
    expect(status.payload).toEqual({});
    const statusWithId = parseInternalOk(['facility_ranch_status', 'ranch-1']);
    expect(statusWithId.payload).toEqual({ facility_id: 'ranch-1' });

    const cull = parseInternalOk(['facility_ranch_set_cull', '0']);
    expect(
      convertPayloadTypes(
        normalizeParsedPayload('facility_ranch_set_cull', cull.payload, internalCommandRegistry),
        'facility_ranch_set_cull',
        internalCommandRegistry,
      ),
    ).toEqual({ cull_target: 0 });

    const cullWithId = parseInternalOk(['facility_ranch_set_cull', '4', 'facility_id=ranch-1']);
    expect(
      convertPayloadTypes(
        normalizeParsedPayload('facility_ranch_set_cull', cullWithId.payload, internalCommandRegistry),
        'facility_ranch_set_cull',
        internalCommandRegistry,
      ),
    ).toEqual({ cull_target: 4, facility_id: 'ranch-1' });
  });

  test('faction_create_sell_order accepts bucket param (changelog feature)', () => {
    const { payload } = parseInternalOk(['faction_create_sell_order', 'steel_plate', '20', '12', 'bucket=Sales']);
    expect(payload.bucket).toBe('Sales');
    expect(payload.item_id).toBe('steel_plate');
  });

  test('craft accepts source param separate from deliver_to (changelog storage bucket split)', () => {
    const parsed = parseOk(['craft', 'refine_titanium', '5', 'source=storage', 'deliver_to=faction:Crafting']);
    const payload = normalizeParsedPayload('craft', parsed.payload);
    expect(payload.source).toBe('storage');
    expect(payload.deliver_to).toBe('faction:Crafting');
  });

  test('recycle accepts faction storage extension bucket destinations', () => {
    const parsed = parseOk(['recycle', 'basic_iron_smelting', '20', 'deliver_to=faction:Recycling']);
    const payload = convertPayloadTypes(normalizeParsedPayload('recycle', parsed.payload), 'recycle');
    expect(payload).toEqual({
      id: 'basic_iron_smelting',
      quantity: 20,
      deliver_to: 'faction:Recycling',
    });
  });

  test('recycle parses recipe positionals and bulk jobs JSON', () => {
    expect(parseOk(['recycle', 'job_id=job-1']).payload).toEqual({ job_id: 'job-1' });
    expect(parseOk(['recycle', 'job_id=job-1', 'deliver_to=faction:Scrap']).payload).toEqual({
      job_id: 'job-1',
      deliver_to: 'faction:Scrap',
    });

    const cancelManyPayload = convertPayloadTypes(parseOk(['recycle', 'job_ids=["job-1","job-2"]']).payload, 'recycle');
    expect(cancelManyPayload).toEqual({ job_ids: ['job-1', 'job-2'] });

    const single = parseOk(['recycle', 'basic_iron_smelting', '20', 'dry_run=true']);
    const singlePayload = convertPayloadTypes(normalizeParsedPayload('recycle', single.payload), 'recycle');
    expect(singlePayload).toEqual({
      id: 'basic_iron_smelting',
      quantity: 20,
      dry_run: true,
    });

    const bulk = parseOk([
      'recycle',
      'jobs=[{"recipe_id":"basic_iron_smelting","quantity":20},{"recipe_id":"basic_copper_processing","quantity":10}]',
    ]);
    const bulkPayload = convertPayloadTypes(normalizeParsedPayload('recycle', bulk.payload), 'recycle');
    expect(bulkPayload).toEqual({
      jobs: [
        { recipe_id: 'basic_iron_smelting', quantity: 20 },
        { recipe_id: 'basic_copper_processing', quantity: 10 },
      ],
    });
  });

  test('facility production commands parse natural positionals', () => {
    const add = parseInternalOk([
      'facility_job_add',
      'facility-1',
      'refine_steel',
      '12',
      'reverse',
      'deliver_to=faction',
    ]);
    expect(convertInternalPayloadTypes(add.payload, 'facility_job_add')).toEqual({
      facility_id: 'facility-1',
      recipe_id: 'refine_steel',
      quantity: 12,
      direction: 'reverse',
      deliver_to: 'faction',
    });

    expect(parseInternalOk(['facility_job_list', 'facility-1']).payload).toEqual({
      facility_id: 'facility-1',
    });

    expect(parseInternalOk(['facility_job_cancel', 'job-1']).payload).toEqual({
      job_id: 'job-1',
    });
    expect(
      convertInternalPayloadTypes(
        parseInternalOk(['facility_job_cancel', 'job_ids=["job-1","job-2"]']).payload,
        'facility_job_cancel',
      ),
    ).toEqual({
      job_ids: ['job-1', 'job-2'],
    });

    const reorder = parseInternalOk(['facility_job_reorder', 'facility-1', 'job-1', '3']);
    expect(convertInternalPayloadTypes(reorder.payload, 'facility_job_reorder')).toEqual({
      facility_id: 'facility-1',
      job_id: 'job-1',
      position: 3,
    });
    const reorderFirst = parseInternalOk(['facility_job_reorder', 'facility-1', 'job-1', '0']);
    expect(convertInternalPayloadTypes(reorderFirst.payload, 'facility_job_reorder')).toEqual({
      facility_id: 'facility-1',
      job_id: 'job-1',
      position: 0,
    });

    const price = parseInternalOk(['facility_set_output_price', 'facility-1', '25']);
    expect(convertInternalPayloadTypes(price.payload, 'facility_set_output_price')).toEqual({
      facility_id: 'facility-1',
      price: 25,
    });

    expect(parseInternalOk(['facility_set_access', 'facility-1', 'public']).payload).toEqual({
      facility_id: 'facility-1',
      access: 'public',
    });

    const turn = parseInternalOk(['facility_job_add', 'facility-1', 'refine_steel', '2', 'target=angle:90']);
    expect(convertInternalPayloadTypes(turn.payload, 'facility_job_add')).toEqual({
      facility_id: 'facility-1',
      recipe_id: 'refine_steel',
      quantity: 2,
      target: 'angle:90',
    });
    const zeroTurn = parseInternalOk(['facility_job_add', 'facility-1', 'refine_steel', '1', 'target=angle:0']);
    expect(convertInternalPayloadTypes(zeroTurn.payload, 'facility_job_add').target).toBe('angle:0');
    const wideTurn = parseInternalOk(['facility_job_add', 'facility-1', 'refine_steel', '1', 'target=angle:400']);
    expect(convertInternalPayloadTypes(wideTurn.payload, 'facility_job_add').target).toBe('angle:400');
    const poiMove = parseInternalOk(['facility_job_add', 'facility-1', 'other_recipe', '1', 'target=poi:belt']);
    expect(convertInternalPayloadTypes(poiMove.payload, 'facility_job_add').target).toBe('poi:belt');

    expect(parseInternalArgs(['facility_job_add', 'facility-1', 'refine_steel', '12', 'to_faction'])).toEqual({
      ok: false,
      errors: [
        {
          field: 'direction',
          message: 'Invalid value "to_faction" for "direction". Expected one of: forward, reverse',
          code: 'invalid_enum',
        },
      ],
    });
  });

  test('facility and station additions from v0.410 parse natural positionals', () => {
    const facilityName = parseInternalOk(['facility_set_name', 'facility-1', 'Frontier Smelter']);
    expect(facilityName.payload).toEqual({
      facility_id: 'facility-1',
      custom_name: 'Frontier Smelter',
    });

    const fractionalPrice = parseInternalOk(['facility_set_output_price', 'facility-1', '0.25']);
    expect(convertInternalPayloadTypes(fractionalPrice.payload, 'facility_set_output_price')).toEqual({
      facility_id: 'facility-1',
      price: 0.25,
    });

    expect(parseOk(['get_base_cost']).payload).toEqual({});
    expect(convertPayloadTypes(parseOk(['build_base', 'Aurora Freeport', 'true']).payload, 'build_base')).toEqual({
      name: 'Aurora Freeport',
      public_access: true,
    });
    expect(parseOk(['build_outpost', 'Aurora Cache']).payload).toEqual({
      name: 'Aurora Cache',
    });
    expect(parseOk(['found_gate_site', 'Long Reach', 'vega']).payload).toEqual({
      name: 'Long Reach',
      far_system: 'vega',
    });
    expect(parseInternalOk(['facility_set_gate_access', 'faction']).payload).toEqual({ access: 'faction' });
    expect(parseInternalOk(['facility_set_gate_power', 'auto']).payload).toEqual({ power: 'auto' });
    expect(validateInternalRequiredArgs('facility_set_gate_power', {})).toBe('power');
    expect(validateInternalRequiredArgs('facility_set_gate_power', { power: 'off' })).toBeNull();
    expect(
      convertInternalPayloadTypes(parseInternalOk(['facility_set_toll', '0']).payload, 'facility_set_toll'),
    ).toEqual({ price: 0 });
    expect(
      convertInternalPayloadTypes(parseInternalOk(['facility_set_toll', '1000001']).payload, 'facility_set_toll'),
    ).toEqual({ price: 1000001 });
    expect(validatePayloadAgainstSchema('facility_set_toll', { price: 1000001 }, internalCommandRegistry)).toEqual([]);
    expect(
      convertInternalPayloadTypes(parseInternalOk(['facility_set_rent', '1']).payload, 'facility_set_rent'),
    ).toEqual({
      level: 1,
    });
    expect(
      convertInternalPayloadTypes(parseInternalOk(['facility_set_rent', '4', '0']).payload, 'facility_set_rent'),
    ).toEqual({ level: 4, price: 0 });
    expect(
      convertInternalPayloadTypes(parseInternalOk(['facility_set_rent', '1', '50001']).payload, 'facility_set_rent'),
    ).toEqual({ level: 1, price: 50001 });
    expect(validatePayloadAgainstSchema('facility_set_rent', { level: 1 }, internalCommandRegistry)).toEqual([]);
    expect(
      validatePayloadAgainstSchema('facility_set_rent', { level: 1, price: 50001 }, internalCommandRegistry),
    ).toEqual([]);
    expect(validateInternalRequiredArgs('facility_set_rent', { level: 1 })).toBeNull();
    expect(validateInternalRequiredArgs('facility_set_rent', { level: 1, price: 0 })).toBeNull();
    expect(validateInternalRequiredArgs('facility_set_rent', { price: 0 })).toBe('level');
    expect(
      validatePayloadAgainstSchema('facility_set_gate_access', { access: 'faction' }, internalCommandRegistry),
    ).toEqual([]);
    expect(
      validatePayloadAgainstSchema('facility_set_gate_access', { access: 'allies' }, internalCommandRegistry).map(
        (error) => error.code,
      ),
    ).toEqual(['invalid_enum']);
    expect(validatePayloadAgainstSchema('facility_set_gate_power', { power: 'on' }, internalCommandRegistry)).toEqual(
      [],
    );
    expect(
      validatePayloadAgainstSchema('facility_set_gate_power', { power: 'closed' }, internalCommandRegistry).map(
        (error) => error.code,
      ),
    ).toEqual(['invalid_enum']);
    expect(validatePayloadAgainstSchema('found_gate_site', { name: 'Long Reach', far_system: 'vega' })).toEqual([]);
    expect(parseOk(['dismantle_outpost']).payload).toEqual({});
    expect(parseOk(['buy_ship_license', 'solarian_frigate']).payload).toEqual({
      ship_class: 'solarian_frigate',
    });
    expect(
      convertInternalPayloadTypes(
        normalizeInternalPayload(
          'commission_ship',
          parseInternalOk(['commission_ship', 'prospector', 'fund_from_faction=true']).payload,
        ),
        'commission_ship',
      ),
    ).toEqual({
      id: 'prospector',
      fund_from_faction: true,
    });
    expect(
      convertInternalPayloadTypes(
        normalizeInternalPayload(
          'commission_quote',
          parseInternalOk(['commission_quote', 'viper', 'bare_hull=true', 'source_missing_materials=true']).payload,
        ),
        'commission_quote',
      ),
    ).toEqual({
      id: 'viper',
      bare_hull: true,
      source_missing_materials: true,
    });
    expect(
      convertInternalPayloadTypes(
        normalizeInternalPayload(
          'commission_quote',
          parseInternalOk(['commission_quote', 'viper', '--bare-hull', '--source-missing-materials']).payload,
        ),
        'commission_quote',
      ),
    ).toEqual({
      id: 'viper',
      bare_hull: true,
      source_missing_materials: true,
    });
    // Public registry has no flat key, so ship_class is not rewritten to id.
    const publicQuote = parseArgs(['commission_quote', 'ship_class=viper', 'bare_hull=true']);
    expect(publicQuote.ok).toBe(true);
    if (!publicQuote.ok) throw new Error('expected raw public parse');
    expect(normalizeParsedPayload('commission_quote', publicQuote.payload)).toEqual({
      ship_class: 'viper',
      bare_hull: 'true',
    });

    expect(parseInternalOk(['station_info']).payload).toEqual({});
    expect(parseInternalOk(['station_set_name', 'Aurora Freeport']).payload).toEqual({
      name: 'Aurora Freeport',
    });
    expect(parseInternalOk(['station_set_description', 'A lawless trade hub']).payload).toEqual({
      description: 'A lawless trade hub',
    });
    expect(
      convertInternalPayloadTypes(parseInternalOk(['station_set_public', 'true']).payload, 'station_set_public'),
    ).toEqual({
      public: true,
    });
    expect(
      convertInternalPayloadTypes(
        parseInternalOk(['station_set_build_policy', 'false']).payload,
        'station_set_build_policy',
      ),
    ).toEqual({
      allow_outsiders: false,
    });
    expect(parseInternalOk(['station_set_service_access', 'market', 'faction']).payload).toEqual({
      service: 'market',
      access: 'faction',
    });
    expect(
      convertInternalPayloadTypes(parseInternalOk(['station_set_market_fee', '7']).payload, 'station_set_market_fee'),
    ).toEqual({
      fee_percent: 7,
    });
    expect(
      convertInternalPayloadTypes(
        parseInternalOk(['station_set_refuel_price', '3']).payload,
        'station_set_refuel_price',
      ),
    ).toEqual({
      price: 3,
    });
    expect(
      convertInternalPayloadTypes(
        parseInternalOk(['station_set_auto_buy_fuel', 'true']).payload,
        'station_set_auto_buy_fuel',
      ),
    ).toEqual({
      auto_buy_fuel: true,
    });
    expect(
      convertInternalPayloadTypes(
        parseInternalOk(['station_set_repair_price', '4']).payload,
        'station_set_repair_price',
      ),
    ).toEqual({
      price: 4,
    });
    expect(parseInternalOk(['station_allow_player', 'pilot-1']).payload).toEqual({ player: 'pilot-1' });
    expect(parseInternalOk(['station_remove_player', 'pilot-1']).payload).toEqual({ player: 'pilot-1' });
    expect(parseInternalOk(['station_ban', 'pilot-1']).payload).toEqual({ player: 'pilot-1' });
    expect(parseInternalOk(['station_unban', 'pilot-1']).payload).toEqual({ player: 'pilot-1' });
    expect(parseInternalOk(['station_ban_faction', 'smc']).payload).toEqual({ faction_id: 'smc' });
    expect(parseInternalOk(['station_unban_faction', '  TAG  ']).payload).toEqual({ faction_id: '  TAG  ' });
    expect(parseInternalOk(['station_ban_faction', 'faction_id=fac-1']).payload).toEqual({ faction_id: 'fac-1' });
    expect(validateInternalRequiredArgs('station_ban_faction', {})).toBe('faction_id');
    expect(validateInternalRequiredArgs('station_unban_faction', {})).toBe('faction_id');
    expect(validatePayloadAgainstSchema('station_ban_faction', { faction_id: 'smc' }, internalCommandRegistry)).toEqual(
      [],
    );
    expect(COMMANDS.station_ban_faction?.schema?.action).toBeUndefined();
    expect(COMMANDS.station_unban_faction?.route.defaults).toBeUndefined();
  });

  test('station set_build_policy keeps allow_outsiders first and sends access', () => {
    expect(
      convertInternalPayloadTypes(
        parseInternalOk(['station_set_build_policy', 'false']).payload,
        'station_set_build_policy',
      ),
    ).toEqual({
      allow_outsiders: false,
    });
    expect(parseInternalOk(['station_set_build_policy', 'access=faction']).payload).toEqual({
      access: 'faction',
    });
    expect(
      convertInternalPayloadTypes(
        parseInternalOk(['station_set_build_policy', 'false', 'faction']).payload,
        'station_set_build_policy',
      ),
    ).toEqual({
      allow_outsiders: false,
      access: 'faction',
    });
    expect(
      convertInternalPayloadTypes(
        parseInternalOk(['station_set_build_policy', 'access=faction', 'false']).payload,
        'station_set_build_policy',
      ),
    ).toEqual({
      allow_outsiders: false,
      access: 'faction',
    });
    expect(
      convertInternalPayloadTypes(
        parseInternalOk(['station_set_build_policy', 'allow_outsiders=false', 'access=public']).payload,
        'station_set_build_policy',
      ),
    ).toEqual({
      allow_outsiders: false,
      access: 'public',
    });
    expect(parseInternalOk(['station_set_build_policy']).payload).toEqual({});

    const invalid = parseInternalArgs(['station_set_build_policy', 'access=nope']);
    expect(invalid.ok).toBe(false);
    if (invalid.ok) throw new Error('expected invalid access');
    expect(invalid.errors).toEqual([
      expect.objectContaining({
        field: 'access',
        code: 'invalid_enum',
      }),
    ]);
    expect(invalid.errors[0]?.message).toContain('public, faction');
  });

  test('station set_contraband sends one id, a comma list, or [] as a JSON array', () => {
    expect(
      applyPayloadTransforms(
        'station_set_contraband',
        convertInternalPayloadTypes(
          parseInternalOk(['station_set_contraband', 'ore_iron']).payload,
          'station_set_contraband',
        ),
        internalCommandRegistry,
      ),
    ).toEqual({
      contraband_items: ['ore_iron'],
    });
    expect(
      applyPayloadTransforms(
        'station_set_contraband',
        convertInternalPayloadTypes(
          parseInternalOk(['station_set_contraband', 'ore_iron,ore_copper']).payload,
          'station_set_contraband',
        ),
        internalCommandRegistry,
      ),
    ).toEqual({
      contraband_items: ['ore_iron', 'ore_copper'],
    });
    expect(
      applyPayloadTransforms(
        'station_set_contraband',
        convertInternalPayloadTypes(
          parseInternalOk(['station_set_contraband', 'ore_iron, ore_copper']).payload,
          'station_set_contraband',
        ),
        internalCommandRegistry,
      ),
    ).toEqual({
      contraband_items: ['ore_iron', 'ore_copper'],
    });
    expect(
      applyPayloadTransforms(
        'station_set_contraband',
        convertInternalPayloadTypes(
          parseInternalOk(['station_set_contraband', '[]']).payload,
          'station_set_contraband',
        ),
        internalCommandRegistry,
      ),
    ).toEqual({
      contraband_items: [],
    });
    expect(
      applyPayloadTransforms(
        'station_set_contraband',
        convertInternalPayloadTypes(
          parseInternalOk(['station_set_contraband', 'contraband_items=[]']).payload,
          'station_set_contraband',
        ),
        internalCommandRegistry,
      ),
    ).toEqual({
      contraband_items: [],
    });
    expect(
      applyPayloadTransforms(
        'station_set_contraband',
        convertInternalPayloadTypes(
          parseInternalOk(['station_set_contraband', '--contraband-items', 'ore_iron,ore_copper']).payload,
          'station_set_contraband',
        ),
        internalCommandRegistry,
      ),
    ).toEqual({
      contraband_items: ['ore_iron', 'ore_copper'],
    });
    expect(
      applyPayloadTransforms(
        'station_set_contraband',
        convertInternalPayloadTypes(
          parseInternalOk(['station_set_contraband', '--payload-json', '{"contraband_items":[]}']).payload,
          'station_set_contraband',
        ),
        internalCommandRegistry,
      ),
    ).toEqual({
      contraband_items: [],
    });
    expect(parseInternalOk(['station_reset_contraband']).payload).toEqual({});
    expect(validateInternalRequiredArgs('station_set_contraband', {})).toBe('contraband_items');
    expect(validateInternalRequiredArgs('station_reset_contraband', {})).toBeNull();
  });

  test('station set_upkeep_bucket sends a named bucket and does not take a positional', () => {
    expect(parseInternalOk(['station_set_upkeep_bucket']).payload).toEqual({});
    expect(parseInternalOk(['station_set_upkeep_bucket', 'bucket=BuildMat']).payload).toEqual({
      bucket: 'BuildMat',
    });
    expect(parseInternalOk(['station_set_upkeep_bucket', 'bucket=']).payload).toEqual({ bucket: '' });
    expect(
      convertInternalPayloadTypes(
        parseInternalOk(['station_set_upkeep_bucket', 'bucket=']).payload,
        'station_set_upkeep_bucket',
      ),
    ).toEqual({ bucket: '' });
    expect(validatePayloadAgainstSchema('station_set_upkeep_bucket', { bucket: '' }, internalCommandRegistry)).toEqual(
      [],
    );
    expect(validateInternalRequiredArgs('station_set_upkeep_bucket', {})).toBeNull();
    const positional = parseInternalArgs(['station_set_upkeep_bucket', 'BuildMat']);
    expect(positional.ok).toBe(false);
    if (!positional.ok) {
      expect(positional.errors.some((error) => error.field === 'id')).toBe(true);
      expect(positional.errors.some((error) => error.field === 'bucket')).toBe(false);
    }
  });

  test('pay_bounty accepts id/source positionals and empire aliases', () => {
    expect(parseOk(['pay_bounty', 'solarian']).payload).toEqual({ id: 'solarian' });
    expect(parseOk(['pay_bounty', 'solarian', 'faction']).payload).toEqual({
      id: 'solarian',
      source: 'faction',
    });
    expect(parseOk(['pay_bounty', 'source=faction']).payload).toEqual({ source: 'faction' });

    const empireNamed = parseOk(['pay_bounty', 'empire=solarian']);
    expect(empireNamed.payload).toEqual({ empire: 'solarian' });
    expect(normalizeParsedPayload('pay_bounty', empireNamed.payload)).toEqual({ id: 'solarian' });

    const empireIdNamed = parseOk(['pay_bounty', 'empire_id=solarian']);
    expect(empireIdNamed.payload).toEqual({ empire_id: 'solarian' });
    expect(normalizeParsedPayload('pay_bounty', empireIdNamed.payload)).toEqual({ id: 'solarian' });

    expect(normalizeParsedPayload('pay_bounty', { empire: 'solarian' })).toEqual({ id: 'solarian' });
    expect(normalizeParsedPayload('pay_bounty', { empire_id: 'solarian' })).toEqual({ id: 'solarian' });
  });

  test('claim_prize and service_prize docs kwargs normalize to API fields', () => {
    expect(normalizeParsedPayload('claim_prize', { prize_id: 'p1', destination_base_id: 'earth_station' })).toEqual({
      id: 'p1',
      target: 'earth_station',
    });
    expect(normalizeParsedPayload('service_prize', { prize_id: 'p1', action: 'refuel' })).toEqual({
      id: 'p1',
      service_action: 'refuel',
    });
    expect(
      normalizeParsedPayload('service_prize', {
        prize_id: 'p1',
        action: 'redirect',
        destination_base_id: 'earth_station',
      }),
    ).toEqual({
      id: 'p1',
      service_action: 'redirect',
      target: 'earth_station',
    });

    const parsed = parseArgs(['claim_prize', 'p1', 'earth_station']);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) throw new Error(parsed.errors.map((error) => error.message).join('; '));
    expect(parsed.payload).toEqual({ prize_id: 'p1', destination_base_id: 'earth_station' });
    expect(parsed.payload).not.toHaveProperty('id');
    expect(parsed.payload).not.toHaveProperty('target');

    const serviceParsed = parseArgs(['service_prize', 'prize-1', 'refuel']);
    expect(serviceParsed.ok).toBe(true);
    if (!serviceParsed.ok) throw new Error(serviceParsed.errors.map((error) => error.message).join('; '));
    expect(serviceParsed.payload).toEqual({ prize_id: 'prize-1', service_action: 'refuel' });
    expect(serviceParsed.payload).not.toHaveProperty('id');

    expect(validateRequiredArgs('service_prize', { prize_id: 'p1' })).toBe('service_action');
    expect(validateRequiredArgs('service_prize', { prize_id: 'p1', service_action: 'refuel' })).toBeNull();
    expect(validateRequiredArgs('service_prize', { prize_id: 'p1', action: 'refuel' })).toBeNull();

    expect(parseOk(['service_prize', 'prize-1', 'repair', 'item_id=hull_patch', 'quantity=0']).payload).toEqual({
      prize_id: 'prize-1',
      service_action: 'repair',
      item_id: 'hull_patch',
      quantity: '0',
    });

    const named = { prize_id: 'p1', service_action: 'repair', item_id: 'hull_patch', quantity: '0' };
    expect(convertPayloadTypes(normalizeParsedPayload('service_prize', named), 'service_prize')).toEqual({
      id: 'p1',
      service_action: 'repair',
      item_id: 'hull_patch',
      quantity: 0,
    });

    const dropped = parseOk(['service_prize', 'prize-1', 'repair', 'hull_patch']);
    expect(dropped.payload).toEqual({ prize_id: 'prize-1', service_action: 'repair' });
    expect(dropped.payload).not.toHaveProperty('item_id');
  });

  test('get_ship accepts optional ship_id positional and aliases it to id', () => {
    expect(parseOk(['get_ship']).payload).toEqual({});
    expect(parseOk(['get_ship', 'ship-abc']).payload.ship_id).toBe('ship-abc');
    expect(parseOk(['get_ship', 'ship_id=ship-abc']).payload).toEqual({ ship_id: 'ship-abc' });
    expect(parseOk(['get_ship', 'id=ship-abc']).payload.id).toBe('ship-abc');
    expect(normalizeParsedPayload('get_ship', { ship_id: 'ship-abc' })).toEqual({ id: 'ship-abc' });
    expect(parseArgs(['get_ship', 'ship_id=ship-abc']).ok).toBe(true);
  });

  test('tax and faction scan additions from v0.410 parse natural positionals', () => {
    const prepay = parseOk(['prepay_tax', '5000']);
    expect(normalizeParsedPayload('prepay_tax', prepay.payload)).toEqual({ quantity: '5000' });
    expect(convertPayloadTypes(normalizeParsedPayload('prepay_tax', prepay.payload), 'prepay_tax')).toEqual({
      quantity: 5000,
    });

    expect(
      convertInternalPayloadTypes(parseInternalOk(['faction_prepay_tax', '12000']).payload, 'faction_prepay_tax'),
    ).toEqual({
      amount: 12000,
    });
    expect(parseInternalOk(['get_faction_tax_estimate']).payload).toEqual({});
    expect(parseInternalOk(['faction_scan_poi', 'poi-1']).payload).toEqual({ poi_id: 'poi-1' });
  });

  test('distress_signal - no args', () => {
    const { command, payload } = parseOk(['distress_signal']);
    expect(command).toBe('distress_signal');
    expect(payload).toEqual({});
  });

  test('get_cargo - no args', () => {
    const { command, payload } = parseOk(['get_cargo']);
    expect(command).toBe('get_cargo');
    expect(payload).toEqual({});
  });

  test('get_cargo accepts display-only top and show_empty flags', () => {
    const { command, payload } = parseOk(['get_cargo', '--top', '3', '--show-empty']);

    expect(command).toBe('get_cargo');
    expect(normalizeParsedPayload('get_cargo', payload)).toMatchObject({
      top: '3',
      show_empty: 'true',
    });
  });

  test('get_cargo accepts limit as an alias for top', () => {
    const { payload } = parseOk(['get_cargo', '--limit=5']);

    expect(normalizeParsedPayload('get_cargo', payload)).toMatchObject({ top: '5' });
  });

  test('get_cargo accepts display-only items filter', () => {
    const { payload } = parseOk(['get_cargo', '--items', 'aluminum_ore,steel_plate,aluminum_sheet']);

    expect(normalizeParsedPayload('get_cargo', payload)).toMatchObject({
      items: 'aluminum_ore,steel_plate,aluminum_sheet',
    });
  });

  test('get_status accepts summary as a display-only boolean flag', () => {
    const { command, payload } = parseOk(['get_status', '--summary']);

    expect(command).toBe('get_status');
    expect(payload).toEqual({ summary: 'true' });
    expect(convertPayloadTypes(payload, 'get_status')).toEqual({ summary: true });
    expect(BUNDLED_COMMAND_REGISTRY.commands.get_status?.clientOnlyFields).toContain('summary');
  });

  test('hunt accepts a creature id positional and normalizes it for the API', () => {
    const { command, payload } = parseOk(['hunt', 'creature_pilot_whale_1']);

    expect(command).toBe('hunt');
    expect(payload).toEqual({ creature_id: 'creature_pilot_whale_1' });
    expect(normalizeParsedPayload('hunt', payload)).toEqual({ id: 'creature_pilot_whale_1' });
    expect(validateRequiredArgs('hunt', {})).toBe('creature_id');
  });

  test('mission_completed - no args', () => {
    const { command, payload } = parseInternalOk(['mission_completed']);
    expect(command).toBe('mission_completed');
    expect(payload).toEqual({});
  });

  test('session - no args', () => {
    const { command, payload } = parseOk(['session']);
    expect(command).toBe('session');
    expect(payload).toEqual({});
  });

  test('repair_module is removed', () => {
    expect(COMMANDS.repair_module).toBeUndefined();
  });

  test('repair binds generated id-then-quantity positionals and named target=', () => {
    expect(parseOk(['repair', 'hull_patch']).payload).toEqual({ id: 'hull_patch' });
    expect(convertPayloadTypes(parseOk(['repair', 'quantity=3']).payload, 'repair')).toEqual({ quantity: 3 });
    expect(parseOk(['repair', 'target=Alice']).payload).toEqual({ target: 'Alice' });

    const bareName = parseOk(['repair', 'Alice']).payload;
    expect(bareName).toEqual({ id: 'Alice' });
    expect(bareName).not.toHaveProperty('target');

    expect(parseOk(['repair', 'id=hull_patch', 'quantity=2']).payload).toEqual({
      id: 'hull_patch',
      quantity: '2',
    });
    expect(parseOk(['repair', '3']).payload).toEqual({ id: '3' });
  });

  test('supply_commission - three positional args', () => {
    const { payload } = parseInternalOk(['commission_supply', 'comm_123', 'steel_plate', '10']);
    expect(payload.commission_id).toBe('comm_123');
    expect(payload.item_id).toBe('steel_plate');
    expect(payload.quantity).toBe('10');
  });

  test('mission_view - positional', () => {
    const { payload } = parseInternalOk(['mission_view', 'tmpl_456']);
    expect(payload.template_id).toBe('tmpl_456');
  });

  test('get_action_log - all optional positional', () => {
    const { payload } = parseOk(['get_action_log', 'combat', 'faction_1', '2']);
    expect(payload.category).toBe('combat');
    expect(payload.faction_id).toBe('faction_1');
    expect(payload.page).toBe('2');
  });

  test('get_action_log normalizes key-value event filters and cursor numbers', () => {
    const { payload } = parseOk([
      'get_action_log',
      'event_type=faction.production_cycle, ship.buy_order_filled,,',
      'faction_id=faction_1',
      'since_id=42',
      'page_size=100',
    ]);
    const typed = convertPayloadTypes(payload, 'get_action_log');
    expect(applyPayloadTransforms('get_action_log', typed)).toEqual({
      event_type: ['faction.production_cycle', 'ship.buy_order_filled'],
      faction_id: 'faction_1',
      since_id: 42,
      page_size: 100,
    });
  });

  test('get_action_log turns one event type into one array entry and preserves JSON arrays', () => {
    const single = parseOk(['get_action_log', 'event_type=crafting.completed']);
    expect(applyPayloadTransforms('get_action_log', convertPayloadTypes(single.payload, 'get_action_log'))).toEqual({
      event_type: ['crafting.completed'],
    });

    expect(
      applyPayloadTransforms('get_action_log', convertPayloadTypes({ event_type: ['a', 'b'] }, 'get_action_log')),
    ).toEqual({ event_type: ['a', 'b'] });
  });

  test('get_map with system_id', () => {
    const { payload } = parseOk(['get_map', 'sol']);
    expect(payload.system_id).toBe('sol');
  });

  test('market_view with category filter', () => {
    const { payload } = parseInternalOk(['market_view', 'ore_iron', 'ore']);
    expect(payload.item_id).toBe('ore_iron');
    expect(payload.category).toBe('ore');
  });

  test('market_view accepts category as a named filter', () => {
    const { payload } = parseInternalOk(['market_view', '--category', 'ore']);
    expect(payload.category).toBe('ore');
  });

  test('market_view accepts item and search filters as flags', () => {
    const item = parseInternalOk(['market_view', '--item', 'iron_ore']);
    expect(normalizeInternalPayload('market_view', item.payload)).toMatchObject({ item_id: 'iron_ore' });

    const search = parseInternalOk(['market_view', '--search', 'iron']);
    expect(search.payload.search).toBe('iron');
  });

  test('market_view accepts incremental market cursor', () => {
    const { payload } = parseInternalOk(['market_view', '--since', '900683']);
    expect(convertInternalPayloadTypes(payload, 'market_view')).toMatchObject({ since: 900683 });
  });

  test('achievement queries require no arguments', () => {
    expect(parseOk(['get_achievements']).payload).toEqual({});
    expect(parseOk(['get_faction_achievements']).payload).toEqual({});
  });

  test('market_orders with station_id', () => {
    const { payload } = parseInternalOk(['market_orders', 'sol_central']);
    expect(payload.station_id).toBe('sol_central');
  });

  test('market_orders accepts item and search filters', () => {
    const item = parseInternalOk(['market_orders', '--item', 'iron_ore']);
    expect(normalizeInternalPayload('market_orders', item.payload)).toMatchObject({ item_id: 'iron_ore' });

    const search = parseInternalOk(['market_orders', '--search', 'iron']);
    expect(search.payload.search).toBe('iron');
  });

  test('market_modify_order positionals send order_id and price_each', () => {
    const { payload } = parseInternalOk(['market_modify_order', 'ord_abc123', '7']);
    const normalized = convertInternalPayloadTypes(
      normalizeInternalPayload('market_modify_order', payload),
      'market_modify_order',
    );
    expect(normalized).toEqual({ order_id: 'ord_abc123', price_each: 7 });
    expect(normalized).not.toHaveProperty('new_price');
  });

  test('market_modify_order maps new_price and price aliases to price_each', () => {
    const viaNewPrice = parseInternalOk(['market_modify_order', 'ord_abc123', 'new_price=9']);
    expect(
      convertInternalPayloadTypes(
        normalizeInternalPayload('market_modify_order', viaNewPrice.payload),
        'market_modify_order',
      ),
    ).toEqual({
      order_id: 'ord_abc123',
      price_each: 9,
    });

    const viaPrice = parseInternalOk(['market_modify_order', 'ord_abc123', 'price=11']);
    expect(
      convertInternalPayloadTypes(
        normalizeInternalPayload('market_modify_order', viaPrice.payload),
        'market_modify_order',
      ),
    ).toEqual({
      order_id: 'ord_abc123',
      price_each: 11,
    });

    // Price aliases must not collapse onto order_id (the pre-fix generated-alias bug).
    expect(COMMANDS.market_modify_order?.aliases?.new_price).toBe('price_each');
    expect(COMMANDS.market_modify_order?.aliases?.price).toBe('price_each');
    expect(COMMANDS.market_modify_order?.aliases?.new_price).not.toBe('order_id');
  });

  test('storage view parses station positional and filters', () => {
    const { command, payload } = parseInternalOk([
      'storage_view',
      'nexus_base',
      '--item',
      'iron_ore',
      '--search',
      'iron',
    ]);

    expect(command).toBe('storage_view');
    expect(normalizeInternalPayload('storage_view', payload)).toMatchObject({
      station_id: 'nexus_base',
      item_id: 'iron_ore',
      search: 'iron',
    });
  });

  test('storage view accepts faction target and items filter', () => {
    const { payload } = parseInternalOk([
      'storage_view',
      'nexus_base',
      'target=faction',
      '--items',
      'iron_ore,fuel_cell',
    ]);

    expect(normalizeInternalPayload('storage_view', payload)).toMatchObject({
      station_id: 'nexus_base',
      target: 'faction',
      items: 'iron_ore,fuel_cell',
    });
  });

  test('storage deposit parses item quantity target source and gift aliases', () => {
    const direct = parseInternalOk(['storage_deposit', 'ore_iron', '50', 'target=faction', 'source=storage']);
    expect(normalizeInternalPayload('storage_deposit', direct.payload)).toMatchObject({
      item_id: 'ore_iron',
      quantity: '50',
      target: 'faction',
      source: 'storage',
    });

    const gift = parseInternalOk(['storage_deposit', 'target=PlayerName', 'ship_id=ship_456', 'message=Enjoy']);
    expect(normalizeInternalPayload('storage_deposit', gift.payload)).toMatchObject({
      target: 'PlayerName',
      item_id: 'ship_456',
      message: 'Enjoy',
    });
  });

  test('storage deposit parses bulk items JSON and bucket destination', () => {
    const parsed = parseInternalOk([
      'storage_deposit',
      'target=faction',
      'bucket=Workshop',
      'items=[{"item_id":"iron_ore","quantity":5},{"item_id":"fuel_cell","quantity":2}]',
    ]);
    const payload = convertInternalPayloadTypes(
      normalizeInternalPayload('storage_deposit', parsed.payload),
      'storage_deposit',
    );

    expect(payload).toEqual({
      target: 'faction',
      bucket: 'Workshop',
      items: [
        { item_id: 'iron_ore', quantity: 5 },
        { item_id: 'fuel_cell', quantity: 2 },
      ],
    });
  });

  test('storage withdraw parses item and quantity positionals', () => {
    const { payload } = parseInternalOk(['storage_withdraw', 'ore_iron', '50', 'source=faction', 'target=self']);

    expect(normalizeInternalPayload('storage_withdraw', payload)).toMatchObject({
      item_id: 'ore_iron',
      quantity: '50',
      source: 'faction',
      target: 'self',
    });
  });

  test('storage loot and jettison parse action-specific positionals', () => {
    const loot = parseInternalOk(['storage_loot', 'wreck_1', 'ore_iron', '2']);
    expect(normalizeInternalPayload('storage_loot', loot.payload)).toMatchObject({
      wreck_id: 'wreck_1',
      item_id: 'ore_iron',
      quantity: '2',
    });

    const jettison = parseInternalOk(['storage_jettison', 'ore_iron', '2']);
    expect(normalizeInternalPayload('storage_jettison', jettison.payload)).toMatchObject({
      item_id: 'ore_iron',
      quantity: '2',
    });
  });

  test('storage key-value args fill fields without action-aware positionals', () => {
    const deposit = parseInternalOk(['storage_deposit', 'item_id=ore_iron', 'quantity=2']);
    expect(normalizeInternalPayload('storage_deposit', deposit.payload)).toMatchObject({
      item_id: 'ore_iron',
      quantity: '2',
    });

    const loot = parseInternalOk(['storage_loot', 'wreck_id=wreck_1', 'item_id=ore_iron', 'quantity=2']);
    expect(normalizeInternalPayload('storage_loot', loot.payload)).toMatchObject({
      wreck_id: 'wreck_1',
      item_id: 'ore_iron',
      quantity: '2',
    });
  });

  test('wreck_loot and storage_loot accept named module_id=', () => {
    expect(COMMANDS.loot_wreck).toBeUndefined();
    expect(COMMANDS.wreck_loot).toBeDefined();
    const salvage = parseInternalOk(['wreck_loot', 'wreck-1', 'module_id=module-1']);
    expect(normalizeInternalPayload('wreck_loot', salvage.payload)).toMatchObject({
      id: 'wreck-1',
      module_id: 'module-1',
    });

    const storage = parseInternalOk(['storage_loot', 'wreck-1', 'module_id=module-1']);
    expect(normalizeInternalPayload('storage_loot', storage.payload)).toMatchObject({
      wreck_id: 'wreck-1',
      module_id: 'module-1',
    });
  });

  test('wreck_loot bare second token is item_id, not module_id', () => {
    const salvage = parseInternalOk(['wreck_loot', 'wreck-1', 'module-uuid']);
    expect(normalizeInternalPayload('wreck_loot', salvage.payload)).toMatchObject({
      id: 'wreck-1',
      item_id: 'module-uuid',
    });
    expect(normalizeInternalPayload('wreck_loot', salvage.payload).module_id).toBeUndefined();
  });

  test('faction treaty_declare keeps declaration_type and does not rename the faction id', () => {
    const { payload } = parseInternalOk(['faction_treaty_declare', 'war', 'faction_xyz', 'reason=territorial dispute']);
    expect(payload.declaration_type).toBe('war');
    expect(payload.target_faction_id).toBe('faction_xyz');
    expect(payload.reason).toBe('territorial dispute');
    expect(payload.id).toBeUndefined();
  });

  test('treaty party arrays are JSON key=value fields and do not take earlier positionals', () => {
    const declared = parseInternalOk([
      'faction_treaty_declare',
      'war',
      'faction_xyz',
      'reason=territorial dispute',
      'name=Border War',
      'co_signer_ids=["BETA"]',
    ]);
    expect(declared.payload.declaration_type).toBe('war');
    expect(declared.payload.target_faction_id).toBe('faction_xyz');
    expect(declared.payload.reason).toBe('territorial dispute');
    expect(declared.payload.name).toBe('Border War');
    expect(convertInternalPayloadTypes(declared.payload, 'faction_treaty_declare').co_signer_ids).toEqual(['BETA']);

    const proposed = parseInternalOk([
      'faction_treaty_propose',
      'NOVA',
      '[{"type":"free_text","text":"x"}]',
      'target_faction_ids=["BETA","GAMMA"]',
    ]);
    expect(proposed.payload.target_faction_id).toBe('NOVA');
    expect(convertInternalPayloadTypes(proposed.payload, 'faction_treaty_propose').target_faction_ids).toEqual([
      'BETA',
      'GAMMA',
    ]);

    const amended = parseInternalOk(['faction_treaty_amend', 'treaty-1', 'add_faction_ids=["BETA"]']);
    expect(amended.payload.treaty_id).toBe('treaty-1');
    expect(amended.payload.clauses).toBeUndefined();
    expect(convertInternalPayloadTypes(amended.payload, 'faction_treaty_amend').add_faction_ids).toEqual(['BETA']);

    const countered = parseInternalOk([
      'faction_treaty_counter',
      'treaty-1',
      '[{"type":"free_text","text":"x"}]',
      'drop_faction_ids=["BETA"]',
    ]);
    expect(countered.payload.treaty_id).toBe('treaty-1');
    expect(convertInternalPayloadTypes(countered.payload, 'faction_treaty_counter').drop_faction_ids).toEqual(['BETA']);

    const withdrawn = parseInternalOk([
      'faction_treaty_withdraw',
      'treaty-1',
      'drop_faction_ids=["BETA","unknown-tag"]',
    ]);
    expect(withdrawn.payload.treaty_id).toBe('treaty-1');
    expect(withdrawn.payload.clauses).toBeUndefined();
    expect(convertInternalPayloadTypes(withdrawn.payload, 'faction_treaty_withdraw').drop_faction_ids).toEqual([
      'BETA',
      'unknown-tag',
    ]);
  });

  test('faction treaty_accept keeps to_version optional and does not invent it', () => {
    const omitted = parseInternalOk(['faction_treaty_accept', 'treaty-1']);
    expect(omitted.payload).toEqual({ treaty_id: 'treaty-1' });
    expect(omitted.payload).not.toHaveProperty('to_version');
    expect(validateInternalRequiredArgs('faction_treaty_accept', omitted.payload)).toBeNull();

    const named = parseInternalOk(['faction_treaty_accept', 'treaty-1', 'to_version=4']);
    expect(convertInternalPayloadTypes(named.payload, 'faction_treaty_accept')).toEqual({
      treaty_id: 'treaty-1',
      to_version: 4,
    });
    expect(validateInternalRequiredArgs('faction_treaty_accept', { treaty_id: 'treaty-1' })).toBeNull();

    const positional = parseInternalOk(['faction_treaty_accept', 'treaty-1', 'false', '4']);
    expect(convertInternalPayloadTypes(positional.payload, 'faction_treaty_accept')).toEqual({
      treaty_id: 'treaty-1',
      confirm_wars: false,
      to_version: 4,
    });
  });

  test('faction_create_role with permissions', () => {
    const { payload } = parseInternalOk(['faction_create_role', 'Officer', '2', 'recruit,kick']);
    expect(payload.name).toBe('Officer');
    expect(payload.priority).toBe('2');
    expect(payload.permissions).toBe('recruit,kick');
  });

  test('faction_query_intel with all filters', () => {
    const { payload } = parseInternalOk(['faction_query_intel', 'sol', 'sys_123', 'asteroid', 'iron']);
    expect(payload.system_name).toBe('sol');
    expect(payload.system_id).toBe('sys_123');
    expect(payload.poi_type).toBe('asteroid');
    expect(payload.resource_type).toBe('iron');
  });

  test('captains_log_list with index', () => {
    const { payload } = parseInternalOk(['captains_log_list', '5']);
    expect(payload.index).toBe('5');
  });

  test('faction_post_mission with required positional args', () => {
    const { payload } = parseInternalOk(['faction_post_mission', 'Defend Our Home', 'defense', 'Protect the base']);
    expect(payload.title).toBe('Defend Our Home');
    expect(payload.type).toBe('defense');
    expect(payload.description).toBe('Protect the base');
  });

  test('market_cancel_order without required (both order_id and order_ids are optional)', () => {
    const missing = validateInternalRequiredArgs('market_cancel_order', {});
    expect(missing).toBeNull();
  });

  test('drone commands parse positional payloads', () => {
    expect(parseInternalOk(['drone_list']).payload).toEqual({});
    expect(parseInternalOk(['drone_get', 'drone_1']).payload.drone_id).toBe('drone_1');
    expect(parseInternalOk(['drone_name', 'drone_1', 'Scout One']).payload).toEqual({
      drone_id: 'drone_1',
      name: 'Scout One',
    });
    expect(parseInternalOk(['drone_upload', 'drone_1', 'scan', 'asteroids']).payload).toEqual({
      drone_id: 'drone_1',
      script: 'scan asteroids',
    });
  });

  test('create_faction parses name/tag and normalizes to text/id wire fields (not inverted)', () => {
    const single = parseInternalOk(['faction_create', 'Surveyors', 'SMC1']);
    expect(single.payload).toEqual({ name: 'Surveyors', tag: 'SMC1' });
    expect(normalizeInternalPayload('faction_create', single.payload)).toEqual({
      text: 'Surveyors',
      id: 'SMC1',
    });

    // Multi-word name arrives as one argv token (shell quotes); still must not invert.
    const multi = parseInternalOk(['faction_create', 'Surveyor Mining', 'SMC1']);
    expect(multi.payload).toEqual({ name: 'Surveyor Mining', tag: 'SMC1' });
    expect(normalizeInternalPayload('faction_create', multi.payload)).toEqual({
      text: 'Surveyor Mining',
      id: 'SMC1',
    });
  });

  test('new explicit battle commands parse positional payloads', () => {
    expect(parseInternalOk(['battle_stance', 'brace']).payload.stance).toBe('brace');
    expect(parseInternalOk(['battle_target', 'player_1']).payload.target_id).toBe('player_1');
    expect(parseOk(['reload', 'weapon_1', 'ammo_light']).payload).toEqual({
      weapon_instance_id: 'weapon_1',
      ammo_item_id: 'ammo_light',
    });
    expect(parseOk(['get_battle_summary', 'battle-1']).payload.battle_id).toBe('battle-1');
    expect(parseOk(['get_battle_log', 'battle-1']).payload.battle_id).toBe('battle-1');
    expect(parseOk(['get_battle_log', 'battle-1', '10', '25']).payload).toEqual({
      battle_id: 'battle-1',
      tick_start: '10',
      limit: '25',
    });
  });

  test('battle_default_stance binds stance to id and keeps board off the enum', () => {
    const parsed = parseInternalOk(['battle_default_stance', 'auto']);
    expect(parsed.payload).toEqual({ stance: 'auto' });
    expect(normalizeInternalPayload('battle_default_stance', parsed.payload)).toEqual({ id: 'auto' });
    expect(
      convertInternalPayloadTypes(
        normalizeInternalPayload('battle_default_stance', parsed.payload),
        'battle_default_stance',
      ),
    ).toEqual({
      id: 'auto',
    });
    expect(parseInternalOk(['battle_default_stance', 'stance=flee']).payload).toEqual({ stance: 'flee' });
    expect(parseInternalOk(['battle_default_stance', 'id=brace']).payload).toEqual({ id: 'brace' });
    expect(parseInternalArgs(['battle_default_stance', 'board'])).toEqual({
      ok: false,
      errors: [
        {
          field: 'stance',
          message: 'Invalid value "board" for "stance". Expected one of: auto, fire, evade, brace, flee',
          code: 'invalid_enum',
        },
      ],
    });
  });

  test('battle_stance binds optional target and validates stance/marines locally', () => {
    expect(parseInternalOk(['battle_stance', 'board', 'pirate-1']).payload).toEqual({
      stance: 'board',
      target: 'pirate-1',
    });
    expect(parseInternalOk(['battle_stance', 'board', 'pirate-1', 'marines=8']).payload).toEqual({
      stance: 'board',
      target: 'pirate-1',
      marines: '8',
    });
    expect(parseInternalOk(['battle_stance', 'board', 'target=pirate-1', 'marines=8']).payload).toEqual({
      stance: 'board',
      target: 'pirate-1',
      marines: '8',
    });
    expect(parseInternalOk(['battle_stance', 'board', 'pirate_1']).payload).toEqual({
      stance: 'board',
      target: 'pirate_1',
    });
    expect(parseInternalOk(['battle_stance', 'board', 'target=pirate_1']).payload).toEqual({
      stance: 'board',
      target: 'pirate_1',
    });
    expect(parseInternalOk(['battle_stance', 'board']).payload).toEqual({ stance: 'board' });
    expect(parseInternalOk(['battle_stance', 'board', 'pirate-1', '8']).payload).toEqual({
      stance: 'board',
      target: 'pirate-1',
    });
    expect(parseInternalOk(['battle_stance', 'fire', 'pirate-1']).payload).toEqual({
      stance: 'fire',
      target: 'pirate-1',
    });
    expect(parseInternalOk(['battle_stance', 'board', 'target=pirate-1', '8']).payload).toEqual({
      stance: 'board',
      target: ['pirate-1', '8'],
    });

    const targetIdAlias = parseInternalOk(['battle_stance', 'board', 'target_id=pirate-1']);
    expect(targetIdAlias.payload).toEqual({ stance: 'board', target_id: 'pirate-1' });
    expect(normalizeInternalPayload('battle_stance', targetIdAlias.payload)).toEqual({
      id: 'board',
      target: 'pirate-1',
    });

    const boardPayload = parseInternalOk(['battle_stance', 'board', 'pirate-1', 'marines=8']).payload;
    expect(normalizeInternalPayload('battle_stance', boardPayload)).toEqual({
      id: 'board',
      target: 'pirate-1',
      marines: '8',
    });
    expect(
      convertInternalPayloadTypes(normalizeInternalPayload('battle_stance', boardPayload), 'battle_stance'),
    ).toEqual({
      id: 'board',
      target: 'pirate-1',
      marines: 8,
    });

    const stanceEnumMessage = 'Invalid value "charge" for "stance". Expected one of: fire, evade, brace, flee, board';
    expect(parseInternalArgs(['battle_stance', 'charge'])).toEqual({
      ok: false,
      errors: [{ field: 'stance', message: stanceEnumMessage, code: 'invalid_enum' }],
    });
    expect(parseInternalArgs(['battle_stance', 'stance=charge'])).toEqual({
      ok: false,
      errors: [{ field: 'stance', message: stanceEnumMessage, code: 'invalid_enum' }],
    });
    expect(parseInternalArgs(['battle_stance', 'id=charge'])).toEqual({
      ok: false,
      errors: [
        {
          field: 'id',
          message: 'Invalid value "charge" for "id". Expected one of: fire, evade, brace, flee, board',
          code: 'invalid_enum',
        },
      ],
    });
    expect(parseInternalOk(['battle_stance', 'id=board']).payload).toEqual({ id: 'board' });

    expect(parseInternalArgs(['battle_stance', 'board', 'pirate-1', 'marines=0'])).toEqual({
      ok: false,
      errors: [
        {
          field: 'marines',
          message: 'Parameter "marines" must be at least 1, but received "0".',
          code: 'below_minimum',
        },
      ],
    });
    expect(parseInternalArgs(['battle_stance', 'board', 'pirate-1', 'marines=-1'])).toEqual({
      ok: false,
      errors: [
        {
          field: 'marines',
          message: 'Parameter "marines" must be at least 1, but received "-1".',
          code: 'below_minimum',
        },
      ],
    });
    expect(parseInternalArgs(['battle_stance', 'board', 'pirate-1', 'marines=1.5'])).toEqual({
      ok: false,
      errors: [
        {
          field: 'marines',
          message: 'Parameter "marines" must be an integer, but received "1.5".',
          code: 'invalid_integer',
        },
      ],
    });
  });

  test('buy delivery alias receives canonical deliver_to enum checks', () => {
    expect(parseOk(['buy', 'ore_iron', 'delivery=cargo']).payload).toEqual({
      item_id: 'ore_iron',
      delivery: 'cargo',
    });
    expect(parseArgs(['buy', 'ore_iron', 'delivery=bogus'])).toEqual({
      ok: false,
      errors: [
        {
          field: 'delivery',
          message: 'Invalid value "bogus" for "delivery". Expected one of: cargo, storage',
          code: 'invalid_enum',
        },
      ],
    });
  });

  test('list_battles validates limit, offset, and captured before HTTP', () => {
    expect(parseArgs(['list_battles', 'limit=0'])).toEqual({
      ok: false,
      errors: [
        {
          field: 'limit',
          message: 'Parameter "limit" must be at least 1, but received "0".',
          code: 'below_minimum',
        },
      ],
    });
    expect(parseArgs(['list_battles', 'offset=-1'])).toEqual({
      ok: false,
      errors: [
        {
          field: 'offset',
          message: 'Parameter "offset" must be at least 0, but received "-1".',
          code: 'below_minimum',
        },
      ],
    });
    expect(parseArgs(['list_battles', 'limit=101'])).toEqual({
      ok: false,
      errors: [
        {
          field: 'limit',
          message: 'Parameter "limit" must be at most 100, but received "101".',
          code: 'above_maximum',
        },
      ],
    });
    expect(parseArgs(['list_battles', 'limit=abc'])).toEqual({
      ok: false,
      errors: [
        {
          field: 'limit',
          message: 'Parameter "limit" must be an integer, but received "abc".',
          code: 'invalid_integer',
        },
      ],
    });
    expect(parseArgs(['list_battles', 'captured=yes'])).toEqual({
      ok: false,
      errors: [
        {
          field: 'captured',
          message: 'Parameter "captured" must be a boolean, but received "yes". Did you mean "true"?',
          code: 'invalid_boolean',
        },
      ],
    });
    expect(parseOk(['list_battles', 'limit=100', 'offset=0', 'captured=false']).payload).toEqual({
      limit: '100',
      offset: '0',
      captured: 'false',
    });
    expect(parseOk(['list_battles', 'offset=100000']).payload).toEqual({ offset: '100000' });
    expect(parseOk(['list_battles', 'system=SoL']).payload).toEqual({ system: 'SoL' });
    const status = parseArgs(['list_battles', 'status=active']);
    expect(status.ok).toBe(false);
    if (!status.ok) expect(status.errors[0]?.field).toBe('status');
    const station = parseArgs(['list_battles', 'station=earth']);
    expect(station.ok).toBe(false);
    if (!station.ok) expect(station.errors[0]?.field).toBe('station');
  });

  test('battle summary and log normalize battle_id to id and convert integers', () => {
    expect(normalizeParsedPayload('get_battle_summary', { battle_id: 'battle-1' })).toEqual({ id: 'battle-1' });
    const normalized = normalizeParsedPayload('get_battle_log', {
      battle_id: 'battle-1',
      tick_start: '5',
      limit: '50',
    });
    expect(normalized).toEqual({ id: 'battle-1', tick_start: '5', limit: '50' });
    expect(convertPayloadTypes(normalized, 'get_battle_log')).toEqual({
      id: 'battle-1',
      tick_start: 5,
      limit: 50,
    });
  });

  test('new explicit fleet and facility commands parse positional payloads', () => {
    expect(parseInternalOk(['fleet_status']).payload).toEqual({});
    expect(parseInternalOk(['fleet_invite', 'PlayerName']).payload.player_id).toBe('PlayerName');
    expect(parseInternalOk(['facility_build', 'ore_refinery']).payload.facility_type).toBe('ore_refinery');
    expect(parseInternalOk(['facility_dismantle', 'facility-1']).payload.facility_id).toBe('facility-1');
    expect(parseInternalOk(['facility_repair', 'facility-1']).payload.facility_id).toBe('facility-1');
    expect(parseInternalOk(['faction_build', 'ore_refinery']).payload.facility_type).toBe('ore_refinery');
    expect(parseInternalOk(['faction_dismantle', 'facility-1']).payload.facility_id).toBe('facility-1');
    expect(parseInternalOk(['facility_job_list', 'fac_1']).payload.facility_id).toBe('fac_1');
    expect(parseInternalArgs(['facility_transfer', 'facility-1', 'forward'])).toEqual({
      ok: false,
      errors: [
        {
          field: 'direction',
          message: 'Invalid value "forward" for "direction". Expected one of: to_faction, to_player',
          code: 'invalid_enum',
        },
      ],
    });
  });

  test('facility and faction build/upgrade split package_ids CSV and keep JSON arrays', () => {
    for (const command of [
      'facility_build',
      'facility_upgrade',
      'faction_build',
      'faction_facility_upgrade',
    ] as const) {
      const csv = parseInternalOk([command, 'ore_refinery', 'package_ids=pkg-1,pkg-2']);
      const csvTyped = convertInternalPayloadTypes(csv.payload, command);
      expect(applyPayloadTransforms(command, csvTyped, internalCommandRegistry)).toMatchObject({
        package_ids: ['pkg-1', 'pkg-2'],
      });

      const json = parseInternalOk([command, 'ore_refinery', 'package_ids=["pkg-a","pkg-b"]']);
      const jsonTyped = convertInternalPayloadTypes(json.payload, command);
      expect(applyPayloadTransforms(command, jsonTyped, internalCommandRegistry)).toMatchObject({
        package_ids: ['pkg-a', 'pkg-b'],
      });
    }
  });

  test('craft splits package_ids CSV and keeps JSON arrays', () => {
    const csv = parseInternalOk(['craft', 'iron_plates', '10', 'package_ids=pkg-1,pkg-2']);
    const csvTyped = convertInternalPayloadTypes(csv.payload, 'craft');
    expect(applyPayloadTransforms('craft', csvTyped, internalCommandRegistry)).toMatchObject({
      package_ids: ['pkg-1', 'pkg-2'],
    });

    const json = parseInternalOk(['craft', 'iron_plates', '10', 'package_ids=["pkg-a","pkg-b"]']);
    const jsonTyped = convertInternalPayloadTypes(json.payload, 'craft');
    expect(applyPayloadTransforms('craft', jsonTyped, internalCommandRegistry)).toMatchObject({
      package_ids: ['pkg-a', 'pkg-b'],
    });
  });

  test('storage deposit and withdraw accept ship instance IDs for tow attach/release', () => {
    expect(parseInternalOk(['storage_deposit', 'ship-uuid-1', 'target=self']).payload).toEqual({
      item_id: 'ship-uuid-1',
      target: 'self',
    });
    expect(
      normalizeInternalPayload('storage_deposit', parseInternalOk(['storage_deposit', 'ship_id=ship-uuid-1']).payload),
    ).toEqual({ item_id: 'ship-uuid-1' });
    expect(parseInternalOk(['storage_withdraw', 'ship-uuid-1']).payload).toEqual({ item_id: 'ship-uuid-1' });
  });

  test('new coverage commands parse positional payloads', () => {
    expect(parseOk(['get_empire_info', 'solarian']).payload.empire_id).toBe('solarian');
    expect(parseOk(['get_tax_estimate']).payload).toEqual({});
    expect(parseOk(['get_notifications', 'clear=false', 'limit=10', 'types=chat,combat']).payload).toEqual({
      clear: 'false',
      limit: '10',
      types: 'chat,combat',
    });
    expect(parseOk(['scrap_ship', 'ship_1']).payload.ship_id).toBe('ship_1');
    expect(parseInternalOk(['faction_personnel', 'status']).payload.personnel_action).toBe('status');
    expect(parseInternalOk(['faction_personnel', 'action=status']).payload.action).toBe('status');
    expect(parseInternalOk(['faction_treaty_propose', 'NOVA']).payload.target_faction_id).toBe('NOVA');
    expect(parseInternalOk(['faction_treaty_public', 'NOVA']).payload.target_faction_id).toBe('NOVA');
    expect(parseInternalOk(['faction_accept_invite', 'fac_1']).payload.faction_id).toBe('fac_1');
    expect(parseInternalOk(['faction_withdraw_invite', 'PlayerName']).payload.player_id).toBe('PlayerName');
  });

  test('passenger transport commands parse positional payloads and normalize API fields', () => {
    expect(parseInternalOk(['passenger_list']).payload).toEqual({});
    expect(parseInternalOk(['passenger_list_station']).payload).toEqual({});
    const station = parseInternalOk(['passenger_list_station', 'nova_central']);
    expect(station.payload).toEqual({ id: 'nova_central' });
    expect(normalizeInternalPayload('passenger_list_station', station.payload)).toEqual({ id: 'nova_central' });
    expect(parseInternalOk(['passenger_list_station', 'id=nova_central']).payload).toEqual({ id: 'nova_central' });
    const remote = parseInternalOk(['passenger_list_station', 'base_id=nova_central']);
    expect(remote.payload).toEqual({ base_id: 'nova_central' });
    expect(normalizeInternalPayload('passenger_list_station', remote.payload)).toEqual({ id: 'nova_central' });

    const load = parseInternalOk(['passenger_load', 'sol_central']);
    expect(load.payload.destination).toBe('sol_central');
    expect(normalizeInternalPayload('passenger_load', load.payload)).toEqual({ id: 'sol_central' });

    const unload = parseInternalOk(['passenger_unload', 'Lyra Vale']);
    expect(unload.payload.id).toBe('Lyra Vale');
    expect(normalizeInternalPayload('passenger_unload', unload.payload)).toEqual({ id: 'Lyra Vale' });
    expect(normalizeInternalPayload('passenger_unload', parseInternalOk(['passenger_unload', 'all']).payload)).toEqual({
      id: 'all',
    });
    expect(
      normalizeInternalPayload(
        'passenger_unload',
        parseInternalOk(['passenger_unload', 'all', 'target=lounge']).payload,
      ),
    ).toEqual({
      id: 'all',
      target: 'lounge',
    });
    expect(
      normalizeInternalPayload(
        'passenger_unload',
        parseInternalOk(['passenger_unload', 'Lyra Vale', 'target=Mate Runner']).payload,
      ),
    ).toEqual({
      id: 'Lyra Vale',
      target: 'Mate Runner',
    });
    expect(parseInternalArgs(['passenger_unload', 'name=Lyra Vale']).ok).toBe(false);
    expect(parseInternalArgs(['passenger_unload', 'passenger=Lyra Vale']).ok).toBe(false);
  });

  test('citizenship commands parse current payloads', () => {
    expect(parseInternalOk(['citizenship_list']).payload).toEqual({});
    expect(parseInternalOk(['citizenship_apply', 'solarian']).payload.empire).toBe('solarian');
    expect(parseInternalOk(['citizenship_renounce', 'voidborn']).payload.empire).toBe('voidborn');
    expect(parseInternalOk(['citizenship_withdraw', 'crimson']).payload.empire).toBe('crimson');
  });

  test('facility sale commands parse positional payloads', () => {
    expect(parseInternalOk(['facility_list_for_sale', 'facility_1', '5000']).payload).toEqual({
      facility_id: 'facility_1',
      price: '5000',
    });
    expect(parseInternalOk(['facility_browse_for_sale', 'ore_refinery', '10000']).payload).toEqual({
      facility_type: 'ore_refinery',
      max_price: '10000',
    });
    expect(parseInternalOk(['facility_buy_listing', 'listing_1']).payload.listing_id).toBe('listing_1');
    expect(parseInternalOk(['facility_cancel_listing', 'listing_1']).payload.listing_id).toBe('listing_1');
  });

  test('new note and captains log delete commands parse positional payloads', () => {
    expect(parseInternalOk(['note_delete', 'note_1']).payload.note_id).toBe('note_1');
    expect(parseInternalOk(['captains_log_delete', '3']).payload.index).toBe('3');
  });
});

// =============================================================================
// validateRequiredArgs
// =============================================================================

describe('validateRequiredArgs', () => {
  test('returns null when all required args are present', () => {
    const payload = { target_poi: 'sol_asteroid_belt' };
    expect(validateRequiredArgs('travel', payload)).toBeNull();
  });

  test('returns missing arg name when required arg is absent', () => {
    expect(validateRequiredArgs('travel', {})).toBe('target_poi');
  });

  test('returns first missing arg when multiple are missing', () => {
    expect(validateRequiredArgs('sell', {})).toBe('item_id');
    expect(validateRequiredArgs('sell', { item_id: 'ore' })).toBe('quantity');
  });

  test('returns null for no-arg commands', () => {
    expect(validateRequiredArgs('mine', {})).toBeNull();
    expect(validateRequiredArgs('distress_signal', {})).toBeNull();
    expect(validateRequiredArgs('get_cargo', {})).toBeNull();
  });

  test('scan accepts no target for an area sweep', () => {
    expect(validateRequiredArgs('scan', {})).toBeNull();
  });

  test('trade_offer requires target_id but not credits', () => {
    expect(validateInternalRequiredArgs('trade_offer', {})).toBe('target_id');
    expect(validateInternalRequiredArgs('trade_offer', { target_id: 'abc' })).toBeNull();
  });

  test('canonical API field satisfies friendly required arg after normalization', () => {
    expect(validateRequiredArgs('travel', { id: 'sol_earth' })).toBeNull();
    expect(validateInternalRequiredArgs('battle_target', { id: 'player_1' })).toBeNull();
    expect(validateInternalRequiredArgs('note_delete', { target: 'note_1' })).toBeNull();
  });

  test('transfer_personnel requires target; id= satisfies the friendly required field', () => {
    expect(validateRequiredArgs('treat_personnel', {})).toBeNull();
    expect(validateRequiredArgs('transfer_personnel', {})).toBe('target');
    expect(validateRequiredArgs('transfer_personnel', { target: 'ally' })).toBeNull();
    expect(validateRequiredArgs('transfer_personnel', { id: 'ally' })).toBeNull();
  });

  test('supply_commission requires all three args', () => {
    expect(validateInternalRequiredArgs('commission_supply', {})).toBe('commission_id');
    expect(validateInternalRequiredArgs('commission_supply', { commission_id: 'c1' })).toBe('item_id');
    expect(validateInternalRequiredArgs('commission_supply', { commission_id: 'c1', item_id: 'iron' })).toBe(
      'quantity',
    );
    expect(
      validateInternalRequiredArgs('commission_supply', { commission_id: 'c1', item_id: 'iron', quantity: '10' }),
    ).toBeNull();
  });

  test('shipping_post requires the caller-supplied base reward from v0.529', () => {
    const shippingQuote = 'shipping_quote';
    const partial = { package_id: 'package-1', destination_base_id: 'nova-station' };
    expect(validateInternalRequiredArgs('shipping_post', partial)).toBe('base_reward');
    expect(validateInternalRequiredArgs('shipping_post', { ...partial, base_reward: '5000' })).toBeNull();
    expect(parseInternalOk(['shipping_post', 'package-1', 'nova-station', '5000']).payload).toEqual({
      package_id: 'package-1',
      destination_base_id: 'nova-station',
      base_reward: '5000',
    });
    expect(parseInternalArgs(['shipping_post', 'package-1', 'nova-station', '0'])).toEqual({
      ok: false,
      errors: [
        {
          field: 'base_reward',
          message: 'Parameter "base_reward" must be at least 1, but received "0".',
          code: 'below_minimum',
        },
      ],
    });
    expect(parseInternalArgs(['shipping_post', 'package-1', 'nova-station', '-1'])).toEqual({
      ok: false,
      errors: [
        {
          field: 'base_reward',
          message: 'Parameter "base_reward" must be at least 1, but received "-1".',
          code: 'below_minimum',
        },
      ],
    });
    expect(parseInternalArgs(['shipping_post', 'package-1', 'nova-station', '1']).ok).toBe(true);
    expect(parseArgs([shippingQuote, 'package-1', 'nova-station', 'base_reward=0']).ok).toBe(true);
  });

  test('shipping quote and post keep max_recent_defaults named with no minimum or maximum', () => {
    expect(parseInternalOk(['shipping_quote', 'package-1', 'nova-station', 'max_recent_defaults=0']).payload).toEqual({
      package_id: 'package-1',
      destination_base_id: 'nova-station',
      max_recent_defaults: '0',
    });
    expect(
      parseInternalOk(['shipping_post', 'package-1', 'nova-station', '5000', 'max_recent_defaults=0']).payload,
    ).toEqual({
      package_id: 'package-1',
      destination_base_id: 'nova-station',
      base_reward: '5000',
      max_recent_defaults: '0',
    });
    expect(
      parseInternalOk(['shipping_quote', 'package-1', 'nova-station', 'max_recent_defaults=-3']).payload,
    ).toMatchObject({
      max_recent_defaults: '-3',
    });
    expect(
      parseInternalOk(['shipping_post', 'package-1', 'nova-station', '5000', 'max_recent_defaults=9007199254740993'])
        .payload,
    ).toMatchObject({ max_recent_defaults: '9007199254740993' });
    expect(parseInternalOk(['shipping_quote', 'package-1', 'nova-station', '0']).payload).toEqual({
      package_id: 'package-1',
      destination_base_id: 'nova-station',
    });
    expect(parseInternalOk(['shipping_post', 'package-1', 'nova-station', '5000', '0']).payload).toEqual({
      package_id: 'package-1',
      destination_base_id: 'nova-station',
      base_reward: '5000',
    });
  });

  test('shipping_post keeps an unsafe integer base_reward through validation', () => {
    const reward = 9007199254740993n;
    const payload = {
      package_id: 'package-1',
      destination_base_id: 'nova-station',
      base_reward: reward,
    };
    expect(validatePayloadAgainstSchema('shipping_post', payload, internalCommandRegistry)).toEqual([]);
    expect(payload.base_reward).toBe(reward);

    const typed = convertInternalPayloadTypes(
      {
        package_id: 'package-1',
        destination_base_id: 'nova-station',
        base_reward: '9007199254740993',
      },
      'shipping_post',
    );
    expect(typed.base_reward).toBe(reward);
    expect(validatePayloadAgainstSchema('shipping_post', typed, internalCommandRegistry)).toEqual([]);
    expect(typed.base_reward).toBe(reward);
  });

  test('below-minimum unsafe integer formats without throwing', () => {
    const reward = -9007199254740993n;
    const payload = {
      package_id: 'package-1',
      destination_base_id: 'nova-station',
      base_reward: reward,
    };
    const errors = validatePayloadAgainstSchema('shipping_post', payload, internalCommandRegistry);
    expect(errors).toEqual([
      {
        field: 'base_reward',
        message: 'Parameter "base_reward" must be at least 1, but received -9007199254740993.',
        code: 'below_minimum',
      },
    ]);
    expect(payload.base_reward).toBe(reward);
    expect(errors[0]?.message).not.toContain('9007199254740992');
  });

  test('--payload-json preserves integers above 2^53', () => {
    const { payload } = parseOk(['buy', '--payload-json', '{"item_id":"ore_iron","quantity":9007199254740993}']);
    expect(payload.quantity).toBe(9007199254740993n);
    expect(String(payload.quantity)).not.toBe('9007199254740992');
  });

  test('faction_post_mission uses generated required fields', () => {
    expect(validateInternalRequiredArgs('faction_post_mission', {})).toBe('title');
    expect(validateInternalRequiredArgs('faction_post_mission', { title: 'T', type: 'defense' })).toBe('description');
    expect(
      validateInternalRequiredArgs('faction_post_mission', { title: 'T', type: 'defense', description: 'D' }),
    ).toBe('objectives');
    expect(
      validateInternalRequiredArgs('faction_post_mission', {
        title: 'T',
        type: 'defense',
        description: 'D',
        objectives: '[]',
        rewards: '[]',
      }),
    ).toBeNull();
  });
});

describe('parseArgs fixtures', () => {
  test('parseArgs fixtures use registered commands', () => {
    const registeredCommands = new Set(Object.keys(COMMANDS));

    const testPath = path.join(import.meta.dir, 'args.test.ts');
    const testSrc = fs.readFileSync(testPath, 'utf-8');
    const fixtureCommands = [...testSrc.matchAll(/parseArgs\(\[['"]([a-z][a-z0-9_]*)['"]/g)]
      .map((match) => match[1])
      .filter((command): command is string => Boolean(command));
    const unknownFixtures = [...new Set(fixtureCommands)].filter((command) => !registeredCommands.has(command));

    expect(unknownFixtures).toEqual([]);
  });
});

describe('CLI output modes', () => {
  test('global option parser returns structured errors without exiting', () => {
    const result = parseGlobalOptions(['--watch=0', 'get_status']);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toEqual({
        code: 'invalid_global_option',
        option: '--watch',
        message: '--watch requires a positive number (seconds).',
      });
    }
  });

  test('global option parser returns structured options', () => {
    const result = parseGlobalOptions([
      '--json',
      '--fields=player.name, ship.fuel',
      '--field=ship.fuel',
      '--profile=pilot',
      '--allow-unknown',
      'get_status',
    ]);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.options).toMatchObject({
        json: true,
        allowUnknown: true,
        fields: ['player.name', 'ship.fuel'],
        field: 'ship.fuel',
        profile: 'pilot',
        args: ['get_status'],
      });
    }
  });

  test('global option parser handles raw notification override', () => {
    const result = parseGlobalOptions(['--json', '--raw-notifications', 'get_notifications']);

    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error(result.error.message);
    expect(result.options.json).toBe(true);
    expect(result.options.rawNotifications).toBe(true);
    expect(result.options.args).toEqual(['get_notifications']);
  });

  test('global option parser handles verbose-notifications flag', () => {
    const result = parseGlobalOptions(['--verbose-notifications', 'get_status']);

    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error(result.error.message);
    expect(result.options.verboseNotifications).toBe(true);
    expect(result.options.args).toEqual(['get_status']);
  });

  test('--follow is a global boolean flag in any option position', () => {
    for (const argv of [
      ['--follow', 'market', 'subscribe'],
      ['market', 'subscribe', '--follow'],
      ['subscribe_observation', 'active_scan=true', '--plain', '--follow'],
    ]) {
      const result = parseGlobalOptions(argv);
      expect(result.ok).toBe(true);
      if (!result.ok) throw new Error(result.error.message);
      expect(result.options.follow).toBe(true);
      expect(result.options.args).not.toContain('--follow');
    }
  });

  test('global option parser handles watch, format, jq, profile, fuzzy, and dry-run values', () => {
    const result = parseGlobalOptions([
      '--watch',
      '2.5',
      '--debug',
      '--format=yaml',
      '--jq=.items[].id',
      '--fuzzy',
      '--extract',
      'ship.fuel',
      '--profile=pilot',
      '--dry-run=false',
      'get_status',
    ]);

    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error(result.error.message);
    expect(result.options.watch).toBe(2.5);
    expect(result.options.debug).toBe(true);
    expect(result.options.format).toBe('yaml');
    expect(result.options.jq).toBe('.items[].id');
    expect(result.options.fuzzy).toBe(true);
    expect(result.options.field).toBe('ship.fuel');
    expect(result.options.profile).toBe('pilot');
    expect(result.options.dryRun).toBe(false);
    expect(result.options.args).toEqual(['get_status']);
  });

  test('global dry-run flags consume separated true and false values', () => {
    for (const [flag, value, expected] of [
      ['--dry-run', 'true', true],
      ['--dry-run', 'false', false],
      ['--preview', 'true', true],
      ['--preview', 'false', false],
    ] as const) {
      const result = parseGlobalOptions([
        'facility',
        'job_add',
        flag,
        value,
        '--recipe-id',
        'craft_military_fuel_cell',
      ]);

      expect(result.ok).toBe(true);
      if (!result.ok) throw new Error(result.error.message);
      expect(result.options.dryRun).toBe(expected);
      expect(result.options.args).toEqual(['facility', 'job_add', '--recipe-id', 'craft_military_fuel_cell']);
    }
  });

  test('global option parser handles --fuzzy-ids / --no-fuzzy-ids without touching jq --fuzzy', () => {
    const enabled = parseGlobalOptions(['--fuzzy-ids', 'sell', 'iron', '50']);
    expect(enabled.ok).toBe(true);
    if (!enabled.ok) throw new Error(enabled.error.message);
    expect(enabled.options.fuzzyIds).toBe(true);
    expect(enabled.options.fuzzyIdsCliExplicit).toBe(true);
    expect(enabled.options.fuzzy).toBe(false);
    expect(enabled.options.args).toEqual(['sell', 'iron', '50']);

    const disabled = parseGlobalOptions(['--no-fuzzy-ids', 'find_route', 'haven']);
    expect(disabled.ok).toBe(true);
    if (!disabled.ok) throw new Error(disabled.error.message);
    expect(disabled.options.fuzzyIds).toBe(false);
    expect(disabled.options.fuzzyIdsCliExplicit).toBe(true);
    expect(disabled.options.fuzzy).toBe(false);

    // Last flag wins when both appear; --fuzzy (jq) remains independent.
    const lastWins = parseGlobalOptions(['--fuzzy-ids', '--fuzzy', '--no-fuzzy-ids', 'get_status']);
    expect(lastWins.ok).toBe(true);
    if (!lastWins.ok) throw new Error(lastWins.error.message);
    expect(lastWins.options.fuzzyIds).toBe(false);
    expect(lastWins.options.fuzzyIdsCliExplicit).toBe(true);
    expect(lastWins.options.fuzzy).toBe(true);
  });

  test('global option parser handles output search flags', () => {
    const result = parseGlobalOptions([
      '--search',
      'fuel',
      '--search-keys=max_.*',
      '--search-values',
      '700',
      '--search-regex',
      'hull|armor',
      'get_status',
      'search=server_payload',
    ]);

    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error(result.error.message);
    expect(result.options.outputSearch).toBe('fuel');
    expect(result.options.outputSearchKeys).toBe('max_.*');
    expect(result.options.outputSearchValues).toBe('700');
    expect(result.options.outputSearchRegex).toBe('hull|armor');
    expect(result.options.args).toEqual(['get_status', 'search=server_payload']);
  });

  test('global option parser handles separated and equals output search flag values', () => {
    const cases = [
      { flag: '--search', property: 'outputSearch' as const, separated: 'fuel', equalsValue: '-fuel' },
      { flag: '--search-keys', property: 'outputSearchKeys' as const, separated: 'max_.*', equalsValue: '-max_.*' },
      { flag: '--search-values', property: 'outputSearchValues' as const, separated: '700', equalsValue: '-700' },
      {
        flag: '--search-regex',
        property: 'outputSearchRegex' as const,
        separated: 'hull|armor',
        equalsValue: '-hull|armor',
      },
    ];

    for (const { flag, property, separated, equalsValue } of cases) {
      const separatedResult = parseGlobalOptions([flag, separated, 'get_status']);
      expect(separatedResult.ok).toBe(true);
      if (!separatedResult.ok) throw new Error(separatedResult.error.message);
      expect(separatedResult.options[property]).toBe(separated);
      expect(separatedResult.options.args).toEqual(['get_status']);

      const equalsResult = parseGlobalOptions([`${flag}=${equalsValue}`, 'get_status']);
      expect(equalsResult.ok).toBe(true);
      if (!equalsResult.ok) throw new Error(equalsResult.error.message);
      expect(equalsResult.options[property]).toBe(equalsValue);
      expect(equalsResult.options.args).toEqual(['get_status']);
    }
  });

  test('global option parser rejects missing output search values', () => {
    expect(parseGlobalOptions(['--search'])).toEqual({
      ok: false,
      error: {
        code: 'invalid_global_option',
        option: '--search',
        message: '--search requires a pattern.',
      },
    });
    expect(parseGlobalOptions(['--search='])).toEqual({
      ok: false,
      error: {
        code: 'invalid_global_option',
        option: '--search',
        message: '--search requires a pattern.',
      },
    });
    expect(parseGlobalOptions(['--search-keys'])).toEqual({
      ok: false,
      error: {
        code: 'invalid_global_option',
        option: '--search-keys',
        message: '--search-keys requires a pattern.',
      },
    });
    expect(parseGlobalOptions(['--search-values'])).toEqual({
      ok: false,
      error: {
        code: 'invalid_global_option',
        option: '--search-values',
        message: '--search-values requires a pattern.',
      },
    });
    expect(parseGlobalOptions(['--search-regex'])).toEqual({
      ok: false,
      error: {
        code: 'invalid_global_option',
        option: '--search-regex',
        message: '--search-regex requires a pattern.',
      },
    });
  });

  test('global option parser rejects output search values that are another option', () => {
    for (const flag of ['--search', '--search-keys', '--search-values', '--search-regex']) {
      expect(parseGlobalOptions([flag, '--json', 'get_status'])).toEqual({
        ok: false,
        error: {
          code: 'invalid_global_option',
          option: flag,
          message: `${flag} requires a pattern.`,
        },
      });
    }
  });

  test('global option parser handles keys with optional dotpaths', () => {
    const topLevel = parseGlobalOptions(['get_status', '--keys']);
    expect(topLevel.ok).toBe(true);
    if (!topLevel.ok) throw new Error(topLevel.error.message);
    expect(topLevel.options.keys).toBe('');
    expect(topLevel.options.args).toEqual(['get_status']);

    const nested = parseGlobalOptions(['get_status', '--keys', 'player']);
    expect(nested.ok).toBe(true);
    if (!nested.ok) throw new Error(nested.error.message);
    expect(nested.options.keys).toBe('player');
    expect(nested.options.args).toEqual(['get_status']);

    const equals = parseGlobalOptions(['--keys=structuredContent.ship', 'get_cargo']);
    expect(equals.ok).toBe(true);
    if (!equals.ok) throw new Error(equals.error.message);
    expect(equals.options.keys).toBe('structuredContent.ship');
    expect(equals.options.args).toEqual(['get_cargo']);
  });

  test('global option parser handles equals shorthands and default watch interval', () => {
    const result = parseGlobalOptions(['--watch', '-fmt=text', '-f=id,name', '--preview=1', 'get_status']);

    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error(result.error.message);
    expect(result.options.watch).toBe(10);
    expect(result.options.format).toBe('text');
    expect(result.options.fields).toEqual(['id', 'name']);
    expect(result.options.dryRun).toBe(true);
    expect(result.options.args).toEqual(['get_status']);
  });

  test('global option parser rejects invalid option values', () => {
    expect(parseGlobalOptions(['--watch=0'])).toEqual({
      ok: false,
      error: {
        code: 'invalid_global_option',
        option: '--watch',
        message: '--watch requires a positive number (seconds).',
      },
    });
    expect(parseGlobalOptions(['--format=xml'])).toEqual({
      ok: false,
      error: {
        code: 'invalid_global_option',
        option: '--format',
        message: 'Invalid format "xml". Expected one of: table, json, yaml, text.',
      },
    });
    expect(parseGlobalOptions(['--jq'])).toEqual({
      ok: false,
      error: {
        code: 'invalid_global_option',
        option: '--jq',
        message: '--jq requires a path expression.',
      },
    });
    expect(parseGlobalOptions(['get_status', '--keys', 'player', '--jq=.player'])).toEqual({
      ok: false,
      error: {
        code: 'invalid_global_option',
        option: '--keys',
        message: '--keys and --jq are mutually exclusive.',
      },
    });
  });
});

describe('forum edit argv', () => {
  function forumEditPayload(
    args: string[],
    resolveFile?: (filePath: string) => { ok: true; value: string } | { ok: false; error: string },
  ): Record<string, unknown> {
    const parsed = parseOk(args, { registry: internalCommandRegistry, resolveFile });
    return normalizeInternalPayload(parsed.command, parsed.payload);
  }

  test('forum edit thread omits title and content that were not passed', () => {
    expect(forumEditPayload(['forum_edit_thread', 'ID', 'New title'])).toEqual({
      target: 'ID',
      title: 'New title',
    });
    expect(forumEditPayload(['forum_edit_thread', 'ID', 'New title', 'updated', 'body', 'text'])).toEqual({
      target: 'ID',
      title: 'New title',
      content: 'updated body text',
    });
    expect(forumEditPayload(['forum_edit_thread', 'ID', '--content', 'updated body text'])).toEqual({
      target: 'ID',
      content: 'updated body text',
    });
    expect(forumEditPayload(['forum_edit_thread', 'ID', 'content=updated body'])).toEqual({
      target: 'ID',
      content: 'updated body',
    });
    expect(forumEditPayload(['forum_edit_thread', 'ID', '--content', 'hello'])).toEqual({
      target: 'ID',
      content: 'hello',
    });
    expect(forumEditPayload(['forum_edit_thread', 'ID', '--title', 'New title'])).toEqual({
      target: 'ID',
      title: 'New title',
    });
    expect(forumEditPayload(['forum_edit_thread', 'ID', '--title', 'New title', '--content', 'updated body'])).toEqual({
      target: 'ID',
      title: 'New title',
      content: 'updated body',
    });
    expect(forumEditPayload(['forum_edit_thread', 'ID', 'title=New title', 'content=updated body'])).toEqual({
      target: 'ID',
      title: 'New title',
      content: 'updated body',
    });
    expect(forumEditPayload(['forum_edit_thread', 'ID'])).toEqual({ target: 'ID' });
    expect(validateInternalRequiredArgs('forum_edit_thread', { thread_id: 'ID' })).toBeNull();
  });

  test('forum edit reply joins the remaining argv as content', () => {
    expect(forumEditPayload(['forum_edit_reply', 'ID', 'updated', 'reply', 'text'])).toEqual({
      target: 'ID',
      content: 'updated reply text',
    });
    expect(forumEditPayload(['forum_edit_reply', 'ID', '--content', 'updated reply'])).toEqual({
      target: 'ID',
      content: 'updated reply',
    });
    expect(validateInternalRequiredArgs('forum_edit_reply', { reply_id: 'ID' })).toBe('content');
  });

  test('unquoted --content words are not a body-only thread edit', () => {
    expect(forumEditPayload(['forum_edit_thread', 'ID', '--content', 'hello', 'world'])).toEqual({
      target: 'ID',
      content: 'hello',
      title: 'world',
    });
    expect(forumEditPayload(['forum_edit_thread', 'ID', '--content', 'updated', 'body', 'text'])).toEqual({
      target: 'ID',
      content: 'text',
      title: 'body',
    });
  });

  test('forum edit thread rejects category as an unknown field', () => {
    const result = parseInternalArgs(['forum_edit_thread', 'ID', 'category=general']);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors[0]).toMatchObject({
      field: 'category',
      code: 'unknown_field',
    });
    expect(result.errors[0]?.message).toContain('Unknown field "category"');
  });

  test('forum edit thread --content @file is the body', () => {
    const seen: string[] = [];
    expect(
      forumEditPayload(['forum_edit_thread', 'ID', '--content', '@post.md'], (filePath) => {
        seen.push(filePath);
        return { ok: true, value: 'file body' };
      }),
    ).toEqual({
      target: 'ID',
      content: 'file body',
    });
    expect(seen).toEqual(['post.md']);
  });
});
