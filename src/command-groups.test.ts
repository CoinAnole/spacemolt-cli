import { describe, expect, test } from 'bun:test';
import {
  commandGroup,
  GROUPED_COMMANDS,
  groupActionDisplayName,
  groupedCommandParts,
  splitGroupedCommands,
} from './command-groups';
import { BUNDLED_COMMAND_REGISTRY, buildCommandRegistrySnapshot } from './command-registry';
import type { CommandConfig } from './commands';
import { GENERATED_API_ROUTES } from './generated/api-commands';

const command = (action: string): CommandConfig => ({
  description: `Run ${action}`,
  args: [],
  required: [],
  route: { tool: 'spacemolt_faction', action },
});

describe('nested command groups', () => {
  test('recognizes only exact configured flat prefixes', () => {
    expect(GROUPED_COMMANDS).toEqual([
      'arena',
      'citizenship',
      'commission',
      'facility',
      'faction',
      'fleet',
      'forum',
      'station',
      'storage',
      'trade',
    ]);
    expect(groupedCommandParts('faction_info')).toEqual({ group: 'faction', action: 'info' });
    expect(groupedCommandParts('storage_view')).toEqual({ group: 'storage', action: 'view' });
    expect(groupedCommandParts('arena_status')).toEqual({ group: 'arena', action: 'status' });
    expect(groupedCommandParts('arena_challenge')).toEqual({ group: 'arena', action: 'challenge' });
    expect(groupedCommandParts('commission_cancel')).toEqual({ group: 'commission', action: 'cancel' });
    expect(groupedCommandParts('commission_supply')).toEqual({ group: 'commission', action: 'supply' });
    expect(groupedCommandParts('decommission_mobile_base')).toBeUndefined();
    expect(groupedCommandParts('shipping_profile')).toBeUndefined();
    expect(groupedCommandParts('cancel_commission')).toBeUndefined();
    expect(groupedCommandParts('get_faction_achievements')).toBeUndefined();
    expect(groupedCommandParts('faction')).toBeUndefined();
    expect(groupedCommandParts('faction_')).toBeUndefined();
  });

  test('splits grouped flat commands out of accepted commands', () => {
    const split = splitGroupedCommands({
      faction_info: command('info'),
      faction_invite: command('invite'),
      get_faction_achievements: command('get_faction_achievements'),
    });

    expect(Object.keys(split.commands)).toEqual(['get_faction_achievements']);
    const factionGroup = commandGroup(split.commandGroups, 'faction');
    expect(factionGroup).toBeDefined();
    if (!factionGroup) return;
    expect(Object.keys(factionGroup.actions)).toEqual(['info', 'invite']);
    const infoAction = factionGroup.actions.info;
    expect(infoAction).toBeDefined();
    if (!infoAction) return;
    expect(infoAction.command).toBe('faction_info');
    expect(infoAction.displayName).toBe('faction info');
    expect(split.allGroupEntries.faction).toMatchObject({
      usage: '<action> [args...]',
      category: 'Command groups',
    });
  });

  test('bundled registry hides grouped flat commands and exposes groups', () => {
    expect(BUNDLED_COMMAND_REGISTRY.commands.faction_info).toBeUndefined();
    expect(BUNDLED_COMMAND_REGISTRY.allCommands.faction_info).toBeUndefined();
    expect(commandGroup(BUNDLED_COMMAND_REGISTRY.commandGroups, 'faction')?.actions.info?.command).toBe('faction_info');
    expect(commandGroup(BUNDLED_COMMAND_REGISTRY.commandGroups, 'faction')?.actions.personnel?.command).toBe(
      'faction_personnel',
    );
    expect(commandGroup(BUNDLED_COMMAND_REGISTRY.commandGroups, 'faction')?.actions.personnel?.displayName).toBe(
      'faction personnel',
    );
    expect(commandGroup(BUNDLED_COMMAND_REGISTRY.commandGroups, 'facility')?.actions.job_add?.command).toBe(
      'facility_job_add',
    );
    expect(commandGroup(BUNDLED_COMMAND_REGISTRY.commandGroups, 'storage')?.actions.view?.command).toBe('storage_view');
    expect(commandGroup(BUNDLED_COMMAND_REGISTRY.commandGroups, 'storage')?.actions.deposit?.command).toBe(
      'storage_deposit',
    );
    expect(commandGroup(BUNDLED_COMMAND_REGISTRY.commandGroups, 'arena')?.actions.status?.command).toBe('arena_status');
    expect(commandGroup(BUNDLED_COMMAND_REGISTRY.commandGroups, 'arena')?.actions.challenge?.command).toBe(
      'arena_challenge',
    );
    expect(BUNDLED_COMMAND_REGISTRY.commands.storage).toBeUndefined();
    expect(BUNDLED_COMMAND_REGISTRY.commands.storage_view).toBeUndefined();
    expect(BUNDLED_COMMAND_REGISTRY.commands.arena).toBeUndefined();
    expect(BUNDLED_COMMAND_REGISTRY.commands.arena_challenge).toBeUndefined();
    expect(BUNDLED_COMMAND_REGISTRY.allCommands.faction).toBeDefined();
    expect(BUNDLED_COMMAND_REGISTRY.allCommands.storage).toBeDefined();
    expect(BUNDLED_COMMAND_REGISTRY.allCommands.arena).toBeDefined();
    expect(BUNDLED_COMMAND_REGISTRY.commands.get_faction_achievements).toBeDefined();
  });

  test('commission actions are one shipyard group', () => {
    const commission = commandGroup(BUNDLED_COMMAND_REGISTRY.commandGroups, 'commission');
    expect(commission?.actions.quote?.command).toBe('commission_quote');
    expect(commission?.actions.quote?.displayName).toBe('commission quote');
    expect(commission?.actions.ship?.command).toBe('commission_ship');
    expect(commission?.actions.ship?.displayName).toBe('commission ship');
    expect(commission?.actions.status?.command).toBe('commission_status');
    expect(commission?.actions.status?.displayName).toBe('commission status');
    expect(commission?.actions.cancel?.command).toBe('commission_cancel');
    expect(commission?.actions.cancel?.displayName).toBe('commission cancel');
    expect(commission?.actions.supply?.command).toBe('commission_supply');
    expect(commission?.actions.supply?.displayName).toBe('commission supply');
    expect(BUNDLED_COMMAND_REGISTRY.commands.commission).toBeUndefined();
    expect(BUNDLED_COMMAND_REGISTRY.allCommands.commission).toBeDefined();
    expect(BUNDLED_COMMAND_REGISTRY.allCommands.commission?.description).toBe('Run shipyard commission actions.');
    for (const name of [
      'commission_quote',
      'commission_ship',
      'commission_status',
      'commission_cancel',
      'commission_supply',
      'cancel_commission',
      'supply_commission',
    ]) {
      expect(BUNDLED_COMMAND_REGISTRY.commands[name], name).toBeUndefined();
      expect(BUNDLED_COMMAND_REGISTRY.allCommands[name], name).toBeUndefined();
    }
    expect(commission?.actions.decommission_mobile_base).toBeUndefined();
    expect(commission?.actions.shipping_profile).toBeUndefined();
    expect(
      commandGroup(BUNDLED_COMMAND_REGISTRY.commandGroups, 'faction')?.actions.decommission_mobile_base?.command,
    ).toBe('faction_decommission_mobile_base');
    expect(BUNDLED_COMMAND_REGISTRY.commands.shipping_profile).toBeDefined();
  });

  test('fleet create is a fleet group action', () => {
    const fleet = commandGroup(BUNDLED_COMMAND_REGISTRY.commandGroups, 'fleet');
    expect(fleet?.actions.create?.command).toBe('fleet_create');
    expect(fleet?.actions.create?.displayName).toBe('fleet create');
    expect(fleet?.actions.leave?.command).toBe('fleet_leave');
    expect(BUNDLED_COMMAND_REGISTRY.commands.create_fleet).toBeUndefined();
    expect(BUNDLED_COMMAND_REGISTRY.commands.fleet_create).toBeUndefined();
    expect(BUNDLED_COMMAND_REGISTRY.allCommands.create_fleet).toBeUndefined();
    expect(BUNDLED_COMMAND_REGISTRY.allCommands.fleet_create).toBeUndefined();
  });

  test('construction and faction query commands stay flat', () => {
    expect(BUNDLED_COMMAND_REGISTRY.commands.found_gate_site).toBeDefined();
    expect(BUNDLED_COMMAND_REGISTRY.commands.build_outpost).toBeDefined();
    expect(BUNDLED_COMMAND_REGISTRY.commands.dismantle_outpost).toBeDefined();
    expect(BUNDLED_COMMAND_REGISTRY.commands.get_faction_achievements).toBeDefined();
    expect(BUNDLED_COMMAND_REGISTRY.commands.get_faction_tax_estimate).toBeDefined();
    expect(commandGroup(BUNDLED_COMMAND_REGISTRY.commandGroups, 'facility')?.actions.found_gate_site).toBeUndefined();
    expect(commandGroup(BUNDLED_COMMAND_REGISTRY.commandGroups, 'facility')?.actions.build_outpost).toBeUndefined();
    expect(commandGroup(BUNDLED_COMMAND_REGISTRY.commandGroups, 'facility')?.actions.dismantle_outpost).toBeUndefined();
    expect(
      commandGroup(BUNDLED_COMMAND_REGISTRY.commandGroups, 'faction')?.actions.get_faction_achievements,
    ).toBeUndefined();
    expect(
      commandGroup(BUNDLED_COMMAND_REGISTRY.commandGroups, 'faction')?.actions.get_faction_tax_estimate,
    ).toBeUndefined();
    expect(groupedCommandParts('get_faction_achievements')).toBeUndefined();
  });

  test('gate access and toll are facility group actions', () => {
    const facility = BUNDLED_COMMAND_REGISTRY.commandGroups.facility;
    expect(facility?.actions.set_gate_access?.command).toBe('facility_set_gate_access');
    expect(facility?.actions.set_gate_access?.displayName).toBe('facility set_gate_access');
    expect(facility?.actions.set_toll?.command).toBe('facility_set_toll');
    expect(facility?.actions.set_access?.command).toBe('facility_set_access');
    for (const name of ['set_gate_access', 'set_toll', 'facility_set_gate_access', 'facility_set_toll']) {
      expect(BUNDLED_COMMAND_REGISTRY.commands[name]).toBeUndefined();
      expect(BUNDLED_COMMAND_REGISTRY.allCommands[name]).toBeUndefined();
    }
  });

  test('faction membership commands are faction group actions', () => {
    const faction = commandGroup(BUNDLED_COMMAND_REGISTRY.commandGroups, 'faction');
    expect(faction?.actions.create?.command).toBe('faction_create');
    expect(faction?.actions.create?.displayName).toBe('faction create');
    expect(faction?.actions.join?.command).toBe('faction_join');
    expect(faction?.actions.join?.displayName).toBe('faction join');
    expect(faction?.actions.leave?.command).toBe('faction_leave');
    expect(faction?.actions.leave?.displayName).toBe('faction leave');
    for (const name of [
      'create_faction',
      'join_faction',
      'leave_faction',
      'faction_create',
      'faction_join',
      'faction_leave',
    ]) {
      expect(BUNDLED_COMMAND_REGISTRY.commands[name], name).toBeUndefined();
      expect(BUNDLED_COMMAND_REGISTRY.allCommands[name], name).toBeUndefined();
    }
  });

  test('dynamic generated commands are grouped with curated commands', () => {
    const registry = buildCommandRegistrySnapshot({
      generatedRoutes: {
        ...GENERATED_API_ROUTES,
        'POST /api/v2/spacemolt_faction/new_action': {
          operationId: 'spacemolt_faction_new_action',
          summary: 'Generated grouped faction action',
          route: { tool: 'spacemolt_faction', action: 'new_action', method: 'POST' },
          schema: { target_id: { type: 'string', positionalIndex: 0, description: 'Target' } },
          required: ['target_id'],
        },
      },
      dynamicGeneratedRoutes: {
        'POST /api/v2/spacemolt_faction/new_action': {
          operationId: 'spacemolt_faction_new_action',
          summary: 'Generated grouped faction action',
          route: { tool: 'spacemolt_faction', action: 'new_action', method: 'POST' },
          schema: { target_id: { type: 'string', positionalIndex: 0, description: 'Target' } },
          required: ['target_id'],
        },
      },
    });

    expect(registry.commands.faction_new_action).toBeUndefined();
    expect(registry.allCommands.faction_new_action).toBeUndefined();
    expect(commandGroup(registry.commandGroups, 'faction')?.actions.new_action?.command).toBe('faction_new_action');
  });

  test('formats nested action display names', () => {
    expect(groupActionDisplayName('trade', 'offer')).toBe('trade offer');
  });
});
