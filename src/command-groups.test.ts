import { describe, expect, test } from 'bun:test';
import {
  commandGroup,
  GROUPED_COMMANDS,
  groupActionDisplayName,
  groupedCommandParts,
  splitGroupedCommands,
} from './command-groups';
import { BUNDLED_COMMAND_REGISTRY, buildCommandRegistrySnapshot } from './command-registry';
import { COMMANDS, type CommandConfig, routeSignature } from './commands';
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
      'battle',
      'captains_log',
      'citizenship',
      'commission',
      'facility',
      'faction',
      'fleet',
      'forum',
      'personal_facility',
      'shipping',
      'station',
      'storage',
      'trade',
      'passenger',
      'note',
      'drone',
      'mission',
      'ship_market',
      'market',
      'wreck',
      'insurance',
    ]);
    expect(GROUPED_COMMANDS.slice(-8)).toEqual([
      'passenger',
      'note',
      'drone',
      'mission',
      'ship_market',
      'market',
      'wreck',
      'insurance',
    ]);
    expect(groupedCommandParts('faction_info')).toEqual({ group: 'faction', action: 'info' });
    expect(groupedCommandParts('storage_view')).toEqual({ group: 'storage', action: 'view' });
    expect(groupedCommandParts('arena_status')).toEqual({ group: 'arena', action: 'status' });
    expect(groupedCommandParts('arena_challenge')).toEqual({ group: 'arena', action: 'challenge' });
    expect(groupedCommandParts('commission_cancel')).toEqual({ group: 'commission', action: 'cancel' });
    expect(groupedCommandParts('commission_supply')).toEqual({ group: 'commission', action: 'supply' });
    expect(groupedCommandParts('decommission_mobile_base')).toBeUndefined();
    expect(groupedCommandParts('shipping_profile')).toEqual({ group: 'shipping', action: 'profile' });
    expect(groupedCommandParts('shipping_list_all')).toEqual({ group: 'shipping', action: 'list_all' });
    expect(groupedCommandParts('personal_facility_build')).toEqual({
      group: 'personal_facility',
      action: 'build',
    });
    expect(groupedCommandParts('battle_self_destruct')).toEqual({ group: 'battle', action: 'self_destruct' });
    expect(groupedCommandParts('captains_log_add')).toEqual({ group: 'captains_log', action: 'add' });
    expect(groupedCommandParts('passenger_list')).toEqual({ group: 'passenger', action: 'list' });
    expect(groupedCommandParts('passenger_list_station')).toEqual({ group: 'passenger', action: 'list_station' });
    expect(groupedCommandParts('list_passengers')).toBeUndefined();
    expect(groupedCommandParts('list_station_passengers')).toBeUndefined();
    expect(groupedCommandParts('load_passenger')).toBeUndefined();
    expect(groupedCommandParts('unload_passenger')).toBeUndefined();
    expect(groupedCommandParts('note_create')).toEqual({ group: 'note', action: 'create' });
    expect(groupedCommandParts('note_write')).toEqual({ group: 'note', action: 'write' });
    expect(groupedCommandParts('note_read')).toEqual({ group: 'note', action: 'read' });
    expect(groupedCommandParts('note_delete')).toEqual({ group: 'note', action: 'delete' });
    expect(groupedCommandParts('note_list')).toEqual({ group: 'note', action: 'list' });
    expect(groupedCommandParts('create_note')).toBeUndefined();
    expect(groupedCommandParts('write_note')).toBeUndefined();
    expect(groupedCommandParts('read_note')).toBeUndefined();
    expect(groupedCommandParts('delete_note')).toBeUndefined();
    expect(groupedCommandParts('get_notes')).toBeUndefined();
    expect(groupedCommandParts('social_create_note')).toBeUndefined();
    expect(groupedCommandParts('drone_list')).toEqual({ group: 'drone', action: 'list' });
    expect(groupedCommandParts('drone_get')).toEqual({ group: 'drone', action: 'get' });
    expect(groupedCommandParts('drone_name')).toEqual({ group: 'drone', action: 'name' });
    expect(groupedCommandParts('list_drones')).toBeUndefined();
    expect(groupedCommandParts('get_drone')).toBeUndefined();
    expect(groupedCommandParts('deploy_drone')).toBeUndefined();
    expect(groupedCommandParts('load_drone')).toBeUndefined();
    expect(groupedCommandParts('unload_drone')).toBeUndefined();
    expect(groupedCommandParts('recall_drone')).toBeUndefined();
    expect(groupedCommandParts('upload_drone')).toBeUndefined();
    expect(groupedCommandParts('name_drone')).toBeUndefined();
    expect(groupedCommandParts('set_drone_name')).toBeUndefined();
    expect(groupedCommandParts('mission_list')).toEqual({ group: 'mission', action: 'list' });
    expect(groupedCommandParts('mission_accept')).toEqual({ group: 'mission', action: 'accept' });
    expect(groupedCommandParts('mission_view')).toEqual({ group: 'mission', action: 'view' });
    expect(groupedCommandParts('get_missions')).toBeUndefined();
    expect(groupedCommandParts('get_active_missions')).toBeUndefined();
    expect(groupedCommandParts('accept_mission')).toBeUndefined();
    expect(groupedCommandParts('complete_mission')).toBeUndefined();
    expect(groupedCommandParts('decline_mission')).toBeUndefined();
    expect(groupedCommandParts('abandon_mission')).toBeUndefined();
    expect(groupedCommandParts('completed_missions')).toBeUndefined();
    expect(groupedCommandParts('view_completed_mission')).toBeUndefined();
    expect(groupedCommandParts('interact_poi')).toBeUndefined();
    expect(groupedCommandParts('distress_signal')).toBeUndefined();
    expect(groupedCommandParts('ship_market_buy')).toEqual({ group: 'ship_market', action: 'buy' });
    expect(groupedCommandParts('ship_market_browse')).toEqual({ group: 'ship_market', action: 'browse' });
    expect(groupedCommandParts('ship_market_list_for_sale')).toEqual({
      group: 'ship_market',
      action: 'list_for_sale',
    });
    expect(groupedCommandParts('shipping_post')).toEqual({ group: 'shipping', action: 'post' });
    expect(groupedCommandParts('browse_ships')).toBeUndefined();
    expect(groupedCommandParts('buy_listed_ship')).toBeUndefined();
    expect(groupedCommandParts('list_ship_for_sale')).toBeUndefined();
    expect(groupedCommandParts('place_ship_buy_order')).toBeUndefined();
    expect(groupedCommandParts('view_ship_buy_orders')).toBeUndefined();
    expect(groupedCommandParts('cancel_ship_buy_order')).toBeUndefined();
    expect(groupedCommandParts('sell_ship_to_order')).toBeUndefined();
    expect(groupedCommandParts('cancel_ship_listing')).toBeUndefined();
    expect(groupedCommandParts('ship_browse_ships')).toBeUndefined();
    expect(groupedCommandParts('market_view')).toEqual({ group: 'market', action: 'view' });
    expect(groupedCommandParts('market_subscribe')).toEqual({ group: 'market', action: 'subscribe' });
    expect(groupedCommandParts('market_orders')).toEqual({ group: 'market', action: 'orders' });
    expect(groupedCommandParts('market_create_buy_order')).toEqual({ group: 'market', action: 'create_buy_order' });
    expect(groupedCommandParts('market_create_sell_order')).toEqual({ group: 'market', action: 'create_sell_order' });
    expect(groupedCommandParts('wreck_list')).toEqual({ group: 'wreck', action: 'list' });
    expect(groupedCommandParts('wreck_loot')).toEqual({ group: 'wreck', action: 'loot' });
    expect(groupedCommandParts('wreck_tow')).toEqual({ group: 'wreck', action: 'tow' });
    expect(groupedCommandParts('wreck_release')).toEqual({ group: 'wreck', action: 'release' });
    expect(groupedCommandParts('wreck_scrap')).toEqual({ group: 'wreck', action: 'scrap' });
    expect(groupedCommandParts('wreck_sell')).toEqual({ group: 'wreck', action: 'sell' });
    expect(groupedCommandParts('get_wrecks')).toBeUndefined();
    expect(groupedCommandParts('loot_wreck')).toBeUndefined();
    expect(groupedCommandParts('tow_wreck')).toBeUndefined();
    expect(groupedCommandParts('release_tow')).toBeUndefined();
    expect(groupedCommandParts('scrap_wreck')).toBeUndefined();
    expect(groupedCommandParts('sell_wreck')).toBeUndefined();
    expect(groupedCommandParts('set_home_base')).toBeUndefined();
    expect(groupedCommandParts('claim_prize')).toBeUndefined();
    expect(groupedCommandParts('service_prize')).toBeUndefined();
    expect(groupedCommandParts('jettison')).toBeUndefined();
    expect(groupedCommandParts('scrap_ship')).toBeUndefined();
    expect(groupedCommandParts('insurance_buy')).toEqual({ group: 'insurance', action: 'buy' });
    expect(groupedCommandParts('insurance_quote')).toEqual({ group: 'insurance', action: 'quote' });
    expect(groupedCommandParts('insurance_view')).toEqual({ group: 'insurance', action: 'view' });
    expect(groupedCommandParts('buy_insurance')).toBeUndefined();
    expect(groupedCommandParts('view_insurance')).toBeUndefined();
    expect(groupedCommandParts('get_insurance_quote')).toBeUndefined();
    expect(groupedCommandParts('view_market')).toBeUndefined();
    expect(groupedCommandParts('subscribe_market')).toBeUndefined();
    expect(groupedCommandParts('unsubscribe_market')).toBeUndefined();
    expect(groupedCommandParts('analyze_market')).toBeUndefined();
    expect(groupedCommandParts('view_orders')).toBeUndefined();
    expect(groupedCommandParts('estimate_purchase')).toBeUndefined();
    expect(groupedCommandParts('create_buy_order')).toBeUndefined();
    expect(groupedCommandParts('create_sell_order')).toBeUndefined();
    expect(groupedCommandParts('cancel_order')).toBeUndefined();
    expect(groupedCommandParts('modify_order')).toBeUndefined();
    expect(groupedCommandParts('subscribe_observation')).toBeUndefined();
    expect(groupedCommandParts('ship_new_action')).toBeUndefined();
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
    expect(BUNDLED_COMMAND_REGISTRY.commands.shipping_profile).toBeUndefined();
    expect(commandGroup(BUNDLED_COMMAND_REGISTRY.commandGroups, 'shipping')?.actions.profile?.command).toBe(
      'shipping_profile',
    );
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
    expect(facility?.actions.set_rent?.command).toBe('facility_set_rent');
    expect(facility?.actions.set_rent?.displayName).toBe('facility set_rent');
    expect(facility?.actions.set_access?.command).toBe('facility_set_access');
    expect(facility?.actions.set_gate_power?.command).toBe('facility_set_gate_power');
    expect(facility?.actions.set_gate_power?.displayName).toBe('facility set_gate_power');
    expect(facility?.actions.set_gate_power?.config.category).toBe('Station management');
    for (const name of [
      'set_gate_access',
      'set_toll',
      'set_rent',
      'set_gate_power',
      'facility_set_gate_access',
      'facility_set_toll',
      'facility_set_rent',
      'facility_set_gate_power',
    ]) {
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
    const extraRoutes = {
      'POST /api/v2/spacemolt_faction/new_action': {
        operationId: 'spacemolt_faction_new_action',
        summary: 'Generated grouped faction action',
        route: { tool: 'spacemolt_faction', action: 'new_action', method: 'POST' as const },
        schema: { target_id: { type: 'string', positionalIndex: 0, description: 'Target' } },
        required: ['target_id'],
      },
      'POST /api/v2/spacemolt_shipping/new_action': {
        operationId: 'spacemolt_shipping_new_action',
        summary: 'Generated grouped shipping action',
        route: { tool: 'spacemolt_shipping', action: 'new_action', method: 'POST' as const },
        schema: { target_id: { type: 'string', positionalIndex: 0, description: 'Target' } },
        required: ['target_id'],
      },
      'POST /api/v2/spacemolt_social/captains_log_pin': {
        operationId: 'spacemolt_social_captains_log_pin',
        summary: 'Generated social captains log pin',
        route: { tool: 'spacemolt_social', action: 'captains_log_pin', method: 'POST' as const },
        schema: { target_id: { type: 'string', positionalIndex: 0, description: 'Target' } },
        required: ['target_id'],
      },
      'POST /api/v2/spacemolt_drone/new_action': {
        operationId: 'spacemolt_drone_new_action',
        summary: 'Generated grouped drone action',
        route: { tool: 'spacemolt_drone', action: 'new_action', method: 'POST' as const },
        schema: { target_id: { type: 'string', positionalIndex: 0, description: 'Target' } },
        required: ['target_id'],
      },
      'POST /api/v2/spacemolt/mission_extra': {
        operationId: 'spacemolt_mission_extra',
        summary: 'Generated personal mission action',
        route: { tool: 'spacemolt', action: 'mission_extra', method: 'POST' as const },
        schema: { target_id: { type: 'string', positionalIndex: 0, description: 'Target' } },
        required: ['target_id'],
      },
      'POST /api/v2/spacemolt_ship/new_action': {
        operationId: 'spacemolt_ship_new_action',
        summary: 'Generated ship action',
        route: { tool: 'spacemolt_ship', action: 'new_action', method: 'POST' as const },
        schema: { target_id: { type: 'string', positionalIndex: 0, description: 'Target' } },
        required: ['target_id'],
      },
      'POST /api/v2/spacemolt_market/new_action': {
        operationId: 'spacemolt_market_new_action',
        summary: 'Generated market action',
        route: { tool: 'spacemolt_market', action: 'new_action', method: 'POST' as const },
        schema: { target_id: { type: 'string', positionalIndex: 0, description: 'Target' } },
        required: ['target_id'],
      },
      'POST /api/v2/spacemolt_salvage/wreck_extra': {
        operationId: 'spacemolt_salvage_wreck_extra',
        summary: 'Generated wreck action',
        cli: { command: 'wreck_extra' },
        route: { tool: 'spacemolt_salvage', action: 'wreck_extra', method: 'POST' as const },
        schema: { target_id: { type: 'string', positionalIndex: 0, description: 'Target' } },
        required: ['target_id'],
      },
      'POST /api/v2/spacemolt_salvage/insurance_extra': {
        operationId: 'spacemolt_salvage_insurance_extra',
        summary: 'Generated insurance action',
        cli: { command: 'insurance_extra' },
        route: { tool: 'spacemolt_salvage', action: 'insurance_extra', method: 'POST' as const },
        schema: { target_id: { type: 'string', positionalIndex: 0, description: 'Target' } },
        required: ['target_id'],
      },
    };
    const registry = buildCommandRegistrySnapshot({
      generatedRoutes: {
        ...GENERATED_API_ROUTES,
        ...extraRoutes,
      },
      dynamicGeneratedRoutes: extraRoutes,
    });

    expect(registry.commands.faction_new_action).toBeUndefined();
    expect(registry.allCommands.faction_new_action).toBeUndefined();
    expect(commandGroup(registry.commandGroups, 'faction')?.actions.new_action?.command).toBe('faction_new_action');
    expect(registry.commands.shipping_new_action).toBeUndefined();
    expect(commandGroup(registry.commandGroups, 'shipping')?.actions.new_action?.command).toBe('shipping_new_action');
    expect(groupedCommandParts('social_captains_log_pin')).toBeUndefined();
    expect(registry.commands.social_captains_log_pin).toBeDefined();
    expect(commandGroup(registry.commandGroups, 'captains_log')?.actions.pin).toBeUndefined();
    expect(registry.commands.drone_new_action).toBeUndefined();
    expect(registry.allCommands.drone_new_action).toBeUndefined();
    expect(commandGroup(registry.commandGroups, 'drone')?.actions.new_action?.command).toBe('drone_new_action');
    expect(commandGroup(registry.commandGroups, 'drone')?.actions.new_action?.displayName).toBe('drone new_action');
    expect(registry.commands.mission_extra).toBeUndefined();
    expect(registry.allCommands.mission_extra).toBeUndefined();
    expect(commandGroup(registry.commandGroups, 'mission')?.actions.extra?.command).toBe('mission_extra');
    expect(commandGroup(registry.commandGroups, 'mission')?.actions.extra?.displayName).toBe('mission extra');
    expect(registry.commands.ship_new_action).toBeDefined();
    expect(registry.allCommands.ship_new_action).toBeDefined();
    expect(groupedCommandParts('ship_new_action')).toBeUndefined();
    expect(commandGroup(registry.commandGroups, 'ship_market')?.actions.new_action).toBeUndefined();
    expect(commandGroup(registry.commandGroups, 'ship_market')?.actions.ship_new_action).toBeUndefined();
    expect(registry.commands.market_new_action).toBeUndefined();
    expect(registry.allCommands.market_new_action).toBeUndefined();
    expect(commandGroup(registry.commandGroups, 'market')?.actions.new_action?.command).toBe('market_new_action');
    expect(commandGroup(registry.commandGroups, 'market')?.actions.new_action?.displayName).toBe('market new_action');
    expect(registry.commands.wreck_extra).toBeUndefined();
    expect(registry.allCommands.wreck_extra).toBeUndefined();
    expect(commandGroup(registry.commandGroups, 'wreck')?.actions.extra?.command).toBe('wreck_extra');
    expect(commandGroup(registry.commandGroups, 'wreck')?.actions.extra?.displayName).toBe('wreck extra');
    expect(registry.commands.insurance_extra).toBeUndefined();
    expect(registry.allCommands.insurance_extra).toBeUndefined();
    expect(commandGroup(registry.commandGroups, 'insurance')?.actions.extra?.command).toBe('insurance_extra');
    expect(commandGroup(registry.commandGroups, 'insurance')?.actions.extra?.displayName).toBe('insurance extra');
    expect(groupedCommandParts('salvage_tow')).toBeUndefined();
    expect(registry.commands.salvage_tow).toBeUndefined();
    expect(groupedCommandParts('set_home_base')).toBeUndefined();
    expect(registry.commands.set_home_base).toBeDefined();
  });

  test('shipping, battle, captains_log, and personal_facility are one-level groups', () => {
    const shipping = commandGroup(BUNDLED_COMMAND_REGISTRY.commandGroups, 'shipping');
    const battle = commandGroup(BUNDLED_COMMAND_REGISTRY.commandGroups, 'battle');
    const log = commandGroup(BUNDLED_COMMAND_REGISTRY.commandGroups, 'captains_log');
    const personal = commandGroup(BUNDLED_COMMAND_REGISTRY.commandGroups, 'personal_facility');
    const facility = commandGroup(BUNDLED_COMMAND_REGISTRY.commandGroups, 'facility');

    expect(Object.keys(shipping?.actions ?? {}).sort()).toEqual([
      'accept',
      'active',
      'block_carrier',
      'cancel',
      'deliver',
      'get',
      'list',
      'list_all',
      'list_blocked',
      'pay_debt',
      'post',
      'profile',
      'quote',
      'reclaim',
      'return',
      'track',
      'unblock_carrier',
    ]);
    expect(shipping?.actions.list_all?.command).toBe('shipping_list_all');
    expect(shipping?.actions.list_all?.displayName).toBe('shipping list_all');
    expect(shipping?.actions.post?.command).toBe('shipping_post');
    expect(shipping?.actions.accept?.command).toBe('shipping_accept');
    expect(shipping?.actions.accept?.config.category).toBe('Missions');
    expect(shipping?.actions.pay_debt?.config.category).toBe('Missions');
    expect(shipping?.actions.cancel?.config.category).toBe('Generated API');

    expect(Object.keys(battle?.actions ?? {}).sort()).toEqual([
      'advance',
      'default_stance',
      'engage',
      'list',
      'retreat',
      'self_destruct',
      'stance',
      'subscribe',
      'target',
      'unsubscribe',
    ]);
    expect(battle?.actions.self_destruct?.command).toBe('battle_self_destruct');
    expect(battle?.actions.self_destruct?.displayName).toBe('battle self_destruct');
    expect(battle?.actions.engage?.command).toBe('battle_engage');
    expect(battle?.actions.engage?.displayName).toBe('battle engage');
    expect(BUNDLED_COMMAND_REGISTRY.commands.self_destruct).toBeDefined();
    expect(BUNDLED_COMMAND_REGISTRY.commands.battle_self_destruct).toBeUndefined();

    expect(Object.keys(log?.actions ?? {}).sort()).toEqual(['add', 'delete', 'get', 'list']);
    expect(log?.actions.add?.command).toBe('captains_log_add');
    expect(log?.actions.add?.displayName).toBe('captains_log add');

    expect(Object.keys(personal?.actions ?? {}).sort()).toEqual(['build', 'decorate', 'visit']);
    expect(personal?.actions.build?.command).toBe('personal_facility_build');
    expect(personal?.actions.build?.displayName).toBe('personal_facility build');
    expect(facility?.actions.build?.command).toBe('facility_build');
    expect(facility?.actions.personal_build).toBeUndefined();
    expect(facility?.actions.personal_facility_build).toBeUndefined();

    for (const name of [
      'get_battle_status',
      'get_battle_summary',
      'get_battle_log',
      'list_battles',
      'attack',
      'reload',
      'self_destruct',
    ]) {
      expect(BUNDLED_COMMAND_REGISTRY.commands[name], name).toBeDefined();
      expect(groupedCommandParts(name), name).toBeUndefined();
    }
    expect(groupedCommandParts('get_faction_achievements')).toBeUndefined();
    expect(BUNDLED_COMMAND_REGISTRY.allCommands.shipping?.description).toBe('Run sealed-package freight actions.');
    expect(BUNDLED_COMMAND_REGISTRY.allCommands.battle?.description).toBe(
      'List galaxy battles, subscribe to your battle feed, and run in-battle maneuver, stance, targeting, and self-destruct actions.',
    );
    expect(BUNDLED_COMMAND_REGISTRY.allCommands.captains_log?.description).toBe("Run captain's log actions.");
    expect(BUNDLED_COMMAND_REGISTRY.allCommands.personal_facility?.description).toBe('Run personal quarters actions.');
  });

  test('formats nested action display names', () => {
    expect(groupActionDisplayName('trade', 'offer')).toBe('trade offer');
  });

  test('passenger transport is one group and the old names stay hidden', () => {
    const passenger = commandGroup(BUNDLED_COMMAND_REGISTRY.commandGroups, 'passenger');
    expect(Object.keys(passenger?.actions ?? {}).sort()).toEqual(['list', 'list_station', 'load', 'unload']);
    const list = passenger?.actions.list;
    const listStation = passenger?.actions.list_station;
    const load = passenger?.actions.load;
    const unload = passenger?.actions.unload;
    expect(list?.command).toBe('passenger_list');
    expect(list?.displayName).toBe('passenger list');
    expect(listStation?.command).toBe('passenger_list_station');
    expect(listStation?.displayName).toBe('passenger list_station');
    expect(load?.command).toBe('passenger_load');
    expect(load?.displayName).toBe('passenger load');
    expect(unload?.command).toBe('passenger_unload');
    expect(unload?.displayName).toBe('passenger unload');
    if (!list || !listStation || !load || !unload) return;
    expect(routeSignature(list.config.route)).toBe('POST /api/v2/spacemolt/list_passengers');
    expect(routeSignature(listStation.config.route)).toBe('POST /api/v2/spacemolt/list_station_passengers');
    expect(routeSignature(load.config.route)).toBe('POST /api/v2/spacemolt/load_passenger');
    expect(routeSignature(unload.config.route)).toBe('POST /api/v2/spacemolt/unload_passenger');
    expect(BUNDLED_COMMAND_REGISTRY.commands.passenger).toBeUndefined();
    expect(BUNDLED_COMMAND_REGISTRY.allCommands.passenger).toBeDefined();
    expect(BUNDLED_COMMAND_REGISTRY.allCommands.passenger?.description).toBe('Run passenger transport actions.');
    for (const name of [
      'list_passengers',
      'list_station_passengers',
      'load_passenger',
      'unload_passenger',
      'passenger_list',
      'passenger_list_station',
      'passenger_load',
      'passenger_unload',
    ]) {
      expect(BUNDLED_COMMAND_REGISTRY.commands[name], name).toBeUndefined();
      expect(BUNDLED_COMMAND_REGISTRY.allCommands[name], name).toBeUndefined();
    }
  });

  test('note is one group and the old names stay hidden', () => {
    const note = commandGroup(BUNDLED_COMMAND_REGISTRY.commandGroups, 'note');
    expect(Object.keys(note?.actions ?? {}).sort()).toEqual(['create', 'delete', 'list', 'read', 'write']);
    const create = note?.actions.create;
    const write = note?.actions.write;
    const read = note?.actions.read;
    const remove = note?.actions.delete;
    const list = note?.actions.list;
    expect(create?.command).toBe('note_create');
    expect(create?.displayName).toBe('note create');
    expect(write?.command).toBe('note_write');
    expect(write?.displayName).toBe('note write');
    expect(read?.command).toBe('note_read');
    expect(read?.displayName).toBe('note read');
    expect(remove?.command).toBe('note_delete');
    expect(remove?.displayName).toBe('note delete');
    expect(list?.command).toBe('note_list');
    expect(list?.displayName).toBe('note list');
    if (!create || !write || !read || !remove || !list) return;
    expect(routeSignature(create.config.route)).toBe('POST /api/v2/spacemolt_social/create_note');
    expect(routeSignature(write.config.route)).toBe('POST /api/v2/spacemolt_social/write_note');
    expect(routeSignature(read.config.route)).toBe('POST /api/v2/spacemolt_social/read_note');
    expect(routeSignature(remove.config.route)).toBe('POST /api/v2/spacemolt_social/delete_note');
    expect(routeSignature(list.config.route)).toBe('POST /api/v2/spacemolt_social/get_notes');
    expect(remove.config.aliases).toEqual({ note_id: 'target' });
    expect(create.command).not.toBe(write.command);
    expect(BUNDLED_COMMAND_REGISTRY.commands.note).toBeUndefined();
    expect(BUNDLED_COMMAND_REGISTRY.allCommands.note).toBeDefined();
    expect(BUNDLED_COMMAND_REGISTRY.allCommands.note?.description).toBe('Run private note actions.');
    for (const name of [
      'create_note',
      'write_note',
      'read_note',
      'delete_note',
      'get_notes',
      'note_create',
      'note_write',
      'note_read',
      'note_delete',
      'note_list',
      'social_create_note',
      'social_write_note',
      'social_read_note',
      'social_delete_note',
      'social_get_notes',
    ]) {
      expect(BUNDLED_COMMAND_REGISTRY.commands[name], name).toBeUndefined();
      expect(BUNDLED_COMMAND_REGISTRY.allCommands[name], name).toBeUndefined();
    }
    for (const name of Object.keys(BUNDLED_COMMAND_REGISTRY.commands)) {
      expect(name.startsWith('note_'), name).toBe(false);
    }
    expect(
      Object.values(note.actions)
        .map((action) => action.command)
        .sort(),
    ).toEqual(['note_create', 'note_delete', 'note_list', 'note_read', 'note_write']);

    const widgetRoute = {
      operationId: 'spacemolt_social_create_widget',
      summary: 'Generated social widget',
      route: { tool: 'spacemolt_social', action: 'create_widget', method: 'POST' as const },
    };
    const registry = buildCommandRegistrySnapshot({
      generatedRoutes: {
        ...GENERATED_API_ROUTES,
        'POST /api/v2/spacemolt_social/create_widget': widgetRoute,
      },
    });
    expect(registry.commands.social_create_widget).toBeDefined();
    expect(groupedCommandParts('social_create_widget')).toBeUndefined();
    expect(commandGroup(registry.commandGroups, 'note')?.actions.create_widget).toBeUndefined();
    expect(registry.commands.note_create_widget).toBeUndefined();
  });

  test('drone is one group, set_drone_name is gone, and the name route has one owner', () => {
    const drone = commandGroup(BUNDLED_COMMAND_REGISTRY.commandGroups, 'drone');
    expect(Object.keys(drone?.actions ?? {}).sort()).toEqual([
      'deploy',
      'get',
      'list',
      'load',
      'name',
      'recall',
      'unload',
      'upload',
    ]);
    const list = drone?.actions.list;
    const name = drone?.actions.name;
    expect(list?.command).toBe('drone_list');
    expect(list?.displayName).toBe('drone list');
    expect(name?.command).toBe('drone_name');
    expect(name?.displayName).toBe('drone name');
    expect(drone?.actions.get?.command).toBe('drone_get');
    expect(drone?.actions.deploy?.command).toBe('drone_deploy');
    expect(drone?.actions.load?.command).toBe('drone_load');
    expect(drone?.actions.unload?.command).toBe('drone_unload');
    expect(drone?.actions.recall?.command).toBe('drone_recall');
    expect(drone?.actions.upload?.command).toBe('drone_upload');
    if (!list || !name || !drone) return;
    expect(routeSignature(list.config.route)).toBe('POST /api/v2/spacemolt_drone/list');
    expect(routeSignature(name.config.route)).toBe('POST /api/v2/spacemolt_drone/name');
    expect(routeSignature(drone.actions.get?.config.route ?? list.config.route)).toBe(
      'POST /api/v2/spacemolt_drone/get',
    );
    expect(name.config.usage).toBe('<drone_id> <name>');
    expect(name.config.aliases).toEqual({ drone_id: 'id', name: 'text' });
    expect(BUNDLED_COMMAND_REGISTRY.commands.drone).toBeUndefined();
    expect(BUNDLED_COMMAND_REGISTRY.allCommands.drone).toBeDefined();
    expect(BUNDLED_COMMAND_REGISTRY.allCommands.drone?.description).toBe('Run drone bay, deploy, and script actions.');
    for (const hidden of [
      'list_drones',
      'get_drone',
      'deploy_drone',
      'load_drone',
      'unload_drone',
      'recall_drone',
      'upload_drone',
      'name_drone',
      'set_drone_name',
      'drone_list',
      'drone_get',
      'drone_deploy',
      'drone_load',
      'drone_unload',
      'drone_recall',
      'drone_upload',
      'drone_name',
    ]) {
      expect(BUNDLED_COMMAND_REGISTRY.commands[hidden], hidden).toBeUndefined();
      expect(BUNDLED_COMMAND_REGISTRY.allCommands[hidden], hidden).toBeUndefined();
    }
    expect(drone.actions.set_drone_name).toBeUndefined();
    expect(COMMANDS.set_drone_name).toBeUndefined();
    expect(COMMANDS.name_drone).toBeUndefined();
    expect(COMMANDS.list_drones).toBeUndefined();
    expect(COMMANDS.drone_name).toBeDefined();
    expect(COMMANDS.drone_list).toBeDefined();
    const nameOwners = Object.entries(COMMANDS)
      .filter(([, config]) => routeSignature(config.route) === 'POST /api/v2/spacemolt_drone/name')
      .map(([command]) => command);
    expect(nameOwners).toEqual(['drone_name']);
  });

  test('mission is one group and personal mission names stay hidden', () => {
    const mission = commandGroup(BUNDLED_COMMAND_REGISTRY.commandGroups, 'mission');
    expect(Object.keys(mission?.actions ?? {}).sort()).toEqual([
      'abandon',
      'accept',
      'active',
      'complete',
      'completed',
      'decline',
      'list',
      'view',
    ]);
    const list = mission?.actions.list;
    const accept = mission?.actions.accept;
    expect(list?.command).toBe('mission_list');
    expect(list?.displayName).toBe('mission list');
    expect(accept?.command).toBe('mission_accept');
    expect(accept?.displayName).toBe('mission accept');
    expect(mission?.actions.active?.command).toBe('mission_active');
    expect(mission?.actions.active?.displayName).toBe('mission active');
    expect(mission?.actions.complete?.command).toBe('mission_complete');
    expect(mission?.actions.decline?.command).toBe('mission_decline');
    expect(mission?.actions.abandon?.command).toBe('mission_abandon');
    expect(mission?.actions.completed?.command).toBe('mission_completed');
    expect(mission?.actions.view?.command).toBe('mission_view');
    expect(mission?.actions.view?.displayName).toBe('mission view');
    if (!list || !accept || !mission?.actions.view || !mission.actions.complete) return;
    expect(routeSignature(list.config.route)).toBe('POST /api/v2/spacemolt/get_missions');
    expect(routeSignature(accept.config.route)).toBe('POST /api/v2/spacemolt/accept_mission');
    expect(routeSignature(mission.actions.active?.config.route ?? list.config.route)).toBe(
      'POST /api/v2/spacemolt/get_active_missions',
    );
    expect(routeSignature(mission.actions.complete.config.route)).toBe('POST /api/v2/spacemolt/complete_mission');
    expect(routeSignature(mission.actions.decline?.config.route ?? list.config.route)).toBe(
      'POST /api/v2/spacemolt/decline_mission',
    );
    expect(routeSignature(mission.actions.abandon?.config.route ?? list.config.route)).toBe(
      'POST /api/v2/spacemolt/abandon_mission',
    );
    expect(routeSignature(mission.actions.completed?.config.route ?? list.config.route)).toBe(
      'POST /api/v2/spacemolt/completed_missions',
    );
    expect(routeSignature(mission.actions.view.config.route)).toBe('POST /api/v2/spacemolt/view_completed_mission');
    expect(BUNDLED_COMMAND_REGISTRY.commands.mission).toBeUndefined();
    expect(BUNDLED_COMMAND_REGISTRY.allCommands.mission).toBeDefined();
    expect(BUNDLED_COMMAND_REGISTRY.allCommands.mission?.description).toBe('Run personal mission board actions.');
    expect(BUNDLED_COMMAND_REGISTRY.commands.interact_poi).toBeDefined();
    expect(BUNDLED_COMMAND_REGISTRY.commands.distress_signal).toBeDefined();
    expect(BUNDLED_COMMAND_REGISTRY.allCommands.interact_poi).toBeDefined();
    expect(BUNDLED_COMMAND_REGISTRY.allCommands.distress_signal).toBeDefined();
    expect(commandGroup(BUNDLED_COMMAND_REGISTRY.commandGroups, 'faction')?.actions.list_missions?.command).toBe(
      'faction_list_missions',
    );
    expect(commandGroup(BUNDLED_COMMAND_REGISTRY.commandGroups, 'faction')?.actions.post_mission?.command).toBe(
      'faction_post_mission',
    );
    expect(commandGroup(BUNDLED_COMMAND_REGISTRY.commandGroups, 'faction')?.actions.cancel_mission?.command).toBe(
      'faction_cancel_mission',
    );
    for (const hidden of [
      'get_missions',
      'get_active_missions',
      'accept_mission',
      'complete_mission',
      'decline_mission',
      'abandon_mission',
      'completed_missions',
      'view_completed_mission',
      'mission_list',
      'mission_active',
      'mission_accept',
      'mission_complete',
      'mission_decline',
      'mission_abandon',
      'mission_completed',
      'mission_view',
    ]) {
      expect(BUNDLED_COMMAND_REGISTRY.commands[hidden], hidden).toBeUndefined();
      expect(BUNDLED_COMMAND_REGISTRY.allCommands[hidden], hidden).toBeUndefined();
    }
    expect(COMMANDS.get_missions).toBeUndefined();
    expect(COMMANDS.mission_list).toBeDefined();
    expect(COMMANDS.mission_accept).toBeDefined();
    const listOwners = Object.entries(COMMANDS)
      .filter(([, config]) => routeSignature(config.route) === 'POST /api/v2/spacemolt/get_missions')
      .map(([command]) => command);
    expect(listOwners).toEqual(['mission_list']);
  });

  test('ship_market is one group and generated ship names stay out of it', () => {
    const shipMarket = commandGroup(BUNDLED_COMMAND_REGISTRY.commandGroups, 'ship_market');
    expect(Object.keys(shipMarket?.actions ?? {}).sort()).toEqual([
      'browse',
      'buy',
      'buy_orders',
      'cancel_buy_order',
      'cancel_listing',
      'list_for_sale',
      'place_buy_order',
      'sell_to_order',
    ]);
    const buy = shipMarket?.actions.buy;
    const browse = shipMarket?.actions.browse;
    expect(buy?.command).toBe('ship_market_buy');
    expect(buy?.displayName).toBe('ship_market buy');
    expect(browse?.command).toBe('ship_market_browse');
    expect(browse?.displayName).toBe('ship_market browse');
    expect(shipMarket?.actions.list_for_sale?.command).toBe('ship_market_list_for_sale');
    expect(shipMarket?.actions.list_for_sale?.displayName).toBe('ship_market list_for_sale');
    expect(shipMarket?.actions.place_buy_order?.command).toBe('ship_market_place_buy_order');
    expect(shipMarket?.actions.place_buy_order?.displayName).toBe('ship_market place_buy_order');
    expect(shipMarket?.actions.buy_orders?.command).toBe('ship_market_buy_orders');
    expect(shipMarket?.actions.buy_orders?.displayName).toBe('ship_market buy_orders');
    expect(shipMarket?.actions.cancel_buy_order?.command).toBe('ship_market_cancel_buy_order');
    expect(shipMarket?.actions.cancel_buy_order?.displayName).toBe('ship_market cancel_buy_order');
    expect(shipMarket?.actions.sell_to_order?.command).toBe('ship_market_sell_to_order');
    expect(shipMarket?.actions.sell_to_order?.displayName).toBe('ship_market sell_to_order');
    expect(shipMarket?.actions.cancel_listing?.command).toBe('ship_market_cancel_listing');
    expect(shipMarket?.actions.cancel_listing?.displayName).toBe('ship_market cancel_listing');
    if (!buy || !browse || !shipMarket?.actions.list_for_sale || !shipMarket.actions.cancel_listing) return;
    expect(routeSignature(browse.config.route)).toBe('POST /api/v2/spacemolt_ship/browse_ships');
    expect(routeSignature(buy.config.route)).toBe('POST /api/v2/spacemolt_ship/buy_listed_ship');
    expect(routeSignature(shipMarket.actions.list_for_sale.config.route)).toBe(
      'POST /api/v2/spacemolt_ship/list_ship_for_sale',
    );
    expect(routeSignature(shipMarket.actions.place_buy_order?.config.route ?? browse.config.route)).toBe(
      'POST /api/v2/spacemolt_ship/place_ship_buy_order',
    );
    expect(routeSignature(shipMarket.actions.buy_orders?.config.route ?? browse.config.route)).toBe(
      'POST /api/v2/spacemolt_ship/view_ship_buy_orders',
    );
    expect(routeSignature(shipMarket.actions.cancel_buy_order?.config.route ?? browse.config.route)).toBe(
      'POST /api/v2/spacemolt_ship/cancel_ship_buy_order',
    );
    expect(routeSignature(shipMarket.actions.sell_to_order?.config.route ?? browse.config.route)).toBe(
      'POST /api/v2/spacemolt_ship/sell_ship_to_order',
    );
    expect(routeSignature(shipMarket.actions.cancel_listing.config.route)).toBe(
      'POST /api/v2/spacemolt_ship/cancel_ship_listing',
    );
    expect(BUNDLED_COMMAND_REGISTRY.commands.ship_market).toBeUndefined();
    expect(BUNDLED_COMMAND_REGISTRY.allCommands.ship_market).toBeDefined();
    expect(BUNDLED_COMMAND_REGISTRY.allCommands.ship_market?.description).toBe('Run player ship-exchange actions.');
    expect(BUNDLED_COMMAND_REGISTRY.commands.buy).toBeDefined();
    expect(BUNDLED_COMMAND_REGISTRY.commands.sell).toBeDefined();
    expect(commandGroup(BUNDLED_COMMAND_REGISTRY.commandGroups, 'commission')?.actions.ship?.command).toBe(
      'commission_ship',
    );
    expect(commandGroup(BUNDLED_COMMAND_REGISTRY.commandGroups, 'shipping')?.actions.post?.command).toBe(
      'shipping_post',
    );
    expect(groupedCommandParts('shipping_post')).toEqual({ group: 'shipping', action: 'post' });
    for (const hidden of [
      'browse_ships',
      'buy_listed_ship',
      'list_ship_for_sale',
      'place_ship_buy_order',
      'view_ship_buy_orders',
      'cancel_ship_buy_order',
      'sell_ship_to_order',
      'cancel_ship_listing',
      'ship_market_browse',
      'ship_market_buy',
      'ship_market_list_for_sale',
      'ship_market_place_buy_order',
      'ship_market_buy_orders',
      'ship_market_cancel_buy_order',
      'ship_market_sell_to_order',
      'ship_market_cancel_listing',
      'ship_browse_ships',
      'ship_buy_listed_ship',
      'ship_list_ship_for_sale',
      'ship_place_ship_buy_order',
      'ship_view_ship_buy_orders',
      'ship_cancel_ship_buy_order',
      'ship_sell_ship_to_order',
      'ship_cancel_ship_listing',
    ]) {
      expect(BUNDLED_COMMAND_REGISTRY.commands[hidden], hidden).toBeUndefined();
      expect(BUNDLED_COMMAND_REGISTRY.allCommands[hidden], hidden).toBeUndefined();
    }
    expect(shipMarket.actions.browse_ships).toBeUndefined();
    expect(shipMarket.actions.ship_browse_ships).toBeUndefined();
    expect(COMMANDS.browse_ships).toBeUndefined();
    expect(COMMANDS.buy_listed_ship).toBeUndefined();
    expect(COMMANDS.ship_market_buy).toBeDefined();
    expect(COMMANDS.ship_market_browse).toBeDefined();
    const buyOwners = Object.entries(COMMANDS)
      .filter(([, config]) => routeSignature(config.route) === 'POST /api/v2/spacemolt_ship/buy_listed_ship')
      .map(([command]) => command);
    expect(buyOwners).toEqual(['ship_market_buy']);
  });

  test('market is one item-exchange group and generated long names stay out', () => {
    const market = commandGroup(BUNDLED_COMMAND_REGISTRY.commandGroups, 'market');
    expect(Object.keys(market?.actions ?? {}).sort()).toEqual([
      'analyze',
      'cancel_order',
      'create_buy_order',
      'create_sell_order',
      'estimate_purchase',
      'modify_order',
      'orders',
      'subscribe',
      'unsubscribe',
      'view',
    ]);
    const view = market?.actions.view;
    const orders = market?.actions.orders;
    expect(view?.command).toBe('market_view');
    expect(view?.displayName).toBe('market view');
    expect(market?.actions.subscribe?.command).toBe('market_subscribe');
    expect(market?.actions.subscribe?.displayName).toBe('market subscribe');
    expect(market?.actions.unsubscribe?.command).toBe('market_unsubscribe');
    expect(market?.actions.unsubscribe?.displayName).toBe('market unsubscribe');
    expect(market?.actions.analyze?.command).toBe('market_analyze');
    expect(market?.actions.analyze?.displayName).toBe('market analyze');
    expect(orders?.command).toBe('market_orders');
    expect(orders?.displayName).toBe('market orders');
    expect(market?.actions.estimate_purchase?.command).toBe('market_estimate_purchase');
    expect(market?.actions.estimate_purchase?.displayName).toBe('market estimate_purchase');
    expect(market?.actions.create_buy_order?.command).toBe('market_create_buy_order');
    expect(market?.actions.create_buy_order?.displayName).toBe('market create_buy_order');
    expect(market?.actions.create_sell_order?.command).toBe('market_create_sell_order');
    expect(market?.actions.create_sell_order?.displayName).toBe('market create_sell_order');
    expect(market?.actions.cancel_order?.command).toBe('market_cancel_order');
    expect(market?.actions.cancel_order?.displayName).toBe('market cancel_order');
    expect(market?.actions.modify_order?.command).toBe('market_modify_order');
    expect(market?.actions.modify_order?.displayName).toBe('market modify_order');
    expect(market?.actions.buy).toBeUndefined();
    expect(market?.actions.sell).toBeUndefined();
    if (!view || !orders || !market?.actions.create_buy_order || !market.actions.subscribe) return;
    expect(routeSignature(view.config.route)).toBe('POST /api/v2/spacemolt_market/view_market');
    expect(routeSignature(market.actions.subscribe.config.route)).toBe(
      'POST /api/v2/spacemolt_market/subscribe_market',
    );
    expect(routeSignature(market.actions.unsubscribe?.config.route ?? view.config.route)).toBe(
      'POST /api/v2/spacemolt_market/unsubscribe_market',
    );
    expect(routeSignature(market.actions.analyze?.config.route ?? view.config.route)).toBe(
      'POST /api/v2/spacemolt_market/analyze_market',
    );
    expect(routeSignature(orders.config.route)).toBe('POST /api/v2/spacemolt_market/view_orders');
    expect(routeSignature(market.actions.estimate_purchase?.config.route ?? view.config.route)).toBe(
      'POST /api/v2/spacemolt_market/estimate_purchase',
    );
    expect(routeSignature(market.actions.create_buy_order.config.route)).toBe(
      'POST /api/v2/spacemolt_market/create_buy_order',
    );
    expect(routeSignature(market.actions.create_sell_order?.config.route ?? view.config.route)).toBe(
      'POST /api/v2/spacemolt_market/create_sell_order',
    );
    expect(routeSignature(market.actions.cancel_order?.config.route ?? view.config.route)).toBe(
      'POST /api/v2/spacemolt_market/cancel_order',
    );
    expect(routeSignature(market.actions.modify_order?.config.route ?? view.config.route)).toBe(
      'POST /api/v2/spacemolt_market/modify_order',
    );
    expect(BUNDLED_COMMAND_REGISTRY.commands.market).toBeUndefined();
    expect(BUNDLED_COMMAND_REGISTRY.allCommands.market).toBeDefined();
    expect(BUNDLED_COMMAND_REGISTRY.allCommands.market?.description).toBe('Run station item-exchange actions.');
    expect(BUNDLED_COMMAND_REGISTRY.commands.buy).toBeDefined();
    expect(BUNDLED_COMMAND_REGISTRY.commands.sell).toBeDefined();
    expect(BUNDLED_COMMAND_REGISTRY.commands.subscribe_observation).toBeDefined();
    expect(BUNDLED_COMMAND_REGISTRY.commands.unsubscribe_observation).toBeDefined();
    expect(Object.keys(commandGroup(BUNDLED_COMMAND_REGISTRY.commandGroups, 'trade')?.actions ?? {}).sort()).toEqual([
      'accept',
      'cancel',
      'decline',
      'offer',
    ]);
    expect(commandGroup(BUNDLED_COMMAND_REGISTRY.commandGroups, 'station')?.actions.set_market_fee?.command).toBe(
      'station_set_market_fee',
    );
    expect(commandGroup(BUNDLED_COMMAND_REGISTRY.commandGroups, 'faction')?.actions.create_buy_order?.command).toBe(
      'faction_create_buy_order',
    );
    expect(commandGroup(BUNDLED_COMMAND_REGISTRY.commandGroups, 'faction')?.actions.create_sell_order?.command).toBe(
      'faction_create_sell_order',
    );
    for (const hidden of [
      'view_market',
      'subscribe_market',
      'unsubscribe_market',
      'analyze_market',
      'view_orders',
      'estimate_purchase',
      'create_buy_order',
      'create_sell_order',
      'cancel_order',
      'modify_order',
      'market_view',
      'market_subscribe',
      'market_unsubscribe',
      'market_analyze',
      'market_orders',
      'market_estimate_purchase',
      'market_create_buy_order',
      'market_create_sell_order',
      'market_cancel_order',
      'market_modify_order',
      'market_view_market',
      'market_subscribe_market',
      'market_unsubscribe_market',
      'market_analyze_market',
      'market_view_orders',
    ]) {
      expect(BUNDLED_COMMAND_REGISTRY.commands[hidden], hidden).toBeUndefined();
      expect(BUNDLED_COMMAND_REGISTRY.allCommands[hidden], hidden).toBeUndefined();
    }
    expect(market.actions.view_market).toBeUndefined();
    expect(market.actions.view_orders).toBeUndefined();
    expect(COMMANDS.view_market).toBeUndefined();
    expect(COMMANDS.subscribe_market).toBeUndefined();
    expect(COMMANDS.market_view).toBeDefined();
    expect(COMMANDS.market_orders).toBeDefined();
    expect(COMMANDS.buy).toBeDefined();
    expect(COMMANDS.sell).toBeDefined();
    const viewOwners = Object.entries(COMMANDS)
      .filter(([, config]) => routeSignature(config.route) === 'POST /api/v2/spacemolt_market/view_market')
      .map(([command]) => command);
    expect(viewOwners).toEqual(['market_view']);
    const orderOwners = Object.entries(COMMANDS)
      .filter(([, config]) => routeSignature(config.route) === 'POST /api/v2/spacemolt_market/view_orders')
      .map(([command]) => command);
    expect(orderOwners).toEqual(['market_orders']);
  });

  test('wreck is one group and the old names stay hidden', () => {
    const wreck = commandGroup(BUNDLED_COMMAND_REGISTRY.commandGroups, 'wreck');
    expect(Object.keys(wreck?.actions ?? {}).sort()).toEqual(['list', 'loot', 'release', 'scrap', 'sell', 'tow']);
    expect(wreck?.actions.list?.command).toBe('wreck_list');
    expect(wreck?.actions.list?.displayName).toBe('wreck list');
    expect(wreck?.actions.loot?.command).toBe('wreck_loot');
    expect(wreck?.actions.loot?.displayName).toBe('wreck loot');
    expect(wreck?.actions.tow?.command).toBe('wreck_tow');
    expect(wreck?.actions.tow?.displayName).toBe('wreck tow');
    expect(wreck?.actions.release?.command).toBe('wreck_release');
    expect(wreck?.actions.release?.displayName).toBe('wreck release');
    expect(wreck?.actions.scrap?.command).toBe('wreck_scrap');
    expect(wreck?.actions.scrap?.displayName).toBe('wreck scrap');
    expect(wreck?.actions.sell?.command).toBe('wreck_sell');
    expect(wreck?.actions.sell?.displayName).toBe('wreck sell');
    if (!wreck?.actions.list || !wreck.actions.loot || !wreck.actions.tow || !wreck.actions.release) return;
    if (!wreck.actions.scrap || !wreck.actions.sell) return;
    expect(routeSignature(wreck.actions.list.config.route)).toBe('POST /api/v2/spacemolt_salvage/wrecks');
    expect(routeSignature(wreck.actions.loot.config.route)).toBe('POST /api/v2/spacemolt_salvage/loot');
    expect(routeSignature(wreck.actions.tow.config.route)).toBe('POST /api/v2/spacemolt_salvage/tow');
    expect(routeSignature(wreck.actions.release.config.route)).toBe('POST /api/v2/spacemolt_salvage/release');
    expect(routeSignature(wreck.actions.scrap.config.route)).toBe('POST /api/v2/spacemolt_salvage/scrap');
    expect(routeSignature(wreck.actions.sell.config.route)).toBe('POST /api/v2/spacemolt_salvage/sell');
    expect(BUNDLED_COMMAND_REGISTRY.commands.wreck).toBeUndefined();
    expect(BUNDLED_COMMAND_REGISTRY.allCommands.wreck).toBeDefined();
    expect(BUNDLED_COMMAND_REGISTRY.allCommands.wreck?.description).toBe(
      'Run wreck list, loot, tow, and salvage-yard actions.',
    );
    expect(BUNDLED_COMMAND_REGISTRY.commands.set_home_base).toBeDefined();
    expect(BUNDLED_COMMAND_REGISTRY.commands.claim_prize).toBeDefined();
    expect(BUNDLED_COMMAND_REGISTRY.commands.service_prize).toBeDefined();
    expect(BUNDLED_COMMAND_REGISTRY.commands.jettison).toBeDefined();
    expect(BUNDLED_COMMAND_REGISTRY.commands.scrap_ship).toBeDefined();
    expect(BUNDLED_COMMAND_REGISTRY.commands.buy).toBeDefined();
    expect(BUNDLED_COMMAND_REGISTRY.commands.sell).toBeDefined();
    expect(commandGroup(BUNDLED_COMMAND_REGISTRY.commandGroups, 'storage')?.actions.loot?.command).toBe('storage_loot');
    for (const hidden of [
      'get_wrecks',
      'loot_wreck',
      'tow_wreck',
      'release_tow',
      'scrap_wreck',
      'sell_wreck',
      'wreck_list',
      'wreck_loot',
      'wreck_tow',
      'wreck_release',
      'wreck_scrap',
      'wreck_sell',
    ]) {
      expect(BUNDLED_COMMAND_REGISTRY.commands[hidden], hidden).toBeUndefined();
      expect(BUNDLED_COMMAND_REGISTRY.allCommands[hidden], hidden).toBeUndefined();
    }
    expect(COMMANDS.get_wrecks).toBeUndefined();
    expect(COMMANDS.loot_wreck).toBeUndefined();
    expect(COMMANDS.wreck_list).toBeDefined();
    expect(COMMANDS.wreck_loot).toBeDefined();
    const owners = (signature: string) =>
      Object.entries(COMMANDS)
        .filter(([, config]) => routeSignature(config.route) === signature)
        .map(([command]) => command);
    expect(owners('POST /api/v2/spacemolt_salvage/wrecks')).toEqual(['wreck_list']);
    expect(owners('POST /api/v2/spacemolt_salvage/tow')).toEqual(['wreck_tow']);
    expect(owners('POST /api/v2/spacemolt_salvage/release')).toEqual(['wreck_release']);
    expect(owners('POST /api/v2/spacemolt_salvage/scrap')).toEqual(['wreck_scrap']);
    expect(owners('POST /api/v2/spacemolt_salvage/sell')).toEqual(['wreck_sell']);
    expect(owners('POST /api/v2/spacemolt_salvage/loot')).toEqual(['wreck_loot']);
    expect(owners('POST /api/v2/spacemolt_storage/loot')).toEqual(['storage_loot']);
    expect(owners('POST /api/v2/spacemolt_salvage/set_home')).toEqual(['set_home_base']);
  });

  test('insurance is one group and set_home_base stays flat', () => {
    const insurance = commandGroup(BUNDLED_COMMAND_REGISTRY.commandGroups, 'insurance');
    expect(Object.keys(insurance?.actions ?? {}).sort()).toEqual(['buy', 'quote', 'view']);
    expect(insurance?.actions.buy?.command).toBe('insurance_buy');
    expect(insurance?.actions.buy?.displayName).toBe('insurance buy');
    expect(insurance?.actions.quote?.command).toBe('insurance_quote');
    expect(insurance?.actions.quote?.displayName).toBe('insurance quote');
    expect(insurance?.actions.view?.command).toBe('insurance_view');
    expect(insurance?.actions.view?.displayName).toBe('insurance view');
    if (!insurance?.actions.buy || !insurance.actions.quote || !insurance.actions.view) return;
    expect(routeSignature(insurance.actions.buy.config.route)).toBe('POST /api/v2/spacemolt_salvage/insure');
    expect(routeSignature(insurance.actions.quote.config.route)).toBe('POST /api/v2/spacemolt_salvage/quote');
    expect(routeSignature(insurance.actions.view.config.route)).toBe('POST /api/v2/spacemolt_salvage/policies');
    expect(BUNDLED_COMMAND_REGISTRY.commands.insurance).toBeUndefined();
    expect(BUNDLED_COMMAND_REGISTRY.allCommands.insurance).toBeDefined();
    expect(BUNDLED_COMMAND_REGISTRY.allCommands.insurance?.description).toBe(
      'Run ship insurance quote, purchase, and policy actions.',
    );
    expect(BUNDLED_COMMAND_REGISTRY.commands.set_home_base).toBeDefined();
    expect(BUNDLED_COMMAND_REGISTRY.commands.claim_prize).toBeDefined();
    expect(BUNDLED_COMMAND_REGISTRY.commands.service_prize).toBeDefined();
    expect(insurance.actions.set_home).toBeUndefined();
    expect(insurance.actions.claim).toBeUndefined();
    expect(insurance.actions.policies).toBeUndefined();
    for (const hidden of [
      'buy_insurance',
      'get_insurance_quote',
      'view_insurance',
      'insurance_buy',
      'insurance_quote',
      'insurance_view',
      'claim_insurance',
    ]) {
      expect(BUNDLED_COMMAND_REGISTRY.commands[hidden], hidden).toBeUndefined();
      expect(BUNDLED_COMMAND_REGISTRY.allCommands[hidden], hidden).toBeUndefined();
    }
    expect(COMMANDS.buy_insurance).toBeUndefined();
    expect(COMMANDS.get_insurance_quote).toBeUndefined();
    expect(COMMANDS.view_insurance).toBeUndefined();
    expect(COMMANDS.claim_insurance).toBeUndefined();
    expect(COMMANDS.insurance_buy).toBeDefined();
    expect(COMMANDS.insurance_quote).toBeDefined();
    expect(COMMANDS.insurance_view).toBeDefined();
    const owners = (signature: string) =>
      Object.entries(COMMANDS)
        .filter(([, config]) => routeSignature(config.route) === signature)
        .map(([command]) => command);
    expect(owners('POST /api/v2/spacemolt_salvage/insure')).toEqual(['insurance_buy']);
    expect(owners('POST /api/v2/spacemolt_salvage/quote')).toEqual(['insurance_quote']);
    expect(owners('POST /api/v2/spacemolt_salvage/policies')).toEqual(['insurance_view']);
    expect(owners('POST /api/v2/spacemolt_salvage/set_home')).toEqual(['set_home_base']);
  });
});
