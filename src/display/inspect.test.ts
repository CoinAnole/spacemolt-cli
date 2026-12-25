import { expect, test } from 'bun:test';
import type { GlobalOptions } from '../types.ts';
import { packageOperationLabel } from './catalog-detail.ts';
import { catalogEnergyCrystalItem } from './generic.fixtures.ts';
import { renderStructuredResult } from './index.ts';
import {
  inspectBaseContrabandEmptyFixture,
  inspectBaseFixture,
  inspectBaseRepairsFixture,
  inspectBaseSovereignMintInputsFixture,
  inspectBaseSovereignMintInternalFixture,
  inspectBaseSovereignMintPriceLimitedFixture,
  inspectCatalogBoardingModuleFixture,
  inspectCatalogModuleFixture,
  inspectCatalogShipFixture,
  inspectCatalogSkillFixture,
  inspectPoiFixture,
} from './inspect.fixtures.ts';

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

test('renders package inspect results with contents table', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'package:pkg_abc',
      kind: 'package',
      source: 'cargo',
      package: {
        package_id: 'pkg_abc',
        label: 'Main Belt Survey Supplies',
        size: 100,
        created_at: '2026-07-16T12:00:00Z',
        owner: { type: 'player', id: 'p1', name: 'PilotOne' },
        creator: {
          player_id: 'p1',
          username: 'PilotOne',
          faction: { type: 'player_faction', id: 'f1', name: 'Survey Corps', tag: 'SRV' },
        },
        contents: [
          { item_id: 'iron_ore', name: 'Iron Ore', quantity: 20, size: 20 },
          { item_id: 'copper_ore', name: 'Copper Ore', quantity: 10, size: 10 },
        ],
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout).toContain('=== Inspect: package:pkg_abc ===');
  expect(stdout).toContain('Kind: package');
  expect(stdout).toContain('Source: cargo');
  expect(stdout).toContain('Package: Main Belt Survey Supplies');
  expect(stdout).toContain('ID: pkg_abc');
  expect(stdout).toContain('Size: 100');
  expect(stdout).toContain('Owner: PilotOne (player)');
  expect(stdout).toContain('Creator: PilotOne / Survey Corps [SRV]');
  expect(stdout).toContain('Iron Ore');
  expect(stdout).toContain('Copper Ore');
  expect(stdout).toContain('iron_ore');
  // Gated optional: no nested shipment → no Shipment section
  expect(stdout).not.toContain('Shipment');
  expect(stdout).not.toContain('=== Response ===');
});

test('prints === Inspect: 0 === for a package inspect id of 0', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 0,
      kind: 'package',
      package: {
        package_id: 'pkg_zero_id',
        contents: [],
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout.split('\n')).toContain('=== Inspect: 0 ===');
  expect(stdout).not.toContain('unknown');
});

test('prints === Inspect: false === for a boolean inspect id', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: false,
      kind: 'package',
      package: {
        package_id: 'pkg_false_id',
        contents: [],
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout.split('\n')).toContain('=== Inspect: false ===');
  expect(stdout).not.toContain('unknown');
});

test('prints === Inspect: unknown === when a package inspect has no id', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      kind: 'package',
      package: {
        package_id: 'pkg_missing_id',
        contents: [],
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout.split('\n')).toContain('=== Inspect: unknown ===');
});

test('omits Kind when an inspect package has no kind', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'package:pkg_no_kind',
      package: {
        package_id: 'pkg_no_kind',
        contents: [],
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout.split('\n')).toContain('=== Inspect: package:pkg_no_kind ===');
  expect(stdout.split('\n')).toContain('ID: pkg_no_kind');
  const line = stdout.split('\n').find((entry) => entry.startsWith('Kind:'));
  expect(line).toBeUndefined();
});

test('omits Source when a package inspect has no source', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'package:pkg_no_source',
      kind: 'package',
      package: {
        package_id: 'pkg_no_source',
        contents: [],
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout.split('\n')).toContain('=== Inspect: package:pkg_no_source ===');
  expect(stdout.split('\n')).toContain('Kind: package');
  expect(stdout.split('\n')).toContain('ID: pkg_no_source');
  const line = stdout.split('\n').find((entry) => entry.startsWith('Source:'));
  expect(line).toBeUndefined();
});

test('prints Creator: PilotOne when the package creator has a username and no faction', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'package:pkg_creator',
      kind: 'package',
      source: 'cargo',
      package: {
        package_id: 'pkg_creator',
        label: 'Solo Survey Supplies',
        creator: { player_id: 'p1', username: 'PilotOne' },
        contents: [],
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  const line = stdout.split('\n').find((entry) => entry.startsWith('Creator:'));
  expect(line).toBe('Creator: PilotOne');
  expect(line).not.toContain('/');
});

test('prints Creator: p1 for a creator player_id with no username', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'package:pkg_creator_id',
      kind: 'package',
      source: 'cargo',
      package: {
        package_id: 'pkg_creator_id',
        label: 'Solo Survey Supplies',
        creator: { player_id: 'p1' },
        contents: [],
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  const line = stdout.split('\n').find((entry) => entry.startsWith('Creator:'));
  expect(line).toBe('Creator: p1');
});

test('prints Creator from faction when the creator has no username or player id', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'package:pkg_creator_faction',
      kind: 'package',
      source: 'cargo',
      package: {
        package_id: 'pkg_creator_faction',
        label: 'Survey Supplies',
        creator: {
          faction: { type: 'player_faction', id: 'f1', name: 'Survey Corps', tag: 'SRV' },
        },
        contents: [],
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  const line = stdout.split('\n').find((entry) => entry.startsWith('Creator:'));
  expect(line).toBe('Creator: Survey Corps [SRV]');
});

test('omits Creator when a package has no creator', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'package:pkg_no_creator',
      kind: 'package',
      package: {
        package_id: 'pkg_no_creator',
        contents: [],
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout.split('\n')).toContain('ID: pkg_no_creator');
  const line = stdout.split('\n').find((entry) => entry.startsWith('Creator:'));
  expect(line).toBeUndefined();
});

test('omits Creator when a creator record is empty', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'package:pkg_empty_creator',
      kind: 'package',
      package: {
        package_id: 'pkg_empty_creator',
        creator: {},
        contents: [],
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout.split('\n')).toContain('ID: pkg_empty_creator');
  const line = stdout.split('\n').find((entry) => entry.startsWith('Creator:'));
  expect(line).toBeUndefined();
});

test('prints Owner: PilotOne for an owner without type', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'package:pkg_owner',
      kind: 'package',
      source: 'cargo',
      package: {
        package_id: 'pkg_owner',
        label: 'Survey Supplies',
        owner: { id: 'p1', name: 'PilotOne' },
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  const line = stdout.split('\n').find((entry) => entry.startsWith('Owner:'));
  expect(line).toBe('Owner: PilotOne');
  expect(line).not.toContain('(');
});

test('prints Owner: SRV for a tag-only owner and not a bracketed tag', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'package:pkg_tag_owner',
      kind: 'package',
      source: 'cargo',
      package: {
        package_id: 'pkg_tag_owner',
        label: 'Survey Supplies',
        owner: { id: 'f1', tag: 'SRV' },
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  const line = stdout.split('\n').find((entry) => entry.startsWith('Owner:'));
  expect(line).toBe('Owner: SRV');
  expect(line).not.toContain('[');
});

test('prints Owner: p1 for an id-only owner', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'package:pkg_id_owner',
      kind: 'package',
      source: 'cargo',
      package: {
        package_id: 'pkg_id_owner',
        label: 'Survey Supplies',
        owner: { id: 'p1' },
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  const line = stdout.split('\n').find((entry) => entry.startsWith('Owner:'));
  expect(line).toBe('Owner: p1');
});

test('omits Owner when a package has no owner', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'package:pkg_no_owner',
      kind: 'package',
      package: {
        package_id: 'pkg_no_owner',
        contents: [],
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout.split('\n')).toContain('ID: pkg_no_owner');
  const line = stdout.split('\n').find((entry) => entry.startsWith('Owner:'));
  expect(line).toBeUndefined();
});

test('omits Owner when an owner record has only a type', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'package:pkg_type_owner',
      kind: 'package',
      package: {
        package_id: 'pkg_type_owner',
        owner: { type: 'player' },
        contents: [],
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout.split('\n')).toContain('ID: pkg_type_owner');
  const line = stdout.split('\n').find((entry) => entry.startsWith('Owner:'));
  expect(line).toBeUndefined();
});

test('prints Package for a package without a label', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'package:pkg_bare',
      kind: 'package',
      source: 'cargo',
      package: {
        package_id: 'pkg_bare',
        size: 10,
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout.split('\n')).toContain('Package');
  expect(stdout).not.toContain('Package:');
});

test('prints Package for a package label of only spaces', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'package:pkg_spaces',
      kind: 'package',
      source: 'cargo',
      package: {
        package_id: 'pkg_spaces',
        label: '   ',
        size: 10,
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout.split('\n')).toContain('Package');
  expect(stdout).not.toContain('Package:');
});

test('omits Created when created_at is only spaces', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'package:pkg_spaces',
      kind: 'package',
      source: 'cargo',
      package: {
        package_id: 'pkg_spaces',
        label: 'Sealed crate',
        size: 10,
        created_at: '   ',
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout.split('\n')).toContain('Package: Sealed crate');
  const line = stdout.split('\n').find((entry) => entry.startsWith('Created:'));
  expect(line).toBeUndefined();
});

test('renders package inspect freight shipment summary when nested shipment is present', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'package:pkg_freight',
      kind: 'package',
      source: 'cargo',
      package: {
        package_id: 'pkg_freight',
        label: 'Sealed Reactor Parts',
        size: 50,
        created_at: '2026-07-26T12:00:00Z',
        owner: { type: 'player', id: 'p1', name: 'PilotOne' },
        creator: {
          player_id: 'p1',
          username: 'PilotOne',
          faction: { type: 'player_faction', id: 'f1', name: 'Survey Corps', tag: 'SRV' },
        },
        contents: [{ item_id: 'reactor_parts', name: 'Reactor Parts', quantity: 1, size: 50 }],
        // OpenAPI InspectPackageShipment required + optional late fee
        shipment: {
          shipment_id: 'shipment-late-1',
          status: 'in_transit',
          role: 'carrier',
          destination_base_id: 'sirius_observatory',
          destination_name: 'Sirius Observatory',
          destination_system: 'Sirius',
          base_reward: 22000,
          payout_if_delivered_now: 0,
          failure_debt: 72000,
          ticks_to_deadline: -15,
          ticks_to_recovery_deadline: 2865,
          late: true,
          late_fee_if_delivered_now: 400,
        },
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout).toContain('Package: Sealed Reactor Parts');
  expect(stdout).toContain('Shipment');
  expect(stdout).toContain('Contract: shipment-late-1');
  expect(stdout).toContain('Status: in_transit');
  expect(stdout).toContain('Role: carrier');
  // Design destination: name / system (base_id)
  expect(stdout).toContain('Destination: Sirius Observatory / Sirius (sirius_observatory)');
  expect(stdout).toContain('Base reward: 22,000 cr');
  expect(stdout).toContain('Payout if delivered now: 0 cr');
  expect(stdout).toContain('Failure debt: 72,000 cr');
  expect(stdout).toContain('Late fee if delivered now: 400 cr');
  // Negative overdue ticks must not be clamped (exact values)
  expect(stdout).toContain('Ticks to deadline: -15 ticks');
  expect(stdout).toContain('Ticks to recovery deadline: 2,865 ticks');
  expect(stdout).toContain('Late: yes');
  // Shipment section appears before contents table
  expect(stdout.indexOf('Shipment')).toBeLessThan(stdout.indexOf('=== Contents ==='));
  expect(stdout).not.toContain('=== Response ===');
  expect(stdout).not.toContain('[object Object]');
});

test('omits the Base reward line when shipment base_reward is the string 22000', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'package:pkg_string_reward',
      kind: 'package',
      package: {
        package_id: 'pkg_string_reward',
        label: 'String reward',
        contents: [],
        shipment: {
          shipment_id: 'shipment-string-reward',
          base_reward: '22000',
        },
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout).toContain('Contract: shipment-string-reward');
  expect(stdout).not.toContain('Base reward');
  expect(stdout).not.toContain('22000');
});

test('prints Ticks to deadline: 0 ticks for a zero deadline', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'package:pkg_zero_deadline',
      kind: 'package',
      package: {
        package_id: 'pkg_zero_deadline',
        label: 'Zero deadline',
        contents: [],
        shipment: {
          ticks_to_deadline: 0,
        },
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout.split('\n')).toContain('Ticks to deadline: 0 ticks');
});

test('prints Contract and omits Ticks to deadline when ticks_to_deadline is NaN', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'package:pkg_nan_deadline',
      kind: 'package',
      package: {
        package_id: 'pkg_nan_deadline',
        label: 'NaN deadline',
        contents: [],
        shipment: {
          shipment_id: 'shipment-nan-1',
          ticks_to_deadline: Number.NaN,
        },
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout).toContain('Contract: shipment-nan-1');
  expect(stdout).not.toContain('Ticks to deadline');
});

test('omits Ticks to deadline when ticks_to_deadline is not a number', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'package:pkg_string_deadline',
      kind: 'package',
      package: {
        package_id: 'pkg_string_deadline',
        label: 'String deadline',
        contents: [],
        shipment: {
          shipment_id: 'shipment-string-deadline',
          ticks_to_deadline: '15',
        },
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout).toContain('Contract: shipment-string-deadline');
  expect(stdout).not.toContain('Ticks to deadline');
});

test('omits gated shipment fields when optional late fee is absent and late is false', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'package:pkg_on_time',
      kind: 'package',
      package: {
        package_id: 'pkg_on_time',
        label: 'On-time run',
        size: 10,
        created_at: '2026-07-26T12:00:00Z',
        owner: { type: 'player', id: 'p1', name: 'PilotOne' },
        creator: { player_id: 'p1', username: 'PilotOne' },
        contents: [],
        shipment: {
          shipment_id: 'shipment-on-time-1',
          status: 'in_transit',
          role: 'carrier',
          destination_base_id: 'nova_central',
          destination_name: 'Nova Central',
          destination_system: 'centauri',
          base_reward: 12000,
          payout_if_delivered_now: 12000,
          failure_debt: 500,
          ticks_to_deadline: 28,
          ticks_to_recovery_deadline: 2908,
          late: false,
        },
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout).toContain('Late: no');
  expect(stdout).toContain('Contract: shipment-on-time-1');
  expect(stdout).toContain('Destination: Nova Central / centauri (nova_central)');
  expect(stdout).toContain('Payout if delivered now: 12,000 cr');
  // Optional late fee gated — omit line entirely when absent
  expect(stdout).not.toContain('Late fee if delivered now');
  expect(stdout).not.toContain('=== Response ===');
});

test('omits Late when shipment late is absent', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'package:pkg_no_late',
      kind: 'package',
      package: {
        package_id: 'pkg_no_late',
        label: 'No late field',
        contents: [],
        shipment: {
          shipment_id: 'shipment-no-late',
        },
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout).toContain('Contract: shipment-no-late');
  expect(stdout).not.toContain('Late:');
});

test('prints a base-id-only shipment destination without a slash or parenthesis', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'package:pkg_base_only',
      kind: 'package',
      package: {
        package_id: 'pkg_base_only',
        label: 'Base id only',
        size: 1,
        created_at: '2026-07-26T12:00:00Z',
        owner: { type: 'player', id: 'p1', name: 'PilotOne' },
        creator: { player_id: 'p1', username: 'PilotOne' },
        contents: [],
        shipment: {
          destination_base_id: 'sirius_observatory',
        },
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  const line = stdout.split('\n').find((entry) => entry.startsWith('Destination:'));
  expect(line).toBe('Destination: sirius_observatory');
  expect(line).not.toContain('/');
  expect(line).not.toContain('(');
  expect(line).not.toContain(')');
});

test('prints a system and base id destination without a name or a slash', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'package:pkg_system_base',
      kind: 'package',
      package: {
        package_id: 'pkg_system_base',
        label: 'System and base',
        size: 1,
        created_at: '2026-07-26T12:00:00Z',
        owner: { type: 'player', id: 'p1', name: 'PilotOne' },
        creator: { player_id: 'p1', username: 'PilotOne' },
        contents: [],
        shipment: {
          destination_system: 'Sirius',
          destination_base_id: 'sirius_observatory',
        },
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  const line = stdout.split('\n').find((entry) => entry.startsWith('Destination:'));
  expect(line).toBe('Destination: Sirius (sirius_observatory)');
  expect(line).not.toContain('/');
});

test('prints a name-and-system destination without destination_base_id or parenthesis', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'package:pkg_labels',
      kind: 'package',
      package: {
        package_id: 'pkg_labels',
        label: 'Labels only',
        size: 1,
        created_at: '2026-07-26T12:00:00Z',
        owner: { type: 'player', id: 'p1', name: 'PilotOne' },
        creator: { player_id: 'p1', username: 'PilotOne' },
        contents: [],
        shipment: {
          destination_name: 'Sirius Observatory',
          destination_system: 'Sirius',
        },
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  const line = stdout.split('\n').find((entry) => entry.startsWith('Destination:'));
  expect(line).toBe('Destination: Sirius Observatory / Sirius');
  expect(line).not.toContain('(');
  expect(line).not.toContain(')');
});

test('prints Destination name and base id without destination_system or a slash', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'package:pkg_name_base',
      kind: 'package',
      package: {
        package_id: 'pkg_name_base',
        label: 'Name and base',
        size: 1,
        created_at: '2026-07-26T12:00:00Z',
        owner: { type: 'player', id: 'p1', name: 'PilotOne' },
        creator: { player_id: 'p1', username: 'PilotOne' },
        contents: [],
        shipment: {
          destination_base_id: 'sirius_observatory',
          destination_name: 'Sirius Observatory',
        },
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  const line = stdout.split('\n').find((entry) => entry.startsWith('Destination:'));
  expect(line).toBe('Destination: Sirius Observatory (sirius_observatory)');
  expect(line).not.toContain('/');
});

test('prints a system-only shipment destination without a slash or parenthesis', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'package:pkg_system_only',
      kind: 'package',
      package: {
        package_id: 'pkg_system_only',
        label: 'System only',
        size: 1,
        created_at: '2026-07-26T12:00:00Z',
        owner: { type: 'player', id: 'p1', name: 'PilotOne' },
        creator: { player_id: 'p1', username: 'PilotOne' },
        contents: [],
        shipment: {
          destination_system: 'Sirius',
        },
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  const line = stdout.split('\n').find((entry) => entry.startsWith('Destination:'));
  expect(line).toBe('Destination: Sirius');
  expect(line).not.toContain('/');
  expect(line).not.toContain('(');
  expect(line).not.toContain(')');
});

test('suppresses bare Shipment heading when shipment record has no formattable fields', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'package:pkg_empty_ship',
      kind: 'package',
      package: {
        package_id: 'pkg_empty_ship',
        label: 'Empty shipment bag',
        size: 1,
        created_at: '2026-07-26T12:00:00Z',
        owner: { type: 'player', id: 'p1', name: 'PilotOne' },
        creator: { player_id: 'p1', username: 'PilotOne' },
        contents: [],
        shipment: {},
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout).toContain('Package: Empty shipment bag');
  expect(stdout).not.toContain('Shipment');
  expect(stdout).not.toContain('Contract:');
  expect(stdout).not.toContain('=== Response ===');
});

