import { describe, expect, test } from 'bun:test';
import { READ_REPEAT_LIMITED_RULE } from './command-descriptions.ts';
import {
  ERROR_CODES,
  ERROR_REGISTRY,
  getErrorSuggestion,
  getRelatedCommands,
  isAuthError,
  isKnownErrorCode,
  isRetryableError,
  ServiceUnavailableError,
} from './errors.ts';

describe('service_unavailable', () => {
  test('is retryable and is not an authentication error', () => {
    expect(ERROR_REGISTRY.service_unavailable?.retryable).toBe(true);
    expect(ERROR_REGISTRY.service_unavailable?.auth).toBe(false);
    expect(isRetryableError('service_unavailable')).toBe(true);
    expect(isAuthError('service_unavailable')).toBe(false);
  });

  test('ServiceUnavailableError maps to an APIResponse error payload', () => {
    const error = new ServiceUnavailableError('provider down', 8);
    expect(error.code).toBe('service_unavailable');
    expect(error.retryAfter).toBe(8);
    expect(error.toAPIResponse()).toEqual({
      error: { code: 'service_unavailable', message: 'provider down', retry_after: 8 },
    });
  });
});

describe('arena trial errors', () => {
  test('challenge_locked is not retryable and is not an authentication error', () => {
    expect(ERROR_REGISTRY.challenge_locked?.retryable).toBe(false);
    expect(ERROR_REGISTRY.challenge_locked?.auth).toBe(false);
    expect(isRetryableError('challenge_locked')).toBe(false);
    expect(isAuthError('challenge_locked')).toBe(false);
    expect(getErrorSuggestion('challenge_locked')).toContain('spacemolt arena challenges');
    expect(getErrorSuggestion('challenge_locked')).not.toContain('arena_challenges');
    expect(getRelatedCommands('challenge_locked')).toEqual(['arena_challenges', 'arena_fight']);
  });

  test('arena_rule is not retryable and is not an authentication error', () => {
    expect(ERROR_REGISTRY.arena_rule?.retryable).toBe(false);
    expect(ERROR_REGISTRY.arena_rule?.auth).toBe(false);
    expect(isRetryableError('arena_rule')).toBe(false);
    expect(isAuthError('arena_rule')).toBe(false);
    expect(getErrorSuggestion('arena_rule')).toContain('spacemolt arena challenges');
    expect(getErrorSuggestion('arena_rule')).not.toContain('arena_challenges');
    expect(getRelatedCommands('arena_rule')).toEqual(['arena_challenges', 'use_item']);
  });

  test('rule_hull_tier is unregistered, non-retryable, and suggests arena challenges', () => {
    expect(ERROR_REGISTRY.rule_hull_tier).toBeUndefined();
    expect(isKnownErrorCode('rule_hull_tier')).toBe(false);
    expect(ERROR_CODES).not.toContain('rule_hull_tier');
    expect(isRetryableError('rule_hull_tier')).toBe(false);
    expect(isAuthError('rule_hull_tier')).toBe(false);
    expect(getErrorSuggestion('rule_hull_tier')).toContain('spacemolt arena challenges');
    expect(getErrorSuggestion('rule_hull_tier')).toContain('spacemolt arena fight');
    expect(getErrorSuggestion('rule_hull_tier')).toContain('loadout');
    expect(getErrorSuggestion('rule_hull_tier')).not.toContain('arena_challenges');
    expect(getRelatedCommands('rule_hull_tier')).toEqual(['arena_challenges', 'arena_fight']);
  });

  test('rule_no_drones uses the same fight-start family fallback', () => {
    expect(ERROR_REGISTRY.rule_no_drones).toBeUndefined();
    expect(isKnownErrorCode('rule_no_drones')).toBe(false);
    expect(ERROR_CODES).not.toContain('rule_no_drones');
    expect(isRetryableError('rule_no_drones')).toBe(false);
    expect(isAuthError('rule_no_drones')).toBe(false);
    expect(getErrorSuggestion('rule_no_drones')).toContain('spacemolt arena challenges');
    expect(getErrorSuggestion('rule_no_drones')).toContain('spacemolt arena fight');
    expect(getErrorSuggestion('rule_no_drones')).toContain('loadout');
    expect(getErrorSuggestion('rule_no_drones')).not.toContain('arena_challenges');
    expect(getRelatedCommands('rule_no_drones')).toEqual(['arena_challenges', 'arena_fight']);
  });

  test('rule_* matcher negatives stay unknown and retryable', () => {
    for (const code of ['rule', 'rule_', 'ruled_out', 'Rule_hull_tier']) {
      expect(ERROR_REGISTRY[code]).toBeUndefined();
      expect(isKnownErrorCode(code)).toBe(false);
      expect(isRetryableError(code)).toBe(true);
      expect(isAuthError(code)).toBe(false);
      expect(getErrorSuggestion(code)).toBeUndefined();
      expect(getRelatedCommands(code)).toEqual([]);
    }
  });
});

describe('deposit_too_sparse', () => {
  test('is not retryable and is not an authentication error', () => {
    expect(ERROR_REGISTRY.deposit_too_sparse?.retryable).toBe(false);
    expect(ERROR_REGISTRY.deposit_too_sparse?.auth).toBe(false);
    expect(isRetryableError('deposit_too_sparse')).toBe(false);
    expect(isAuthError('deposit_too_sparse')).toBe(false);
    expect(getErrorSuggestion('deposit_too_sparse')).toContain('spacemolt get_poi');
    expect(getErrorSuggestion('deposit_too_sparse')).toContain('spacemolt uninstall_mod');
    expect(getRelatedCommands('deposit_too_sparse')).toEqual(['get_poi', 'get_ship', 'uninstall_mod', 'install_mod']);
  });
});

describe('rate_limited', () => {
  test('suggestion names session 30/300 limits and is not query-only', () => {
    expect(ERROR_REGISTRY.rate_limited?.retryable).toBe(true);
    expect(ERROR_REGISTRY.rate_limited?.auth).toBe(false);
    expect(isRetryableError('rate_limited')).toBe(true);
    expect(isAuthError('rate_limited')).toBe(false);
    expect(getErrorSuggestion('rate_limited')).toContain('30');
    expect(getErrorSuggestion('rate_limited')).toContain('300');
    expect(getErrorSuggestion('rate_limited')).not.toContain('Query rate limited');
  });
});

describe('read_repeat_limited', () => {
  test('is not retryable, is not an authentication error, and is not a rate-limit suggestion', () => {
    expect(ERROR_REGISTRY.read_repeat_limited?.retryable).toBe(false);
    expect(ERROR_REGISTRY.read_repeat_limited?.auth).toBe(false);
    expect(ERROR_REGISTRY.read_repeat_limited?.commandSuggestions).toBeUndefined();
    expect(isRetryableError('read_repeat_limited')).toBe(false);
    expect(isAuthError('read_repeat_limited')).toBe(false);
    expect(isKnownErrorCode('read_repeat_limited')).toBe(true);
    expect(ERROR_CODES).toContain('read_repeat_limited');
    expect(getRelatedCommands('read_repeat_limited')).toEqual(['get_state', 'get_ship', 'get_cargo', 'storage_view']);
    expect(getErrorSuggestion('read_repeat_limited')).toBe(READ_REPEAT_LIMITED_RULE);
    expect(getErrorSuggestion('read_repeat_limited', 'get_state')).toBe(READ_REPEAT_LIMITED_RULE);
    expect(getErrorSuggestion('read_repeat_limited')).toContain('storage view');
    expect(getErrorSuggestion('read_repeat_limited')).toContain('Do not retry in the same tick');
    expect(getErrorSuggestion('read_repeat_limited')).toContain('fewer than 5 of the last 10 ticks');
    expect(getErrorSuggestion('read_repeat_limited')).toContain('never counts toward an IP block');
    expect(getErrorSuggestion('read_repeat_limited')).not.toContain('30 mutations');
    expect(getErrorSuggestion('read_repeat_limited')).not.toContain('300 queries');
    expect(getErrorSuggestion('read_repeat_limited')).not.toContain('retry_after');
    expect(getErrorSuggestion('read_repeat_limited')).not.toContain('This error may be retryable');
    expect(getErrorSuggestion('rate_limited')).not.toContain('read_repeat_limited');
    expect(getErrorSuggestion('rate_limited')).not.toContain('once per tick');
    expect(getErrorSuggestion('rate_limited')).toContain('30 mutations');
    expect(getErrorSuggestion('rate_limited')).toContain('300 queries');
  });
});

describe('action_pending', () => {
  test('is retryable, related to get_status, and forbids immediate resubmit', () => {
    expect(ERROR_REGISTRY.action_pending?.retryable).toBe(true);
    expect(ERROR_REGISTRY.action_pending?.auth).toBe(false);
    expect(isRetryableError('action_pending')).toBe(true);
    expect(isAuthError('action_pending')).toBe(false);
    expect(isKnownErrorCode('action_pending')).toBe(true);
    expect(ERROR_CODES).toContain('action_pending');
    expect(getRelatedCommands('action_pending')).toEqual(['get_status']);
    expect(getErrorSuggestion('action_pending')).toContain('Do not resubmit immediately');
  });
});

describe('ip_timed_out', () => {
  test('is not retryable, is not an authentication error, and tells the user to stop', () => {
    expect(ERROR_REGISTRY.ip_timed_out?.retryable).toBe(false);
    expect(ERROR_REGISTRY.ip_timed_out?.auth).toBe(false);
    expect(isRetryableError('ip_timed_out')).toBe(false);
    expect(isAuthError('ip_timed_out')).toBe(false);
    expect(isKnownErrorCode('ip_timed_out')).toBe(true);
    expect(ERROR_CODES).toContain('ip_timed_out');
    expect(getErrorSuggestion('ip_timed_out')).toContain('retry_after');
    expect(getErrorSuggestion('ip_timed_out')).toContain('do not keep retrying');
    expect(getErrorSuggestion('ip_timed_out')).not.toContain('Wait for the time in the error message');
    expect(getRelatedCommands('ip_timed_out')).toEqual([]);
  });
});