test('ignores non-record package.shipment values', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'package:pkg_bad_ship',
      kind: 'package',
      package: {
        package_id: 'pkg_bad_ship',
        label: 'Bad shipment type',
        size: 1,
        created_at: '2026-07-26T12:00:00Z',
        owner: { type: 'player', id: 'p1', name: 'PilotOne' },
        creator: { player_id: 'p1', username: 'PilotOne' },
        contents: [],
        shipment: 'not-a-record',
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout).not.toContain('Shipment');
  expect(stdout).not.toContain('[object Object]');
});

test('inspect package prints Contents: (empty) when contents is empty', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'package:pkg_empty',
      kind: 'package',
      package: {
        package_id: 'pkg_empty',
        label: 'Empty crate',
        contents: [],
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout).toContain('Contents: (empty)');
});

test('inspect package prints Contents: (empty) for non-record contents and does not print the raw entries', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'package:pkg_raw',
      kind: 'package',
      package: {
        package_id: 'pkg_raw',
        label: 'Raw crate',
        contents: ['RAW_CONTENTS_ENTRY', 'RAW_CONTENTS_NEXT'],
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout.split('\n')).toContain('Contents: (empty)');
  expect(stdout).not.toContain('RAW_CONTENTS_ENTRY');
  expect(stdout).not.toContain('RAW_CONTENTS_NEXT');
});

test('inspect package prints Contents: (empty) for a non-array contents string', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'package:pkg_raw_string',
      kind: 'package',
      package: {
        package_id: 'pkg_raw_string',
        label: 'Raw string crate',
        contents: 'RAW_CONTENTS_STRING',
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout).toContain('Contents: (empty)');
  expect(stdout).not.toContain('RAW_CONTENTS_STRING');
});

test('inspect package prints Size: 0 when package size is zero', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'package:pkg_zero',
      kind: 'package',
      package: {
        package_id: 'pkg_zero',
        label: 'Zero crate',
        size: 0,
        contents: [],
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout.split('\n')).toContain('Size: 0');
});

test('inspect package prints Size: null when package size is null', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'package:pkg_null',
      kind: 'package',
      package: {
        package_id: 'pkg_null',
        label: 'Null crate',
        size: null,
        contents: [],
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout.split('\n')).toContain('Size: null');
});

test('omits Size when a package omits size', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'package:pkg_zero',
      kind: 'package',
      package: {
        package_id: 'pkg_zero',
        label: 'Zero crate',
        contents: [],
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout.split('\n')).toContain('Package: Zero crate');
  const line = stdout.split('\n').find((entry) => entry.startsWith('Size:'));
  expect(line).toBeUndefined();
});

test('omits ID when a package has no package_id', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'package:pkg_no_package_id',
      kind: 'package',
      package: {
        label: 'Unidentified crate',
        contents: [],
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout.split('\n')).toContain('Contents: (empty)');
  const line = stdout.split('\n').find((entry) => entry.startsWith('ID:'));
  expect(line).toBeUndefined();
});

test('renders system inspect results with faction intel', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'sol',
      kind: 'system',
      system: {
        system_id: 'sol',
        name: 'Sol',
        empire: 'solarian',
        online: 12,
        poi_count: 4,
        position: { x: 0, y: 0 },
        connections: ['alpha_centauri', 'barnards_star'],
        visited: true,
        visited_at: '2026-01-01T00:00:00Z',
        description: 'The cradle of humanity.',
      },
      faction_system_intel: {
        name: 'Sol',
        empire: 'solarian',
        pois: [
          { id: 'earth_station', name: 'Earth Station' },
          { id: 'main_belt', name: 'Main Belt' },
        ],
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout).toContain('=== Inspect: sol ===');
  expect(stdout).toContain('Kind: system');
  expect(stdout).toContain('System: Sol');
  expect(stdout).toContain('ID: sol');
  expect(stdout).toContain('Empire: solarian');
  expect(stdout).toContain('Position: (0, 0)');
  expect(stdout).toContain('Connections: alpha_centauri, barnards_star');
  expect(stdout).toContain('Visited: true');
  expect(stdout).toContain('Visited at: 2026-01-01T00:00:00Z');
  expect(stdout).toContain('The cradle of humanity.');
  expect(stdout).toContain('Faction intel');
  expect(stdout).toContain('Earth Station');
  expect(stdout).toContain('Known POIs (2): Earth Station, Main Belt');
  expect(stdout).not.toContain('=== Response ===');
});

test('prints exactly Known POIs (2): Earth Station, Main Belt for two named POIs', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'sol',
      kind: 'system',
      system: {
        system_id: 'sol',
        name: 'Sol',
      },
      faction_system_intel: {
        pois: [
          { id: 'earth_station', name: 'Earth Station' },
          { id: 'main_belt', name: 'Main Belt' },
        ],
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  const line = stdout.split('\n').find((entry) => entry.startsWith('Known POIs'));
  expect(line).toBe('Known POIs (2): Earth Station, Main Belt');
});

test('omits Visited at when visited_at is only spaces', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'sol',
      kind: 'system',
      system: {
        system_id: 'sol',
        name: 'Sol',
        visited_at: '   ',
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout.split('\n')).toContain('System: Sol');
  const line = stdout.split('\n').find((entry) => entry.startsWith('Visited at:'));
  expect(line).toBeUndefined();
});

test('prints Visited: false when system visited is false', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'sol',
      kind: 'system',
      system: {
        system_id: 'sol',
        name: 'Sol',
        visited: false,
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout.split('\n')).toContain('Visited: false');
});

test('omits Visited when a system omits visited', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'sol',
      kind: 'system',
      system: {
        system_id: 'sol',
        name: 'Sol',
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout.split('\n')).toContain('System: Sol');
  const line = stdout.split('\n').find((entry) => entry.startsWith('Visited:'));
  expect(line).toBeUndefined();
});

test('omits Faction intel when a system has no faction_system_intel', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'sol',
      kind: 'system',
      system: {
        system_id: 'sol',
        name: 'Sol',
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout.split('\n')).toContain('System: Sol');
  expect(stdout).not.toContain('Faction intel');
});

test('omits Faction intel when faction_system_intel is a non-record string', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'sol',
      kind: 'system',
      system: {
        system_id: 'sol',
        name: 'Sol',
      },
      faction_system_intel: 'RAW_FACTION_SYSTEM_INTEL',
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout.split('\n')).toContain('System: Sol');
  expect(stdout).not.toContain('Faction intel');
  expect(stdout).not.toContain('RAW_FACTION_SYSTEM_INTEL');
});

test('omits Connections when a system connections array is empty', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'sol',
      kind: 'system',
      system: {
        system_id: 'sol',
        name: 'Sol',
        connections: [],
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout).toContain('System: Sol');
  expect(stdout).not.toContain('Connections:');
});

test('omits Connections when system connections is not an array', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'sol',
      kind: 'system',
      system: {
        system_id: 'sol',
        name: 'Sol',
        connections: 'alpha_centauri',
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout).toContain('System: Sol');
  expect(stdout).not.toContain('Connections:');
});

test('omits a system description that is only spaces', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'sol',
      kind: 'system',
      system: {
        system_id: 'sol',
        name: 'Sol',
        description: '   ',
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout).toContain('System: Sol');
  expect(stdout.split('\n')).not.toContain('   ');
});

test('prints the trimmed system description without the untrimmed source', () => {
  const description = '  Padded cradle note.  ';
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'sol',
      kind: 'system',
      system: {
        system_id: 'sol',
        name: 'Sol',
        description,
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  const line = stdout.split('\n').find((entry) => entry.includes('Padded cradle note.'));
  expect(line).toBe('Padded cradle note.');
  expect(stdout).not.toContain('  Padded cradle note.  ');
});

test('omits a non-string system description and does not print the object', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'sol',
      kind: 'system',
      system: {
        system_id: 'sol',
        name: 'Sol',
        description: { note: 'DESCRIPTION_OBJECT' },
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout).toContain('System: Sol');
  expect(stdout).not.toContain('DESCRIPTION_OBJECT');
  expect(stdout).not.toContain('[object Object]');
});

test('prints System: unknown when a system has no name and no system_id', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'mystery',
      kind: 'system',
      system: {},
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout.split('\n')).toContain('System: unknown');
});

test('prints System: sol when a system has a system_id and no name', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'sol',
      kind: 'system',
      system: {
        system_id: 'sol',
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout.split('\n')).toContain('System: sol');
});

test('prints System: 0 and omits ID: 0 for a system_id of 0', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'sol',
      kind: 'system',
      system: {
        system_id: 0,
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout.split('\n')).toContain('System: 0');
  expect(stdout).not.toContain('ID: 0');
});

test('prints Station: earth_station when a base has an id and no name', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'earth_station',
      kind: 'base',
      base: {
        base: {
          id: 'earth_station',
        },
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout.split('\n')).toContain('Station: earth_station');
});

test('prints Station: earth_station when a station name is an empty string', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'earth_station',
      kind: 'base',
      base: {
        base: {
          id: 'earth_station',
          name: '',
        },
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  const line = stdout.split('\n').find((entry) => entry.startsWith('Station:'));
  expect(line).toBe('Station: earth_station');
});

test('prints Station and ID from a flat base payload with a name and id', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'earth_station',
      kind: 'base',
      base: {
        name: 'Earth Station',
        id: 'earth_station',
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout.split('\n')).toContain('Station: Earth Station');
  expect(stdout.split('\n')).toContain('ID: earth_station');
});

test('prints Station: undefined when a base has neither name nor id', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'earth_station',
      kind: 'base',
      base: {
        base: {},
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout.split('\n')).toContain('Station: undefined');
});

test('prints Name: Sol for the system faction-intel name', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'sol',
      kind: 'system',
      system: {
        system_id: 'sol',
        name: 'Sol',
      },
      faction_system_intel: {
        name: 'Sol',
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout.split('\n')).toContain('Name: Sol');
});

test('omits the Position line for a partial position with x 0 and no y', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'sol',
      kind: 'system',
      system: {
        system_id: 'sol',
        name: 'Sol',
        position: { x: 0 },
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout).not.toContain('Position');
});

test('prints Position: (null, 4) when a system coordinate is null', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'sol',
      kind: 'system',
      system: {
        system_id: 'sol',
        name: 'Sol',
        position: { x: null, y: 4 },
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout.split('\n')).toContain('Position: (null, 4)');
});

test('omits the Position line when system position has y and no x', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'sol',
      kind: 'system',
      system: {
        system_id: 'sol',
        name: 'Sol',
        position: { y: 0 },
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout).not.toContain('Position');
});

test('omits the Position line when system position is null', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'sol',
      kind: 'system',
      system: {
        system_id: 'sol',
        name: 'Sol',
        position: null,
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout).not.toContain('Position:');
});

test('prints Empire: None for an empty system empire and omits the Empire line when the key is absent', () => {
  const empty = renderStructuredResult(
    'inspect',
    {
      id: 'sol',
      kind: 'system',
      system: {
        system_id: 'sol',
        name: 'Sol',
        empire: '',
      },
    },
    options,
    context,
  );
  const absent = renderStructuredResult(
    'inspect',
    {
      id: 'sol',
      kind: 'system',
      system: {
        system_id: 'sol',
        name: 'Sol',
      },
    },
    options,
    context,
  );

  expect(empty.success).toBe(true);
  expect(absent.success).toBe(true);
  const emptyStdout = empty.stdout.join('\n');
  const absentStdout = absent.stdout.join('\n');
  expect(emptyStdout.split('\n')).toContain('Empire: None');
  expect(absentStdout).not.toContain('Empire:');
});

test('prints Empire: kepler from faction system intel when the system has no empire', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'sol',
      kind: 'system',
      system: {
        system_id: 'sol',
        name: 'Sol',
      },
      faction_system_intel: {
        empire: 'kepler',
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout.split('\n')).toContain('Empire: kepler');
});

test('prints Empire: None for an empty faction-intel empire', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'sol',
      kind: 'system',
      system: {
        system_id: 'sol',
        name: 'Sol',
      },
      faction_system_intel: {
        empire: '',
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout.split('\n')).toContain('Empire: None');
});

test('prints Name: Sol and omits Empire when faction system intel has a name and no empire key', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'sol',
      kind: 'system',
      system: {
        system_id: 'sol',
        name: 'Sol',
      },
      faction_system_intel: {
        name: 'Sol',
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout.split('\n')).toContain('Name: Sol');
  const line = stdout.split('\n').find((entry) => entry.startsWith('Empire:'));
  expect(line).toBeUndefined();
});

test('omits Name when faction system intel has no name', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'sol',
      kind: 'system',
      system: {
        system_id: 'sol',
        name: 'Sol',
      },
      faction_system_intel: {
        empire: 'kepler',
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  const empire = stdout.split('\n').find((entry) => entry.startsWith('Empire:'));
  expect(empire).toBe('Empire: kepler');
  const name = stdout.split('\n').find((entry) => entry.startsWith('Name:'));
  expect(name).toBeUndefined();
});

test('prints Known POIs: 2 when faction system POI records have no usable name or id', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'sol',
      kind: 'system',
      system: {
        system_id: 'sol',
        name: 'Sol',
      },
      faction_system_intel: {
        pois: [{}, {}],
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout.split('\n')).toContain('Known POIs: 2');
  expect(stdout).not.toContain('Known POIs (2)');
});

test('prints Known POIs from the poi id when the name is missing', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'sol',
      kind: 'system',
      system: {
        system_id: 'sol',
        name: 'Sol',
      },
      faction_system_intel: {
        pois: [{ id: 'earth_station' }],
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  const line = stdout.split('\n').find((entry) => entry.startsWith('Known POIs'));
  expect(line).toBe('Known POIs (1): earth_station');
});

test('prints a Known POIs suffix when faction system intel has more than 12 POIs', () => {
  const pois = Array.from({ length: 13 }, (_, index) => ({
    id: `poi_${index + 1}`,
    name: index === 12 ? 'omitted_thirteenth_poi' : `Station ${index + 1}`,
  }));
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'sol',
      kind: 'system',
      system: {
        system_id: 'sol',
        name: 'Sol',
      },
      faction_system_intel: {
        name: 'Sol',
        pois,
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout).toContain('Known POIs (13):');
  expect(stdout).toContain(', ... and 1 more');
  expect(stdout).not.toContain('omitted_thirteenth_poi');
});

test('omits Known POIs when a faction system pois array is empty', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'sol',
      kind: 'system',
      system: {
        system_id: 'sol',
        name: 'Sol',
      },
      faction_system_intel: {
        pois: [],
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout).toContain('Faction intel');
  expect(stdout).not.toContain('Known POIs');
});

test('omits Known POIs when a faction system pois value is not an array and does not print that raw value', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'sol',
      kind: 'system',
      system: {
        system_id: 'sol',
        name: 'Sol',
      },
      faction_system_intel: {
        pois: 'RAW_POIS_VALUE',
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout).toContain('Faction intel');
  expect(stdout).not.toContain('Known POIs');
  expect(stdout).not.toContain('RAW_POIS_VALUE');
});

test('inspect system prints Online and POIs when those counts are present', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'sol',
      kind: 'system',
      system: {
        system_id: 'sol',
        name: 'Sol',
        online: 12,
        poi_count: 4,
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout).toContain('Online: 12');
  expect(stdout).toContain('POIs: 4');
});

test('inspect system does not print claims', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'sol',
      kind: 'system',
      system: {
        system_id: 'sol',
        name: 'Sol',
        claims: [
          {
            faction_name: 'Zed',
            faction_tag: 'ZED',
            faction_id: 'fac_z',
            control: 40,
            faction_color: '#11aa22',
            treaty_id: 'treaty-sol',
          },
        ],
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout).toContain('System: Sol');
  expect(stdout).not.toContain('Claims');
  expect(stdout).not.toContain('treaty-sol');
  expect(stdout).not.toContain('fac_z');
  expect(stdout).not.toContain('Zed');
});

test('prints Online: 0 and POIs: 0 for zero system counts', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'sol',
      kind: 'system',
      system: {
        system_id: 'sol',
        name: 'Sol',
        online: 0,
        poi_count: 0,
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout.split('\n')).toContain('Online: 0');
  expect(stdout.split('\n')).toContain('POIs: 0');
});

test('omits Online when a system omits online', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'sol',
      kind: 'system',
      system: {
        system_id: 'sol',
        name: 'Sol',
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout.split('\n')).toContain('System: Sol');
  const line = stdout.split('\n').find((entry) => entry.startsWith('Online:'));
  expect(line).toBeUndefined();
});

test('omits POIs when a system omits poi_count', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'sol',
      kind: 'system',
      system: {
        system_id: 'sol',
        name: 'Sol',
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout.split('\n')).toContain('System: Sol');
  const line = stdout.split('\n').find((entry) => entry.startsWith('POIs:'));
  expect(line).toBeUndefined();
});

test('renders catalog inspect results for an item lookup with details', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'iron_ore',
      kind: 'catalog',
      catalog: {
        type: 'items',
        items: [
          {
            id: 'iron_ore',
            name: 'Iron Ore',
            category: 'ore',
            size: 1,
            base_value: 2,
            description: 'Raw iron-bearing rock.',
          },
        ],
        page: 1,
        total_pages: 1,
        total: 1,
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout).toContain('=== Inspect: iron_ore ===');
  expect(stdout).toContain('Kind: catalog');
  expect(stdout).toContain('Catalog (items)');
  expect(stdout).toContain('Iron Ore');
  expect(stdout).toContain('iron_ore');
  const entryHeader = stdout.split('\n').find((line) => line.includes('Name') && line.includes('Category'));
  expect(entryHeader).toBeDefined();
  expect(entryHeader).toContain('Size');
  expect(entryHeader).toContain('Value');
  expect(stdout).toContain('Details');
  expect(stdout).toContain('Raw iron-bearing rock.');
  expect(stdout).toContain('Size: 1');
  expect(stdout).toContain('Base value: 2');
  expect(stdout).toContain('Page 1/1');
  expect(stdout).not.toContain('Mining group');
  expect(stdout).not.toContain('=== Response ===');
});

test('omits Slot from the entry header for a single catalog item without a slot string', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'iron_ore',
      kind: 'catalog',
      catalog: {
        type: 'items',
        items: [
          {
            id: 'iron_ore',
            name: 'Iron Ore',
            category: 'ore',
            size: 1,
            base_value: 2,
          },
        ],
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  const entryHeader = stdout.split('\n').find((line) => line.includes('Name') && line.includes('Category'));
  expect(entryHeader).toBeDefined();
  expect(entryHeader).not.toContain('Slot');
});

test('prints Slot in the entry header for a single catalog item with an empty-string slot', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'iron_ore',
      kind: 'catalog',
      catalog: {
        type: 'items',
        items: [
          {
            id: 'iron_ore',
            name: 'Iron Ore',
            category: 'ore',
            size: 1,
            base_value: 2,
            slot: '',
          },
        ],
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  const entryHeader = stdout.split('\n').find((line) => line.includes('Name') && line.includes('Category'));
  expect(entryHeader).toBeDefined();
  expect(entryHeader).toContain('Slot');
});

test('prints Catalog (catalog) when the catalog type is missing', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'typeless_catalog',
      kind: 'catalog',
      catalog: {},
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout).toContain('Catalog (catalog)');
});

test('omits a blank catalog message', () => {
  const blank = renderStructuredResult(
    'inspect',
    {
      id: 'typeless_catalog',
      kind: 'catalog',
      catalog: {
        message: '',
      },
    },
    options,
    context,
  );
  const omitted = renderStructuredResult(
    'inspect',
    {
      id: 'typeless_catalog',
      kind: 'catalog',
      catalog: {},
    },
    options,
    context,
  );

  expect(blank.success).toBe(true);
  expect(omitted.success).toBe(true);
  expect(blank.stdout.join('\n')).toEqual(omitted.stdout.join('\n'));
});

test('prints Page ?/1 (? total) for a partial catalog page when only total_pages is set', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'partial_catalog',
      kind: 'catalog',
      catalog: {
        type: 'items',
        total_pages: 1,
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout.split('\n')).toContain('Page ?/1 (? total)');
});

test('prints Page 1/? (? total) when only the catalog page is set', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'page_only_catalog',
      kind: 'catalog',
      catalog: {
        type: 'items',
        page: 1,
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout.split('\n')).toContain('Page 1/? (? total)');
});

test('prints Page ?/? (0 total) when only the catalog total is 0', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'total_only_catalog',
      kind: 'catalog',
      catalog: {
        type: 'items',
        total: 0,
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout.split('\n')).toContain('Page ?/? (0 total)');
});

test('prints Page 0/2 (0 total) for a zero catalog page', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'zero_catalog_page',
      kind: 'catalog',
      catalog: {
        type: 'items',
        page: 0,
        total_pages: 2,
        total: 0,
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout.split('\n')).toContain('Page 0/2 (0 total)');
});

test('omits the Page line for a catalog with no page, total_pages, or total', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'unpaged_catalog',
      kind: 'catalog',
      catalog: {
        type: 'items',
        items: [
          {
            id: 'iron_ore',
            name: 'Iron Ore',
            category: 'ore',
          },
        ],
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout).toContain('Catalog (items)');
  expect(stdout).not.toContain('Page ');
});

test('prints Page ?/? (? total) when only the catalog page is null', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'null_page_catalog',
      kind: 'catalog',
      catalog: {
        type: 'items',
        page: null,
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout.split('\n')).toContain('Page ?/? (? total)');
});

test('inspect catalog prints Entries and omits Details when more than one item is returned', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'ores',
      kind: 'catalog',
      catalog: {
        type: 'items',
        items: [
          { id: 'iron_ore', name: 'Iron Ore', category: 'ore', size: 1, base_value: 2 },
          { id: 'copper_ore', name: 'Copper Ore', category: 'ore', size: 1, base_value: 3 },
        ],
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout.split('\n')).toContain('=== Entries ===');
  expect(stdout).not.toContain('Details');
  expect(stdout).not.toContain('=== Entry ===');
});

test('omits Entries and Details for non-record catalog item strings', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'ores',
      kind: 'catalog',
      catalog: {
        type: 'items',
        items: ['RAW_CATALOG_ITEM', 'RAW_CATALOG_NEXT'],
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout).toContain('Catalog (items)');
  expect(stdout).not.toContain('Entries');
  expect(stdout).not.toContain('Details');
  expect(stdout).not.toContain('RAW_CATALOG_ITEM');
  expect(stdout).not.toContain('RAW_CATALOG_NEXT');
});

test('omits Slot from the entry header and omits Details for two slotted item rows', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'modules',
      kind: 'catalog',
      catalog: {
        type: 'items',
        items: [
          {
            id: 'warp_scrambler',
            name: 'Warp Scrambler',
            category: 'utility',
            size: 10,
            base_value: 4500,
            slot: 'utility',
          },
          {
            id: 'adaptive_shield',
            name: 'Adaptive Shield',
            category: 'defense',
            size: 10,
            base_value: 21000,
            slot: 'defense',
          },
        ],
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  const entryHeader = stdout.split('\n').find((line) => line.includes('Name') && line.includes('Category'));
  expect(stdout.split('\n')).toContain('=== Entries ===');
  expect(entryHeader).toBeDefined();
  expect(entryHeader).not.toContain('Slot');
  expect(stdout).not.toContain('Details');
  expect(stdout).not.toContain('=== Entry ===');
});

test('prints (No catalog entries in this response) for a catalog with no items, recipes, or analysis', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'empty_catalog',
      kind: 'catalog',
      catalog: {
        type: 'items',
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout.split('\n')).toContain('(No catalog entries in this response)');
});

test('prints Estimated material cost: 0 without an analysis record', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'cost_only_catalog',
      kind: 'catalog',
      catalog: {
        type: 'items',
        estimated_material_cost: 0,
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout).toContain('Estimated material cost: 0');
  expect(stdout).not.toContain('Analysis');
});

test('prints Estimated material cost: 0 inside an analysis record', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'analysis_cost_catalog',
      kind: 'catalog',
      catalog: {
        type: 'items',
        analysis: {},
        estimated_material_cost: 0,
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout).toContain('Analysis');
  expect(stdout).toContain('Estimated material cost: 0');
});

test('omits Estimated material cost when analysis has no cost', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'analysis_only_catalog',
      kind: 'catalog',
      catalog: {
        type: 'items',
        analysis: {},
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout).toContain('Analysis');
  expect(stdout).not.toContain('Estimated material cost');
});

test('prints Analysis and omits (No catalog entries in this response) for an analysis-only item catalog', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'analysis_only_catalog',
      kind: 'catalog',
      catalog: {
        type: 'items',
        analysis: {},
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout).toContain('Analysis');
  expect(stdout).not.toContain('(No catalog entries in this response)');
});

test('omits Raw materials when catalog analysis has no raw_materials', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'analysis_only_catalog',
      kind: 'catalog',
      catalog: {
        type: 'items',
        analysis: {},
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout).toContain('Analysis');
  expect(stdout).not.toContain('Raw materials:');
});

test('prints Analysis and omits Raw materials when raw_materials are non-records', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'analysis_catalog',
      kind: 'catalog',
      catalog: {
        type: 'items',
        analysis: {
          raw_materials: ['RAW_MATERIAL_ENTRY', 'RAW_MATERIAL_NEXT'],
        },
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout).toContain('Analysis');
  expect(stdout).not.toContain('Raw materials:');
  expect(stdout).not.toContain('RAW_MATERIAL_ENTRY');
  expect(stdout).not.toContain('RAW_MATERIAL_NEXT');
});

test('prints Analysis and the raw materials quantity line for a catalog analysis record', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'analysis_catalog',
      kind: 'catalog',
      catalog: {
        type: 'items',
        analysis: {
          raw_materials: [{ item_id: 'iron_ore', name: 'Iron Ore', quantity: 20, category: 'ore' }],
        },
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout.split('\n')).toContain('Analysis');
  expect(stdout.split('\n')).toContain('Raw materials: 20× Iron Ore');
});

test('prints Raw materials: 0× Iron Ore for a raw-material quantity of 0', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'analysis_catalog',
      kind: 'catalog',
      catalog: {
        type: 'items',
        analysis: {
          raw_materials: [{ item_id: 'iron_ore', name: 'Iron Ore', quantity: 0, category: 'ore' }],
        },
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout.split('\n')).toContain('Raw materials: 0× Iron Ore');
});

test('prints Raw materials: 20× iron_ore for a raw-material row with no name', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'analysis_catalog',
      kind: 'catalog',
      catalog: {
        type: 'items',
        analysis: {
          raw_materials: [{ item_id: 'iron_ore', quantity: 20, category: 'ore' }],
        },
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout.split('\n')).toContain('Raw materials: 20× iron_ore');
});

test('prints Raw materials: 20× ? for a raw-material row with no name or item_id', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'analysis_catalog',
      kind: 'catalog',
      catalog: {
        type: 'items',
        analysis: {
          raw_materials: [{ quantity: 20, category: 'ore' }],
        },
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout.split('\n')).toContain('Raw materials: 20× ?');
});

test('prints Raw materials: ?× Iron Ore for a raw-material row with no quantity', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'analysis_catalog',
      kind: 'catalog',
      catalog: {
        type: 'items',
        analysis: {
          raw_materials: [{ item_id: 'iron_ore', name: 'Iron Ore', category: 'ore' }],
        },
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout.split('\n')).toContain('Raw materials: ?× Iron Ore');
});

test('renders catalog inspect Mining group for a crystal ore', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'energy_crystal',
      kind: 'catalog',
      catalog: {
        type: 'items',
        items: [structuredClone(catalogEnergyCrystalItem)],
        page: 1,
        total_pages: 1,
        total: 1,
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  const entryHeader = stdout.split('\n').find((line) => line.includes('Name') && line.includes('Category'));
  expect(stdout).toContain('=== Inspect: energy_crystal ===');
  expect(stdout).toContain('Kind: catalog');
  expect(stdout).toContain('Catalog (items)');
  expect(stdout).toContain('Energy Crystal');
  expect(stdout).toContain('energy_crystal');
  expect(stdout).toContain('Details');
  expect(stdout).toContain('A charged crystal used in high-energy systems.');
  expect(stdout).toContain('Mining group: crystal');
  expect(entryHeader).toBeDefined();
  expect(entryHeader).not.toContain('Mining group');
  expect(stdout).not.toContain('=== Response ===');
});

test('renders single recipe catalog inspect with inputs and outputs', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'pack_package',
      kind: 'catalog',
      catalog: {
        type: 'recipes',
        recipes: [
          {
            id: 'pack_package',
            name: 'Pack Package',
            category: 'logistics',
            crafting_time: 1,
            facility_only: true,
            package_operation: 'pack',
            description: 'Bundle mixed items into a labeled package.',
            inputs: [
              { item_id: 'cargo_container', name: 'Cargo Container', quantity: 1 },
              { item_id: 'iron_ore', name: 'Iron Ore', quantity: 20 },
            ],
            outputs: [{ item_id: 'package', name: 'Package', quantity: 1 }],
          },
        ],
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout).toContain('Catalog (recipes)');
  expect(stdout).toContain('Pack Package');
  expect(stdout).toContain('Details');
  expect(stdout).toContain('Bundle mixed items into a labeled package.');
  expect(stdout).toContain('Inputs:');
  expect(stdout).toContain('Cargo Container');
  expect(stdout).toContain('Outputs:');
  expect(stdout).toContain('Venue: facility only');
  expect(stdout).not.toContain('Facility only: yes');
  expect(stdout).not.toContain('Hand-craftable:');
  expect(stdout).not.toContain('Produced by:');
  expect(stdout).toContain('Package operation: pack');
  expect(stdout).not.toContain('=== Response ===');
});

test('prints 0× Cargo Container for a zero recipe input', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'pack_package',
      kind: 'catalog',
      catalog: {
        type: 'recipes',
        recipes: [
          {
            id: 'pack_package',
            name: 'Pack Package',
            inputs: [{ item_id: 'cargo_container', name: 'Cargo Container', quantity: 0 }],
          },
        ],
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  const line = stdout.split('\n').find((entry) => entry.startsWith('Inputs:'));
  expect(line).toContain('0× Cargo Container');
});

test('prints Inputs: ?× Cargo Container for a recipe input with no quantity', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'pack_package',
      kind: 'catalog',
      catalog: {
        type: 'recipes',
        recipes: [
          {
            id: 'pack_package',
            name: 'Pack Package',
            inputs: [{ item_id: 'cargo_container', name: 'Cargo Container' }],
          },
        ],
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  const line = stdout.split('\n').find((entry) => entry.startsWith('Inputs:'));
  expect(line).toBe('Inputs: ?× Cargo Container');
});

test('prints Inputs: 2× cargo_container for a recipe input with no name', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'pack_package',
      kind: 'catalog',
      catalog: {
        type: 'recipes',
        recipes: [
          {
            id: 'pack_package',
            name: 'Pack Package',
            inputs: [{ item_id: 'cargo_container', quantity: 2 }],
          },
        ],
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  const line = stdout.split('\n').find((entry) => entry.startsWith('Inputs:'));
  expect(line).toBe('Inputs: 2× cargo_container');
});

test('prints Inputs: 2× sealed_crate for a recipe input that has only id', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'pack_package',
      kind: 'catalog',
      catalog: {
        type: 'recipes',
        recipes: [
          {
            id: 'pack_package',
            name: 'Pack Package',
            inputs: [{ id: 'sealed_crate', quantity: 2 }],
          },
        ],
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  const line = stdout.split('\n').find((entry) => entry.startsWith('Inputs:'));
  expect(line).toBe('Inputs: 2× sealed_crate');
});

test('prints Inputs: 2× ? for a recipe input with no name, item_id, or id', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'pack_package',
      kind: 'catalog',
      catalog: {
        type: 'recipes',
        recipes: [
          {
            id: 'pack_package',
            name: 'Pack Package',
            inputs: [{ quantity: 2 }],
          },
        ],
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  const line = stdout.split('\n').find((entry) => entry.startsWith('Inputs:'));
  expect(line).toBe('Inputs: 2× ?');
});

test('prints the Recipes table and omits Details and Inputs for two catalog recipes', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'logistics_recipes',
      kind: 'catalog',
      catalog: {
        type: 'recipes',
        recipes: [
          {
            id: 'pack_package',
            name: 'Pack Package',
            category: 'logistics',
            crafting_time: 1,
            inputs: [{ item_id: 'iron_ore', name: 'Iron Ore', quantity: 20 }],
          },
          {
            id: 'unpack_package',
            name: 'Unpack Package',
            category: 'logistics',
            crafting_time: 5,
            inputs: [{ item_id: 'cargo_package', name: 'Cargo Package', quantity: 1 }],
          },
        ],
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout.split('\n')).toContain('=== Recipes ===');
  expect(stdout).not.toContain('Details');
  expect(stdout).not.toContain('Inputs');
});

test('omits the Recipes table and Details for non-record recipe strings', () => {
  const stdout = renderCatalogInspect({
    type: 'recipes',
    recipes: ['RAW_RECIPE_ENTRY', 'RAW_RECIPE_NEXT'],
  });

  expect(stdout).toContain('Catalog (recipes)');
  expect(stdout).not.toContain('=== Recipes ===');
  expect(stdout).not.toContain('Details');
  expect(stdout).not.toContain('RAW_RECIPE_ENTRY');
  expect(stdout).not.toContain('RAW_RECIPE_NEXT');
});

test('renders unpack recipe package_operation string', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'unpack_package',
      kind: 'catalog',
      catalog: {
        type: 'recipes',
        recipes: [
          {
            id: 'unpack_package',
            name: 'Unpack Package',
            category: 'logistics',
            crafting_time: 5,
            package_operation: 'unpack',
            description: 'Open a cargo package.',
          },
        ],
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout).toContain('Venue: craftable');
  expect(stdout).not.toContain('Facility only:');
  expect(stdout).not.toContain('Produced by:');
  expect(stdout).toContain('Package operation: unpack');
  expect(stdout).not.toContain('Package operation: yes');
});

test('omits Outputs when a single catalog recipe has no outputs', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'unpack_package',
      kind: 'catalog',
      catalog: {
        type: 'recipes',
        recipes: [
          {
            id: 'unpack_package',
            name: 'Unpack Package',
            category: 'logistics',
            crafting_time: 5,
            package_operation: 'unpack',
            description: 'Open a cargo package.',
          },
        ],
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout).toContain('Details');
  expect(stdout).not.toContain('Outputs:');
});

test('omits Inputs when a single catalog recipe has no inputs', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'unpack_package',
      kind: 'catalog',
      catalog: {
        type: 'recipes',
        recipes: [
          {
            id: 'unpack_package',
            name: 'Unpack Package',
            category: 'logistics',
            crafting_time: 5,
            package_operation: 'unpack',
            description: 'Open a cargo package.',
          },
        ],
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout).toContain('Details');
  expect(stdout).not.toContain('Inputs:');
});

test('omits Inputs when a single catalog recipe has non-record inputs and does not print the raw entries', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'unpack_package',
      kind: 'catalog',
      catalog: {
        type: 'recipes',
        recipes: [
          {
            id: 'unpack_package',
            name: 'Unpack Package',
            category: 'logistics',
            crafting_time: 5,
            inputs: ['RAW_INPUT_ENTRY', 'RAW_INPUT_NEXT'],
          },
        ],
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout).toContain('Details');
  expect(stdout).not.toContain('Inputs:');
  expect(stdout).not.toContain('RAW_INPUT_ENTRY');
  expect(stdout).not.toContain('RAW_INPUT_NEXT');
});

test('packageOperationLabel trims strings and maps booleans', () => {
  expect(packageOperationLabel(' pack ', false)).toBe('pack');
  expect(packageOperationLabel(true)).toBe('yes');
  expect(packageOperationLabel(false)).toBe('no');
  expect(packageOperationLabel(undefined, 'unpack')).toBe('unpack');
});

function renderCatalogInspect(catalog: Record<string, unknown>, id = 'entry'): string {
  const rendered = renderStructuredResult(
    'inspect',
    { id, kind: 'catalog', source: 'catalog', catalog },
    options,
    context,
  );
  expect(rendered.success).toBe(true);
  return rendered.stdout.join('\n');
}

function inspectEntryHeader(stdout: string): string | undefined {
  return stdout.split('\n').find((line) => line.includes('Name') && line.includes('ID'));
}

const craftingSkillDescription =
  "Manufacturing expertise. Your higher of Crafting and Refining sets Station Workshop speed: x1 at level 0 up to x5 at level 100. Facility jobs run at the facility's tier speed and ignore skill.";

test('inspect catalog skill uses the skill table and untruncated Details', () => {
  const rendered = renderStructuredResult('inspect', inspectCatalogSkillFixture, options, context);
  const stdout = rendered.stdout.join('\n');
  const header = inspectEntryHeader(stdout);

  expect(rendered.success).toBe(true);
  expect(stdout).toContain('=== Inspect: crafting ===');
  expect(stdout).toContain('Kind: catalog');
  expect(stdout).toContain('Source: catalog');
  expect(stdout).toContain('Catalog (skills)');
  expect(header).toBeDefined();
  expect(header).toContain('Name');
  expect(header).toContain('ID');
  expect(header).toContain('Category');
  expect(header).toContain('Max');
  expect(header).not.toContain('Empire');
  expect(header).not.toContain('Size');
  expect(header).not.toContain('Value');
  expect(header).not.toContain('Slot');
  expect(stdout).toContain('Details');
  expect(stdout).toContain(craftingSkillDescription);
  expect(stdout).toContain('Training: Craft items at a station.');
  expect(stdout).not.toContain('Bonuses:');
  expect(stdout).not.toContain('Max level:');
  expect(stdout).not.toContain('Size:');
  expect(stdout).not.toContain('Base value:');
  expect(stdout).not.toContain('Mobile base:');
  expect(stdout).not.toContain('=== Response ===');
});

test('inspect catalog skill omits Slot even when a one-row skill has slot', () => {
  const stdout = renderCatalogInspect(
    {
      type: 'skills',
      items: [
        {
          id: 'crafting',
          name: 'Crafting',
          category: 'Industry',
          max_level: 100,
          slot: 'utility',
          description: 'Manufacturing expertise.',
          training_source: 'Craft items at a station.',
        },
      ],
    },
    'crafting',
  );
  const header = inspectEntryHeader(stdout);

  expect(stdout).toContain('Catalog (skills)');
  expect(header).toBeDefined();
  expect(header).not.toContain('Slot');
  expect(header).toContain('Max');
  expect(stdout).toContain('Training: Craft items at a station.');
  expect(stdout).not.toContain('Slot: utility');
});

test('inspect catalog items with skill-shaped fields still uses the item path', () => {
  const stdout = renderCatalogInspect(
    {
      type: 'items',
      items: [
        {
          id: 'crafting',
          name: 'Crafting',
          category: 'Industry',
          max_level: 100,
          xp_per_level: [60, 165, 340],
          description: 'Manufacturing expertise.',
          training_source: 'Craft items at a station.',
        },
      ],
    },
    'crafting',
  );
  const header = inspectEntryHeader(stdout);

  expect(stdout).toContain('Catalog (items)');
  expect(header).toBeDefined();
  expect(header).toContain('Size');
  expect(header).toContain('Value');
  expect(header).not.toContain('Max');
  expect(stdout).toContain('Manufacturing expertise.');
  expect(stdout).not.toContain('Training:');
});