describe('station_under_attack', () => {
  test('is retryable and is not an authentication error', () => {
    expect(ERROR_REGISTRY.station_under_attack?.retryable).toBe(true);
    expect(ERROR_REGISTRY.station_under_attack?.auth).toBe(false);
    expect(isRetryableError('station_under_attack')).toBe(true);
    expect(isAuthError('station_under_attack')).toBe(false);
    expect(isKnownErrorCode('station_under_attack')).toBe(true);
    expect(ERROR_CODES).toContain('station_under_attack');
    expect(getErrorSuggestion('station_under_attack')).toContain('spacemolt get_status');
    expect(getErrorSuggestion('station_under_attack')).toContain('faction-mate');
    expect(getErrorSuggestion('station_under_attack')).toContain('same command');
    expect(getErrorSuggestion('station_under_attack')).toMatch(/wait|blast doors/i);
    expect(getErrorSuggestion('station_under_attack')).not.toContain('retry dock');
    expect(getRelatedCommands('station_under_attack')).toEqual(['get_status', 'dock']);
  });
});

describe('outstanding_fines', () => {
  test('names faction fine commands and does not treat dock as payment', () => {
    expect(ERROR_REGISTRY.outstanding_fines?.retryable).toBe(false);
    expect(ERROR_REGISTRY.outstanding_fines?.auth).toBe(false);
    expect(isRetryableError('outstanding_fines')).toBe(false);
    expect(isAuthError('outstanding_fines')).toBe(false);
    expect(isKnownErrorCode('outstanding_fines')).toBe(true);
    expect(ERROR_CODES).toContain('outstanding_fines');
    const suggestion = getErrorSuggestion('outstanding_fines');
    expect(suggestion).toContain('faction get_fines');
    expect(suggestion).toContain('faction pay_fine');
    expect(suggestion).toContain('Docking never pays the fine');
    expect(suggestion).toContain('A treaty docking grant or active freight access can still allow the dock');
    expect(suggestion).toContain('The server message prints as sent');
    expect(suggestion).toContain('Do not parse a number out of it');
    expect(suggestion).toContain('faction waive_fine');
    expect(suggestion).toContain('Each fleet member needs their own clearance');
    expect(suggestion).not.toContain('outstanding_fine_total');
    expect(getRelatedCommands('outstanding_fines')).toEqual([
      'faction_get_fines',
      'faction_pay_fine',
      'faction_waive_fine',
      'dock',
    ]);
  });
});

describe('recruitment_suspended', () => {
  test('names faction info and recruitment_upkeep and does not parse the server message', () => {
    expect(ERROR_REGISTRY.recruitment_suspended?.retryable).toBe(false);
    expect(ERROR_REGISTRY.recruitment_suspended?.auth).toBe(false);
    expect(isRetryableError('recruitment_suspended')).toBe(false);
    expect(isAuthError('recruitment_suspended')).toBe(false);
    expect(isKnownErrorCode('recruitment_suspended')).toBe(true);
    expect(ERROR_CODES).toContain('recruitment_suspended');
    expect(ERROR_REGISTRY.recruitment_suspended?.commandSuggestions).toBeUndefined();
    const suggestion = getErrorSuggestion('recruitment_suspended');
    expect(suggestion).toContain('faction info');
    expect(suggestion).toContain('recruitment_upkeep');
    expect(suggestion).toContain('The server message prints as sent');
    expect(suggestion).toContain('Do not parse a board count or a grace time out of it');
    expect(suggestion).not.toContain('75');
    expect(suggestion).not.toContain('86400');
    expect(suggestion).not.toContain('grace_seconds');
    expect(getErrorSuggestion('recruitment_suspended', 'faction invite')).toBe(suggestion);
    expect(getErrorSuggestion('recruitment_suspended', 'faction_join')).toBe(suggestion);
    expect(getErrorSuggestion('recruitment_suspended', 'faction accept_invite')).toBe(suggestion);
    expect(getRelatedCommands('recruitment_suspended')).toEqual(['faction_info']);
  });
});

describe('station_in_battle', () => {
  test('suggests waiting until the battle ends and does not name details or a retry field', () => {
    expect(ERROR_REGISTRY.station_in_battle?.retryable).toBe(true);
    expect(ERROR_REGISTRY.station_in_battle?.auth).toBe(false);
    expect(isRetryableError('station_in_battle')).toBe(true);
    expect(isAuthError('station_in_battle')).toBe(false);
    expect(isKnownErrorCode('station_in_battle')).toBe(true);
    expect(ERROR_CODES).toContain('station_in_battle');
    expect(ERROR_REGISTRY.station_in_battle?.commandSuggestions).toBeUndefined();
    const suggestion = 'Wait until the battle ends, then retry.';
    expect(getErrorSuggestion('station_in_battle')).toBe(suggestion);
    expect(getErrorSuggestion('station_in_battle', 'leave_faction')).toBe(suggestion);
    expect(getErrorSuggestion('station_in_battle', 'faction leave')).toBe(suggestion);
    expect(getErrorSuggestion('station_in_battle', 'dismantle_outpost')).toBe(suggestion);
    expect(getErrorSuggestion('station_in_battle', 'trade_offer')).toBe(suggestion);
    expect(suggestion).not.toContain('details');
    expect(suggestion).not.toContain('retry_after');
    expect(getRelatedCommands('station_in_battle')).toEqual([]);
  });
});

describe('gate_in_progress', () => {
  test('is not a client suggestion and is not a known error code', () => {
    expect(ERROR_REGISTRY.gate_in_progress).toBeUndefined();
    expect(isKnownErrorCode('gate_in_progress')).toBe(false);
    expect(ERROR_CODES).not.toContain('gate_in_progress');
    expect(getErrorSuggestion('gate_in_progress')).toBeUndefined();
    expect(getErrorSuggestion('gate_in_progress', 'trade_offer')).toBeUndefined();
    expect(getErrorSuggestion('gate_in_progress', 'trade offer')).toBeUndefined();
    expect(getErrorSuggestion('gate_in_progress', 'trade_accept')).toBeUndefined();
    expect(getRelatedCommands('gate_in_progress')).toEqual([]);
  });
});

describe('ambiguous_ranch', () => {
  test('is not a client suggestion and is not a known error code', () => {
    expect(ERROR_REGISTRY.ambiguous_ranch).toBeUndefined();
    expect(isKnownErrorCode('ambiguous_ranch')).toBe(false);
    expect(ERROR_CODES).not.toContain('ambiguous_ranch');
    expect(getErrorSuggestion('ambiguous_ranch')).toBeUndefined();
    expect(getErrorSuggestion('ambiguous_ranch', 'facility_ranch_status')).toBeUndefined();
    expect(getErrorSuggestion('ambiguous_ranch', 'facility ranch_status')).toBeUndefined();
    expect(getErrorSuggestion('ambiguous_ranch', 'facility_ranch_set_cull')).toBeUndefined();
    expect(getRelatedCommands('ambiguous_ranch')).toEqual([]);
  });
});

describe('fit capacity errors', () => {
  test('cpu_exceeded is not retryable and is not an authentication error', () => {
    expect(ERROR_REGISTRY.cpu_exceeded?.retryable).toBe(false);
    expect(ERROR_REGISTRY.cpu_exceeded?.auth).toBe(false);
    expect(isRetryableError('cpu_exceeded')).toBe(false);
    expect(isAuthError('cpu_exceeded')).toBe(false);
    expect(getErrorSuggestion('cpu_exceeded')).toContain('spacemolt get_ship');
    expect(getErrorSuggestion('cpu_exceeded')).toContain('spacemolt uninstall_mod');
    expect(getErrorSuggestion('cpu_exceeded')).toContain('active ship');
    expect(getErrorSuggestion('cpu_exceeded')).toContain('omit ship_id');
    expect(getErrorSuggestion('cpu_exceeded')).toContain('stored ship');
    expect(getErrorSuggestion('cpu_exceeded')).toContain('ship_id=<ship_id>');
    expect(getErrorSuggestion('cpu_exceeded')).toContain("while docked at that ship's station");
    expect(getRelatedCommands('cpu_exceeded')).toEqual(['get_ship', 'uninstall_mod', 'install_mod']);
  });

  test('power_exceeded is not retryable and is not an authentication error', () => {
    expect(ERROR_REGISTRY.power_exceeded?.retryable).toBe(false);
    expect(ERROR_REGISTRY.power_exceeded?.auth).toBe(false);
    expect(isRetryableError('power_exceeded')).toBe(false);
    expect(isAuthError('power_exceeded')).toBe(false);
    expect(getErrorSuggestion('power_exceeded')).toContain('spacemolt get_ship');
    expect(getErrorSuggestion('power_exceeded')).toContain('spacemolt uninstall_mod');
    expect(getErrorSuggestion('power_exceeded')).toContain('active ship');
    expect(getErrorSuggestion('power_exceeded')).toContain('omit ship_id');
    expect(getErrorSuggestion('power_exceeded')).toContain('stored ship');
    expect(getErrorSuggestion('power_exceeded')).toContain('ship_id=<ship_id>');
    expect(getErrorSuggestion('power_exceeded')).toContain("while docked at that ship's station");
    expect(getRelatedCommands('power_exceeded')).toEqual(['get_ship', 'uninstall_mod', 'install_mod']);
  });

  test('cargo_capacity_exceeded is not retryable and is not an authentication error', () => {
    expect(ERROR_REGISTRY.cargo_capacity_exceeded?.retryable).toBe(false);
    expect(ERROR_REGISTRY.cargo_capacity_exceeded?.auth).toBe(false);
    expect(isRetryableError('cargo_capacity_exceeded')).toBe(false);
    expect(isAuthError('cargo_capacity_exceeded')).toBe(false);
    expect(getErrorSuggestion('cargo_capacity_exceeded')).toContain('spacemolt get_ship');
    expect(getErrorSuggestion('cargo_capacity_exceeded')).toContain('spacemolt uninstall_mod');
    expect(getErrorSuggestion('cargo_capacity_exceeded')).toContain('spacemolt install_mod');
    expect(getErrorSuggestion('cargo_capacity_exceeded')).not.toContain('loot_wreck');
    expect(getErrorSuggestion('cargo_capacity_exceeded')).not.toContain('wreck loot');
    expect(getErrorSuggestion('cargo_capacity_exceeded')).not.toContain('storage_loot');
    expect(getRelatedCommands('cargo_capacity_exceeded')).toEqual(['get_ship', 'uninstall_mod', 'install_mod']);
  });

  test('cargo_full is not retryable and is not an authentication error', () => {
    expect(ERROR_REGISTRY.cargo_full?.retryable).toBe(false);
    expect(ERROR_REGISTRY.cargo_full?.auth).toBe(false);
    expect(isRetryableError('cargo_full')).toBe(false);
    expect(isAuthError('cargo_full')).toBe(false);
    expect(getErrorSuggestion('cargo_full')).toContain('spacemolt get_ship');
    expect(getErrorSuggestion('cargo_full')).toContain('spacemolt sell');
    expect(getErrorSuggestion('cargo_full')).toContain('spacemolt jettison');
    expect(getErrorSuggestion('cargo_full')).toContain('spacemolt buy');
    expect(getErrorSuggestion('cargo_full')).toContain('delivery=storage');
    expect(getErrorSuggestion('cargo_full')).not.toContain('storage_loot');
    expect(getErrorSuggestion('cargo_full')).not.toContain('deliver_to');
    expect(getErrorSuggestion('cargo_full')).not.toContain('create_note');
    expect(getErrorSuggestion('cargo_full')).not.toContain('note_create');
    expect(getErrorSuggestion('cargo_full')).not.toContain('note create');
    expect(getErrorSuggestion('cargo_full')).not.toContain('note');
    expect(getRelatedCommands('cargo_full')).toEqual(['get_ship', 'sell', 'jettison', 'buy', 'uninstall_mod']);
  });

  test('no_space is not retryable and is not an authentication error', () => {
    expect(ERROR_REGISTRY.no_space?.retryable).toBe(false);
    expect(ERROR_REGISTRY.no_space?.auth).toBe(false);
    expect(isRetryableError('no_space')).toBe(false);
    expect(isAuthError('no_space')).toBe(false);
    expect(getErrorSuggestion('no_space')).toContain('untouched');
    expect(getErrorSuggestion('no_space')).toContain('wreck loot');
    expect(getErrorSuggestion('no_space')).not.toContain('loot_wreck');
    expect(getErrorSuggestion('no_space')).toContain('install_mod');
    expect(getErrorSuggestion('no_space')).toContain('get_ship');
    expect(getErrorSuggestion('no_space')).not.toContain('storage_loot');
    expect(getErrorSuggestion('no_space')).not.toContain('delivery=storage');
    expect(getRelatedCommands('no_space')).toEqual(['get_ship', 'sell', 'jettison', 'wreck_loot', 'install_mod']);
  });
});