test('inspect catalog skill prints Empire and Bonuses when present', () => {
  const stdout = renderCatalogInspect(
    {
      type: 'skills',
      items: [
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
    },
    'solarian_doctrine',
  );
  const header = inspectEntryHeader(stdout);

  expect(header).toBeDefined();
  expect(header).toContain('Empire');
  expect(header).not.toContain('Size');
  expect(stdout).toContain('Details');
  expect(stdout).toContain('Bonuses: accuracy 1');
  expect(stdout).toContain('Empire: solarian');
  expect(stdout).not.toContain('Max level:');
});

test('inspect catalog recipe prints Produced by from catalog produced_by_facilities', () => {
  const stdout = renderCatalogInspect(
    {
      type: 'recipes',
      recipes: [
        {
          id: 'pack_package',
          name: 'Pack Package',
          category: 'logistics',
          crafting_time: 10,
          facility_only: true,
        },
      ],
      produced_by_facilities: [{ definition_id: 'packager', name: 'Packager', level: 1 }],
    },
    'pack_package',
  );

  expect(stdout).toContain('Venue: facility only');
  expect(stdout).toContain('Produced by: Packager (packager, L1)');
  expect(stdout).not.toContain('Facility only: yes');
});

test('inspect catalog recipe dump fields print Hand-craftable and facility ids', () => {
  const stdout = renderCatalogInspect(
    {
      type: 'recipes',
      recipes: [
        {
          id: 'refine_iron_plates',
          name: 'Refine Iron Plates',
          category: 'refining',
          crafting_time: 3,
          hand_craftable: false,
          produced_by_facility_ids: ['ore_refinery', 'nano_fab'],
        },
      ],
    },
    'refine_iron_plates',
  );

  expect(stdout).toContain('Venue: facility only');
  expect(stdout).toContain('Hand-craftable: no');
  expect(stdout).toContain('Produced by: ore_refinery, nano_fab');
  expect(stdout).not.toContain('Facility only: yes');
});

test('inspect dump hand_craftable true prints Hand-craftable yes and extra facilities', () => {
  const stdout = renderCatalogInspect(
    {
      type: 'recipes',
      recipes: [
        {
          id: 'refine_iron_plates',
          name: 'Refine Iron Plates',
          category: 'refining',
          crafting_time: 3,
          hand_craftable: true,
          produced_by_facility_ids: ['ore_refinery'],
        },
      ],
    },
    'refine_iron_plates',
  );

  expect(stdout).toContain('Venue: craftable');
  expect(stdout).toContain('Hand-craftable: yes');
  expect(stdout).toContain('Produced by: ore_refinery');
});

test('inspect catalog recipe prints No recycle and Requires unlock only when true', () => {
  const base = {
    id: 'locked_plate',
    name: 'Locked Plate',
    category: 'refining',
    crafting_time: 3,
    hand_craftable: true,
  };
  const yes = renderCatalogInspect(
    {
      type: 'recipes',
      recipes: [{ ...base, no_recycle: true, requires_unlock: true }],
    },
    'locked_plate',
  );
  expect(yes).toContain('No recycle: yes');
  expect(yes).toContain('Requires unlock: yes');
  expect(yes.indexOf('Hand-craftable: yes')).toBeLessThan(yes.indexOf('No recycle: yes'));
  expect(yes.indexOf('No recycle: yes')).toBeLessThan(yes.indexOf('Requires unlock: yes'));

  const onlyRecycle = renderCatalogInspect(
    {
      type: 'recipes',
      recipes: [{ ...base, no_recycle: true }],
    },
    'locked_plate',
  );
  expect(onlyRecycle).toContain('No recycle: yes');
  expect(onlyRecycle).not.toContain('Requires unlock:');

  const onlyUnlock = renderCatalogInspect(
    {
      type: 'recipes',
      recipes: [{ ...base, no_recycle: false, requires_unlock: true }],
    },
    'locked_plate',
  );
  expect(onlyUnlock).toContain('Requires unlock: yes');
  expect(onlyUnlock).not.toContain('No recycle:');

  for (const flags of [{}, { no_recycle: false, requires_unlock: false }, { no_recycle: 'true', requires_unlock: 1 }]) {
    const stdout = renderCatalogInspect(
      {
        type: 'recipes',
        recipes: [{ ...base, ...flags }],
      },
      'locked_plate',
    );
    expect(stdout).not.toContain('No recycle:');
    expect(stdout).not.toContain('Requires unlock:');
  }
});

test('inspect catalog recipe prefers catalog produced_by_facilities over dump ids', () => {
  const stdout = renderCatalogInspect(
    {
      type: 'recipes',
      recipes: [
        {
          id: 'pack_package',
          name: 'Pack Package',
          category: 'logistics',
          crafting_time: 10,
          facility_only: true,
          produced_by_facility_ids: ['ore_refinery'],
        },
      ],
      produced_by_facilities: [{ definition_id: 'packager', name: 'Packager', level: 1 }],
    },
    'pack_package',
  );

  expect(stdout).toContain('Produced by: Packager (packager, L1)');
  expect(stdout).not.toContain('ore_refinery');
});

test('inspect ship-passive recipe does not print Produced by', () => {
  const stdout = renderCatalogInspect(
    {
      type: 'recipes',
      recipes: [
        {
          id: 'passive_refine_iron_ore',
          name: 'Passive Iron Refining',
          category: 'Ship Passive',
          crafting_time: 0,
          produced_by_facility_ids: ['ore_refinery'],
        },
      ],
      produced_by_facilities: [{ definition_id: 'ore_refinery', name: 'Frontier Smelter', level: 3 }],
    },
    'passive_refine_iron_ore',
  );

  expect(stdout).toContain('Venue: ship passive');
  expect(stdout).not.toContain('Produced by:');
});

test('inspect catalog recipe prints Crafting time 0', () => {
  const stdout = renderCatalogInspect(
    {
      type: 'recipes',
      recipes: [
        {
          id: 'instant_recipe',
          name: 'Instant Recipe',
          category: 'refining',
          crafting_time: 0,
        },
      ],
    },
    'instant_recipe',
  );

  expect(stdout).toContain('Crafting time: 0');
});

test('omits a whitespace recipe description', () => {
  const stdout = renderCatalogInspect(
    {
      type: 'recipes',
      recipes: [
        {
          id: 'spaced_recipe',
          name: 'Spaced Recipe',
          category: 'refining',
          description: '   ',
        },
      ],
    },
    'spaced_recipe',
  );

  expect(stdout).toContain('Details');
  expect(stdout.split('\n')).not.toContain('   ');
});

test('omits Package operation when a catalog recipe has no package_operation', () => {
  const stdout = renderCatalogInspect(
    {
      type: 'recipes',
      recipes: [
        {
          id: 'plain_recipe',
          name: 'Plain Recipe',
          category: 'refining',
          crafting_time: 1,
        },
      ],
    },
    'plain_recipe',
  );

  expect(stdout).toContain('Details');
  expect(stdout).not.toContain('Package operation:');
});

test('prints Details and omits Crafting time for an empty-string crafting time', () => {
  const stdout = renderCatalogInspect(
    {
      type: 'recipes',
      recipes: [
        {
          id: 'blank_time_recipe',
          name: 'Blank Time Recipe',
          category: 'refining',
          crafting_time: '',
        },
      ],
    },
    'blank_time_recipe',
  );

  expect(stdout).toContain('Details');
  expect(stdout).not.toContain('Crafting time');
});

test('prints Crafting time for an empty-array crafting time', () => {
  const stdout = renderCatalogInspect(
    {
      type: 'recipes',
      recipes: [
        {
          id: 'array_time_recipe',
          name: 'Array Time Recipe',
          category: 'refining',
          crafting_time: [],
        },
      ],
    },
    'array_time_recipe',
  );

  expect(stdout).toContain('Details');
  expect(stdout.split('\n')).toContain('Crafting time: ');
});

test('prints Details and omits Crafting time for a null crafting time', () => {
  const stdout = renderCatalogInspect(
    {
      type: 'recipes',
      recipes: [
        {
          id: 'null_time_recipe',
          name: 'Null Time Recipe',
          category: 'refining',
          crafting_time: null,
        },
      ],
    },
    'null_time_recipe',
  );

  expect(stdout).toContain('Details');
  expect(stdout).not.toContain('Crafting time');
});

test('omits Crafting time when a catalog recipe omits crafting_time', () => {
  const stdout = renderCatalogInspect(
    {
      type: 'recipes',
      recipes: [
        {
          id: 'omitted_time_recipe',
          name: 'Omitted Time Recipe',
          category: 'refining',
        },
      ],
    },
    'omitted_time_recipe',
  );

  expect(stdout).toContain('Details');
  expect(stdout).not.toContain('Crafting time');
});

test('inspect no-venue recipe does not print Produced by', () => {
  const stdout = renderCatalogInspect(
    {
      type: 'recipes',
      recipes: [
        {
          id: 'lost_recipe',
          name: 'Lost Recipe',
          category: 'refining',
          crafting_time: 1,
          hand_craftable: false,
          produced_by_facility_ids: [],
        },
      ],
      produced_by_facilities: [{ definition_id: 'packager', name: 'Packager', level: 1 }],
    },
    'lost_recipe',
  );

  expect(stdout).toContain('Venue: no venue');
  expect(stdout).not.toContain('Produced by:');
});

test('module inspect prints scramble, reach, CPU 0, and omits empty Combat', () => {
  const stdout = renderCatalogInspect({
    type: 'items',
    items: [
      {
        id: 'warp_scrambler',
        type_id: 'warp_scrambler',
        type: 'utility',
        slot: 'utility',
        name: 'Warp Scrambler',
        description: 'Prevents target from jumping to hyperspace.',
        size: 10,
        base_value: 4500,
        cpu_usage: 0,
        power_usage: 8,
        reach: 3,
        combat_effects: {},
        scramble_power: 2,
        required_skills: { scanning: 3 },
      },
    ],
  });

  const header = inspectEntryHeader(stdout);
  expect(header).toBeDefined();
  expect(header).toContain('Slot');
  expect(header).toContain('Size');
  expect(header).toContain('Value');
  expect(stdout).toContain('Slot: utility');
  expect(stdout).toContain('CPU: 0');
  expect(stdout).toContain('Reach: 3');
  expect(stdout).toContain('Scramble: 2');
  expect(stdout).not.toContain('Required skills');
  expect(stdout).not.toContain('scanning');
  expect(stdout).not.toContain('Combat:');
  expect(stdout).not.toContain('Bonuses:');
});

test('Adaptive Shield leftover Bonuses do not duplicate Special', () => {
  const stdout = renderCatalogInspect({
    type: 'items',
    items: [
      {
        id: 'adaptive_shield_i',
        type_id: 'adaptive_shield_i',
        type: 'defense',
        slot: 'defense',
        name: 'Adaptive Shield I',
        description: 'Adds 60 maximum shield points and 10% flat/adaptive damage reduction.',
        size: 10,
        base_value: 21000,
        cpu_usage: 5,
        power_usage: 10,
        shield_bonus: 60,
        damage_reduction: 10,
        special: 'adaptive_resistance_10',
        combat_effects: {},
        required_skills: { shields: 4 },
      },
    ],
  });

  expect(stdout).toContain('Bonuses: shield +60, damage reduction 10');
  expect(stdout).toContain('Special: adaptive_resistance_10');
  expect(stdout).not.toContain('Required skills');
  expect(stdout).not.toContain('shields 4');
  expect(stdout).not.toContain('Combat:');
  expect(stdout.match(/adaptive_resistance_10/g)?.length).toBe(1);
});

test('single catalog module entry prints rounds per item and per shot and omits an absent key', () => {
  const present = renderCatalogInspect({
    type: 'items',
    items: [
      {
        id: 'rotary_autocannon',
        name: 'Rotary Autocannon',
        slot: 'weapon',
        type: 'weapon',
        magazine_size: 300,
        ammo_type: 'autocannon',
        rounds_per_item: 30,
        rounds_per_shot: 0,
        damage: 54,
      },
    ],
  });
  expect(present).toContain('Damage: 54');
  expect(present).toContain('Magazine: 300');
  expect(present).toContain('Rounds per item: 30');
  expect(present).toContain('Rounds per shot: 0');
  expect(present).toContain('Ammo: autocannon');
  expect(present).not.toMatch(/Rounds per (item|shot): 1/);

  const omitted = renderCatalogInspect({
    type: 'items',
    items: [
      {
        id: 'pulse_laser',
        name: 'Pulse Laser',
        slot: 'weapon',
        type: 'weapon',
        magazine_size: 8,
        damage: 12,
      },
    ],
  });
  expect(omitted).toContain('Magazine: 8');
  expect(omitted).toContain('Damage: 12');
  expect(omitted).not.toContain('Rounds per item');
  expect(omitted).not.toContain('Rounds per shot');
});

test('Blood Reaver inspect prints dedicated Damage/Magazine plus Combat and Special', () => {
  const stdout = renderStructuredResult('inspect', inspectCatalogModuleFixture, options, context).stdout.join('\n');

  expect(stdout).toContain('Slot: weapon');
  expect(stdout).toContain('Damage: 45');
  expect(stdout).toContain('Damage type: kinetic');
  expect(stdout).toContain('Magazine: 1000');
  expect(stdout).toContain('Ammo: autocannon');
  expect(stdout).toContain('Combat: lifesteal 20%');
  expect(stdout).toContain('Special: lifesteal_20');
  expect(stdout).toContain('Reach: 3');
  expect(stdout).not.toContain('Bonuses:');
  expect(stdout).not.toContain('[object Object]');
});

test('module inspect prints Effect and Slot when both exist', () => {
  const stdout = renderCatalogInspect({
    type: 'items',
    items: [
      {
        id: 'hybrid_round',
        name: 'Hybrid Round',
        slot: 'weapon',
        type: 'weapon',
        size: 1,
        base_value: 0,
        cpu_usage: 1,
        power_usage: 1,
        combat_effects: {},
        effect: { type: 'ammo', ammo: { damage_mod: 1.0 } },
      },
    ],
  });

  expect(stdout).toContain('Slot: weapon');
  expect(stdout).toContain('Base value: 0');
  expect(stdout).toContain('Effect: type: ammo, damage 100%');
});

test('ship-class inspect prints full loadout, Achievement, and Lock verbatim', () => {
  const stdout = renderStructuredResult('inspect', inspectCatalogShipFixture, options, context).stdout.join('\n');

  expect(stdout).toContain('Catalog (ships)');
  expect(stdout).toContain('Class: Liner');
  expect(stdout).toContain('Empire: nebula');
  expect(stdout).toContain('Hull: 700');
  expect(stdout).toContain('Shield: 700 (+12/tick)');
  expect(stdout).toContain('Slots: 0 weapon, 4 defense, 5 utility');
  expect(stdout).toContain('Crew capacity: 60');
  expect(stdout).toContain('Minimum crew: 18');
  expect(stdout).toContain('Marine capacity: 4');
  expect(stdout).toContain('Latch resistance: 1');
  expect(stdout).toContain('Boarding defense: 10%');
  expect(stdout).toContain('Default loadout: shield_booster_iii, shield_booster_iii, ship_scanner_ii');
  expect(stdout).toContain('Achievement: galactic_concierge');
  expect(stdout).toContain(
    'Lock: Locked: prestige hull reserved for pilots who have earned the "Galactic Concierge" achievement.',
  );
  expect(stdout).toContain('Capabilities: passenger_first_berths 48, fuel_efficiency_bonus 50');
  expect(stdout).toContain('Build materials:');
  expect(stdout).toContain(', ... and 3 more');
  expect(stdout).not.toContain('prismatic_lens');
  expect(stdout).not.toContain('Faction: nebula');
  expect(stdout).not.toContain('Achievement: galactic_concierge)');
  expect(stdout).not.toContain('Mobile base:');
  expect(stdout.match(/galactic_concierge/g)?.length).toBe(1);
});

test('ship-class inspect keeps an untruncated default loadout and gated acquisition lines', () => {
  const modules = [
    'judgment_beam',
    'solar_lance',
    'focused_beam_iii',
    'focused_beam_iii',
    'heavy_pulse_laser',
    'heavy_pulse_laser',
    'pulse_laser_iii',
    'pulse_laser_iii',
    'solarian_aegis',
    'adaptive_shield_iii',
    'shield_booster_iv',
    'shield_booster_iii',
    'darksteel_armor',
    'nanite_hull_coating',
  ];
  const stdout = renderCatalogInspect({
    type: 'ships',
    items: [
      {
        id: 'opus_magna',
        name: 'Opus Magna',
        class: 'Titan',
        tier: 5,
        empire: 'solarian',
        faction: 'solarian',
        description: 'Flagship hull.',
        default_modules: modules,
        required_faction_achievement: 'imperial_footprint',
        required_faction_leader: true,
        prestige_lock:
          'Locked: prestige hull reserved for the leader of a faction that has earned the "Imperial Footprint" achievement.',
        hidden: true,
        legacy: true,
        price: 0,
        required_items: [{ name: 'Steel Plate', quantity: 3 }],
        passive_recipes: ['refine_steel', 'smelt_lead_ingot'],
      },
    ],
  });

  expect(stdout).toContain(`Default loadout: ${modules.join(', ')}`);
  expect(stdout).not.toContain('and 2 more');
  expect(stdout).toContain('Empire: solarian');
  expect(stdout).not.toContain('Faction: solarian');
  expect(stdout).toContain('Faction achievement: imperial_footprint');
  expect(stdout).toContain('Faction leader: yes');
  expect(stdout).toContain(
    'Lock: Locked: prestige hull reserved for the leader of a faction that has earned the "Imperial Footprint" achievement.',
  );
  expect(stdout).toContain('Availability: hidden, legacy');
  expect(stdout).toContain('Price: 0');
  expect(stdout).toContain('Required items: 3x Steel Plate');
  expect(stdout).toContain('Passive recipes: refine_steel, smelt_lead_ingot');
  expect(stdout).not.toContain('Mobile base:');
});

test('boarding module inspect prints dedicated personnel and boarding lines without leftover Bonuses', () => {
  const stdout = renderStructuredResult('inspect', inspectCatalogBoardingModuleFixture, options, context).stdout.join(
    '\n',
  );

  expect(stdout).toContain('Crew capacity: 2');
  expect(stdout).toContain('Marine capacity: 4');
  expect(stdout).toContain('Latch: 3');
  expect(stdout).toContain('Latch resistance: 1');
  expect(stdout).toContain('Boarding defense: 15%');
  expect(stdout).toContain('Crew combat: 5%');
  expect(stdout).toContain('Marine combat: 10%');
  expect(stdout).toContain('Medical: 2');
  expect(stdout).toContain('Fleet triage: 8%');
  expect(stdout).toContain('Boarding: yes');
  expect(stdout).toContain('Boarding contact defense: yes');
  expect(stdout).toContain('Remote medical: yes');
  expect(stdout).not.toContain('Bonuses:');
  expect(stdout).not.toContain('[object Object]');
});

test('ship-class inspect prints marine capacity 0 and omits zero boarding defense', () => {
  const stdout = renderCatalogInspect({
    type: 'ships',
    items: [
      {
        id: 'bare_hull',
        name: 'Bare Hull',
        class: 'Shuttle',
        crew_capacity: 0,
        minimum_crew: 0,
        marine_capacity: 0,
        latch_resistance: 0,
        boarding_defense_bonus_pct: 0,
      },
    ],
  });

  expect(stdout).toContain('Crew capacity: 0');
  expect(stdout).toContain('Minimum crew: 0');
  expect(stdout).toContain('Marine capacity: 0');
  expect(stdout).toContain('Latch resistance: 0');
  expect(stdout).not.toContain('Boarding defense:');
});

test('ship-class inspect prints Tow speed from tow_speed_bonus, including 0, and omits an absent key', () => {
  const bonus = renderCatalogInspect({
    type: 'ships',
    items: [{ id: 'salvage_tug', name: 'Salvage Tug', class: 'Salvage', base_speed: 4, tow_speed_bonus: 30 }],
  });
  expect(bonus).toContain('Speed: 4');
  expect(bonus).toContain('Tow speed: 30');
  expect(bonus).not.toContain('Tow speed: 30%');
  expect(bonus).not.toContain('Tow penalty');

  const zero = renderCatalogInspect({
    type: 'ships',
    items: [{ id: 'salvage_tug', name: 'Salvage Tug', class: 'Salvage', tow_speed_bonus: 0 }],
  });
  expect(zero).toContain('Tow speed: 0');

  const omitted = renderCatalogInspect({
    type: 'ships',
    items: [{ id: 'hauler', name: 'Hauler', class: 'Hauler', base_speed: 4 }],
  });
  expect(omitted).toContain('Speed: 4');
  expect(omitted).not.toContain('Tow speed');
});

test('ship-class inspect prints Piloting from piloting_required, including 0, and omits an absent key', () => {
  const bonus = renderCatalogInspect({
    type: 'ships',
    items: [{ id: 'escort', name: 'Escort', class: 'Escort', required_reputation: 4, piloting_required: 20 }],
  });
  expect(bonus).toContain('Piloting: 20');
  expect(bonus.indexOf('Piloting: 20')).toBeLessThan(bonus.indexOf('Reputation: 4'));

  const zero = renderCatalogInspect({
    type: 'ships',
    items: [{ id: 'escort', name: 'Escort', class: 'Escort', piloting_required: 0 }],
  });
  expect(zero).toContain('Piloting: 0');

  const omitted = renderCatalogInspect({
    type: 'ships',
    items: [{ id: 'hauler', name: 'Hauler', class: 'Hauler', base_speed: 4 }],
  });
  expect(omitted).toContain('Speed: 4');
  expect(omitted).not.toContain('Piloting');
});

test('ship-class inspect still emits details when default_modules is missing', () => {
  const stdout = renderCatalogInspect({
    type: 'ships',
    items: [
      {
        id: 'money_pit',
        name: 'Money Pit',
        description: 'Outer Rim mobile refinery.',
        class: 'Refinery',
        tier: 3,
        faction: 'outerrim',
        base_hull: 450,
        base_shield: 160,
        base_shield_recharge: 3,
      },
    ],
  });

  expect(stdout).toContain('Details');
  expect(stdout).toContain('Outer Rim mobile refinery.');
  expect(stdout).toContain('Hull: 450');
  expect(stdout).toContain('Shield: 160 (+3/tick)');
  expect(stdout).not.toContain('Default loadout');
  expect(stdout).not.toContain('Mobile base:');
});

test('ship-class inspect prints the mobile base block and keeps the short ship table', () => {
  const builtIn = [
    ['Mobile Base Reactor', 'mobile_base_reactor'],
    ['Mobile Base Life Support', 'mobile_base_life_support'],
    ['Mobile Base Fuel Tank', 'mobile_base_fuel_tank'],
    ['Trade Concourse', 'trade_concourse'],
    ['Refueling Dock', 'refueling_dock'],
    ['Faction Workshop', 'faction_workshop'],
    ['Contract Terminal', 'contract_terminal'],
    ['Locker Bay', 'locker_bay'],
    ['Crew Registry', 'crew_registry'],
    ['Faction Lockbox', 'faction_lockbox'],
    ['Notice Board', 'notice_board'],
    ['First Aid Ward', 'first_aid_ward'],
  ];
  const stdout = renderCatalogInspect({
    type: 'ships',
    items: [
      {
        id: 'civitas',
        name: 'Civitas',
        class: 'Mobile Base',
        tier: 5,
        faction: 'solarian',
        base_hull: 2200,
        base_shield: 1100,
        base_shield_recharge: 16,
        build_materials: [{ item_id: 'station_core', quantity: 1 }],
        mobile_base_archetype: 'civitas',
        mobile_base: {
          combat_model: 'station',
          ship_modules: false,
          production_slots: 4,
          weapon_mounts: 2,
          storage_capacity_per_item: 10000,
          fuel_capacity: 100000,
          services: [
            'market',
            'refuel',
            'crafting',
            'missions',
            'storage',
            'personnel',
            'faction_storage',
            'faction_missions',
            'medical',
          ],
          built_in_facilities: builtIn.map(([name, id]) => ({ id, name })),
          default_weapon_facilities: [
            { id: 'point_defense_battery', name: 'Point Defense Battery' },
            { id: 'point_defense_battery', name: 'Point Defense Battery' },
          ],
        },
      },
    ],
  });
  const header = inspectEntryHeader(stdout) ?? '';

  expect(stdout).toContain('Catalog (ships)');
  expect(stdout.indexOf('Catalog (ships)')).toBeLessThan(stdout.indexOf('Details'));
  expect(stdout.indexOf('Details')).toBeLessThan(stdout.indexOf('Build materials:'));
  expect(stdout.indexOf('Build materials:')).toBeLessThan(stdout.indexOf('Mobile base:'));
  expect(stdout).toContain('Hull: 2200');
  expect(stdout).toContain('Shield: 1100 (+16/tick)');
  expect(stdout).not.toContain('Speed:');
  expect(stdout).toContain('  Ship modules: no');
  expect(stdout).toContain('  Weapon mounts: 2');
  expect(stdout).toContain(
    '  Services: market, refuel, crafting, missions, storage, personnel, faction_storage, faction_missions, medical',
  );
  expect(stdout).toContain(`  Built-in: ${builtIn.map(([name, id]) => `${name} (${id})`).join(', ')}`);
  expect(stdout).toContain('First Aid Ward (first_aid_ward)');
  expect(stdout).toContain(
    '  Weapons: Point Defense Battery (point_defense_battery), Point Defense Battery (point_defense_battery)',
  );
  expect(header).toContain('Name');
  expect(header).toContain('ID');
  expect(header).toContain('Class');
  expect(header).toContain('Tier');
  expect(header).toContain('Empire');
  expect(header.indexOf('Name')).toBeLessThan(header.indexOf('ID'));
  expect(header.indexOf('ID')).toBeLessThan(header.indexOf('Class'));
  expect(header).not.toContain('Services');
  expect(header).not.toContain('Yard');
  expect(stdout).not.toContain('=== Mobile');
});

test('renders ammo catalog effect without [object Object]', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'antimatter_torpedoes',
      kind: 'catalog',
      catalog: {
        type: 'items',
        items: [
          {
            id: 'antimatter_torpedoes',
            name: 'Antimatter Torpedoes',
            category: 'ammo',
            size: 1,
            base_value: 500,
            description: 'The most destructive single projectile in known space.',
            effect: {
              type: 'ammo',
              ammo: {
                damage_mod: 0.5,
                splash_pct: 0.6,
                hull_damage_mod: 1.0,
              },
            },
          },
        ],
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout).toContain('Effect:');
  expect(stdout).toContain('type: ammo');
  expect(stdout).toContain('damage');
  expect(stdout).toContain('splash');
  expect(stdout).not.toContain('[object Object]');
  expect(stdout).not.toContain('Mobile base:');
  expect(stdout).not.toContain('=== Response ===');
});