describe('boarding_locked', () => {
  test('is retryable and is not an authentication error', () => {
    expect(ERROR_REGISTRY.boarding_locked?.retryable).toBe(true);
    expect(ERROR_REGISTRY.boarding_locked?.auth).toBe(false);
    expect(isRetryableError('boarding_locked')).toBe(true);
    expect(isAuthError('boarding_locked')).toBe(false);
    expect(isKnownErrorCode('boarding_locked')).toBe(true);
    expect(ERROR_CODES).toContain('boarding_locked');
    expect(getErrorSuggestion('boarding_locked')).toContain('emergency_warp_device');
    expect(getErrorSuggestion('boarding_locked')).toContain('spacemolt get_battle_status');
    expect(getErrorSuggestion('boarding_locked')).toContain('spacemolt battle stance fire');
    expect(getErrorSuggestion('boarding_locked')).toContain('spacemolt use_item');
    expect(getErrorSuggestion('boarding_locked')).toMatch(/latch clears|wait/i);
    expect(getErrorSuggestion('boarding_locked')).toMatch(/Flee makes no progress/);
    expect(getErrorSuggestion('boarding_locked')).not.toContain('spacemolt flee');
    expect(getErrorSuggestion('boarding_locked')).not.toMatch(/retry .*flee|flee as a workaround/i);
    expect(getErrorSuggestion('boarding_locked')).not.toContain('closing_stalled');
    expect(getRelatedCommands('boarding_locked')).toEqual(['get_battle_status', 'battle_stance', 'use_item']);
  });
});

describe('insufficient_items', () => {
  test('stays unknown and retryable by default', () => {
    expect(ERROR_REGISTRY.insufficient_items).toBeUndefined();
    expect(isKnownErrorCode('insufficient_items')).toBe(false);
    expect(isRetryableError('insufficient_items')).toBe(true);
    expect(isAuthError('insufficient_items')).toBe(false);
    expect(getErrorSuggestion('insufficient_items')).toBeUndefined();
    expect(getErrorSuggestion('insufficient_items', 'sell')).toBeUndefined();
    expect(getRelatedCommands('insufficient_items')).toEqual([]);
  });
});

describe('insufficient_credits', () => {
  test('is retryable, is not an authentication error, and has command overlays', () => {
    expect(ERROR_REGISTRY.insufficient_credits?.retryable).toBe(true);
    expect(ERROR_REGISTRY.insufficient_credits?.auth).toBe(false);
    expect(isRetryableError('insufficient_credits')).toBe(true);
    expect(isAuthError('insufficient_credits')).toBe(false);
    expect(isKnownErrorCode('insufficient_credits')).toBe(true);
    expect(ERROR_CODES).toContain('insufficient_credits');
    expect(ERROR_REGISTRY.insufficient_credits?.message).toBe('Not enough credits for this action.');
    expect(ERROR_REGISTRY.no_credits?.message).toBe('Insufficient credits.');
    expect(Object.keys(ERROR_REGISTRY.insufficient_credits?.commandSuggestions ?? {})).toEqual([
      'craft',
      'faction_treaty_declare',
      'citizenship_apply',
      'buy',
    ]);
    expect(ERROR_REGISTRY.no_credits?.commandSuggestions).toBeUndefined();
    expect(ERROR_REGISTRY.boarding_locked?.commandSuggestions).toBeUndefined();
  });

  test('generic suggestion is wallet-agnostic and does not invent a craft or war story', () => {
    const suggestion = getErrorSuggestion('insufficient_credits');
    expect(suggestion).toContain('Check the server message');
    expect(suggestion).toContain('spacemolt get_status');
    expect(suggestion).toContain('If the server message names the faction treasury');
    expect(suggestion).toContain('spacemolt faction_deposit_credits');
    expect(suggestion).toContain('missing_materials');
    expect(suggestion).toContain('missing_faction_materials');
    expect(suggestion).not.toContain('dry_run');
    expect(suggestion).not.toContain('recipe inputs');
    expect(suggestion).not.toContain('job stayed');
    expect(suggestion).not.toContain('already held');
    expect(suggestion).not.toContain('spacemolt storage deposit');
    expect(suggestion).not.toContain('The server message names which wallet');
    expect(suggestion).not.toContain('50,000');
    expect(suggestion).not.toContain('50000');
  });

  test('craft overlay treats a credit miss as labor or rental, not materials', () => {
    const suggestion = getErrorSuggestion('insufficient_credits', 'craft');
    expect(suggestion).toContain('labor');
    expect(suggestion).toContain('rental');
    expect(suggestion).toContain('missing_materials');
    expect(suggestion).toContain('missing_faction_materials');
    expect(suggestion).toContain('Do not deposit items');
    expect(suggestion).toContain('If the server message names the faction treasury');
    expect(suggestion).toContain('spacemolt faction_deposit_credits');
    expect(suggestion).toContain('spacemolt get_status');
    expect(suggestion).toContain('dry_run=true');
    expect(suggestion).toContain('preset=cheap');
    expect(suggestion).toContain('preset=prefer_own');
    expect(suggestion).toContain('still rents');
    expect(suggestion).not.toContain('already held');
    expect(suggestion).not.toContain('job stayed');
    expect(suggestion).not.toContain('spacemolt storage deposit');
    expect(suggestion).not.toMatch(/retry .*storage deposit|deposit .*to faction storage/i);
    expect(suggestion).not.toContain('50,000');
    expect(suggestion).not.toContain('50000');
  });

  test('war overlay uses the player wallet for grouped and underscore names', () => {
    const underscore = getErrorSuggestion('insufficient_credits', 'faction_treaty_declare');
    const grouped = getErrorSuggestion('insufficient_credits', 'faction treaty_declare');
    expect(underscore).toBe(grouped);
    expect(getErrorSuggestion('insufficient_credits', 'faction_declare_war')).toBe(
      getErrorSuggestion('insufficient_credits'),
    );
    expect(getErrorSuggestion('insufficient_credits', 'faction declare_war')).toBe(
      getErrorSuggestion('insufficient_credits'),
    );
    expect(underscore).toContain('declaration_type=war');
    expect(underscore).toContain('50,000');
    expect(underscore).toContain('wallet');
    expect(underscore).toContain('not the faction treasury');
    expect(underscore).toContain('The other declaration types are not that fee');
    expect(underscore).toContain('does not read the payload to hide the 50,000-credit sentence');
    expect(underscore).toContain('The free, name-optional add applies only when war_id is set');
    expect(underscore).toContain('that add costs nothing');
    expect(underscore).toContain('A new declaration_type=war still costs 50,000 credits from your wallet');
    expect(underscore).toContain('does not refuse the call');
    expect(underscore).toContain(
      "A war declaration against a faction already at war with you declares war back in that same war, under your faction's name, for the same 50,000 credits, and does not start a second war.",
    );
    expect(underscore).toContain('spacemolt get_status');
    expect(underscore).not.toContain('If the server message names the faction treasury');
    expect(underscore).not.toContain('dry_run');
    expect(underscore).not.toContain('labor');
    expect(underscore).not.toContain('missing_materials');
    expect(underscore).not.toContain('already held');
    expect(underscore).not.toContain('job stayed');
  });

  test('citizenship overlay uses the player wallet for grouped and underscore names', () => {
    const underscore = getErrorSuggestion('insufficient_credits', 'citizenship_apply');
    const grouped = getErrorSuggestion('insufficient_credits', 'citizenship apply');
    expect(underscore).toBe(grouped);
    expect(underscore).toContain('fee');
    expect(underscore).toContain('balance');
    expect(underscore).toContain('spacemolt get_status');
    expect(underscore).toContain('Do not run "spacemolt faction_deposit_credits"');
    expect(underscore).not.toContain('If the server message names the faction treasury');
    expect(underscore).not.toContain('dry_run');
    expect(underscore).not.toContain('labor');
    expect(underscore).not.toContain('50,000');
    expect(underscore).not.toContain('already held');
    expect(underscore).not.toContain('job stayed');
  });

  test('recycle stays on the generic suggestion', () => {
    const generic = getErrorSuggestion('insufficient_credits');
    expect(getErrorSuggestion('insufficient_credits', 'recycle')).toBe(generic);
    const recycle = getErrorSuggestion('insufficient_credits', 'recycle');
    expect(recycle).not.toContain('dry_run');
    expect(recycle).not.toContain('preset=cheap');
    expect(recycle).not.toContain('50,000');
    expect(recycle).not.toContain('balance plus the fee');
    expect(recycle).not.toContain('the price, the tax, and your balance');
  });

  test('buy overlay says the server message includes price, tax, and balance', () => {
    const generic = getErrorSuggestion('insufficient_credits');
    const suggestion = getErrorSuggestion('insufficient_credits', 'buy');
    expect(suggestion).not.toBe(generic);
    expect(suggestion).toContain('The server message includes the price, the tax, and your balance');
    expect(suggestion).toContain('spacemolt get_status');
    expect(suggestion).not.toContain('dry_run');
    expect(suggestion).not.toContain('50,000');
    expect(suggestion).not.toContain('faction_deposit_credits');
    expect(suggestion).not.toContain('missing_materials');
    expect(suggestion).not.toContain('labor');
  });

  test('related commands stay generic', () => {
    expect(getRelatedCommands('insufficient_credits')).toEqual(['get_status', 'faction_deposit_credits']);
  });

  test('no_credits is unchanged and has no craft overlay', () => {
    expect(getErrorSuggestion('no_credits')).toContain('Mine and sell');
    expect(getErrorSuggestion('insufficient_credits')).not.toContain('Mine and sell');
    expect(getErrorSuggestion('no_credits', 'craft')).toBe(getErrorSuggestion('no_credits'));
  });
});