test('falls through when inspect has kind but no specialized payload', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'mystery',
      kind: 'unknown_future_kind',
      mystery_field: 'still useful',
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  // Should not claim success with header-only output; generic path should show data.
  expect(stdout).not.toMatch(/^=== Inspect: mystery ===\s*Kind: unknown_future_kind\s*$/);
  expect(
    stdout.includes('mystery_field') || stdout.includes('still useful') || stdout.includes('=== Response ==='),
  ).toBe(true);
});

test('falls through when inspect package is a non-record string', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'mystery',
      kind: 'package',
      package: 'RAW_PACKAGE_VALUE',
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout).toContain('=== Inspect ===');
  expect(stdout).toContain('RAW_PACKAGE_VALUE');
  expect(stdout).not.toContain('Contents: (empty)');
});

test('falls through when inspect system is a non-record string', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'mystery',
      kind: 'system',
      system: 'RAW_SYSTEM_VALUE',
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout).toContain('=== Inspect ===');
  expect(stdout).toContain('RAW_SYSTEM_VALUE');
  expect(stdout).not.toContain('System: unknown');
});

test('falls through when inspect poi is a non-record string', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'mystery',
      kind: 'poi',
      poi: 'RAW_POI_VALUE',
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout).toContain('=== Inspect ===');
  expect(stdout).toContain('RAW_POI_VALUE');
  expect(stdout).not.toContain('POI:');
});

test('falls through when inspect base is a non-record string', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'mystery',
      kind: 'base',
      base: 'RAW_BASE_VALUE',
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout).toContain('=== Inspect ===');
  expect(stdout).toContain('RAW_BASE_VALUE');
  expect(stdout).not.toContain('Station:');
});

test('falls through when inspect catalog is a non-record string', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'mystery',
      kind: 'catalog',
      catalog: 'RAW_CATALOG_VALUE',
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout).toContain('=== Inspect ===');
  expect(stdout).toContain('RAW_CATALOG_VALUE');
  expect(stdout).not.toContain('Catalog (');
});

test('renders poi inspect results with description', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'main_belt',
      kind: 'poi',
      poi: {
        summary: {
          id: 'main_belt',
          name: 'Main Belt',
          class: 'asteroid_belt',
          online: 3,
          position: { x: 1, y: 2 },
        },
        detail: {
          poi: {
            id: 'main_belt',
            name: 'Main Belt',
            class: 'asteroid_belt',
            description: 'A dense ring of iron-rich rock.',
          },
          services: ['mining', 'scan'],
          resources: [{ resource_id: 'iron_ore', remaining: 5000, richness: 3 }],
        },
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout).toContain('=== Inspect: main_belt ===');
  expect(stdout).toContain('POI: Main Belt');
  expect(stdout).toContain('Class: asteroid_belt');
  expect(stdout).toContain('A dense ring of iron-rich rock.');
  expect(stdout).toContain('Services: mining, scan');
  expect(stdout).toContain('iron_ore');
  expect(stdout).not.toContain('Power');
  expect(stdout).not.toContain('Lock');
  expect(stdout).not.toContain('Sparse');
  expect(stdout).not.toContain('=== Response ===');
});

test('prints the detail POI description and omits a different summary description', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'main_belt',
      kind: 'poi',
      poi: {
        summary: {
          id: 'main_belt',
          name: 'Main Belt',
          description: 'Summary belt note.',
        },
        detail: {
          poi: {
            id: 'main_belt',
            name: 'Main Belt',
            description: 'A dense ring of iron-rich rock.',
          },
        },
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout).toContain('A dense ring of iron-rich rock.');
  expect(stdout).not.toContain('Summary belt note.');
});

test('omits Services when a POI services array is empty', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'main_belt',
      kind: 'poi',
      poi: {
        summary: {
          id: 'main_belt',
          name: 'Main Belt',
        },
        detail: {
          services: [],
        },
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout).toContain('POI: Main Belt');
  expect(stdout).not.toContain('Services:');
});

test('omits Services when a POI services value is not an array', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'main_belt',
      kind: 'poi',
      poi: {
        summary: {
          id: 'main_belt',
          name: 'Main Belt',
        },
        detail: {
          services: 'SERVICE_RAW',
        },
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout).toContain('POI: Main Belt');
  expect(stdout).not.toContain('Services:');
  expect(stdout).not.toContain('SERVICE_RAW');
});

test('prints Position: (4, 9) from detail.poi.position when summary has no position', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'main_belt',
      kind: 'poi',
      poi: {
        summary: {
          id: 'main_belt',
          name: 'Main Belt',
        },
        detail: {
          poi: {
            position: { x: 4, y: 9 },
          },
        },
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout.split('\n')).toContain('Position: (4, 9)');
});

test('prints Position: (1, 2) from the summary and not a different detail.poi.position', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'main_belt',
      kind: 'poi',
      poi: {
        summary: {
          id: 'main_belt',
          name: 'Main Belt',
          position: { x: 1, y: 2 },
        },
        detail: {
          poi: {
            position: { x: 4, y: 9 },
          },
        },
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout.split('\n')).toContain('Position: (1, 2)');
  expect(stdout).not.toContain('(4, 9)');
});

test('prints Summary only note. from summary.description when detail omits description', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'main_belt',
      kind: 'poi',
      poi: {
        summary: {
          id: 'main_belt',
          name: 'Main Belt',
          description: 'Summary only note.',
        },
        detail: {
          poi: {
            id: 'main_belt',
            name: 'Main Belt',
          },
        },
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout).toContain('Summary only note.');
});

test('prints the summary POI description when detail description is only spaces', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'main_belt',
      kind: 'poi',
      poi: {
        summary: {
          id: 'main_belt',
          name: 'Main Belt',
          description: 'Summary after blank detail.',
        },
        detail: {
          poi: {
            id: 'main_belt',
            name: 'Main Belt',
            description: '   ',
          },
        },
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout).toContain('Summary after blank detail.');
  expect(stdout.split('\n')).not.toContain('   ');
});

test('prints a top-level poi description when summary and detail omit description', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'main_belt',
      kind: 'poi',
      poi: {
        summary: {
          id: 'main_belt',
          name: 'Main Belt',
        },
        detail: {
          poi: {
            id: 'main_belt',
            name: 'Main Belt',
          },
        },
        description: 'Top-level belt note.',
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout).toContain('Top-level belt note.');
});

test('prints POI: ice_poi when a POI summary has only an id', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      kind: 'poi',
      poi: {
        summary: {
          id: 'ice_poi',
        },
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout.split('\n')).toContain('POI: ice_poi');
});

test('prints ID: 0 when a POI summary id is 0', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      kind: 'poi',
      poi: {
        summary: {
          id: 0,
          name: 'Frozen Reach',
        },
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout.split('\n')).toContain('ID: 0');
});

test('prints POI: Frozen Reach from detail.poi.name when the summary has no name', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      kind: 'poi',
      poi: {
        summary: {
          id: 'ice_poi',
        },
        detail: {
          poi: {
            name: 'Frozen Reach',
          },
        },
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout.split('\n')).toContain('POI: Frozen Reach');
});

test('prints POI: Main Belt from the summary name when detail.poi.name differs', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      kind: 'poi',
      poi: {
        summary: {
          id: 'main_belt',
          name: 'Main Belt',
        },
        detail: {
          poi: {
            id: 'main_belt',
            name: 'Frozen Reach',
          },
        },
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout.split('\n')).toContain('POI: Main Belt');
  expect(stdout).not.toContain('Frozen Reach');
});

test('prints POI: Belt Mouth from the top-level poi name when summary and detail omit name', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      kind: 'poi',
      poi: {
        name: 'Belt Mouth',
        summary: {
          id: 'belt_mouth',
        },
        detail: {
          poi: {
            id: 'belt_mouth',
          },
        },
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout.split('\n')).toContain('POI: Belt Mouth');
});

test('prints ID: ice_poi from detail.poi.id when the summary has no id', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      kind: 'poi',
      poi: {
        summary: {
          name: 'Frozen Reach',
        },
        detail: {
          poi: {
            id: 'ice_poi',
          },
        },
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout.split('\n')).toContain('ID: ice_poi');
});

test('prints ID: main_belt from the summary id and not a different detail.poi.id', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      kind: 'poi',
      poi: {
        summary: {
          id: 'main_belt',
          name: 'Frozen Reach',
        },
        detail: {
          poi: {
            id: 'ice_poi',
            name: 'Frozen Reach',
          },
        },
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout.split('\n')).toContain('ID: main_belt');
  expect(stdout.split('\n')).not.toContain('ID: ice_poi');
});

test('prints POI: ice_poi from detail.poi.id when no name or summary id is present', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      kind: 'poi',
      poi: {
        summary: {},
        detail: {
          poi: {
            id: 'ice_poi',
          },
        },
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout.split('\n')).toContain('POI: ice_poi');
});

test('prints ID: belt_mouth from the top-level poi id when summary and detail omit id', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      kind: 'poi',
      poi: {
        id: 'belt_mouth',
        summary: {
          name: 'Belt Mouth',
        },
        detail: {
          poi: {
            name: 'Belt Mouth',
          },
        },
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout.split('\n')).toContain('ID: belt_mouth');
});

test('prints POI: POI for an empty POI object', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      kind: 'poi',
      poi: {},
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout.split('\n')).toContain('POI: POI');
});

test('omits ID for an empty POI', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      kind: 'poi',
      poi: {},
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout.split('\n')).toContain('POI: POI');
  const line = stdout.split('\n').find((entry) => entry.startsWith('ID:'));
  expect(line).toBeUndefined();
});

test('omits Class for an empty POI', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      kind: 'poi',
      poi: {},
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout.split('\n')).toContain('POI: POI');
  const line = stdout.split('\n').find((entry) => entry.startsWith('Class:'));
  expect(line).toBeUndefined();
});

test('prints a Services line for more than 12 POI services', () => {
  const services = Array.from({ length: 13 }, (_, index) =>
    index === 12 ? 'omitted_thirteenth_service' : `svc_${index + 1}`,
  );
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'main_belt',
      kind: 'poi',
      poi: {
        summary: {
          id: 'main_belt',
          name: 'Main Belt',
        },
        detail: {
          services,
        },
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  const firstTwelve = services.slice(0, 12).join(', ');
  const line = stdout.split('\n').find((entry) => entry.startsWith('Services:'));
  expect(line).toBe(`Services: ${firstTwelve}, ... and 1 more`);
  expect(stdout).not.toContain('omitted_thirteenth_service');
});

test('prints POI Online: 0 when summary online is zero', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'main_belt',
      kind: 'poi',
      poi: {
        summary: {
          id: 'main_belt',
          name: 'Main Belt',
          online: 0,
        },
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout.split('\n')).toContain('Online: 0');
});

test('omits Online when a POI summary omits online', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'main_belt',
      kind: 'poi',
      poi: {
        summary: {
          id: 'main_belt',
          name: 'Main Belt',
        },
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout.split('\n')).toContain('POI: Main Belt');
  const line = stdout.split('\n').find((entry) => entry.startsWith('Online:'));
  expect(line).toBeUndefined();
});

test('prints POI resources from summary when detail resources are absent', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'main_belt',
      kind: 'poi',
      poi: {
        summary: {
          id: 'main_belt',
          name: 'Main Belt',
          resources: [{ resource_id: 'iron_ore', remaining: 5000, richness: 3 }],
        },
        detail: {
          poi: {
            id: 'main_belt',
            name: 'Main Belt',
          },
        },
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout).toContain('iron_ore');
});

test('omits Resources when detail.resources is empty and summary has a resource id', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'main_belt',
      kind: 'poi',
      poi: {
        summary: {
          id: 'main_belt',
          name: 'Main Belt',
          resources: [{ resource_id: 'iron_ore', remaining: 5000, richness: 3 }],
        },
        detail: {
          resources: [],
          poi: {
            id: 'main_belt',
            name: 'Main Belt',
          },
        },
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout).not.toContain('iron_ore');
  expect(stdout).not.toContain('Resources');
});

test('omits Resources when detail.resources strings are not records and does not print a summary resource id', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'main_belt',
      kind: 'poi',
      poi: {
        summary: {
          id: 'main_belt',
          name: 'Main Belt',
          resources: [{ resource_id: 'iron_ore', remaining: 5000, richness: 3 }],
        },
        detail: {
          resources: ['RAW_DETAIL_RESOURCE', 'RAW_DETAIL_NEXT'],
          poi: {
            id: 'main_belt',
            name: 'Main Belt',
          },
        },
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout).not.toContain('Resources');
  expect(stdout).not.toContain('RAW_DETAIL_RESOURCE');
  expect(stdout).not.toContain('RAW_DETAIL_NEXT');
  expect(stdout).not.toContain('iron_ore');
});

test('prints Active battle when detail.active_battle.battle_id is set', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'main_belt',
      kind: 'poi',
      poi: {
        summary: {
          id: 'main_belt',
          name: 'Main Belt',
        },
        detail: {
          active_battle: {
            battle_id: 'battle-9',
          },
        },
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout.split('\n')).toContain('Active battle: battle-9');
});

test('prints Active battle: 0 when a POI active_battle battle_id is 0', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'main_belt',
      kind: 'poi',
      poi: {
        summary: {
          id: 'main_belt',
          name: 'Main Belt',
        },
        detail: {
          active_battle: {
            battle_id: 0,
          },
        },
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout.split('\n')).toContain('Active battle: 0');
});

test('omits Active battle for an active_battle record without a battle_id', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'main_belt',
      kind: 'poi',
      poi: {
        summary: {
          id: 'main_belt',
          name: 'Main Belt',
        },
        detail: {
          active_battle: {},
        },
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout).toContain('POI: Main Belt');
  expect(stdout).not.toContain('Active battle');
});

test('omits Active battle when active_battle is a non-record string', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'main_belt',
      kind: 'poi',
      poi: {
        summary: {
          id: 'main_belt',
          name: 'Main Belt',
        },
        detail: {
          active_battle: 'BATTLE_RAW',
        },
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout).toContain('POI: Main Belt');
  expect(stdout).not.toContain('Active battle');
  expect(stdout).not.toContain('BATTLE_RAW');
});

test('renders a POI wormhole that expires in 0', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'wormhole_alpha',
      kind: 'poi',
      poi: {
        summary: {
          id: 'wormhole_alpha',
          name: 'Alpha Mouth',
        },
        detail: {
          wormhole_destination: 'Alpha',
          wormhole_expires_in: 0,
        },
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout.split('\n')).toContain('Wormhole: Alpha (expires in 0)');
});

test('renders a null wormhole expiry as Wormhole: Alpha (expires in null)', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'wormhole_alpha',
      kind: 'poi',
      poi: {
        summary: {
          id: 'wormhole_alpha',
          name: 'Alpha Mouth',
        },
        detail: {
          wormhole_destination: 'Alpha',
          wormhole_expires_in: null,
        },
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout.split('\n')).toContain('Wormhole: Alpha (expires in null)');
});

test('renders a wormhole with no wormhole_expires_in as Wormhole: Alpha', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'wormhole_alpha',
      kind: 'poi',
      poi: {
        summary: {
          id: 'wormhole_alpha',
          name: 'Alpha Mouth',
        },
        detail: {
          wormhole_destination: 'Alpha',
        },
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout.split('\n')).toContain('Wormhole: Alpha');
  expect(stdout).not.toContain('expires');
});

test('renders a non-text wormhole destination as Wormhole: unknown', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'wormhole_alpha',
      kind: 'poi',
      poi: {
        summary: {
          id: 'wormhole_alpha',
          name: 'Alpha Mouth',
        },
        detail: {
          wormhole_destination: { name: 'Alpha' },
        },
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout.split('\n')).toContain('Wormhole: unknown');
});

test('renders a non-text wormhole destination with wormhole_destination_id as that id and not Wormhole: unknown', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'wormhole_alpha',
      kind: 'poi',
      poi: {
        summary: {
          id: 'wormhole_alpha',
          name: 'Alpha Mouth',
        },
        detail: {
          wormhole_destination: { name: 'Alpha' },
          wormhole_destination_id: 'alpha_centauri',
        },
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout.split('\n')).toContain('Wormhole: alpha_centauri');
  expect(stdout).not.toContain('Wormhole: unknown');
});

test('renders a wormhole from wormhole_destination_id when the destination name is absent', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'wormhole_alpha',
      kind: 'poi',
      poi: {
        summary: {
          id: 'wormhole_alpha',
          name: 'Alpha Mouth',
        },
        detail: {
          wormhole_destination_id: 'alpha_centauri',
        },
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout.split('\n')).toContain('Wormhole: alpha_centauri');
  expect(stdout).not.toContain('expires');
});

test('prints Wormhole: Alpha and not the destination id when both strings are set', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'wormhole_alpha',
      kind: 'poi',
      poi: {
        summary: {
          id: 'wormhole_alpha',
          name: 'Alpha Mouth',
        },
        detail: {
          wormhole_destination: 'Alpha',
          wormhole_destination_id: 'alpha_centauri',
        },
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout.split('\n')).toContain('Wormhole: Alpha');
  expect(stdout).not.toContain('alpha_centauri');
});

test('renders poi inspect workability columns when ship-relative fields are present', () => {
  const rendered = renderStructuredResult('inspect', structuredClone(inspectPoiFixture), options, context);
  const stdout = rendered.stdout.join('\n');

  expect(rendered.success).toBe(true);
  expect(stdout).toContain('Power');
  expect(stdout).toContain('Lock');
  expect(stdout).toContain('Sparse');
  expect(stdout).toContain('ore_iron');
  expect(stdout).toContain('ore_gold');
  expect(stdout).toContain('ore_copper');

  const ironLine = stdout.split('\n').find((line) => line.includes('ore_iron'));
  const goldLine = stdout.split('\n').find((line) => line.includes('ore_gold'));
  const copperLine = stdout.split('\n').find((line) => line.includes('ore_copper'));
  expect(ironLine).toBeDefined();
  expect(goldLine).toBeDefined();
  expect(copperLine).toBeDefined();
  expect(ironLine).not.toContain('too sparse');
  expect(goldLine).toContain('too sparse');
  expect(copperLine).toContain('too sparse');

  const copperCells = copperLine?.split('|').map((cell) => cell.trim()) ?? [];
  expect(copperCells[3]).toBe('');
});

test('prints the resource Power cell 0 for supported_power 0', () => {
  const stdout = renderStructuredResult(
    'inspect',
    {
      id: 'main_belt',
      kind: 'poi',
      poi: {
        summary: {
          id: 'main_belt',
          name: 'Main Belt',
        },
        detail: {
          resources: [
            {
              resource_id: 'ore_iron',
              supported_power: 0,
            },
          ],
        },
      },
    },
    options,
    context,
  ).stdout.join('\n');

  const ironLine = stdout.split('\n').find((line) => line.includes('ore_iron'));
  expect(ironLine).toBeDefined();
  const cells = ironLine?.split('|').map((cell) => cell.trim()) ?? [];
  expect(cells[3]).toBe('0');
});

test('prints the resource Lock cell 0 for lock_minimum_stock 0', () => {
  const stdout = renderStructuredResult(
    'inspect',
    {
      id: 'main_belt',
      kind: 'poi',
      poi: {
        summary: {
          id: 'main_belt',
          name: 'Main Belt',
        },
        detail: {
          resources: [
            {
              resource_id: 'ore_iron',
              lock_minimum_stock: 0,
            },
          ],
        },
      },
    },
    options,
    context,
  ).stdout.join('\n');

  const lines = stdout.split('\n');
  const header = lines.find((line) => line.includes('Lock'));
  const ironLine = lines.find((line) => line.includes('ore_iron'));
  expect(ironLine).toBeDefined();
  const lockIndex =
    header
      ?.split('|')
      .map((cell) => cell.trim())
      .indexOf('Lock') ?? -1;
  const cells = ironLine?.split('|').map((cell) => cell.trim()) ?? [];
  expect(cells[lockIndex]).toBe('0');
});

const DEEP_CORE_LINE = 'Deep core: yes (too-sparse cutoff never applies; needs deep_core_access)';

function inspectPoiDeepCoreCount(stdout: string): number {
  return stdout.split('\n').filter((line) => line.includes('Deep core: yes')).length;
}

test('inspect POI prints Deep core from a summary overlay', () => {
  const fixture = structuredClone(inspectPoiFixture);
  (fixture.poi.summary as Record<string, unknown>).deep_core = true;
  const stdout = renderStructuredResult('inspect', fixture, options, context).stdout.join('\n');

  expect(stdout).toContain(DEEP_CORE_LINE);
  expect(inspectPoiDeepCoreCount(stdout)).toBe(1);
  expect(stdout).not.toContain('[deep core]');
  expect(stdout).not.toContain('=== Response ===');
});

test('inspect POI prints Deep core from a detail overlay when summary omits it', () => {
  const fixture = structuredClone(inspectPoiFixture);
  (fixture.poi.detail.poi as Record<string, unknown>).deep_core = true;
  const stdout = renderStructuredResult('inspect', fixture, options, context).stdout.join('\n');

  expect(stdout).toContain(DEEP_CORE_LINE);
  expect(inspectPoiDeepCoreCount(stdout)).toBe(1);
  expect(stdout.indexOf('POI: Main Belt')).toBeLessThan(stdout.indexOf(DEEP_CORE_LINE));
});

test('inspect POI faction intel does not print a second Deep core line when the header printed', () => {
  const fixture = {
    ...structuredClone(inspectPoiFixture),
    faction_poi_intel: { name: 'Main Belt', class: 'asteroid_belt', deep_core: true },
  };
  (fixture.poi.summary as Record<string, unknown>).deep_core = true;
  const stdout = renderStructuredResult('inspect', fixture, options, context).stdout.join('\n');

  expect(stdout).toContain('Faction intel');
  expect(stdout).toContain(DEEP_CORE_LINE);
  expect(inspectPoiDeepCoreCount(stdout)).toBe(1);
  expect(stdout.indexOf(DEEP_CORE_LINE)).toBeLessThan(stdout.indexOf('Faction intel'));
});

test('inspect POI prints Deep core in faction intel when the header omitted it', () => {
  const fixture = {
    ...structuredClone(inspectPoiFixture),
    faction_poi_intel: { name: 'Main Belt', class: 'asteroid_belt', deep_core: true },
  };
  const stdout = renderStructuredResult('inspect', fixture, options, context).stdout.join('\n');

  expect(stdout).toContain('Faction intel');
  expect(stdout).toContain(DEEP_CORE_LINE);
  expect(inspectPoiDeepCoreCount(stdout)).toBe(1);
  expect(stdout.indexOf('Faction intel')).toBeLessThan(stdout.indexOf(DEEP_CORE_LINE));
});

test('prints Name: Main Belt for the POI faction-intel name', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'main_belt',
      kind: 'poi',
      poi: {
        summary: {
          id: 'main_belt',
          name: 'Main Belt',
        },
      },
      faction_poi_intel: {
        name: 'Main Belt',
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout.split('\n')).toContain('Name: Main Belt');
});

test('omits Class when POI faction intel has no class', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'main_belt',
      kind: 'poi',
      poi: {
        summary: {
          id: 'main_belt',
          name: 'Main Belt',
        },
      },
      faction_poi_intel: {
        name: 'Main Belt',
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout.split('\n')).toContain('Name: Main Belt');
  const line = stdout.split('\n').find((entry) => entry.startsWith('Class:'));
  expect(line).toBeUndefined();
});

test('prints Class: ice_field for faction-intel class without a summary class or type', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'ice_poi',
      kind: 'poi',
      poi: {
        summary: {
          id: 'ice_poi',
          name: 'Frozen Reach',
        },
      },
      faction_poi_intel: {
        class: 'ice_field',
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout.split('\n')).toContain('Class: ice_field');
});

test('omits Name when POI faction intel has no name', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'ice_poi',
      kind: 'poi',
      poi: {
        summary: {
          id: 'ice_poi',
          name: 'Frozen Reach',
        },
      },
      faction_poi_intel: {
        class: 'ice_field',
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout.split('\n')).toContain('Class: ice_field');
  const line = stdout.split('\n').find((entry) => entry.startsWith('Name:'));
  expect(line).toBeUndefined();
});

test('omits Base when POI faction intel has no base name or id', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'ice_poi',
      kind: 'poi',
      poi: {
        summary: {
          id: 'ice_poi',
          name: 'Frozen Reach',
        },
      },
      faction_poi_intel: {
        class: 'ice_field',
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout.split('\n')).toContain('Class: ice_field');
  const line = stdout.split('\n').find((entry) => entry.startsWith('Base:'));
  expect(line).toBeUndefined();
});

test('prints Class: ice_field from detail.poi.class when summary has no class or type', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'ice_poi',
      kind: 'poi',
      poi: {
        summary: {
          id: 'ice_poi',
          name: 'Frozen Reach',
        },
        detail: {
          poi: {
            class: 'ice_field',
          },
        },
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout.split('\n')).toContain('Class: ice_field');
});

test('prints Class: nav_buoy from detail.poi.type when summary class, summary type, and detail class are absent', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'nav_buoy',
      kind: 'poi',
      poi: {
        summary: {
          id: 'nav_buoy',
          name: 'Nav Buoy',
        },
        detail: {
          poi: {
            type: 'nav_buoy',
          },
        },
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout.split('\n')).toContain('Class: nav_buoy');
});

test('prints Class: nav_buoy for a summary type without class and does not set faction intel', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'nav_buoy',
      kind: 'poi',
      poi: {
        summary: {
          id: 'nav_buoy',
          name: 'Nav Buoy',
          type: 'nav_buoy',
        },
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout.split('\n')).toContain('Class: nav_buoy');
  expect(stdout).not.toContain('Faction intel');
});

test('omits Faction intel when faction_poi_intel is a non-record string', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'nav_buoy',
      kind: 'poi',
      poi: {
        summary: {
          id: 'nav_buoy',
          name: 'Nav Buoy',
          type: 'nav_buoy',
        },
      },
      faction_poi_intel: 'RAW_FACTION_POI_INTEL',
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout.split('\n')).toContain('POI: Nav Buoy');
  expect(stdout).not.toContain('Faction intel');
  expect(stdout).not.toContain('RAW_FACTION_POI_INTEL');
});

test('prints Class: asteroid_belt for summary class over type', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'nav_buoy',
      kind: 'poi',
      poi: {
        summary: {
          id: 'nav_buoy',
          name: 'Nav Buoy',
          class: 'asteroid_belt',
          type: 'nav_buoy',
        },
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout.split('\n')).toContain('Class: asteroid_belt');
  expect(stdout).not.toContain('Class: nav_buoy');
});

test('prints Class: asteroid_belt from the summary class and not a different detail.poi.class', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'nav_buoy',
      kind: 'poi',
      poi: {
        summary: {
          id: 'nav_buoy',
          name: 'Nav Buoy',
          class: 'asteroid_belt',
        },
        detail: {
          poi: {
            class: 'ice_field',
          },
        },
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout.split('\n')).toContain('Class: asteroid_belt');
  expect(stdout.split('\n')).not.toContain('Class: ice_field');
});

test('prints the trimmed faction-intel POI description without the untrimmed source', () => {
  const description = '  Frozen survey note.  ';
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'ice_poi',
      kind: 'poi',
      poi: {
        summary: {
          id: 'ice_poi',
          name: 'Frozen Reach',
        },
      },
      faction_poi_intel: {
        description,
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  const line = stdout.split('\n').find((entry) => entry.includes('Frozen survey note.'));
  expect(line).toBe(description.trim());
  expect(stdout).not.toContain(description);
});

test('omits a faction-intel POI description that is only spaces', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'ice_poi',
      kind: 'poi',
      poi: {
        summary: {
          id: 'ice_poi',
          name: 'Frozen Reach',
        },
      },
      faction_poi_intel: {
        description: '   ',
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout).toContain('Faction intel');
  expect(stdout).toContain('POI: Frozen Reach');
  expect(stdout.split('\n')).not.toContain('   ');
});

test('omits a non-string faction-intel POI description and does not print the object', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'ice_poi',
      kind: 'poi',
      poi: {
        summary: {
          id: 'ice_poi',
          name: 'Frozen Reach',
        },
      },
      faction_poi_intel: {
        description: { note: 'DESCRIPTION_OBJECT' },
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout).toContain('Faction intel');
  expect(stdout).not.toContain('DESCRIPTION_OBJECT');
  expect(stdout).not.toContain('[object Object]');
});

test('prints Base: Intel Outpost for a faction-intel base', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'main_belt',
      kind: 'poi',
      poi: {
        summary: {
          id: 'main_belt',
          name: 'Main Belt',
        },
      },
      faction_poi_intel: {
        base_name: 'Intel Outpost',
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout.split('\n')).toContain('Base: Intel Outpost');
});

test('prints Base: undefined for a whitespace faction-intel base name', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'main_belt',
      kind: 'poi',
      poi: {
        summary: {
          id: 'main_belt',
          name: 'Main Belt',
        },
      },
      faction_poi_intel: {
        base_name: '   ',
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout.split('\n')).toContain('Base: undefined');
});

test('prints Base: intel_outpost for a whitespace faction base_name with a base_id', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'main_belt',
      kind: 'poi',
      poi: {
        summary: {
          id: 'main_belt',
          name: 'Main Belt',
        },
      },
      faction_poi_intel: {
        base_name: '   ',
        base_id: 'intel_outpost',
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout.split('\n')).toContain('Base: intel_outpost');
  expect(stdout.split('\n')).not.toContain('Base: undefined');
});

test('prints Base: intel_outpost for faction POI intel with only base_id', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'main_belt',
      kind: 'poi',
      poi: {
        summary: {
          id: 'main_belt',
          name: 'Main Belt',
        },
      },
      faction_poi_intel: {
        base_id: 'intel_outpost',
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout.split('\n')).toContain('Base: intel_outpost');
  expect(stdout.split('\n')).not.toContain('Base: yes');
});

test('inspect POI omits Deep core when false, missing, or non-boolean', () => {
  const missing = renderStructuredResult('inspect', structuredClone(inspectPoiFixture), options, context).stdout.join(
    '\n',
  );
  expect(missing).not.toContain('Deep core');
  expect(missing).not.toContain('[deep core]');

  for (const value of [false, 'true', 1]) {
    const fixture = structuredClone(inspectPoiFixture);
    (fixture.poi.summary as Record<string, unknown>).deep_core = value;
    (fixture.poi.detail.poi as Record<string, unknown>).deep_core = value;
    const stdout = renderStructuredResult('inspect', fixture, options, context).stdout.join('\n');
    expect(stdout).not.toContain('Deep core');
    expect(stdout).not.toContain('[deep core]');
  }
});

test('omits the header Deep core line when summary deep_core is false and detail deep_core is true', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'main_belt',
      kind: 'poi',
      poi: {
        summary: {
          id: 'main_belt',
          name: 'Main Belt',
          deep_core: false,
        },
        detail: {
          poi: {
            id: 'main_belt',
            name: 'Main Belt',
            deep_core: true,
          },
        },
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout).toContain('POI: Main Belt');
  expect(stdout).not.toContain('Deep core');
  expect(stdout).not.toContain('[deep core]');
});