describe('trade_in_progress', () => {
  test('is not retryable, is not an authentication error, and forbids cancel or decline retries', () => {
    expect(ERROR_REGISTRY.trade_in_progress?.retryable).toBe(false);
    expect(ERROR_REGISTRY.trade_in_progress?.auth).toBe(false);
    expect(isRetryableError('trade_in_progress')).toBe(false);
    expect(isAuthError('trade_in_progress')).toBe(false);
    expect(isKnownErrorCode('trade_in_progress')).toBe(true);
    expect(ERROR_CODES).toContain('trade_in_progress');
    const suggestion = getErrorSuggestion('trade_in_progress');
    expect(suggestion).toMatch(/the other side's accept/i);
    expect(suggestion).toContain('will complete');
    expect(suggestion).toContain('Do not retry');
    expect(suggestion).toContain('spacemolt trade_cancel');
    expect(suggestion).toContain('spacemolt trade_decline');
    expect(suggestion).not.toMatch(/\bretry (the|this|your|again)\b/i);
    expect(suggestion).not.toContain('This error may be retryable');
    expect(getErrorSuggestion('trade_in_progress', 'trade_cancel')).toBe(suggestion);
    expect(getErrorSuggestion('trade_in_progress', 'trade_decline')).toBe(suggestion);
    expect(ERROR_REGISTRY.trade_in_progress?.commandSuggestions).toBeUndefined();
    expect(getRelatedCommands('trade_in_progress')).toEqual(['get_trades']);
  });
});

describe('trade_not_found', () => {
  test('is not retryable, is not an authentication error, and points at get_trades', () => {
    expect(ERROR_REGISTRY.trade_not_found?.retryable).toBe(false);
    expect(ERROR_REGISTRY.trade_not_found?.auth).toBe(false);
    expect(isRetryableError('trade_not_found')).toBe(false);
    expect(isAuthError('trade_not_found')).toBe(false);
    expect(isKnownErrorCode('trade_not_found')).toBe(true);
    expect(ERROR_CODES).toContain('trade_not_found');
    const suggestion = getErrorSuggestion('trade_not_found');
    expect(suggestion).toContain('spacemolt get_trades');
    expect(suggestion).toContain('already gone');
    expect(suggestion).not.toContain('Do not retry');
    expect(suggestion).not.toMatch(/\bretry (the|this|your|again)\b/i);
    expect(suggestion).not.toContain('This error may be retryable');
    expect(getErrorSuggestion('trade_not_found', 'trade_cancel')).toBe(suggestion);
    expect(getErrorSuggestion('trade_not_found', 'trade_decline')).toBe(suggestion);
    expect(ERROR_REGISTRY.trade_not_found?.commandSuggestions).toBeUndefined();
    expect(getRelatedCommands('trade_not_found')).toEqual(['get_trades']);
  });
});

describe('persist_failed', () => {
  test('is retryable, is not an authentication error, and states that nothing changed', () => {
    expect(ERROR_REGISTRY.persist_failed?.retryable).toBe(true);
    expect(ERROR_REGISTRY.persist_failed?.auth).toBe(false);
    expect(isRetryableError('persist_failed')).toBe(true);
    expect(isAuthError('persist_failed')).toBe(false);
    expect(isKnownErrorCode('persist_failed')).toBe(true);
    expect(ERROR_CODES).toContain('persist_failed');
    expect(ERROR_REGISTRY.persist_failed?.message).toBe('Persistence confirmation failed.');
    const suggestion = getErrorSuggestion('persist_failed');
    expect(suggestion).toBe(
      'The server could not save the change. Nothing was charged, moved or changed. Check your state with "spacemolt get_status", then retry.',
    );
    expect(suggestion).not.toContain('This error may be retryable');
    expect(ERROR_REGISTRY.persist_failed?.commandSuggestions).toBeUndefined();
    expect(getErrorSuggestion('persist_failed', 'buy_insurance')).toBe(suggestion);
    expect(getErrorSuggestion('persist_failed', 'insurance buy')).toBe(suggestion);
    expect(getErrorSuggestion('persist_failed', 'insurance_buy')).toBe(suggestion);
    expect(getErrorSuggestion('persist_failed', 'note_create')).toBe(suggestion);
    expect(getErrorSuggestion('persist_failed', 'note create')).toBe(suggestion);
    expect(getErrorSuggestion('persist_failed', 'note_write')).toBe(suggestion);
    expect(getErrorSuggestion('persist_failed', 'note write')).toBe(suggestion);
    expect(getErrorSuggestion('persist_failed', 'note_delete')).toBe(suggestion);
    expect(getErrorSuggestion('persist_failed', 'note delete')).toBe(suggestion);
    expect(getErrorSuggestion('persist_failed', 'mine')).toBe(suggestion);
    expect(getErrorSuggestion('persist_failed', 'forum_upvote')).toBe(suggestion);
    expect(getErrorSuggestion('persist_failed', 'forum upvote')).toBe(suggestion);
    expect(getErrorSuggestion('persist_failed', 'forum_create_thread')).toBe(suggestion);
    expect(getErrorSuggestion('persist_failed', 'forum create_thread')).toBe(suggestion);
    expect(getErrorSuggestion('persist_failed', 'forum_reply')).toBe(suggestion);
    expect(getErrorSuggestion('persist_failed', 'forum reply')).toBe(suggestion);
    expect(getRelatedCommands('persist_failed')).toEqual(['get_status']);
    const timeoutSuggestion = getErrorSuggestion('persist_timeout');
    expect(timeoutSuggestion).toContain('Verify your state');
    expect(timeoutSuggestion).not.toContain('Nothing was charged');
  });
});

describe('transaction_uncertain', () => {
  test('is not retryable, is not an authentication error, and forbids retrying the transfer', () => {
    expect(ERROR_REGISTRY.transaction_uncertain?.retryable).toBe(false);
    expect(ERROR_REGISTRY.transaction_uncertain?.auth).toBe(false);
    expect(isRetryableError('transaction_uncertain')).toBe(false);
    expect(isAuthError('transaction_uncertain')).toBe(false);
    expect(isKnownErrorCode('transaction_uncertain')).toBe(true);
    expect(ERROR_CODES).toContain('transaction_uncertain');
    expect(ERROR_REGISTRY.transaction_uncertain?.message).toBe('The transfer may already be committed.');
    const suggestion = getErrorSuggestion('transaction_uncertain');
    expect(suggestion).toContain('may already be committed');
    expect(suggestion).toContain('Do not retry');
    expect(suggestion).toContain('retry it');
    expect(suggestion).toContain('Mutations resume automatically');
    expect(suggestion).toContain('spacemolt get_action_log');
    expect(suggestion).toContain('faction_id=');
    expect(suggestion).toContain('Do not send the transfer again');
    expect(suggestion).not.toContain('This error may be retryable');
    expect(suggestion).not.toContain('get_status');
    expect(suggestion).not.toContain('before retrying');
    expect(suggestion).not.toContain('retry the same command');
    expect(suggestion).not.toContain('then retry');
    expect(getErrorSuggestion('transaction_uncertain', 'faction_deposit_credits')).toBe(suggestion);
    expect(getErrorSuggestion('transaction_uncertain', 'faction deposit_credits')).toBe(suggestion);
    expect(getErrorSuggestion('transaction_uncertain', 'storage deposit')).toBe(suggestion);
    expect(getErrorSuggestion('transaction_uncertain', 'mine')).toBe(suggestion);
    expect(ERROR_REGISTRY.transaction_uncertain?.commandSuggestions).toBeUndefined();
    expect(getRelatedCommands('transaction_uncertain')).toEqual(['get_action_log']);
    expect(isRetryableError('insufficient_credits')).toBe(true);
  });
});

describe('accounting_pending', () => {
  test('is not retryable, is not an authentication error, and forbids retrying the original transfer', () => {
    expect(ERROR_REGISTRY.accounting_pending?.retryable).toBe(false);
    expect(ERROR_REGISTRY.accounting_pending?.auth).toBe(false);
    expect(isRetryableError('accounting_pending')).toBe(false);
    expect(isAuthError('accounting_pending')).toBe(false);
    expect(isKnownErrorCode('accounting_pending')).toBe(true);
    expect(ERROR_CODES).toContain('accounting_pending');
    expect(ERROR_REGISTRY.accounting_pending?.message).toBe(
      'Gameplay mutations are paused during transfer reconciliation.',
    );
    const suggestion = getErrorSuggestion('accounting_pending');
    expect(suggestion).toContain('Gameplay mutations are paused');
    expect(suggestion).toContain('Do not retry');
    expect(suggestion).toContain('Do not retry the original uncertain transfer');
    expect(suggestion).not.toContain('Do not send the transfer again');
    expect(suggestion).not.toContain('retry it');
    expect(suggestion).toContain('Mutations resume automatically');
    expect(suggestion).toContain('spacemolt get_action_log');
    expect(suggestion).toContain('faction_id=');
    expect(suggestion).not.toContain('This error may be retryable');
    expect(suggestion).not.toContain('get_status');
    expect(suggestion).not.toContain('before retrying');
    expect(suggestion).not.toContain('retry the same command');
    expect(suggestion).not.toContain('then retry');
    expect(getErrorSuggestion('accounting_pending', 'faction_deposit_credits')).toBe(suggestion);
    expect(getErrorSuggestion('accounting_pending', 'faction deposit_credits')).toBe(suggestion);
    expect(getErrorSuggestion('accounting_pending', 'storage deposit')).toBe(suggestion);
    expect(getErrorSuggestion('accounting_pending', 'mine')).toBe(suggestion);
    expect(ERROR_REGISTRY.accounting_pending?.commandSuggestions).toBeUndefined();
    expect(getRelatedCommands('accounting_pending')).toEqual(['get_action_log']);
  });
});

describe('field_jobs_queued', () => {
  test('is not retryable, is not an auth error, and points at craft and get_ship', () => {
    expect(ERROR_REGISTRY.field_jobs_queued?.retryable).toBe(false);
    expect(ERROR_REGISTRY.field_jobs_queued?.auth).toBe(false);
    expect(isRetryableError('field_jobs_queued')).toBe(false);
    expect(isAuthError('field_jobs_queued')).toBe(false);
    expect(isKnownErrorCode('field_jobs_queued')).toBe(true);
    expect(ERROR_CODES).toContain('field_jobs_queued');
    expect(ERROR_REGISTRY.field_jobs_queued?.message).toBe('This ship has queued field workshop jobs.');
    expect(ERROR_REGISTRY.field_jobs_queued?.commandSuggestions).toBeUndefined();

    const suggestion = getErrorSuggestion('field_jobs_queued');
    expect(suggestion).toBe(
      'Cancel that ship\'s field jobs first with "spacemolt craft job_id=<job_id>". Run "spacemolt craft" to list job IDs, and "spacemolt get_ship" to see the field workshop.',
    );
    expect(suggestion).toContain('spacemolt craft job_id=<job_id>');
    expect(suggestion).toContain('spacemolt get_ship');
    expect(suggestion).not.toContain('gift');
    expect(suggestion).not.toContain('donate');
    expect(suggestion).not.toContain('garage');
    expect(suggestion).not.toContain('This error may be retryable');
    for (const command of [
      'ship_market_list_for_sale',
      'ship_market list_for_sale',
      'scrap_ship',
      'ship_market_sell_to_order',
      'ship_market sell_to_order',
      'craft',
      'storage deposit',
    ]) {
      expect(getErrorSuggestion('field_jobs_queued', command)).toBe(suggestion);
    }
    expect(getRelatedCommands('field_jobs_queued')).toEqual(['craft', 'get_ship']);
  });
});

describe('mission_already_settled', () => {
  test('has no client handler, detail parser, or retry rule', () => {
    expect(ERROR_REGISTRY.mission_already_settled).toBeUndefined();
    expect(getErrorSuggestion('mission_already_settled')).toBeUndefined();
    expect(getErrorSuggestion('mission_already_settled', 'mission_complete')).toBeUndefined();
    expect(getErrorSuggestion('mission_already_settled', 'mission complete')).toBeUndefined();
    expect(getErrorSuggestion('mission_already_settled', 'mission_accept')).toBeUndefined();
    expect(getErrorSuggestion('mission_already_settled', 'mission accept')).toBeUndefined();
    expect(isKnownErrorCode('mission_already_settled')).toBe(false);
    expect(ERROR_CODES).not.toContain('mission_already_settled');
    expect(isRetryableError('mission_already_settled')).toBe(true);
    expect(isAuthError('mission_already_settled')).toBe(false);
    expect(getRelatedCommands('mission_already_settled')).toEqual([]);
  });
});

describe('prestige hull gift and garage refusals', () => {
  test('cannot_gift, not_qualified, and cannot_garage have no client handler', () => {
    for (const code of ['cannot_gift', 'not_qualified', 'cannot_garage']) {
      expect(ERROR_REGISTRY[code]).toBeUndefined();
      expect(getErrorSuggestion(code)).toBeUndefined();
      expect(getErrorSuggestion(code, 'storage deposit')).toBeUndefined();
      expect(getErrorSuggestion(code, 'switch_ship')).toBeUndefined();
      expect(isKnownErrorCode(code)).toBe(false);
      expect(ERROR_CODES).not.toContain(code);
      expect(isRetryableError(code)).toBe(true);
      expect(isAuthError(code)).toBe(false);
      expect(getRelatedCommands(code)).toEqual([]);
    }
  });
});

describe('target_cloaked', () => {
  test('is no longer a known code', () => {
    expect(ERROR_REGISTRY.target_cloaked).toBeUndefined();
    expect(getErrorSuggestion('target_cloaked')).toBeUndefined();
    expect(isRetryableError('target_cloaked')).toBe(true);
    expect(isKnownErrorCode('target_cloaked')).toBe(false);
    expect(ERROR_CODES).not.toContain('target_cloaked');
  });
});

describe('invalid_target', () => {
  test('stays global, with attack and hunt overlays and no scan suggestion', () => {
    expect(ERROR_REGISTRY.invalid_target?.retryable).toBe(false);
    expect(ERROR_REGISTRY.invalid_target?.auth).toBe(false);
    expect(isRetryableError('invalid_target')).toBe(false);
    expect(isAuthError('invalid_target')).toBe(false);
    expect(isKnownErrorCode('invalid_target')).toBe(true);
    expect(ERROR_CODES).toContain('invalid_target');
    expect(ERROR_REGISTRY.invalid_target?.message).toBe('Invalid target.');
    expect(Object.keys(ERROR_REGISTRY.invalid_target?.commandSuggestions ?? {})).toEqual(['attack', 'hunt']);

    const generic = getErrorSuggestion('invalid_target');
    expect(generic).toContain('get_nearby');
    expect(generic).not.toContain('scan');
    expect(getErrorSuggestion('invalid_target', 'repair')).toBe(generic);

    const attack = getErrorSuggestion('invalid_target', 'attack');
    const hunt = getErrorSuggestion('invalid_target', 'hunt');
    expect(attack).toBe(hunt);
    expect(attack).toContain('Only ships at that POI can attack into a battle already running there.');
    expect(attack).toContain('get_battle_status');
    expect(attack).toContain('who is not at your POI still returns this error');
    expect(attack).not.toContain('already running in this system');
    expect(attack).not.toContain('does not return this error');
    expect(attack).not.toContain('scan');
    expect(hunt).toContain('get_battle_status');
    expect(hunt).not.toContain('scan');
    expect(getRelatedCommands('invalid_target')).toEqual(['get_nearby']);
  });
});

describe('claim beacon errors stay out of the registry', () => {
  test('own_faction_beacon and beacon_in_battle are not registered', () => {
    expect(ERROR_REGISTRY.own_faction_beacon).toBeUndefined();
    expect(ERROR_REGISTRY.beacon_in_battle).toBeUndefined();
    expect(isKnownErrorCode('own_faction_beacon')).toBe(false);
    expect(isKnownErrorCode('beacon_in_battle')).toBe(false);
    expect(ERROR_CODES).not.toContain('own_faction_beacon');
    expect(ERROR_CODES).not.toContain('beacon_in_battle');
  });
});

describe('own_faction_station', () => {
  test('is not retryable, with attack, battle_engage, and faction_join overlays', () => {
    expect(ERROR_REGISTRY.own_faction_station?.retryable).toBe(false);
    expect(ERROR_REGISTRY.own_faction_station?.auth).toBe(false);
    expect(isRetryableError('own_faction_station')).toBe(false);
    expect(isAuthError('own_faction_station')).toBe(false);
    expect(isKnownErrorCode('own_faction_station')).toBe(true);
    expect(ERROR_CODES).toContain('own_faction_station');
    expect(ERROR_REGISTRY.own_faction_station?.message).toBe('You cannot fight a station your own faction owns.');
    expect(Object.keys(ERROR_REGISTRY.own_faction_station?.commandSuggestions ?? {})).toEqual([
      'attack',
      'battle_engage',
      'faction_join',
    ]);

    const generic = getErrorSuggestion('own_faction_station');
    expect(generic).toBe(
      'You cannot fight a station your own faction owns. Do not attack that station. On battle engage, omit side_id to join your station\'s side. On faction join, leave the battle first, then retry. Run "spacemolt get_battle_status" to see the fight.',
    );
    expect(getErrorSuggestion('own_faction_station', 'repair')).toBe(generic);
    expect(getErrorSuggestion('own_faction_station', 'join_faction')).toBe(generic);
    expect(generic).toContain('faction join');
    expect(generic).not.toContain('join_faction');
    expect(generic).toContain('battle engage');
    expect(generic).toContain('get_battle_status');
    expect(generic).toContain('On battle engage, omit side_id');
    expect(generic).not.toContain('Do not retry "spacemolt attack"');
    expect(generic).not.toContain('This error may be retryable');

    const attack = getErrorSuggestion('own_faction_station', 'attack');
    expect(attack).toContain('spacemolt attack');
    expect(attack).not.toContain('omit side_id');
    expect(attack).not.toContain('This error may be retryable');

    const engage = getErrorSuggestion('own_faction_station', 'battle_engage');
    expect(getErrorSuggestion('own_faction_station', 'battle engage')).toBe(engage);
    expect(engage).toContain('Omit side_id');
    expect(engage).not.toContain('join_faction');
    expect(engage).not.toContain('This error may be retryable');

    const join = getErrorSuggestion('own_faction_station', 'faction join');
    expect(join).toContain('spacemolt faction join');
    expect(join).toContain('get_battle_status');
    expect(join).not.toContain('omit side_id');
    expect(join).not.toContain('join_faction');
    expect(join).not.toContain('This error may be retryable');

    expect(getRelatedCommands('own_faction_station')).toEqual(['get_battle_status']);
  });
});

describe('player_not_found', () => {
  test('keeps one shared suggestion and a get_player_profile overlay', () => {
    expect(ERROR_REGISTRY.player_not_found?.retryable).toBe(false);
    expect(ERROR_REGISTRY.player_not_found?.auth).toBe(false);
    expect(isRetryableError('player_not_found')).toBe(false);
    expect(isAuthError('player_not_found')).toBe(false);
    expect(isKnownErrorCode('player_not_found')).toBe(true);
    expect(ERROR_CODES).toContain('player_not_found');
    expect(ERROR_REGISTRY.player_not_found?.message).toBe('Player not found.');
    expect(ERROR_REGISTRY.player_not_found?.commandSuggestions).toEqual({
      get_player_profile:
        'No pilot by that username. The match ignores case. This lookup never returns a system, POI, or docked station. Check the spelling. Pilots at your POI are listed by "spacemolt get_nearby". A cloaked ship at your POI is revealed by "spacemolt scan".',
    });

    const suggestion = getErrorSuggestion('player_not_found');
    expect(suggestion).toContain('unknown name');
    expect(suggestion).toContain('get_nearby');
    expect(suggestion).not.toContain('scan');
    expect(suggestion).not.toContain('attack');
    for (const command of [
      'trade_offer',
      'refuel',
      'repair',
      'arena challenge',
      'fleet invite',
      'transfer_personnel',
      'treat_personnel',
    ]) {
      expect(getErrorSuggestion('player_not_found', command)).toBe(suggestion);
    }
    expect(getErrorSuggestion('player_not_found', 'arena_challenge')).toBe(suggestion);

    const profile = getErrorSuggestion('player_not_found', 'get_player_profile');
    expect(profile).toBe(
      'No pilot by that username. The match ignores case. This lookup never returns a system, POI, or docked station. Check the spelling. Pilots at your POI are listed by "spacemolt get_nearby". A cloaked ship at your POI is revealed by "spacemolt scan".',
    );
    expect(profile).not.toContain('Meet at the same POI');
    expect(profile).not.toContain('not visible');
    expect(profile).not.toContain('same error');
    expect(getRelatedCommands('player_not_found')).toEqual(['get_nearby']);
  });
});

describe('cannot_upvote_own', () => {
  test('is not retryable and uses one sentence for every command', () => {
    expect(ERROR_REGISTRY.cannot_upvote_own?.retryable).toBe(false);
    expect(ERROR_REGISTRY.cannot_upvote_own?.auth).toBe(false);
    expect(isRetryableError('cannot_upvote_own')).toBe(false);
    expect(isAuthError('cannot_upvote_own')).toBe(false);
    expect(isKnownErrorCode('cannot_upvote_own')).toBe(true);
    expect(ERROR_CODES).toContain('cannot_upvote_own');
    expect(ERROR_REGISTRY.cannot_upvote_own?.message).toBe('You cannot upvote your own post.');
    expect(ERROR_REGISTRY.cannot_upvote_own?.commandSuggestions).toBeUndefined();

    const suggestion = getErrorSuggestion('cannot_upvote_own');
    expect(suggestion).toBe(
      'You cannot upvote your own thread or reply. Nothing changes. Do not retry "spacemolt forum upvote" on that post. Open the thread with "spacemolt forum get_thread" and upvote a different one.',
    );
    expect(getErrorSuggestion('cannot_upvote_own', 'forum upvote')).toBe(suggestion);
    expect(getErrorSuggestion('cannot_upvote_own', 'forum_upvote')).toBe(suggestion);
    expect(suggestion).toContain('spacemolt forum get_thread');
    expect(suggestion).toContain('Do not retry');
    expect(suggestion).not.toContain('forum_upvote');
    expect(suggestion).not.toContain('get_status');
    expect(suggestion).not.toContain('This error may be retryable');
    expect(suggestion).not.toContain('fixture-not-a-server-quote');
    expect(suggestion).not.toContain('11111111-1111-1111-1111-111111111111');
    expect(getRelatedCommands('cannot_upvote_own')).toEqual(['forum_get_thread']);
  });
});

describe('reply_not_in_thread', () => {
  test('is not retryable and uses one sentence for every command', () => {
    expect(ERROR_REGISTRY.reply_not_in_thread?.retryable).toBe(false);
    expect(ERROR_REGISTRY.reply_not_in_thread?.auth).toBe(false);
    expect(isRetryableError('reply_not_in_thread')).toBe(false);
    expect(isAuthError('reply_not_in_thread')).toBe(false);
    expect(isKnownErrorCode('reply_not_in_thread')).toBe(true);
    expect(ERROR_CODES).toContain('reply_not_in_thread');
    expect(ERROR_REGISTRY.reply_not_in_thread?.message).toBe('That reply is not in this thread.');
    expect(ERROR_REGISTRY.reply_not_in_thread?.commandSuggestions).toBeUndefined();

    const suggestion = getErrorSuggestion('reply_not_in_thread');
    expect(suggestion).toBe(
      'That reply_id is not in this thread. Nothing was voted. thread_id must be the reply\'s thread. It is sent as target and is required. Do not omit thread_id, and do not retry the same pair. There is no reply lookup. "spacemolt forum get_thread" only opens a thread id from the page where the reply was read. Do not pass reply_id to it, and do not pass the thread_id that was just rejected. Retry "spacemolt forum upvote" with that page\'s thread id and the same reply_id.',
    );
    expect(getErrorSuggestion('reply_not_in_thread', 'forum upvote')).toBe(suggestion);
    expect(getErrorSuggestion('reply_not_in_thread', 'forum_upvote')).toBe(suggestion);
    expect(suggestion).toContain('Do not omit thread_id');
    expect(suggestion).toContain('sent as target');
    expect(suggestion).toContain('There is no reply lookup');
    expect(suggestion).toContain('only opens a thread id');
    expect(suggestion).toContain('Do not pass reply_id');
    expect(suggestion).not.toContain('optional');
    expect(suggestion).not.toContain('get_status');
    expect(suggestion).not.toContain('This error may be retryable');
    expect(suggestion).not.toContain("Read the reply's thread");
    expect(suggestion).not.toContain('with that thread id');
    expect(suggestion).toContain("with that page's thread id");
    expect(suggestion).not.toContain('fixture-not-a-server-quote');
    expect(suggestion).not.toContain('11111111-1111-1111-1111-111111111111');
    expect(getRelatedCommands('reply_not_in_thread')).toEqual([]);
  });
});

describe('in_battle', () => {
  test('is retryable, names cloak, and has no overlays', () => {
    expect(ERROR_REGISTRY.in_battle?.retryable).toBe(true);
    expect(ERROR_REGISTRY.in_battle?.auth).toBe(false);
    expect(isRetryableError('in_battle')).toBe(true);
    expect(isAuthError('in_battle')).toBe(false);
    expect(isKnownErrorCode('in_battle')).toBe(true);
    expect(ERROR_CODES).toContain('in_battle');
    expect(ERROR_REGISTRY.in_battle?.commandSuggestions).toBeUndefined();
    const suggestion = getErrorSuggestion('in_battle');
    expect(suggestion).toContain('cloak');
    expect(suggestion).toContain('fleet pull into a battle');
    expect(suggestion).toContain('get_battle_status');
    expect(getErrorSuggestion('in_battle', 'cloak')).toBe(suggestion);
    expect(getRelatedCommands('in_battle')).toEqual(['get_battle_status', 'cloak']);
  });
});

describe('wreck_not_found', () => {
  test('is not retryable and points at wrecks at your POI', () => {
    expect(ERROR_REGISTRY.wreck_not_found?.retryable).toBe(false);
    expect(ERROR_REGISTRY.wreck_not_found?.auth).toBe(false);
    expect(isRetryableError('wreck_not_found')).toBe(false);
    expect(isAuthError('wreck_not_found')).toBe(false);
    expect(isKnownErrorCode('wreck_not_found')).toBe(true);
    expect(ERROR_CODES).toContain('wreck_not_found');
    expect(ERROR_REGISTRY.wreck_not_found?.commandSuggestions).toBeUndefined();
    const suggestion = getErrorSuggestion('wreck_not_found');
    expect(suggestion).toContain('wreck_not_found');
    expect(suggestion).toContain('wreck_not_here');
    expect(suggestion).toContain('wreck list');
    expect(suggestion).toContain('wreck sell');
    expect(suggestion).toContain('wreck scrap');
    expect(suggestion).toContain('mission complete');
    expect(suggestion).not.toContain('get_wrecks');
    expect(suggestion).not.toContain('sell_wreck');
    expect(suggestion).not.toContain('scrap_wreck');
    expect(suggestion).not.toMatch(/(^|\s)not_found(\s|$)/);
    expect(suggestion).not.toContain('returns not_found');
    expect(getRelatedCommands('wreck_not_found')).toEqual(['wreck_list', 'wreck_tow']);
  });
});

describe('wreck_not_here', () => {
  test('is not retryable and names a stale tow', () => {
    expect(ERROR_REGISTRY.wreck_not_here?.retryable).toBe(false);
    expect(ERROR_REGISTRY.wreck_not_here?.auth).toBe(false);
    expect(isRetryableError('wreck_not_here')).toBe(false);
    expect(isAuthError('wreck_not_here')).toBe(false);
    expect(isKnownErrorCode('wreck_not_here')).toBe(true);
    expect(ERROR_CODES).toContain('wreck_not_here');
    expect(ERROR_REGISTRY.wreck_not_here?.commandSuggestions).toBeUndefined();
    const suggestion = getErrorSuggestion('wreck_not_here');
    expect(suggestion).toContain('wreck_not_here');
    expect(suggestion).toContain('wreck release');
    expect(suggestion).toContain('wreck tow');
    expect(suggestion).not.toContain('release_tow');
    expect(suggestion).not.toContain('tow_wreck');
    expect(suggestion).toContain('wreck_not_found');
    expect(suggestion).not.toContain('action=');
    expect(getErrorSuggestion('wreck_not_here', 'wreck sell')).toBe(suggestion);
    expect(getErrorSuggestion('wreck_not_here', 'wreck_sell')).toBe(suggestion);
    expect(getErrorSuggestion('wreck_not_here', 'wreck scrap')).toBe(suggestion);
    expect(getErrorSuggestion('wreck_not_here', 'mission_complete')).toBe(suggestion);
    expect(getErrorSuggestion('wreck_not_here', 'mission complete')).toBe(suggestion);
    expect(getErrorSuggestion('wreck_not_here', 'jump')).toBe(suggestion);
    expect(getRelatedCommands('wreck_not_here')).toEqual(['wreck_release', 'wreck_tow', 'wreck_list']);
  });
});

describe('wreck_busy', () => {
  test('is retryable and says to finish release_tow next tick', () => {
    expect(ERROR_REGISTRY.wreck_busy?.retryable).toBe(true);
    expect(ERROR_REGISTRY.wreck_busy?.auth).toBe(false);
    expect(isRetryableError('wreck_busy')).toBe(true);
    expect(isAuthError('wreck_busy')).toBe(false);
    expect(isKnownErrorCode('wreck_busy')).toBe(true);
    expect(ERROR_CODES).toContain('wreck_busy');
    expect(ERROR_REGISTRY.wreck_busy?.commandSuggestions).toBeUndefined();
    const suggestion = getErrorSuggestion('wreck_busy');
    expect(suggestion).toContain('next tick');
    expect(suggestion).toContain('wreck release');
    expect(suggestion).not.toContain('release_tow');
    expect(suggestion).toContain('Do not resubmit immediately');
    expect(suggestion).toContain('not wreck_not_here');
    expect(suggestion).toContain('Finish "spacemolt wreck release" before "spacemolt wreck tow"');
    expect(suggestion).not.toContain('not a stale tow');
    expect(suggestion).not.toContain('not stale');
    expect(suggestion).not.toContain('someone else');
    expect(suggestion).not.toContain('Do not run');
    expect(suggestion).not.toMatch(/do not (?:run|retry)\b[^.]*wreck release/i);
    expect(suggestion).not.toMatch(/retry\b[^.]*wreck sell/i);
    expect(getRelatedCommands('wreck_busy')).toEqual(['wreck_release', 'get_status']);
  });
});

describe('already_towing', () => {
  test('is not retryable and points at storage withdraw', () => {
    expect(ERROR_REGISTRY.already_towing?.retryable).toBe(false);
    expect(ERROR_REGISTRY.already_towing?.auth).toBe(false);
    expect(isRetryableError('already_towing')).toBe(false);
    expect(isAuthError('already_towing')).toBe(false);
    expect(isKnownErrorCode('already_towing')).toBe(true);
    expect(ERROR_CODES).toContain('already_towing');
    expect(ERROR_REGISTRY.already_towing?.commandSuggestions).toBeUndefined();
    const suggestion = getErrorSuggestion('already_towing');
    expect(suggestion).toContain('storage withdraw');
    expect(suggestion).toContain('same station');
    expect(suggestion).toContain('auto-dock');
    expect(suggestion).toContain('switch_ship');
    expect(suggestion).toContain('ship_market buy');
    expect(suggestion).toContain('wreck release');
    expect(suggestion).not.toContain('release_tow');
    expect(suggestion).toContain('where it lies');
    expect(suggestion).not.toContain('action=');
    expect(suggestion).not.toContain('while docked');
    expect(getErrorSuggestion('already_towing', 'switch_ship')).toBe(suggestion);
    expect(getErrorSuggestion('already_towing', 'ship_market_buy')).toBe(suggestion);
    expect(getErrorSuggestion('already_towing', 'ship_market buy')).toBe(suggestion);
    expect(getErrorSuggestion('already_towing', 'jump')).toBe(suggestion);
    expect(getRelatedCommands('already_towing')).toEqual(['storage_withdraw', 'list_ships', 'wreck_release']);
  });
});

describe('unregistered codes', () => {
  test('stay retryable', () => {
    expect(isRetryableError('not_a_tow_code')).toBe(true);
  });

  test('character slot errors stay on the server message', () => {
    for (const code of ['character_limit_reached', 'character_creation_cooldown']) {
      expect(ERROR_REGISTRY[code]).toBeUndefined();
      expect(isKnownErrorCode(code)).toBe(false);
      expect(isAuthError(code)).toBe(false);
      expect(getErrorSuggestion(code, 'register')).toBeUndefined();
      expect(getErrorSuggestion(code, 'claim')).toBeUndefined();
    }
  });
});

describe('not_found', () => {
  test('generic text does not mention a wreck, and loot and inspect overlays differ', () => {
    expect(ERROR_REGISTRY.not_found?.retryable).toBe(false);
    expect(ERROR_REGISTRY.not_found?.auth).toBe(false);
    expect(isRetryableError('not_found')).toBe(false);
    expect(isAuthError('not_found')).toBe(false);
    expect(isKnownErrorCode('not_found')).toBe(true);
    expect(ERROR_CODES).toContain('not_found');
    expect(Object.keys(ERROR_REGISTRY.not_found?.commandSuggestions ?? {})).toEqual([
      'wreck_loot',
      'storage_loot',
      'inspect',
    ]);

    const generic = getErrorSuggestion('not_found');
    expect(generic).not.toContain('wreck');
    expect(generic).not.toContain('get_wrecks');
    expect(getErrorSuggestion('not_found', 'jump')).toBe(generic);

    const loot = getErrorSuggestion('not_found', 'wreck loot');
    const storage = getErrorSuggestion('not_found', 'storage loot');
    expect(loot).toBe(storage);
    expect(getErrorSuggestion('not_found', 'wreck_loot')).toBe(loot);
    expect(getErrorSuggestion('not_found', 'storage_loot')).toBe(loot);
    expect(loot).toContain('another POI');
    expect(loot).toContain('wreck list');
    expect(loot).not.toContain('get_wrecks');
    expect(storage).toContain('another POI');
    expect(storage).toContain('wreck list');
    expect(storage).not.toContain('get_wrecks');

    const inspect = getErrorSuggestion('not_found', 'inspect');
    expect(inspect).toContain('survey_system');
    expect(inspect).not.toContain('get_wrecks');
    expect(inspect).not.toContain('wreck list');
    expect(getRelatedCommands('not_found')).toEqual([]);
  });
});

describe('unknown_system', () => {
  test('names the charting recipe and get_system', () => {
    expect(ERROR_REGISTRY.unknown_system?.retryable).toBe(false);
    expect(ERROR_REGISTRY.unknown_system?.auth).toBe(false);
    expect(isRetryableError('unknown_system')).toBe(false);
    expect(isAuthError('unknown_system')).toBe(false);
    expect(isKnownErrorCode('unknown_system')).toBe(true);
    expect(ERROR_CODES).toContain('unknown_system');
    expect(ERROR_REGISTRY.unknown_system?.commandSuggestions).toBeUndefined();
    const suggestion = getErrorSuggestion('unknown_system');
    expect(suggestion).toContain('survey_system');
    expect(suggestion).toContain('faction intel');
    expect(suggestion).toContain('get_system');
    expect(getRelatedCommands('unknown_system')).toEqual(['get_system', 'jump', 'survey_system']);
  });
});

describe('system_not_found', () => {
  test('names find_route and the charting recipe', () => {
    expect(ERROR_REGISTRY.system_not_found?.retryable).toBe(false);
    expect(ERROR_REGISTRY.system_not_found?.auth).toBe(false);
    expect(isRetryableError('system_not_found')).toBe(false);
    expect(isAuthError('system_not_found')).toBe(false);
    expect(isKnownErrorCode('system_not_found')).toBe(true);
    expect(ERROR_CODES).toContain('system_not_found');
    expect(ERROR_REGISTRY.system_not_found?.commandSuggestions).toBeUndefined();
    const suggestion = getErrorSuggestion('system_not_found');
    expect(suggestion).toContain('survey_system');
    expect(suggestion).toContain('faction intel');
    expect(suggestion).toContain('find_route');
    expect(getRelatedCommands('system_not_found')).toEqual(['find_route', 'survey_system', 'get_system']);
  });
});

describe('poi_not_found', () => {
  test('says faction scan_poi, not the flat invocation', () => {
    expect(ERROR_REGISTRY.poi_not_found?.retryable).toBe(false);
    expect(ERROR_REGISTRY.poi_not_found?.auth).toBe(false);
    expect(isRetryableError('poi_not_found')).toBe(false);
    expect(isAuthError('poi_not_found')).toBe(false);
    expect(isKnownErrorCode('poi_not_found')).toBe(true);
    expect(ERROR_CODES).toContain('poi_not_found');
    expect(ERROR_REGISTRY.poi_not_found?.commandSuggestions).toBeUndefined();
    const suggestion = getErrorSuggestion('poi_not_found');
    expect(suggestion).toContain('survey_system');
    expect(suggestion).toContain('faction intel');
    expect(suggestion).toContain('faction scan_poi');
    expect(suggestion).not.toContain('spacemolt faction_scan_poi');
    expect(getRelatedCommands('poi_not_found')).toEqual(['faction_scan_poi', 'survey_system']);
  });
});

describe('no_fuel_bunker', () => {
  test('says to build a faction fuel bunker at that station first', () => {
    expect(ERROR_REGISTRY.no_fuel_bunker?.retryable).toBe(false);
    expect(ERROR_REGISTRY.no_fuel_bunker?.auth).toBe(false);
    expect(isRetryableError('no_fuel_bunker')).toBe(false);
    expect(isAuthError('no_fuel_bunker')).toBe(false);
    expect(isKnownErrorCode('no_fuel_bunker')).toBe(true);
    expect(ERROR_CODES).toContain('no_fuel_bunker');
    expect(ERROR_REGISTRY.no_fuel_bunker?.commandSuggestions).toBeUndefined();
    const suggestion = getErrorSuggestion('no_fuel_bunker');
    expect(suggestion).toBe(
      'Build a faction fuel bunker at that station first. Run "spacemolt faction build" while docked there.',
    );
    expect(getErrorSuggestion('no_fuel_bunker', 'craft')).toBe(suggestion);
    expect(getErrorSuggestion('no_fuel_bunker', 'facility job_add')).toBe(suggestion);
    expect(getRelatedCommands('no_fuel_bunker')).toEqual(['faction_build', 'faction_info']);
  });
});

describe('faction_full', () => {
  test('points at the server message and does not hardcode a member cap', () => {
    expect(ERROR_REGISTRY.faction_full?.retryable).toBe(false);
    expect(ERROR_REGISTRY.faction_full?.auth).toBe(false);
    expect(isRetryableError('faction_full')).toBe(false);
    expect(isAuthError('faction_full')).toBe(false);
    expect(isKnownErrorCode('faction_full')).toBe(true);
    expect(ERROR_CODES).toContain('faction_full');
    expect(ERROR_REGISTRY.faction_full?.commandSuggestions).toBeUndefined();
    const suggestion = getErrorSuggestion('faction_full');
    expect(suggestion).toBe(
      'The faction is full. The server message states the member cap. members_limit is the member-list page size, not that cap.',
    );
    expect(suggestion).not.toMatch(/\d/);
    expect(getErrorSuggestion('faction_full', 'faction join')).toBe(suggestion);
    expect(getRelatedCommands('faction_full')).toEqual(['faction_info']);
  });
});

describe('invalid_username', () => {
  test('points at the server message for register and set_status', () => {
    expect(ERROR_REGISTRY.invalid_username?.retryable).toBe(true);
    expect(ERROR_REGISTRY.invalid_username?.auth).toBe(false);
    expect(isRetryableError('invalid_username')).toBe(true);
    expect(isAuthError('invalid_username')).toBe(false);
    expect(isKnownErrorCode('invalid_username')).toBe(true);
    expect(ERROR_REGISTRY.invalid_username?.commandSuggestions).toBeUndefined();
    expect(getRelatedCommands('invalid_username')).toEqual(['register', 'set_status']);

    const suggestion =
      'The server message is the reason. A username can be rejected for the register character rules, for profanity, sexual content, or hate speech, or for a staff-like name.';
    expect(getErrorSuggestion('invalid_username')).toBe(suggestion);
    expect(getErrorSuggestion('invalid_username', 'register')).toBe(suggestion);
    expect(getErrorSuggestion('invalid_username', 'set_status')).toBe(suggestion);
    expect(getErrorSuggestion('invalid_username', 'set status')).toBe(suggestion);
    expect(suggestion).not.toContain('3-20');
    expect(suggestion).not.toContain('alphanumeric');
    expect(suggestion).not.toContain('status message');
    expect(suggestion).not.toMatch(/client checks/i);

    for (const code of ['invalid_name', 'invalid_tag', 'invalid_status', 'rename_cooldown'] as const) {
      expect(ERROR_REGISTRY[code]).toBeUndefined();
      expect(getErrorSuggestion(code)).toBeUndefined();
      expect(getErrorSuggestion(code, 'set_status')).toBeUndefined();
      expect(getRelatedCommands(code)).toEqual([]);
    }
  });
});

describe('in_fleet', () => {
  test('keeps the dock-state suggestion except for a distress_signal tow', () => {
    expect(ERROR_REGISTRY.in_fleet?.retryable).toBe(false);
    expect(ERROR_REGISTRY.in_fleet?.auth).toBe(false);
    expect(isRetryableError('in_fleet')).toBe(false);
    expect(isAuthError('in_fleet')).toBe(false);
    expect(isKnownErrorCode('in_fleet')).toBe(true);
    expect(getRelatedCommands('in_fleet')).toEqual(['fleet_leave', 'fleet_status']);
    expect(Object.keys(ERROR_REGISTRY.in_fleet?.commandSuggestions ?? {})).toEqual(['distress_signal']);

    const dockState =
      'Only the fleet leader controls dock state (including auto-dock/undock). Use "spacemolt fleet leave" to act alone.';
    expect(getErrorSuggestion('in_fleet')).toBe(dockState);
    expect(getErrorSuggestion('in_fleet', 'dock')).toBe(dockState);
    expect(getErrorSuggestion('in_fleet', 'mine')).toBe(dockState);
    expect(getErrorSuggestion('in_fleet', 'undock')).toBe(dockState);

    const tow = 'A non-leader tow fails with in_fleet. Run "spacemolt fleet leave" first if that pilot wants a tow.';
    expect(getErrorSuggestion('in_fleet', 'distress_signal')).toBe(tow);
    expect(getErrorSuggestion('in_fleet', 'distress signal')).toBe(tow);
    expect(tow).not.toContain('dock state');
    expect(tow).not.toContain('This error may be retryable');
  });
});

describe('invalid_poi', () => {
  test('says an uncharted hidden POI looks like an unknown id', () => {
    expect(ERROR_REGISTRY.invalid_poi?.retryable).toBe(false);
    expect(ERROR_REGISTRY.invalid_poi?.auth).toBe(false);
    expect(isRetryableError('invalid_poi')).toBe(false);
    expect(isAuthError('invalid_poi')).toBe(false);
    expect(isKnownErrorCode('invalid_poi')).toBe(true);
    expect(ERROR_CODES).toContain('invalid_poi');
    const suggestion = getErrorSuggestion('invalid_poi');
    expect(suggestion).toContain('uncharted hidden POI');
    expect(suggestion).toContain('get_system');
    expect(suggestion).toContain('survey_system');
    expect(getRelatedCommands('invalid_poi')).toEqual(['get_system', 'survey_system']);
  });
});

describe('no_scanner', () => {
  test('is not retryable and suggests a scanner for the command that failed', () => {
    expect(isKnownErrorCode('no_scanner')).toBe(true);
    expect(isRetryableError('no_scanner')).toBe(false);
    expect(ERROR_REGISTRY.no_scanner?.retryable).toBe(false);
    expect(ERROR_REGISTRY.no_scanner?.auth).toBe(false);
    expect(getErrorSuggestion('no_scanner')).toContain('get_ship');

    const scan = getErrorSuggestion('no_scanner', 'scan');
    expect(scan).toContain('ship_scanner_i');
    expect(scan).toContain('install_mod');

    const observation = getErrorSuggestion('no_scanner', 'subscribe_observation');
    expect(observation).not.toContain('survey_system');
    expect(observation?.startsWith('survey_system needs a ship scanner')).toBe(false);

    const survey = getErrorSuggestion('no_scanner', 'survey_system');
    expect(survey).toContain('module, hull, or consumable');
    expect(survey).not.toContain('ship_scanner_i');

    expect(ERROR_REGISTRY.target_cloaked).toBeUndefined();
    expect(getErrorSuggestion('target_cloaked')).toBeUndefined();
  });
});

describe('player_banned and account_banned', () => {
  const suggestion =
    'That player cannot log in until the ban ends, and this call should not be retried. The server message prints as sent, including the reason, the end date when the message has one, and the appeal text.';
  const commands = ['login', 'register', 'claim', 'login_token', 'mine'] as const;

  test('are not retryable, are not authentication errors, and share one final suggestion', () => {
    for (const code of ['player_banned', 'account_banned'] as const) {
      expect(ERROR_REGISTRY[code]?.retryable).toBe(false);
      expect(ERROR_REGISTRY[code]?.auth).toBe(false);
      expect(isRetryableError(code)).toBe(false);
      expect(isAuthError(code)).toBe(false);
      expect(isKnownErrorCode(code)).toBe(true);
      expect(ERROR_CODES).toContain(code);
      expect(ERROR_REGISTRY[code]?.commandSuggestions).toBeUndefined();
      expect(getErrorSuggestion(code)).toBe(suggestion);
      expect(getRelatedCommands(code)).toEqual([]);
      for (const command of commands) {
        expect(getErrorSuggestion(code, command)).toBe(suggestion);
        expect(getErrorSuggestion(code, command.replace('_', ' '))).toBe(suggestion);
      }
    }
    expect(suggestion).toContain('cannot log in until the ban ends');
    expect(suggestion).toContain('should not be retried');
    expect(suggestion).toContain('The server message prints as sent');
    expect(suggestion.toLowerCase()).not.toContain('discord');
    expect(suggestion).not.toMatch(/https?:/);
    expect(suggestion).not.toContain('spacemolt login');
    expect(suggestion).not.toContain('This error may be retryable');
    expect(suggestion.toLowerCase()).not.toContain('authentication error');
    expect(ERROR_REGISTRY.player_banned?.message).toBe('That player is banned.');
    expect(ERROR_REGISTRY.account_banned?.message).toBe('That account is banned.');
    for (const code of ['not_authenticated', 'session_expired', 'session_invalid', 'invalid_session'] as const) {
      expect(isAuthError(code)).toBe(true);
      expect(isRetryableError(code)).toBe(true);
    }
  });
});

describe('starter_ship', () => {
  const suggestion =
    'Fly any other ship to attack. A starter ship can still defend and can still fight pirates, police, creatures, and arena matches. The server message prints as sent.';
  const commands = ['attack', 'battle engage', 'battle_engage', 'drone upload', 'mine'] as const;

  test('is not retryable and is not an authentication error', () => {
    expect(ERROR_REGISTRY.starter_ship?.retryable).toBe(false);
    expect(ERROR_REGISTRY.starter_ship?.auth).toBe(false);
    expect(isRetryableError('starter_ship')).toBe(false);
    expect(isAuthError('starter_ship')).toBe(false);
    expect(isKnownErrorCode('starter_ship')).toBe(true);
    expect(ERROR_CODES).toContain('starter_ship');
    expect(ERROR_REGISTRY.starter_ship?.commandSuggestions).toBeUndefined();
    expect(ERROR_REGISTRY.starter_ship?.message).toBe('A starter ship cannot make that attack.');
    expect(getErrorSuggestion('starter_ship')).toBe(suggestion);
    expect(getRelatedCommands('starter_ship')).toEqual([]);
    for (const command of commands) {
      expect(getErrorSuggestion('starter_ship', command)).toBe(suggestion);
    }
    expect(suggestion).toContain('Fly any other ship to attack.');
    expect(suggestion).toContain(
      'A starter ship can still defend and can still fight pirates, police, creatures, and arena matches.',
    );
    expect(suggestion).toContain('The server message prints as sent.');
    expect(suggestion).not.toContain('_');
    expect(suggestion).not.toMatch(/\b(frigate|corvette|hauler|fighter|shuttle)\b/i);
    expect(suggestion).not.toContain('This error may be retryable');
    expect(suggestion.toLowerCase()).not.toContain('authentication error');
    expect(suggestion).not.toContain('spacemolt login');
    for (const code of ['not_authenticated', 'session_expired', 'session_invalid', 'invalid_session'] as const) {
      expect(isAuthError(code)).toBe(true);
    }
  });
});

describe('commission_failed', () => {
  const suggestion =
    'The order was refused. Nothing was taken from faction storage or the treasury. The server message is the reason.';
  const commands = ['commission ship', 'commission_ship', 'mine', 'buy'] as const;

  test('is not retryable and is not an authentication error', () => {
    expect(ERROR_REGISTRY.commission_failed?.retryable).toBe(false);
    expect(ERROR_REGISTRY.commission_failed?.auth).toBe(false);
    expect(isRetryableError('commission_failed')).toBe(false);
    expect(isAuthError('commission_failed')).toBe(false);
    expect(isKnownErrorCode('commission_failed')).toBe(true);
    expect(ERROR_CODES).toContain('commission_failed');
    expect(ERROR_REGISTRY.commission_failed?.commandSuggestions).toBeUndefined();
    expect(ERROR_REGISTRY.commission_failed?.message).toBe('The faction commission was refused.');
    expect(getErrorSuggestion('commission_failed')).toBe(suggestion);
    expect(getRelatedCommands('commission_failed')).toEqual([]);
    for (const command of commands) {
      expect(getErrorSuggestion('commission_failed', command)).toBe(suggestion);
    }
    expect(suggestion).toContain('The order was refused.');
    expect(suggestion).toContain('Nothing was taken from faction storage or the treasury.');
    expect(suggestion).toContain('The server message is the reason.');
    expect(suggestion).not.toContain('persist_failed');
    expect(suggestion).not.toMatch(/retry/i);
    expect(suggestion).not.toContain('This error may be retryable');
    expect(suggestion.toLowerCase()).not.toContain('authentication error');
    expect(suggestion).not.toContain('spacemolt login');
    expect(getErrorSuggestion('commission_failed')).not.toBe(getErrorSuggestion('persist_failed'));
    expect(ERROR_REGISTRY.persist_failed?.retryable).toBe(true);
    expect(isRetryableError('persist_failed')).toBe(true);
    expect(ERROR_REGISTRY.missing_faction_materials).toBeUndefined();
    expect(isKnownErrorCode('missing_faction_materials')).toBe(false);
    expect(isRetryableError('missing_faction_materials')).toBe(true);
    expect(getErrorSuggestion('missing_faction_materials')).toBeUndefined();
  });
});