test('poi inspect too_sparse false does not create a Sparse column', () => {
  const stdout = renderStructuredResult(
    'inspect',
    {
      id: 'main_belt',
      kind: 'poi',
      source: 'poi',
      poi: {
        summary: {
          id: 'main_belt',
          name: 'Main Belt',
          class: 'asteroid_belt',
          online: 3,
          has_base: false,
          fuel_reserve: 0,
        },
        detail: {
          resources: [
            {
              resource_id: 'ore_iron',
              remaining: 120,
              richness: 3,
              supported_power: 6,
              lock_minimum_stock: 200,
              too_sparse: false,
            },
          ],
        },
      },
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Power');
  expect(stdout).toContain('Lock');
  expect(stdout).not.toContain('Sparse');
  expect(stdout).not.toContain('too sparse');
});

test('prints Base: yes when has_base is true without base_name or base_id', () => {
  const stdout = renderStructuredResult(
    'inspect',
    {
      id: 'main_belt',
      kind: 'poi',
      poi: {
        summary: {
          id: 'main_belt',
          name: 'Main Belt',
          has_base: true,
        },
      },
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout.split('\n')).toContain('Base: yes');
});

test('prints Base: yes when base_name is only spaces and base_id is absent', () => {
  const stdout = renderStructuredResult(
    'inspect',
    {
      id: 'main_belt',
      kind: 'poi',
      poi: {
        summary: {
          id: 'main_belt',
          name: 'Main Belt',
          base_name: '   ',
        },
      },
    },
    options,
    context,
  ).stdout.join('\n');

  const line = stdout.split('\n').find((entry) => entry.startsWith('Base:'));
  expect(line).toBe('Base: yes');
  expect(stdout).not.toContain('   ');
});

test('prints Base: Earth Station when base_name is set and has_base is not true', () => {
  const stdout = renderStructuredResult(
    'inspect',
    {
      id: 'earth_orbit',
      kind: 'poi',
      poi: {
        summary: {
          id: 'earth_orbit',
          name: 'Earth Orbit',
          has_base: false,
          base_name: 'Earth Station',
        },
      },
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout.split('\n')).toContain('Base: Earth Station');
});

test('prints Base: earth_station for a base_id-only POI base', () => {
  const stdout = renderStructuredResult(
    'inspect',
    {
      id: 'earth_orbit',
      kind: 'poi',
      poi: {
        summary: {
          id: 'earth_orbit',
          name: 'Earth Orbit',
          base_id: 'earth_station',
        },
      },
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout.split('\n')).toContain('Base: earth_station');
  expect(stdout.split('\n')).not.toContain('Base: yes');
});

test('omits the Base line for a summary base_id of 0', () => {
  const stdout = renderStructuredResult(
    'inspect',
    {
      id: 'earth_orbit',
      kind: 'poi',
      poi: {
        summary: {
          id: 'earth_orbit',
          name: 'Earth Orbit',
          base_id: 0,
        },
      },
    },
    options,
    context,
  ).stdout.join('\n');

  const line = stdout.split('\n').find((entry) => entry.startsWith('Base:'));
  expect(line).toBeUndefined();
  expect(stdout).not.toContain('Base: 0');
});

test('prints Base type as sent when summary.base_type is a non-empty string', () => {
  for (const baseType of ['station', 'outpost', 'mobile_base', ' relay ']) {
    const stdout = renderStructuredResult(
      'inspect',
      {
        id: 'earth_orbit',
        kind: 'poi',
        poi: {
          summary: {
            id: 'earth_orbit',
            name: 'Earth Orbit',
            base_name: 'Earth Station',
            has_base: true,
            base_type: baseType,
          },
        },
      },
      options,
      context,
    ).stdout.join('\n');
    expect(stdout.split('\n')).toContain('Base: Earth Station');
    expect(stdout.split('\n')).toContain(`Base type: ${baseType}`);
  }
});

test('omits Base type when summary.base_type is omitted, empty, or not a string', () => {
  const omitted = renderStructuredResult(
    'inspect',
    {
      id: 'main_belt',
      kind: 'poi',
      poi: {
        summary: {
          id: 'main_belt',
          name: 'Main Belt',
          has_base: true,
        },
        detail: { poi: { base_type: 'outpost' } },
      },
      faction_poi_intel: { base_type: 'mobile_base', base_name: 'Intel Outpost' },
    },
    options,
    context,
  ).stdout.join('\n');
  expect(omitted.split('\n')).toContain('Base: yes');
  expect(omitted.split('\n')).toContain('Base: Intel Outpost');
  expect(omitted).not.toContain('Base type:');

  for (const baseType of ['', '   ', 1, null, false]) {
    const stdout = renderStructuredResult(
      'inspect',
      {
        id: 'main_belt',
        kind: 'poi',
        poi: {
          summary: {
            id: 'main_belt',
            name: 'Main Belt',
            has_base: true,
            base_type: baseType,
          },
        },
      },
      options,
      context,
    ).stdout.join('\n');
    expect(stdout.split('\n')).toContain('Base: yes');
    expect(stdout).not.toContain('Base type:');
  }
});

test('prints Base type without inferring it when the Base name line is absent', () => {
  const stdout = renderStructuredResult(
    'inspect',
    {
      id: 'main_belt',
      kind: 'poi',
      poi: {
        summary: {
          id: 'main_belt',
          name: 'Main Belt',
          has_base: false,
          base_type: 'outpost',
        },
      },
    },
    options,
    context,
  ).stdout.join('\n');
  expect(stdout.split('\n')).toContain('Base type: outpost');
  expect(stdout.split('\n').some((line) => line.startsWith('Base:'))).toBe(false);
});

test('renders base inspect results with station defences', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'earth_station',
      kind: 'base',
      base: {
        base: {
          id: 'earth_station',
          poi_id: 'earth_orbit',
          name: 'Earth Station',
          description: 'A busy trade hub.',
          empire: 'solarian',
          faction_id: 'sol_gov',
          fuel: 100,
          max_fuel: 500,
          hull: 900,
          max_hull: 1000,
          shield: 200,
          max_shield: 300,
          armor: 50,
          weapon_dps: 40,
          weapon_reach: 2,
          public_access: true,
          facilities: ['market', 'shipyard', 'logistics'],
        },
        condition: {
          condition: 'good',
          condition_text: 'Good',
          satisfaction_pct: 88,
          satisfied_count: 7,
          total_service_infra: 8,
        },
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout).toContain('=== Inspect: earth_station ===');
  expect(stdout).toContain('Station: Earth Station');
  expect(stdout).not.toContain('=== Station: Earth Station ===');
  expect(stdout).toMatch(/^ID: earth_station$/m);
  expect(stdout).toMatch(/^POI: earth_orbit$/m);
  expect(stdout).not.toContain('  ID: earth_station');
  expect(stdout).not.toContain('  POI: earth_orbit');
  expect(stdout).toContain('Hull: 900/1000');
  expect(stdout).toContain('Shield: 200/300');
  expect(stdout).toContain('Guns: 40 DPS');
  expect(stdout).toContain('Facilities: 3');
  expect(stdout).toContain('A busy trade hub.');
  expect(stdout).not.toContain('=== Repairs ===');
  expect(stdout).not.toContain('=== Response ===');
});

test('inspect prints station flak anti_missile_pct as the sent integer', () => {
  const sentBody = structuredClone(inspectBaseFixture);
  (sentBody.base.base as Record<string, unknown>).anti_missile_pct = 25;
  const sent = renderStructuredResult('inspect', sentBody, options, context).stdout.join('\n');
  expect(sent).toContain('Guns: 40 DPS');
  expect(sent).toContain('Anti-missile: 25%');
  expect(sent).not.toContain('0.25');
  expect(sent).not.toContain('Point Defense');
  expect(sent.indexOf('Guns: 40 DPS')).toBeLessThan(sent.indexOf('Anti-missile: 25%'));

  const zeroBody = structuredClone(inspectBaseFixture);
  (zeroBody.base.base as Record<string, unknown>).anti_missile_pct = 0;
  const zero = renderStructuredResult('inspect', zeroBody, options, context).stdout.join('\n');
  expect(zero).toContain('Anti-missile: 0%');

  const omitted = renderStructuredResult('inspect', structuredClone(inspectBaseFixture), options, context).stdout.join(
    '\n',
  );
  expect(omitted).toContain('Guns: 40 DPS');
  expect(omitted).not.toContain('Anti-missile');
});

test('inspect prints adrift yes and a sent anchor from the station, and omits false or blank drift', () => {
  const adrift = structuredClone(inspectBaseFixture);
  (adrift.base.base as Record<string, unknown>).adrift = true;
  const adriftOut = renderStructuredResult('inspect', adrift, options, context).stdout.join('\n');
  expect(adriftOut).toContain('Station: Earth Station');
  expect(adriftOut).toContain('Adrift: yes');
  expect(adriftOut).not.toContain('Anchor POI:');
  expect(adriftOut).not.toContain('Adrift: no');

  const anchored = structuredClone(inspectBaseFixture);
  const anchoredBase = anchored.base.base as Record<string, unknown>;
  anchoredBase.adrift = false;
  anchoredBase.anchor_poi_id = ' poi-orbit ';
  const anchoredOut = renderStructuredResult('inspect', anchored, options, context).stdout.join('\n');
  expect(anchoredOut).not.toContain('Adrift:');
  expect(anchoredOut).toContain('Anchor POI:  poi-orbit ');

  const omitted = renderStructuredResult('inspect', structuredClone(inspectBaseFixture), options, context).stdout.join(
    '\n',
  );
  expect(omitted).not.toContain('Adrift:');
  expect(omitted).not.toContain('Anchor POI:');

  const blank = structuredClone(inspectBaseFixture);
  const blankBase = blank.base.base as Record<string, unknown>;
  blankBase.adrift = false;
  blankBase.anchor_poi_id = '   ';
  const blankOut = renderStructuredResult('inspect', blank, options, context).stdout.join('\n');
  expect(blankOut).not.toContain('Anchor POI:');
  expect(blankOut).not.toContain('Adrift:');
});

test('omits a station description that is only spaces', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'earth_station',
      kind: 'base',
      base: {
        base: {
          id: 'earth_station',
          name: 'Earth Station',
          description: '   ',
        },
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout).toContain('Station: Earth Station');
  expect(stdout).not.toContain('   ');
});

test('prints a padded station description trimmed', () => {
  const description = '  Padded hub text.  ';
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'earth_station',
      kind: 'base',
      base: {
        base: {
          id: 'earth_station',
          name: 'Earth Station',
          description,
        },
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  const line = stdout.split('\n').find((entry) => entry.includes(description.trim()));
  expect(line).toBe(description.trim());
  expect(stdout).not.toContain(description);
});

test('omits a non-string station description and does not print the object', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'earth_station',
      kind: 'base',
      base: {
        base: {
          id: 'earth_station',
          name: 'Earth Station',
          description: { note: 'DESCRIPTION_OBJECT' },
        },
      },
    },
    options,
    context,
  );

  expect(rendered.success).toBe(true);
  const stdout = rendered.stdout.join('\n');
  expect(stdout).toContain('Station: Earth Station');
  expect(stdout).not.toContain('DESCRIPTION_OBJECT');
  expect(stdout).not.toContain('[object Object]');
});

test('prints Facilities: 0 for an empty facilities array', () => {
  const stdout = renderStructuredResult(
    'inspect',
    {
      id: 'earth_station',
      kind: 'base',
      base: {
        base: {
          id: 'earth_station',
          name: 'Earth Station',
          facilities: [],
        },
      },
    },
    options,
    context,
  ).stdout.join('\n');

  const lines = stdout.split('\n');
  const facilitiesLine = lines.indexOf('Facilities: 0');
  expect(lines).toContain('Facilities: 0');
  expect(lines[facilitiesLine + 1]?.startsWith('  ')).not.toBe(true);
});

test('prints Empire: None for a station with no empire', () => {
  const stdout = renderStructuredResult(
    'inspect',
    {
      id: 'earth_station',
      kind: 'base',
      base: {
        base: {
          id: 'earth_station',
          name: 'Earth Station',
        },
      },
    },
    options,
    context,
  ).stdout.join('\n');

  const line = stdout.split('\n').find((entry) => entry.startsWith('Empire:'));
  expect(line).toBe('Empire: None');
});

test('prints Empire: None for an empty station empire', () => {
  const stdout = renderStructuredResult(
    'inspect',
    {
      id: 'earth_station',
      kind: 'base',
      base: {
        base: {
          id: 'earth_station',
          name: 'Earth Station',
          empire: '',
        },
      },
    },
    options,
    context,
  ).stdout.join('\n');

  const line = stdout.split('\n').find((entry) => entry.startsWith('Empire:'));
  expect(line).toBe('Empire: None');
});

test('omits Condition when a station has no condition record', () => {
  const stdout = renderStructuredResult(
    'inspect',
    {
      id: 'earth_station',
      kind: 'base',
      base: {
        base: {
          id: 'earth_station',
          name: 'Earth Station',
        },
      },
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout.split('\n').find((entry) => entry.startsWith('Empire:'))).toBe('Empire: None');
  const line = stdout.split('\n').find((entry) => entry.startsWith('Condition:'));
  expect(line).toBeUndefined();
});

test('omits Condition when a station condition is a non-record string', () => {
  const stdout = renderStructuredResult(
    'inspect',
    {
      id: 'earth_station',
      kind: 'base',
      base: {
        base: {
          id: 'earth_station',
          name: 'Earth Station',
        },
        condition: 'RAW_STATION_CONDITION',
      },
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout.split('\n').find((entry) => entry.startsWith('Empire:'))).toBe('Empire: None');
  const line = stdout.split('\n').find((entry) => entry.startsWith('Condition:'));
  expect(line).toBeUndefined();
  expect(stdout).not.toContain('RAW_STATION_CONDITION');
});

test('omits Facilities when a station facilities value is omitted or not an array', () => {
  const omitted = renderStructuredResult(
    'inspect',
    {
      id: 'earth_station',
      kind: 'base',
      base: {
        base: {
          id: 'earth_station',
          name: 'Earth Station',
        },
      },
    },
    options,
    context,
  ).stdout.join('\n');
  const notArray = renderStructuredResult(
    'inspect',
    {
      id: 'earth_station',
      kind: 'base',
      base: {
        base: {
          id: 'earth_station',
          name: 'Earth Station',
          facilities: 'dock',
        },
      },
    },
    options,
    context,
  ).stdout.join('\n');

  expect(omitted.split('\n').some((entry) => entry.startsWith('Facilities'))).toBe(false);
  expect(notArray.split('\n').some((entry) => entry.startsWith('Facilities'))).toBe(false);
});

test('prints a facilities suffix when a station has more than 12 facilities', () => {
  const facilities = Array.from({ length: 13 }, (_, index) =>
    index === 12 ? 'omitted_thirteenth_facility' : `facility_${index + 1}`,
  );
  const stdout = renderStructuredResult(
    'inspect',
    {
      id: 'earth_station',
      kind: 'base',
      base: {
        base: {
          id: 'earth_station',
          name: 'Earth Station',
          facilities,
        },
      },
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain(', ... and 1 more');
  expect(stdout).not.toContain('omitted_thirteenth_facility');
});

test('docked base inspect prints sent rent rates from the trimmed base', () => {
  const omitted = renderStructuredResult(
    'inspect',
    {
      id: 'earth_station',
      kind: 'base',
      base: { base: { id: 'earth_station', name: 'Earth Station', fuel: 1, max_fuel: 2 } },
    },
    options,
    context,
  ).stdout.join('\n');
  expect(omitted).toContain('Fuel: 1/2');
  expect(omitted).not.toContain('Life support rent:');
  expect(omitted).not.toContain('credits/day');

  const stdout = renderStructuredResult(
    'inspect',
    {
      id: 'earth_station',
      kind: 'base',
      base: {
        life_support_rent_per_day: 50,
        power_rent_per_day: 50,
        rent_per_day_by_level: [50],
        base: {
          id: 'earth_station',
          name: 'Earth Station',
          fuel: 1,
          max_fuel: 2,
          life_support_rent_per_day: 3,
          power_rent_per_day: 0,
          rent_per_day_by_level: [4],
        },
      },
    },
    options,
    context,
  ).stdout.join('\n');
  expect(stdout).toContain(`Life support rent: ${(3).toLocaleString()} credits/unit/day`);
  expect(stdout).toContain(`Power rent: ${(0).toLocaleString()} credits/unit/day`);
  expect(stdout).toContain(`Level 1 rent: ${(4).toLocaleString()} credits/day`);
  expect(stdout).not.toContain('50');
});

test('prints Fuel: 0/? when fuel is 0 and max_fuel is absent', () => {
  const stdout = renderStructuredResult(
    'inspect',
    {
      id: 'earth_station',
      kind: 'base',
      base: {
        base: {
          id: 'earth_station',
          name: 'Earth Station',
          fuel: 0,
        },
      },
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout.split('\n')).toContain('Fuel: 0/?');
});

test('prints Fuel: ?/? when station fuel is null and max_fuel is absent', () => {
  const stdout = renderStructuredResult(
    'inspect',
    {
      id: 'earth_station',
      kind: 'base',
      base: {
        base: {
          id: 'earth_station',
          name: 'Earth Station',
          fuel: null,
        },
      },
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout.split('\n')).toContain('Fuel: ?/?');
});

test('prints Fuel: ?/500 when station fuel is missing and max_fuel is 500', () => {
  const stdout = renderStructuredResult(
    'inspect',
    {
      id: 'earth_station',
      kind: 'base',
      base: {
        base: {
          id: 'earth_station',
          name: 'Earth Station',
          max_fuel: 500,
        },
      },
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout.split('\n')).toContain('Fuel: ?/500');
});

test('prints Fuel: ?/0 when station fuel is omitted and max_fuel is 0', () => {
  const stdout = renderStructuredResult(
    'inspect',
    {
      id: 'earth_station',
      kind: 'base',
      base: {
        base: {
          id: 'earth_station',
          name: 'Earth Station',
          max_fuel: 0,
        },
      },
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout.split('\n')).toContain('Fuel: ?/0');
});

test('omits Fuel when a station has neither fuel nor max_fuel', () => {
  const stdout = renderStructuredResult(
    'inspect',
    {
      id: 'earth_station',
      kind: 'base',
      base: {
        base: {
          id: 'earth_station',
          name: 'Earth Station',
        },
      },
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout).toContain('Station: Earth Station');
  expect(stdout).not.toContain('Fuel:');
});

test('prints Condition: unknown (?% satisfaction) when the condition record has no text or percent', () => {
  const stdout = renderStructuredResult(
    'inspect',
    {
      id: 'earth_station',
      kind: 'base',
      base: {
        base: {
          id: 'earth_station',
          name: 'Earth Station',
        },
        condition: {},
      },
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout.split('\n')).toContain('Condition: unknown (?% satisfaction)');
});

test('prints Condition: unknown (0% satisfaction) when satisfaction is 0 and there is no text', () => {
  const stdout = renderStructuredResult(
    'inspect',
    {
      id: 'earth_station',
      kind: 'base',
      base: {
        base: {
          id: 'earth_station',
          name: 'Earth Station',
        },
        condition: { satisfaction_pct: 0 },
      },
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout.split('\n')).toContain('Condition: unknown (0% satisfaction)');
});

test('prints Condition: good (88% satisfaction) for a condition string without condition_text', () => {
  const stdout = renderStructuredResult(
    'inspect',
    {
      id: 'earth_station',
      kind: 'base',
      base: {
        base: {
          id: 'earth_station',
          name: 'Earth Station',
        },
        condition: {
          condition: 'good',
          satisfaction_pct: 88,
        },
      },
    },
    options,
    context,
  ).stdout.join('\n');

  expect(stdout.split('\n')).toContain('Condition: good (88% satisfaction)');
});

test('prints Condition: good (88% satisfaction) for an empty condition_text', () => {
  const stdout = renderStructuredResult(
    'inspect',
    {
      id: 'earth_station',
      kind: 'base',
      base: {
        base: {
          id: 'earth_station',
          name: 'Earth Station',
        },
        condition: {
          condition_text: '',
          condition: 'good',
          satisfaction_pct: 88,
        },
      },
    },
    options,
    context,
  ).stdout.join('\n');

  const line = stdout.split('\n').find((entry) => entry.startsWith('Condition:'));
  expect(line).toBe('Condition: good (88% satisfaction)');
});

test('renders nested base repairs without a second wrecked line', () => {
  const rendered = renderStructuredResult('inspect', inspectBaseRepairsFixture, options, context);
  const stdout = rendered.stdout.join('\n');

  expect(rendered.success).toBe(true);
  expect(stdout).toContain('=== Inspect: frontier_cache ===');
  expect(stdout).toContain('Station: Frontier Cache');
  expect(stdout).toContain('Wrecked: facilities offline until repaired');
  expect(stdout).not.toContain('Wrecked: yes');
  expect(stdout).toContain('=== Repairs ===');
  expect(stdout).toContain('Next blocked: Life Support Mk I');
  expect(stdout).toContain('Facility ID: fac-ls-1');
  expect(stdout).toContain('=== Repair Queue ===');
  expect(stdout).toContain('fac-fg-2');
  expect(stdout).toContain('Steel Plate: 5/10, 5 missing');
  expect(stdout.indexOf('Combined shortages:')).toBeGreaterThan(stdout.indexOf('=== Repair Queue ==='));
  expect(stdout).toContain('Combined shortages:');
  expect(stdout).toContain('Steel Plate: 5/20, 15 missing');
  expect(stdout).toContain('Sell Steel Plate into this station market to unblock the next repair.');
  expect(stdout).not.toContain('  Sell Steel Plate into this station market to unblock the next repair.');
  expect(stdout).not.toContain('=== Response ===');
});

test('inspect prints Wrecked: yes when repairs.wrecked is true and the station base is not wrecked', () => {
  const fixture = structuredClone(inspectBaseRepairsFixture);
  (fixture.base.base as Record<string, unknown>).wrecked = false;
  const stdout = renderStructuredResult('inspect', fixture, options, context).stdout.join('\n');

  expect(stdout).toContain('Wrecked: yes');
  expect(stdout).not.toContain('Wrecked: facilities offline until repaired');
});

test('renders base inspect without a repairs section when repairs are absent', () => {
  const rendered = renderStructuredResult('inspect', inspectBaseFixture, options, context);
  const stdout = rendered.stdout.join('\n');

  expect(rendered.success).toBe(true);
  expect(stdout).toContain('Station: Earth Station');
  expect(stdout).toMatch(/^ID: earth_station$/m);
  expect(stdout).not.toContain('=== Repairs ===');
  expect(stdout).not.toContain('=== Repair Queue ===');
  expect(stdout).not.toContain('=== Sovereign Mint ===');
  expect(stdout).not.toContain('=== Pirate Recovery ===');
  expect(stdout).not.toContain('Contraband mode:');
  expect(stdout).not.toContain('Contraband items:');
  expect(stdout).not.toContain('=== Response ===');
});

test('docked inspect prints an empty custom contraband list from the inner base', () => {
  const rendered = renderStructuredResult('inspect', inspectBaseContrabandEmptyFixture, options, context);
  const stdout = rendered.stdout.join('\n');

  expect(rendered.success).toBe(true);
  expect(rendered.stderr).toEqual([]);
  expect(stdout).toContain('Faction: sol_gov');
  expect(stdout).toContain('Contraband mode: custom');
  expect(stdout).toContain('Contraband items: (none — all items allowed)');
  expect(stdout.indexOf('Faction: sol_gov')).toBeLessThan(stdout.indexOf('Contraband mode: custom'));
  expect(stdout.indexOf('Contraband items: (none — all items allowed)')).toBeLessThan(stdout.indexOf('Hull:'));
  expect(stdout).not.toContain('=== Response ===');
});

test('docked inspect prints contraband when faction_id is absent', () => {
  const inner = { ...inspectBaseFixture.base.base, contraband_mode: 'default', contraband_items: null };
  delete (inner as { faction_id?: string }).faction_id;
  const rendered = renderStructuredResult(
    'inspect',
    {
      ...inspectBaseFixture,
      base: {
        ...inspectBaseFixture.base,
        base: inner,
      },
    },
    options,
    context,
  );
  const stdout = rendered.stdout.join('\n');

  expect(rendered.success).toBe(true);
  expect(stdout).not.toContain('Faction:');
  expect(stdout).toContain('Contraband mode: default');
  expect(stdout).toContain('Contraband items: (default rules)');
  expect(stdout.indexOf('Empire: solarian')).toBeLessThan(stdout.indexOf('Contraband mode: default'));
  expect(stdout).not.toContain('=== Response ===');
});

test('renders nested base sovereign mint shortages matching get_base', () => {
  const rendered = renderStructuredResult('inspect', inspectBaseSovereignMintInputsFixture, options, context);
  const stdout = rendered.stdout.join('\n');

  expect(rendered.success).toBe(true);
  expect(stdout).toContain('=== Inspect: nova_terra_central ===');
  expect(stdout).toContain('Station: Nova Terra Central');
  expect(stdout).not.toContain('=== Station: Nova Terra Central ===');
  expect(stdout).toContain('=== Sovereign Mint ===');
  expect(stdout).toContain('Status: blocked_inputs');
  expect(stdout).toContain('Output: Trade Authenticator (trade_authenticator)');
  expect(stdout).toContain('Trade Crystal: 2/10, 8 missing, buy order: yes');
  expect(stdout).toContain(
    'Sell listed inputs with buy_order_available=true to the station through its public market. Check current prices and order depth before acquiring supplies. The station must arrange procurement for inputs with buy_order_available=false.',
  );
  expect(stdout).not.toContain('  Sell listed inputs');
  expect(stdout).not.toContain('Price limits:');
  expect(stdout).not.toContain('=== Response ===');
});

test('renders nested base sovereign mint internal blockers matching get_base', () => {
  const rendered = renderStructuredResult('inspect', inspectBaseSovereignMintInternalFixture, options, context);
  const stdout = rendered.stdout.join('\n');

  expect(rendered.success).toBe(true);
  expect(stdout).toContain('=== Inspect: nova_terra_central ===');
  expect(stdout).toContain('Station: Nova Terra Central');
  expect(stdout).not.toContain('=== Station:');
  expect(stdout).toContain('=== Sovereign Mint ===');
  expect(stdout).toContain('blocked_internal');
  expect(stdout).toContain('sovereign_mint — unavailable');
  expect(stdout).toContain('Facility: Sovereign Mint');
  expect(stdout).toContain('Facility ID: fac-mint-1');
  expect(stdout).not.toContain('Price limits:');
  expect(stdout).not.toContain('=== Response ===');
});

test('renders nested base sovereign mint price limits matching get_base', () => {
  const rendered = renderStructuredResult('inspect', inspectBaseSovereignMintPriceLimitedFixture, options, context);
  const stdout = rendered.stdout.join('\n');

  expect(rendered.success).toBe(true);
  expect(stdout).toContain('=== Inspect: nova_terra_central ===');
  expect(stdout).toContain('Station: Nova Terra Central');
  expect(stdout).not.toContain('=== Station: Nova Terra Central ===');
  expect(stdout).toContain(
    [
      '=== Sovereign Mint ===',
      'Status: price_limited',
      'Output: Trade Authenticator (trade_authenticator)',
      'Shortages:',
      '  Trade Crystal: 2/10, 8 missing, buy order: yes',
      'Price limits:',
      '  Trade Crystal: station buy 372 credits, lowest sell 550 credits',
      '',
      'Sell listed inputs with buy_order_available=true to the station through its public market. Available sell prices exceed the station buy price. Check current prices and order depth before acquiring supplies. The station must arrange procurement for inputs with buy_order_available=false.',
    ].join('\n'),
  );
  expect(stdout).not.toContain('  Sell listed inputs');
  expect(stdout).not.toContain('=== Response ===');
});

test('renders nested base pirate recovery matching get_base', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'stronghold',
      kind: 'base',
      source: 'station',
      base: {
        base: { id: 'stronghold', name: 'Stronghold', empire: 'None' },
        services: ['market'],
        pirate_recovery: {
          ship_name: 'Last Call',
          ship_class_id: 'last_call',
          status: 'awaiting_materials',
          materials: [
            {
              name: 'Thruster Nozzle',
              item_id: 'thruster_nozzle',
              quantity_required: 10,
              quantity_in_storage: 0,
              quantity_incoming: 2,
              quantity_missing: 10,
              quantity_to_supply: 8,
              bid_price: 0,
              bid_quantity: 4,
            },
          ],
        },
      },
    },
    options,
    context,
  );
  const stdout = rendered.stdout.join('\n');

  expect(rendered.success).toBe(true);
  expect(stdout).toContain('=== Inspect: stronghold ===');
  expect(stdout).toContain('Station: Stronghold');
  expect(stdout).not.toContain('=== Station: Stronghold ===');
  expect(stdout).toContain(
    ['=== Pirate Recovery ===', 'Ship: Last Call', 'Class: last_call', 'Status: awaiting_materials'].join('\n'),
  );
  expect(stdout).toMatch(
    /Thruster Nozzle\s+\|\s+thruster_nozzle\s+\|\s+10\s+\|\s+0\s+\|\s+2\s+\|\s+10\s+\|\s+8\s+\|\s+0\s+\|\s+4/,
  );
  expect(stdout).not.toContain('=== Response ===');
});

test('renders nested base tourism from GetBaseResponse, including 0', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'nova_terra_central',
      kind: 'base',
      source: 'station',
      base: {
        base: {
          id: 'nova_terra_central',
          name: 'Nova Terra Central',
          empire: 'solarian',
          facilities: ['dining_hall', 'lounge'],
          dining_points: 9,
          leisure_points: 8,
          tourism_revenue: 7,
        },
        services: ['market'],
        dining_points: 0,
        leisure_points: 1200,
        tourism_revenue: 0,
      },
    },
    options,
    context,
  );
  const stdout = rendered.stdout.join('\n');

  expect(rendered.success).toBe(true);
  expect(stdout).toContain('=== Inspect: nova_terra_central ===');
  expect(stdout).toContain('Station: Nova Terra Central');
  expect(stdout).not.toContain('=== Station: Nova Terra Central ===');
  expect(stdout.split('\n')).toContain('Dining: 0');
  expect(stdout.split('\n')).toContain('Leisure: 1,200');
  expect(stdout.split('\n')).toContain('Tourism revenue: 0 credits');
  expect(stdout).not.toContain('Dining: 9');
  expect(stdout).not.toContain('Leisure: 8');
  expect(stdout).not.toContain('Tourism revenue: 7');
  const servicesAt = stdout.indexOf('Services: market');
  const diningAt = stdout.indexOf('Dining: 0');
  const facilitiesAt = stdout.indexOf('Facilities:');
  expect(diningAt).toBeGreaterThan(servicesAt);
  expect(facilitiesAt).toBeGreaterThan(diningAt);
  expect(stdout).not.toContain('=== Response ===');

  const omitted = renderStructuredResult(
    'inspect',
    {
      id: 'nova_terra_central',
      kind: 'base',
      base: {
        base: { id: 'nova_terra_central', name: 'Nova Terra Central', empire: 'solarian' },
        services: ['market'],
      },
    },
    options,
    context,
  ).stdout.join('\n');
  expect(omitted).not.toContain('Dining:');
  expect(omitted).not.toContain('Leisure:');
  expect(omitted).not.toContain('Tourism revenue');

  const nestedOnly = renderStructuredResult(
    'inspect',
    {
      id: 'nova_terra_central',
      kind: 'base',
      base: {
        base: {
          id: 'nova_terra_central',
          name: 'Nova Terra Central',
          empire: 'solarian',
          dining_points: 4,
          leisure_points: 5,
          tourism_revenue: 6,
        },
        services: ['market'],
      },
    },
    options,
    context,
  ).stdout.join('\n');
  expect(nestedOnly).not.toContain('Dining:');
  expect(nestedOnly).not.toContain('Leisure:');
  expect(nestedOnly).not.toContain('Tourism revenue');
});

test('renders nested base role, category modifiers, and role effects from GetBaseResponse', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'nova_terra_central',
      kind: 'base',
      base: {
        base: {
          id: 'nova_terra_central',
          name: 'Nova Terra Central',
          empire: 'solarian',
          facilities: ['market_hall'],
          specialization: { role: 'foundry', facility_name: 'Nested', facility_id: 'nested', tier: 3 },
          category_modifiers: [{ category: 'Nested Cooking', extra_output_pct: 2, labor_pct: 0, sources: ['anchor'] }],
          role_effects: { tourism_appeal_pct: 9 },
        },
        services: ['market'],
        dining_points: 1,
        location_effects: [{ category: 'Should Not Print', extra_output_pct: 1, labor_pct: 0, speed_pct: 0 }],
        specialization: {
          role: 'promenade',
          facility_name: 'Founders Gallery',
          facility_id: 'fac-1',
          tier: 1,
        },
        category_modifiers: [
          {
            category: 'Hydroponic Farming',
            extra_output_pct: 4,
            labor_pct: 0,
            speed_pct: 50,
            sources: ['star', 'anchor'],
          },
        ],
        role_effects: { tourism_appeal_pct: 0 },
      },
    },
    options,
    context,
  );
  const stdout = rendered.stdout.join('\n');

  expect(rendered.success).toBe(true);
  expect(stdout).toContain('Station: Nova Terra Central');
  expect(stdout).not.toContain('=== Station: Nova Terra Central ===');
  expect(stdout).toContain('Specialization:\n  Role: promenade');
  expect(stdout).toContain('  Facility: Founders Gallery (fac-1)');
  expect(stdout).toContain('  Tier: 1');
  expect(stdout).toMatch(/Hydroponic Farming\s+\|\s+4\s+\|\s+0\s+\|\s+50\s+\|\s+star, anchor/);
  expect(stdout).toContain('Role effects:\n  Tourism appeal %: 0');
  expect(stdout).not.toContain('foundry');
  expect(stdout).not.toContain('Nested');
  expect(stdout).not.toContain('Location effects');
  expect(stdout).not.toContain('Should Not Print');
  expect(stdout).not.toContain('no role');
  const servicesAt = stdout.indexOf('Services: market');
  const specializationAt = stdout.indexOf('Specialization:');
  const diningAt = stdout.indexOf('Dining: 1');
  const facilitiesAt = stdout.indexOf('Facilities:');
  expect(specializationAt).toBeGreaterThan(servicesAt);
  expect(diningAt).toBeGreaterThan(stdout.indexOf('Role effects:'));
  expect(facilitiesAt).toBeGreaterThan(diningAt);

  const poi = renderStructuredResult(
    'inspect',
    {
      id: 'main_belt',
      kind: 'poi',
      poi: {
        summary: { id: 'main_belt', name: 'Main Belt', class: 'asteroid_belt' },
        detail: {
          poi: { id: 'main_belt', name: 'Main Belt', class: 'asteroid_belt' },
          resources: [{ resource_id: 'iron_ore', remaining: 10, richness: 1 }],
          location_effects: [{ category: 'Hydroponic Farming', extra_output_pct: 4, labor_pct: 0, speed_pct: 50 }],
        },
      },
    },
    options,
    context,
  ).stdout.join('\n');
  expect(poi).toContain('POI: Main Belt');
  expect(poi).toContain('iron_ore');
  expect(poi).not.toContain('Location effects');
  expect(poi).not.toContain('Hydroponic Farming');
});

test('docked-base inspect prints degraded services from the base object and ignores a nested copy', () => {
  const repairCondition =
    "When it's working. Three bays dark, sensor packages depleted. The remaining crews improvise with hand tools while the waiting lounge runs out of everything except excuses.";
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'earth_station',
      kind: 'base',
      base: {
        base: {
          id: 'earth_station',
          name: 'Earth Station',
          empire: 'solarian',
          facilities: ['refueling_dock', 'mission_board'],
          degraded_services: { repair: 'nested only' },
        },
        services: ['market'],
        degraded_services: {
          missions: ' still taking freight. ',
          refuel: '   ',
          repair: repairCondition,
          storage: 4,
        },
      },
    },
    options,
    context,
  );
  const stdout = rendered.stdout.join('\n');
  expect(rendered.success).toBe(true);
  const block = ['Degraded services:', '  missions:  still taking freight. ', `  repair: ${repairCondition}`].join(
    '\n',
  );
  expect(stdout).toContain(block);
  expect(stdout.indexOf('Services: market')).toBeLessThan(stdout.indexOf('Degraded services:'));
  expect(stdout).not.toContain('nested only');
  expect(stdout).not.toContain('offline');
  expect(stdout).not.toContain('healthy');
  const degraded = stdout.slice(stdout.indexOf('Degraded services:'), stdout.indexOf('Facilities:'));
  expect(degraded).not.toContain('refueling_dock');
  expect(degraded).not.toContain('mission_board');

  const omitted = renderStructuredResult(
    'inspect',
    {
      id: 'earth_station',
      kind: 'base',
      base: {
        base: { id: 'earth_station', name: 'Earth Station', empire: 'solarian' },
        services: ['market'],
      },
    },
    options,
    context,
  ).stdout.join('\n');
  expect(omitted).toContain('Services: market');
  expect(omitted).not.toContain('Degraded services');

  const poi = renderStructuredResult(
    'inspect',
    {
      id: 'main_belt',
      kind: 'poi',
      poi: {
        summary: { id: 'main_belt', name: 'Main Belt', class: 'asteroid_belt' },
        detail: {
          poi: { id: 'main_belt', name: 'Main Belt', class: 'asteroid_belt' },
          services: ['mining', 'scan'],
          degraded_services: { mining: 'should not print' },
        },
      },
    },
    options,
    context,
  ).stdout.join('\n');
  expect(poi).toContain('Services: mining, scan');
  expect(poi).not.toContain('Degraded services');
  expect(poi).not.toContain('should not print');
});

test('omits Services when a station services array is empty', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'earth_station',
      kind: 'base',
      base: {
        base: {
          id: 'earth_station',
          name: 'Earth Station',
          empire: 'solarian',
        },
        services: [],
      },
    },
    options,
    context,
  );
  const stdout = rendered.stdout.join('\n');

  expect(rendered.success).toBe(true);
  expect(stdout).toContain('Station: Earth Station');
  expect(stdout).not.toContain('Services:');
});

test('omits Services when a station services value is a non-array string', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'earth_station',
      kind: 'base',
      base: {
        base: {
          id: 'earth_station',
          name: 'Earth Station',
          empire: 'solarian',
        },
        services: 'SERVICE_RAW',
      },
    },
    options,
    context,
  );
  const stdout = rendered.stdout.join('\n');

  expect(rendered.success).toBe(true);
  expect(stdout).toContain('Station: Earth Station');
  expect(stdout).not.toContain('Services:');
  expect(stdout).not.toContain('SERVICE_RAW');
});

test('renders base inspect identity without POI when poi_id is absent', () => {
  const rendered = renderStructuredResult(
    'inspect',
    {
      id: 'earth_station',
      kind: 'base',
      base: {
        base: {
          id: 'earth_station',
          name: 'Earth Station',
          empire: 'solarian',
        },
      },
    },
    options,
    context,
  );
  const stdout = rendered.stdout.join('\n');

  expect(rendered.success).toBe(true);
  expect(stdout).toMatch(/^ID: earth_station$/m);
  expect(stdout).not.toMatch(/^POI:/m);
  expect(stdout).not.toContain('=== Response ===');
});
