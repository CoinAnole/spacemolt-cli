import { expect, test } from 'bun:test';
import type { GlobalOptions } from '../types.ts';
import {
  arenaAcceptDetails,
  arenaAcceptFixture,
  arenaCancelFixture,
  arenaChallengeFixture,
  arenaChallengesBriefingVariantsFixture,
  arenaChallengesEmptyFixture,
  arenaChallengesFixture,
  arenaChallengesObjectivesFixture,
  arenaChallengesTravelFixture,
  arenaDeclineFixture,
  arenaFightDetails,
  arenaFightFixture,
  arenaFightObjectiveFixture,
  arenaStatusIdleFixture,
  arenaStatusInBattleFixture,
  arenaStatusIncomingFixture,
  arenaStatusMatchDeadlineFixture,
  arenaStatusMatchFixture,
  arenaStatusMatchLastSideFixture,
  sixteenTrialMidSeries,
  trialDef,
} from './arena.fixtures.ts';
import {
  arenaStatLines,
  asTrialStart,
  battleLabels,
  battleRulesetFromCategory,
  battleRulesetFromLogEntries,
  countLedger,
  formatArenaPoiLine,
  formatArenaRecord,
  formatArenaSideSize,
  formatEnemyDigest,
  formatObjectiveDigest,
  formatRuleDigest,
  formatWaveBriefing,
  formatWaveDigest,
  formatWaveTrigger,
  groupTrialsBySeries,
  readArenaRecord,
  suggestedFight,
  trialNameIndex,
  trialReadiness,
} from './arena.ts';
import { renderStructuredResult } from './index.ts';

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
      return new Date('2026-09-04T00:00:00.000Z');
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

function output(command: string, fixture: Record<string, unknown>): string {
  return renderStructuredResult(command, structuredClone(fixture), options, context).stdout.join('\n');
}

test('formatArenaSideSize uses the shared lobby vocabulary', () => {
  expect(formatArenaSideSize(0)).toBe('full fleet (every eligible member)');
  expect(formatArenaSideSize(1)).toBe('solo duel');
  expect(formatArenaSideSize(3)).toBe('up to 3 ships per side');
  expect(formatArenaSideSize(Number.NaN)).toBe('');
});

test('formatArenaPoiLine only tags a true arena flag', () => {
  expect(formatArenaPoiLine(true)).toBe('Arena: yes (consequence-free matches; see: arena status)');
  expect(formatArenaPoiLine(false)).toBeUndefined();
  expect(formatArenaPoiLine(undefined)).toBeUndefined();
  expect(formatArenaPoiLine('true')).toBeUndefined();
});

test('readArenaRecord requires all three counters to be finite', () => {
  expect(readArenaRecord({ arena_wins: 3, arena_losses: 1, arena_knockouts: 7 })).toEqual({
    wins: 3,
    losses: 1,
    knockouts: 7,
  });
  expect(readArenaRecord({ arena_wins: 3, arena_losses: 1 })).toBeUndefined();
  expect(readArenaRecord({ arena_wins: 3, arena_losses: Number.NaN, arena_knockouts: 7 })).toBeUndefined();
  expect(readArenaRecord({ arena_losses: 1, arena_knockouts: 7 })).toBeUndefined();
});

test('formatArenaRecord keeps the arena_status Record pluralization', () => {
  expect(formatArenaRecord({ wins: 3, losses: 1, knockouts: 7 })).toBe('3 wins / 1 loss / 7 knockouts');
  expect(formatArenaRecord({ wins: 0, losses: 0, knockouts: 0 })).toBe('0 wins / 0 losses / 0 knockouts');
  expect(formatArenaRecord({ wins: 2, losses: 2, knockouts: 1 })).toBe('2 wins / 2 losses / 1 knockouts');
});

test('arenaStatLines suppresses a 0/0/0 record with no XP', () => {
  expect(arenaStatLines({ arena_wins: 0, arena_losses: 0, arena_knockouts: 0 }, undefined)).toEqual([]);
});

test('arenaStatLines prints the record when only losses are positive', () => {
  expect(arenaStatLines({ arena_wins: 0, arena_losses: 2, arena_knockouts: 0 }, undefined)).toEqual([
    'Arena: 0 wins / 2 losses / 0 knockouts',
  ]);
});

test('arenaStatLines prints the record when only knockouts are positive', () => {
  expect(arenaStatLines({ arena_wins: 0, arena_losses: 0, arena_knockouts: 4 }, undefined)).toEqual([
    'Arena: 0 wins / 0 losses / 4 knockouts',
  ]);
});

test('arenaStatLines prints a record and a sorted XP ledger', () => {
  expect(
    arenaStatLines(
      { arena_wins: 3, arena_losses: 1, arena_knockouts: 7 },
      {
        by_skill: { shields: 40, gunnery: 120 },
        day: '2026-09-04',
      },
    ),
  ).toEqual(['Arena: 3 wins / 1 loss / 7 knockouts', 'Arena XP today (2026-09-04): gunnery 120, shields 40']);
});

test('arenaStatLines keeps XP when the record is all zeros', () => {
  expect(arenaStatLines({ arena_wins: 0, arena_losses: 0, arena_knockouts: 0 }, { by_skill: { gunnery: 10 } })).toEqual(
    ['Arena XP today: gunnery 10'],
  );
});

test('arenaStatLines omits the parenthetical day when day is an empty string', () => {
  const lines = arenaStatLines(
    { arena_wins: 0, arena_losses: 0, arena_knockouts: 0 },
    { by_skill: { gunnery: 10 }, day: '' },
  );
  expect(lines).toEqual(['Arena XP today: gunnery 10']);
  expect(lines.join('\n')).not.toContain('(');
});

test('an explicit zero arena XP skill stays on the Arena XP line', () => {
  expect(arenaStatLines({ arena_wins: 0, arena_losses: 0, arena_knockouts: 0 }, { by_skill: { gunnery: 0 } })).toEqual([
    'Arena XP today: gunnery 0',
  ]);
});

test('arenaStatLines drops a non-finite arena XP skill', () => {
  expect(
    arenaStatLines(
      { arena_wins: 0, arena_losses: 0, arena_knockouts: 0 },
      { by_skill: { gunnery: Number.NaN, shields: 40 } },
    ),
  ).toEqual(['Arena XP today: shields 40']);
});

test('arenaStatLines ignores malformed arena_xp', () => {
  expect(arenaStatLines({ arena_wins: 1, arena_losses: 0, arena_knockouts: 0 }, 'today')).toEqual([
    'Arena: 1 wins / 0 losses / 0 knockouts',
  ]);
  expect(arenaStatLines({ arena_wins: 1, arena_losses: 0, arena_knockouts: 0 }, { by_skill: {} })).toEqual([
    'Arena: 1 wins / 0 losses / 0 knockouts',
  ]);
  expect(arenaStatLines({ arena_wins: 0, arena_losses: 0, arena_knockouts: 0 }, { day: '2026-09-04' })).toEqual([]);
});

const zeroArenaRecord = { arena_wins: 0, arena_losses: 0, arena_knockouts: 0 };

test('arenaStatLines prints a sorted Arena trials line from arena_won', () => {
  expect(arenaStatLines(zeroArenaRecord, undefined, { two_on_one: 1, first_blood: 3 })).toEqual([
    'Arena trials: first_blood ×3, two_on_one ×1',
  ]);
});

test('arenaStatLines omits Arena trials when the map is missing, empty, or all dropped', () => {
  expect(arenaStatLines(zeroArenaRecord, undefined)).toEqual([]);
  expect(arenaStatLines(zeroArenaRecord, undefined, undefined)).toEqual([]);
  expect(arenaStatLines(zeroArenaRecord, undefined, {})).toEqual([]);
  expect(arenaStatLines(zeroArenaRecord, undefined, { first_blood: 0 })).toEqual([]);
  expect(
    arenaStatLines(zeroArenaRecord, undefined, {
      first_blood: Number.NaN,
      two_on_one: Number.POSITIVE_INFINITY,
      gravemaker: 'x',
    }),
  ).toEqual([]);
  expect(arenaStatLines(zeroArenaRecord, undefined, 'won')).toEqual([]);
  expect(arenaStatLines(zeroArenaRecord, undefined, ['first_blood'])).toEqual([]);
});

test('arenaStatLines drops non-positive, non-integer, empty-key, and malformed arena_won entries', () => {
  expect(arenaStatLines(zeroArenaRecord, undefined, { first_blood: 0, two_on_one: 2 })).toEqual([
    'Arena trials: two_on_one ×2',
  ]);
  expect(arenaStatLines(zeroArenaRecord, undefined, { first_blood: -1, two_on_one: 2 })).toEqual([
    'Arena trials: two_on_one ×2',
  ]);
  expect(arenaStatLines(zeroArenaRecord, undefined, { first_blood: '3' })).toEqual(['Arena trials: first_blood ×3']);
  expect(arenaStatLines(zeroArenaRecord, undefined, { first_blood: 1.5, two_on_one: 1 })).toEqual([
    'Arena trials: two_on_one ×1',
  ]);
  expect(arenaStatLines(zeroArenaRecord, undefined, { '': 4, first_blood: 1 })).toEqual([
    'Arena trials: first_blood ×1',
  ]);
});

test('arenaStatLines sorts trial ids with localeCompare', () => {
  expect(
    arenaStatLines(zeroArenaRecord, undefined, {
      two_on_one: 1,
      trial_master: 2,
      first_blood: 3,
    }),
  ).toEqual(['Arena trials: first_blood ×3, trial_master ×2, two_on_one ×1']);
});

test('arenaStatLines prints record, trials, then XP', () => {
  expect(
    arenaStatLines(
      { arena_wins: 3, arena_losses: 1, arena_knockouts: 7 },
      {
        by_skill: { shields: 40, gunnery: 120 },
        day: '2026-09-04',
      },
      { two_on_one: 1, first_blood: 3 },
    ),
  ).toEqual([
    'Arena: 3 wins / 1 loss / 7 knockouts',
    'Arena trials: first_blood ×3, two_on_one ×1',
    'Arena XP today (2026-09-04): gunnery 120, shields 40',
  ]);
});

test('arenaStatLines keeps trials when XP is malformed', () => {
  expect(arenaStatLines({ arena_wins: 1, arena_losses: 0, arena_knockouts: 0 }, 'today', { first_blood: 1 })).toEqual([
    'Arena: 1 wins / 0 losses / 0 knockouts',
    'Arena trials: first_blood ×1',
  ]);
  expect(arenaStatLines(zeroArenaRecord, { by_skill: {} }, { first_blood: 1 })).toEqual([
    'Arena trials: first_blood ×1',
  ]);
});

test('battleRulesetFromCategory treats only arena as the arena ruleset', () => {
  expect(battleRulesetFromCategory('arena')).toBe('arena');
  expect(battleRulesetFromCategory(' ARENA ')).toBe('arena');
  expect(battleRulesetFromCategory('pvp')).toBe('standard');
  expect(battleRulesetFromCategory(undefined)).toBe('standard');
  expect(battleRulesetFromCategory(true)).toBe('standard');
});

test('battleRulesetFromCategory treats wildlife and hunt as the hunt ruleset', () => {
  expect(battleRulesetFromCategory('wildlife')).toBe('hunt');
  expect(battleRulesetFromCategory(' WILDLIFE ')).toBe('hunt');
  expect(battleRulesetFromCategory('hunt')).toBe('hunt');
  expect(battleRulesetFromCategory('Hunt')).toBe('hunt');
  expect(battleRulesetFromCategory('pvp')).toBe('standard');
  expect(battleRulesetFromCategory('creature')).toBe('standard');
  expect(battleRulesetFromCategory('creature_hunt')).toBe('standard');
  expect(battleRulesetFromCategory(undefined)).toBe('standard');
  expect(battleRulesetFromCategory(true)).toBe('standard');
  expect(battleRulesetFromCategory('arena')).toBe('arena');
});

test('battleRulesetFromCategory treats an empty or whitespace category as standard', () => {
  expect(battleRulesetFromCategory('')).toBe('standard');
  expect(battleRulesetFromCategory('   ')).toBe('standard');
});

test('battleRulesetFromLogEntries is arena when any tick is flagged', () => {
  expect(battleRulesetFromLogEntries([{ tick: 1 }, { tick: 2, arena: true }])).toBe('arena');
  expect(battleRulesetFromLogEntries([{ tick: 1, arena: false }])).toBe('standard');
  expect(battleRulesetFromLogEntries([])).toBe('standard');
});

test('battleRulesetFromLogEntries prefers arena flag over hunt category', () => {
  expect(battleRulesetFromLogEntries([{ arena: true, battle_ended: { category: 'wildlife' } }])).toBe('arena');
});

test('battleRulesetFromLogEntries is hunt when battle_ended or recovered_summary category matches', () => {
  expect(battleRulesetFromLogEntries([{ arena: false, battle_ended: { category: 'wildlife' } }])).toBe('hunt');
  expect(battleRulesetFromLogEntries([{ recovered_summary: { category: 'hunt' } }])).toBe('hunt');
  expect(battleRulesetFromLogEntries([])).toBe('standard');
});

test('battle log entries stay standard for a non-record or non-hunt category', () => {
  expect(battleRulesetFromLogEntries([{ battle_ended: 'wildlife' }])).toBe('standard');
  expect(battleRulesetFromLogEntries([{ battle_ended: { category: 'pvp' } }])).toBe('standard');
});

test('battleLabels substitutes knockout wording only for arena', () => {
  const standard = battleLabels('standard');
  expect(standard.note).toBeUndefined();
  expect(standard.shipsDestroyed).toBe('Ships Destroyed');
  expect(standard.destroyedNames).toBe('Destroyed');
  expect(standard.killsColumn).toBe('Kills');

  const arena = battleLabels('arena');
  expect(arena.note).toContain('ships, drones, and personnel');
  expect(arena.note).toContain('Ammo, fuel, and consumables stay spent');
  expect(arena.note).not.toContain('ammo, fuel, and consumables are restored');
  expect(arena.shipsDestroyed).toBe('Ships Knocked Out');
  expect(arena.destroyedNames).toBe('Knocked out');
  expect(arena.killsColumn).toBe('KOs');
});

test('battleLabels hunt copy is real combat not knockout', () => {
  const hunt = battleLabels('hunt');
  expect(hunt.note).toBe(
    'Wildlife hunt: creatures have hull and armor but no shields; kills drop carcass wrecks. Wildlife never dogpiles. Most creatures flee when badly hurt; some apex never flee.',
  );
  expect(hunt.note).not.toContain('restore');
  expect(hunt.note).not.toContain('Knocked');
  expect(hunt.note).not.toContain('KOs');
  expect(hunt.shipsDestroyed).toBe('Destroyed');
  expect(hunt.destroyedNames).toBe('Killed');
  expect(hunt.killsColumn).toBe('Kills');

  const arena = battleLabels('arena');
  expect(arena.note).toBe(
    'Arena match: knockouts restore ships, drones, and personnel on the spot; no kill, loss, capture or casualty stats. Ammo, fuel, and consumables stay spent.',
  );
  expect(arena.shipsDestroyed).toBe('Ships Knocked Out');
  expect(arena.destroyedNames).toBe('Knocked out');
  expect(arena.killsColumn).toBe('KOs');

  const standard = battleLabels('standard');
  expect(standard.note).toBeUndefined();
  expect(standard.shipsDestroyed).toBe('Ships Destroyed');
  expect(standard.destroyedNames).toBe('Destroyed');
  expect(standard.killsColumn).toBe('Kills');
});

test('renders an idle arena lobby without the raw response fallback', () => {
  const stdout = output('arena_status', arenaStatusIdleFixture);
  expect(stdout).toContain('=== Arena ===');
  expect(stdout).toContain('At arena POI: yes');
  expect(stdout).toContain('Record: 3 wins / 1 loss / 7 knockouts');
  expect(stdout).toContain('Arena XP today (cap 500 per skill)');
  expect(stdout).toContain('none today');
  expect(stdout).not.toContain('Incoming challenge');
  expect(stdout).not.toContain('In battle');
  expect(stdout).not.toContain('=== Response ===');
});

test('arena status without an xp cap prints Arena XP today', () => {
  const idle = { ...arenaStatusIdleFixture };
  delete idle.xp_cap_per_skill;
  const stdout = output('arena_status', idle);
  expect(stdout).toContain('Arena XP today');
  expect(stdout).not.toContain('(cap ');
});

test('arena XP skills without a cap leave Remaining blank', () => {
  const incoming = { ...arenaStatusIncomingFixture };
  delete incoming.xp_cap_per_skill;
  const stdout = output('arena_status', incoming);
  const gunnery = stdout.split('\n').find((line) => line.includes('gunnery')) ?? '';
  expect(gunnery).toContain('120');
  expect(gunnery).not.toContain('380');
  expect(gunnery).not.toContain('(cap ');
});

test('a non-finite arena XP skill lists gunnery and does not print NaN', () => {
  const stdout = output('arena_status', {
    ...arenaStatusIdleFixture,
    xp_cap_per_skill: 500,
    xp_used_today: { gunnery: Number.NaN },
  });
  const gunnery = stdout.split('\n').find((line) => line.includes('gunnery')) ?? '';
  expect(gunnery).toContain('gunnery');
  expect(gunnery).not.toContain('NaN');
});

test('arena status with xp_cap_per_skill 500 and xp_used_today gunnery 0 contains gunnery | 0', () => {
  const stdout = output('arena_status', {
    ...arenaStatusIdleFixture,
    xp_cap_per_skill: 500,
    xp_used_today: { gunnery: 0 },
  });
  expect(stdout).toContain('gunnery | 0');
});

test('null xp_used_today prints none today and does not list gunnery', () => {
  const stdout = output('arena_status', {
    ...arenaStatusIdleFixture,
    xp_used_today: null,
  });
  expect(stdout).toContain('none today');
  expect(stdout).not.toContain('gunnery');
});

test('renders incoming challenge and XP remaining with deterministic skill sort', () => {
  const stdout = output('arena_status', arenaStatusIncomingFixture);
  expect(stdout).toContain('Incoming challenge from Kestrel (player-77)');
  expect(stdout).toContain('Side size: solo duel');
  expect(stdout).toContain('Expires: tick 41200');
  expect(stdout).toContain('Answer with: arena accept | arena decline');
  expect(stdout).toContain('Remaining');
  const gunnery = stdout.indexOf('gunnery');
  const shields = stdout.indexOf('shields');
  expect(gunnery).toBeGreaterThan(-1);
  expect(shields).toBeGreaterThan(gunnery);
  expect(stdout).toContain('380');
  expect(stdout).toContain('460');
  expect(stdout).not.toContain('=== Response ===');
});

test('arena status with xp cap 100 and gunnery 150 prints remaining 0 not a negative', () => {
  const stdout = output('arena_status', {
    ...arenaStatusIdleFixture,
    xp_cap_per_skill: 100,
    xp_used_today: { gunnery: 150 },
  });
  expect(stdout).toContain('Remaining');
  expect(stdout).toMatch(/gunnery \| 150 +\|\s+0\s*$/m);
  expect(stdout).not.toContain('-50');
  expect(stdout).not.toMatch(/-\d/);
});

test('renders an in-battle lobby when the pilot has left the arena POI', () => {
  const stdout = output('arena_status', arenaStatusInBattleFixture);
  expect(stdout).toContain('At arena POI: no');
  expect(stdout).toContain('In battle: btl-5c3');
  expect(stdout).toContain('Next: get_battle_status');
  expect(stdout).toContain('Outgoing challenge to Kestrel (player-77)');
  expect(stdout).toContain('Side size: full fleet (every eligible member)');
  expect(stdout).toContain('Withdraw with: arena cancel');
  expect(stdout).not.toContain('=== Response ===');
});

test('renders accept participants with Team from your_side and a unique (you) marker', () => {
  const stdout = output('arena_accept', arenaAcceptFixture);
  expect(stdout).toContain('Arena match started — battle btl-5c3');
  expect(stdout).toContain('Your side: 2   Opponent side: 1');
  expect(stdout).toContain('=== Participants ===');
  expect(stdout).toContain('Team');
  expect(stdout).toContain('yours');
  expect(stdout).toContain('opponent');
  expect(stdout).toContain('Kestrel (you)');
  expect(stdout).toContain('Coin');
  expect(stdout).toContain('Rook');
  expect(stdout).toContain('Next: get_battle_status · battle_target <pilot> · battle_stance <stance>');
  expect(stdout).not.toContain('=== Response ===');
});

test('participant sort renders arena accept with Kestrel on side 2 before Rook and Coin on side 1', () => {
  const stdout = output('arena_accept', {
    details: {
      ...arenaAcceptDetails,
      participants: [
        { player_id: 'player-77', username: 'Kestrel', side_id: 2 },
        { player_id: 'player-13', username: 'Rook', side_id: 1 },
        { player_id: 'player-12', username: 'Coin', side_id: 1 },
      ],
    },
  });
  expect(stdout).toContain(
    '  1    | opponent | Coin          | player-12\n  1    | opponent | Rook          | player-13',
  );
});

test('your_side 0 renders arena accept with one side-0 participant as yours with (you)', () => {
  const stdout = output('arena_accept', {
    details: {
      ...arenaAcceptDetails,
      your_side: 0,
      opponent_side: 1,
      participants: [{ player_id: 'player-77', username: 'Kestrel', side_id: 0 }],
    },
  });
  expect(stdout).toContain('Your side: 0');
  expect(stdout).toContain('yours');
  expect(stdout).toContain('Kestrel (you)');
});

test('omits (you) when more than one pilot shares your_side', () => {
  const stdout = output('arena_accept', {
    details: {
      ...arenaAcceptDetails,
      your_side: 1,
      opponent_side: 2,
    },
  });
  expect(stdout).toContain('Coin');
  expect(stdout).toContain('Rook');
  expect(stdout).not.toContain('(you)');
  expect(stdout).not.toContain('=== Response ===');
});

test('an arena challenge with expires_tick NaN ends Expires with a newline and no digits', () => {
  const details = {
    ...(arenaChallengeFixture.details as Record<string, unknown>),
    expires_tick: Number.NaN,
  };
  const stdout = output('arena_challenge', { ...arenaChallengeFixture, details });
  expect(stdout).toContain('Expires: tick \n');
  expect(stdout).not.toMatch(/Expires: tick \d/);
});

test('an arena challenge with expires_tick 0 prints Expires: tick 0', () => {
  const details = {
    ...(arenaChallengeFixture.details as Record<string, unknown>),
    expires_tick: 0,
  };
  const stdout = output('arena_challenge', { ...arenaChallengeFixture, details });
  expect(stdout).toContain('Expires: tick 0');
});

test('renders challenge, decline, and cancel mutation copy', () => {
  const challenge = output('arena_challenge', arenaChallengeFixture);
  expect(challenge).toContain('Challenge sent to Kestrel (player-77)');
  expect(challenge).toContain('Side size: full fleet (every eligible member)');
  expect(challenge).toContain('Kestrel has until tick 41260 to answer.');
  expect(challenge).toContain('Next: arena status (wait for an answer) · arena cancel (withdraw)');
  expect(challenge).not.toContain('=== Response ===');

  const decline = output('arena_decline', arenaDeclineFixture);
  expect(decline).toContain('Challenge chal-9f1 declined.');
  expect(decline).not.toContain('=== Response ===');

  const cancel = output('arena_cancel', arenaCancelFixture);
  expect(cancel).toContain('Challenge chal-a02 cancelled.');
  expect(cancel).toContain('You withdrew challenge chal-a02.');
  expect(cancel).not.toContain('=== Response ===');
});

test('an arena challenge with message removed omits the answer deadline', () => {
  const details = { ...(arenaChallengeFixture.details as Record<string, unknown>) };
  delete details.message;
  const challenge = output('arena_challenge', { ...arenaChallengeFixture, details });
  expect(challenge).toContain('Challenge sent to Kestrel (player-77)');
  expect(challenge).toContain('Side size: full fleet (every eligible member)');
  expect(challenge).toContain('Next: arena status (wait for an answer) · arena cancel (withdraw)');
  expect(challenge).not.toContain('Kestrel has until');
  expect(challenge).not.toContain('=== Response ===');
});

test('declines malformed arena shapes and keeps the raw fallback', () => {
  expect(output('arena_status', { at_arena: 'yes', arena_wins: 3 })).toContain('=== Response ===');
  expect(output('arena_accept', { details: { action: 'accept', battle_id: 'btl-5c3' } })).toContain('=== Response ===');
  expect(output('arena_decline', { details: { action: 'decline' } })).toContain('=== Response ===');
});

test('a complete arena accept with an empty battle_id prints the dump and not Arena match started', () => {
  const stdout = output('arena_accept', {
    details: {
      ...arenaAcceptDetails,
      battle_id: '',
      message: 'Match accepted.',
    },
  });

  expect(stdout).toContain('=== Response ===');
  expect(stdout).not.toContain('Arena match started');
});

test('arena status declines when the win record is incomplete', () => {
  const stdout = output('arena_status', { at_arena: true, arena_wins: 3, arena_losses: 1 });
  expect(stdout).toContain('=== Response ===');
  expect(stdout).not.toContain('=== Arena ===');
});

test('trialReadiness keeps wins as a badge and carries travel/locked payloads', () => {
  const names = new Map([
    ['two_on_one', 'Two on One'],
    ['first_blood', 'First Blood'],
  ]);
  expect(
    trialReadiness(
      trialDef({ challenge_id: 'two_on_one', name: 'Two on One', series: 'Blood Arena', stage: 2, wins: 3 }),
      names,
    ),
  ).toEqual({ kind: 'ready' });
  expect(
    trialReadiness(
      trialDef({
        challenge_id: 'two_on_one',
        name: 'Two on One',
        series: 'Blood Arena',
        stage: 2,
        at_this_arena: false,
      }),
      names,
    ),
  ).toEqual({ kind: 'travel', poi_name: 'Blood Arena', poi_id: 'krynn_blood_arena' });
  expect(
    trialReadiness(
      trialDef({
        challenge_id: 'trial_master',
        name: 'The Trial Master',
        series: 'Blood Arena',
        stage: 3,
        locked: true,
        requires: ['two_on_one', 'missing_id'],
      }),
      names,
    ),
  ).toEqual({ kind: 'locked', needs: ['Two on One', 'missing_id'] });
});

test('groupTrialsBySeries preserves server order and marks here from any row', () => {
  const sections = groupTrialsBySeries([
    trialDef({ challenge_id: 'a', name: 'A', series: 'Blood Arena', stage: 1 }),
    trialDef({ challenge_id: 'b', name: 'B', series: 'Blood Arena', stage: 2, at_this_arena: false }),
    trialDef({
      challenge_id: 'c',
      name: 'C',
      series: 'The Swarm',
      stage: 1,
      locked: true,
      at_this_arena: false,
      poi_name: 'Other Arena',
      poi_id: 'other_arena',
    }),
    trialDef({ challenge_id: 'd', name: 'D', series: 'Far Ring', stage: 1, at_this_arena: false }),
    trialDef({ challenge_id: 'e', name: 'E', series: 'Far Ring', stage: 2, at_this_arena: true }),
  ]);
  expect(sections).toHaveLength(3);
  expect(sections[0]?.series).toBe('Blood Arena');
  expect(sections[0]?.here).toBe(true);
  expect(sections[0]?.trials).toHaveLength(2);
  expect(sections[1]?.series).toBe('The Swarm');
  expect(sections[1]?.here).toBe(false);
  expect(sections[1]?.poi_name).toBe('Other Arena');
  expect(sections[2]?.series).toBe('Far Ring');
  expect(sections[2]?.here).toBe(true);
});

test('a differing trial poi renders the catalog row with @ Other Arena', () => {
  const stdout = output('arena_challenges', {
    action: 'challenges',
    challenges: [
      trialDef({ challenge_id: 'first_blood', name: 'First Blood', series: 'Blood Arena', stage: 1 }),
      trialDef({
        challenge_id: 'other_bout',
        name: 'Other Bout',
        series: 'Blood Arena',
        stage: 2,
        poi_name: 'Other Arena',
        poi_id: 'other_arena',
      }),
    ],
  });

  expect(stdout).toContain('@ Other Arena');
});

test('countLedger excludes rematches from Ready here', () => {
  const trials = sixteenTrialMidSeries();
  expect(countLedger(trials, trialNameIndex(trials))).toEqual({ readyHere: 1, travel: 0, locked: 14 });
});

test('suggestedFight prefers a new ready trial, then a travel new trial', () => {
  const ready = sixteenTrialMidSeries();
  expect(suggestedFight(ready)?.challenge_id).toBe('two_on_one');
  const travel = ready.map((trial) => ({ ...trial, at_this_arena: false }));
  expect(suggestedFight(travel)?.challenge_id).toBe('two_on_one');
  const rematchOnly = ready.map((trial) =>
    trial.challenge_id === 'two_on_one' ? { ...trial, locked: true, wins: 0 } : trial,
  );
  expect(suggestedFight(rematchOnly)?.challenge_id).toBe('first_blood');
});

test('suggestedFight falls back to the first unlocked trial when all are away and already won', () => {
  const trials = sixteenTrialMidSeries().map((trial) => ({ ...trial, at_this_arena: false, wins: 1 }));
  expect(suggestedFight(trials)?.challenge_id).toBe('first_blood');
});

test('suggestedFight at-this-arena rematch picks here when an earlier unlocked trial is away and already won', () => {
  const trials = sixteenTrialMidSeries().map((trial) => {
    if (trial.challenge_id === 'first_blood') return { ...trial, at_this_arena: false, wins: 1 };
    if (trial.challenge_id === 'two_on_one') return { ...trial, at_this_arena: true, wins: 2 };
    return trial;
  });
  expect(suggestedFight(trials)?.challenge_id).toBe('two_on_one');
});

test('formatRuleDigest keeps max_side_size 0 as full fleet and omits empty or zero optionals', () => {
  expect(formatRuleDigest({ max_side_size: 0 })).toBe('full fleet (every eligible member)');
  expect(formatRuleDigest({ max_side_size: 1 })).toBe('solo duel');
  expect(
    formatRuleDigest({
      max_side_size: 1,
      allowed_ship_categories: ['Industrial', 'Commercial'],
      allowed_damage_types: ['energy'],
      allowed_modules: [],
      banned_cargo: [],
      max_crew: 0,
      max_marines: 0,
      min_side_size: 0,
      no_drones: false,
      no_cloak: true,
    }),
  ).toBe('solo duel · Industrial, Commercial · energy only · no cloak');
  expect(
    formatRuleDigest({
      max_side_size: 2,
      min_ship_tier: 2,
      max_ship_tier: 4,
      max_ship_scale: 2,
      banned_modules: ['webifier'],
      allowed_cargo: ['fuel'],
    }),
  ).toBe('up to 2 ships per side · tier 2–4 · max scale 2 · only fuel · no webifier');
  expect(formatRuleDigest({ max_side_size: 1, min_ship_tier: 3 })).toBe('solo duel · min tier 3');
});

test('formatRuleDigest skips a NaN max_side_size and keeps no cloak', () => {
  expect(formatRuleDigest({ max_side_size: Number.NaN, no_cloak: true })).toBe('no cloak');
});

test('a positive max crew cap prints solo duel and max crew', () => {
  expect(formatRuleDigest({ max_side_size: 1, max_crew: 4 })).toBe('solo duel · max crew 4');
});

test('no_drones true prints solo duel and no drones', () => {
  expect(formatRuleDigest({ max_side_size: 1, no_drones: true })).toBe('solo duel · no drones');
});

test('a positive max_marines cap prints solo duel and max marines', () => {
  expect(formatRuleDigest({ max_side_size: 1, max_marines: 4 })).toBe('solo duel · max marines 4');
});

test('a positive min_side_size cap prints solo duel and min side', () => {
  expect(formatRuleDigest({ max_side_size: 1, min_side_size: 2 })).toBe('solo duel · min side 2');
});

test('no_boarding true prints solo duel and no boarding', () => {
  expect(formatRuleDigest({ max_side_size: 1, no_boarding: true })).toBe('solo duel · no boarding');
});

test('no_tackle true prints solo duel and no tackle', () => {
  expect(formatRuleDigest({ max_side_size: 1, no_tackle: true })).toBe('solo duel · no tackle');
});

test('no_consumables true prints solo duel and no consumables', () => {
  expect(formatRuleDigest({ max_side_size: 1, no_consumables: true })).toBe('solo duel · no consumables');
});

test('no_ammo_weapons true prints solo duel and no ammo weapons', () => {
  expect(formatRuleDigest({ max_side_size: 1, no_ammo_weapons: true })).toBe('solo duel · no ammo weapons');
});

test('require_empty_cargo true prints solo duel and empty cargo', () => {
  expect(formatRuleDigest({ max_side_size: 1, require_empty_cargo: true })).toBe('solo duel · empty cargo');
});

test('formatRuleDigest drops an allowed damage type list that filters to no strings', () => {
  const digest = formatRuleDigest({ max_side_size: 1, allowed_damage_types: [''] });
  expect(digest).toBe('solo duel');
  expect(digest).not.toContain('only');
});

test('formatEnemyDigest marks a singleton boss and otherwise prints count × name', () => {
  expect(
    formatEnemyDigest([
      { name: 'Gravemaker', ship_class: 'gravemaker', ship_class_name: 'Cruiser', count: 1, is_boss: true },
      { name: 'Ring Cleaver', ship_class: 'ring_cleaver', ship_class_name: 'Fighter', count: 2, is_boss: false },
    ]),
  ).toBe('Gravemaker (boss, Cruiser) · 2× Ring Cleaver (Fighter)');
  expect(
    formatEnemyDigest([
      { name: 'Ring Cleaver', ship_class: 'ring_cleaver', ship_class_name: 'Fighter', count: 1, is_boss: false },
    ]),
  ).toBe('1× Ring Cleaver (Fighter)');
});

test('formatEnemyDigest prints a count-2 Gravemaker boss as 2× Gravemaker (Cruiser)', () => {
  expect(
    formatEnemyDigest([
      { name: 'Gravemaker', ship_class: 'gravemaker', ship_class_name: 'Cruiser', count: 2, is_boss: true },
    ]),
  ).toBe('2× Gravemaker (Cruiser)');
});

test('formatEnemyDigest appends flees only when the flag is true', () => {
  const runner = {
    name: 'Ring Runner',
    ship_class: 'ring_runner',
    ship_class_name: 'Fighter',
    count: 1,
    is_boss: false,
  };
  expect(formatEnemyDigest([{ ...runner, flees: true }])).toBe('1× Ring Runner (Fighter, flees)');
  expect(formatEnemyDigest([{ ...runner, count: 2, flees: true }])).toBe('2× Ring Runner (Fighter, flees)');
  expect(formatEnemyDigest([{ ...runner, flees: false }])).toBe('1× Ring Runner (Fighter)');
  expect(formatEnemyDigest([runner])).toBe('1× Ring Runner (Fighter)');
  expect(
    formatEnemyDigest([
      {
        name: 'Runner Boss',
        ship_class: 'runner_boss',
        ship_class_name: 'Cruiser',
        count: 1,
        is_boss: true,
        flees: true,
      },
    ]),
  ).toBe('Runner Boss (boss, Cruiser, flees)');
});

test('formatObjectiveDigest prints survive and time limit as distinct jobs', () => {
  expect(formatObjectiveDigest(undefined)).toBe('');
  expect(formatObjectiveDigest({})).toBe('');
  expect(formatObjectiveDigest({ survive_ticks: 0 })).toBe('');
  expect(formatObjectiveDigest({ time_limit_ticks: 0 })).toBe('');
  expect(formatObjectiveDigest({ no_enemy_escape: false })).toBe('');
  expect(formatObjectiveDigest({ survive_ticks: 40 })).toBe('survive 40 ticks');
  expect(formatObjectiveDigest({ time_limit_ticks: 60 })).toBe('time limit 60 ticks');
  expect(formatObjectiveDigest({ no_enemy_escape: true })).toBe('no escape');
  expect(formatObjectiveDigest({ survive_ticks: 40, no_enemy_escape: true })).toBe('survive 40 ticks · no escape');
  expect(formatObjectiveDigest({ survive_ticks: 40, time_limit_ticks: 60 })).toBe(
    'survive 40 ticks · time limit 60 ticks',
  );
  expect(formatObjectiveDigest({ survive_ticks: 40, time_limit_ticks: 60 })).not.toContain('win in');
  expect(formatObjectiveDigest({ survive_ticks: 40, time_limit_ticks: 60 })).not.toContain('clear in');
  expect(formatObjectiveDigest({ survive_ticks: 40, time_limit_ticks: 60 })).not.toContain('finish before');
});

test('formatObjectiveDigest keeps a negative survive cap', () => {
  expect(formatObjectiveDigest({ survive_ticks: -3 })).toBe('survive -3 ticks');
});

const secondWindEnemies = [
  {
    name: 'Crimson Skirmisher',
    ship_class: 'skirmisher',
    ship_class_name: 'Fighter',
    count: 2,
    is_boss: false,
    flees: false,
  },
];

test('formatWaveTrigger joins dual triggers with and and treats 0 remaining as ring clear', () => {
  expect(formatWaveTrigger({ name: 'Second Wind', after_ticks: 20, enemies: secondWindEnemies })).toBe('@ tick 20');
  expect(formatWaveTrigger({ name: 'Last Push', when_enemies_remaining: 1, enemies: secondWindEnemies })).toBe(
    'when 1 left',
  );
  expect(formatWaveTrigger({ name: 'Cleanup', when_enemies_remaining: 0, enemies: secondWindEnemies })).toBe(
    'when ring clear',
  );
  expect(
    formatWaveTrigger({
      name: 'Second Wind',
      after_ticks: 20,
      when_enemies_remaining: 2,
      enemies: secondWindEnemies,
    }),
  ).toBe('@ tick 20 and when 2 left');
  expect(formatWaveTrigger({ name: 'Now', enemies: secondWindEnemies })).toBe('');
  expect(formatWaveTrigger({ name: 'Immediate', after_ticks: 0, enemies: secondWindEnemies })).toBe('');
});

test('formatWaveTrigger omits a negative after_ticks', () => {
  const trigger = formatWaveTrigger({ name: 'Immediate', after_ticks: -1, enemies: secondWindEnemies });
  expect(trigger).toBe('');
  expect(trigger).not.toContain('@ tick');
});

test('formatWaveDigest prefixes catalog waves and omits empty lists', () => {
  expect(formatWaveDigest(undefined)).toBe('');
  expect(formatWaveDigest([])).toBe('');
  expect(formatWaveDigest([{ name: 'Second Wind', after_ticks: 20, enemies: secondWindEnemies }])).toBe(
    '+ Second Wind @ tick 20',
  );
  expect(formatWaveDigest([{ name: 'Last Push', when_enemies_remaining: 1, enemies: secondWindEnemies }])).toBe(
    '+ Last Push when 1 left',
  );
  expect(formatWaveDigest([{ name: 'Cleanup', when_enemies_remaining: 0, enemies: secondWindEnemies }])).toBe(
    '+ Cleanup when ring clear',
  );
  expect(
    formatWaveDigest([{ name: 'Second Wind', after_ticks: 20, when_enemies_remaining: 2, enemies: secondWindEnemies }]),
  ).toBe('+ Second Wind @ tick 20 and when 2 left');
  expect(formatWaveDigest([{ name: 'Now', enemies: secondWindEnemies }])).toBe('+ Now');
});

test('formatWaveBriefing includes per-wave composition for fight start', () => {
  expect(formatWaveBriefing(undefined)).toBe('');
  expect(formatWaveBriefing([])).toBe('');
  expect(
    formatWaveBriefing([
      { name: 'Second Wind', after_ticks: 20, when_enemies_remaining: 2, enemies: secondWindEnemies },
    ]),
  ).toBe('Second Wind @ tick 20 and when 2 left (2× Crimson Skirmisher (Fighter))');
  expect(formatWaveBriefing([{ name: 'Now', enemies: [] }])).toBe('Now');
});

test('renders the sixteen-trial catalog as series sections without lore', () => {
  const stdout = output('arena_challenges', arenaChallengesFixture);
  expect(stdout).toContain('=== NPC Trials ===');
  expect(stdout).toContain('Ready here: 1   Travel: 0   Locked: 14');
  expect(stdout).toContain('Blood Arena  @ Blood Arena  — you are here');
  expect(stdout).toContain('READY');
  expect(stdout).toContain('LOCKED');
  expect(stdout).toContain('first_blood');
  expect(stdout).toContain('3 wins');
  expect(stdout).toContain('1× Ring Cleaver (Fighter) · solo duel');
  expect(stdout).toContain('2× Ring Cleaver (Fighter) · solo duel');
  expect(stdout).toContain('needs Two on One');
  expect(stdout).toContain("Hauler's Gauntlet  @ Blood Arena  — you are here");
  expect(stdout).toContain('The Swarm  @ Blood Arena  — you are here');
  expect(stdout).toContain('LOCKED 10');
  expect(stdout).toContain('Next: arena fight two_on_one');
  expect(stdout).not.toContain('TRAVEL');
  expect(stdout).not.toContain('=== Response ===');
  const firstBlood = sixteenTrialMidSeries()[0];
  expect(firstBlood?.description).toBe('');
});

test('renders briefing variants for unrestricted, restricted, boss, and lore-omit rows', () => {
  const stdout = output('arena_challenges', arenaChallengesBriefingVariantsFixture);
  expect(stdout).toContain('Ready here: 3   Travel: 0   Locked: 1');
  expect(stdout).toContain('Pirates  @ Blood Arena  — you are here');
  expect(stdout).toContain('Clean Fight  @ Blood Arena  — you are here');
  expect(stdout).toContain('Doctrine  @ Blood Arena  — you are here');
  expect(stdout).toContain('full fleet (every eligible member)');
  expect(stdout).toContain('needs Lone Scout');
  expect(stdout).not.toMatch(/Raider Squad[^\n]*\n {13}/);
  expect(stdout).toContain('Armor Column (boss, Cruiser)');
  expect(stdout).toContain('energy only');
  expect(stdout).toContain('Next: arena fight lone_scout');
  expect(stdout).not.toContain('Armor doctrine:');
  expect(stdout).not.toContain('=== Response ===');
  expect(stdout).not.toContain('TRAVEL');
});

test('renders travel state and a travel footer', () => {
  const stdout = output('arena_challenges', arenaChallengesTravelFixture);
  expect(stdout).toContain('Ready here: 0   Travel: 2   Locked: 14');
  expect(stdout).toContain('Blood Arena  @ Blood Arena  — travel here');
  expect(stdout).toContain('TRAVEL');
  expect(stdout).toContain('Next: travel to Blood Arena (krynn_blood_arena), then arena fight two_on_one');
  expect(stdout).not.toContain('=== Response ===');
});

test('renders an empty NPC trial catalog', () => {
  const stdout = output('arena_challenges', arenaChallengesEmptyFixture);
  expect(stdout).toContain('=== NPC Trials ===');
  expect(stdout).toContain('No NPC trials defined.');
  expect(stdout).not.toContain('Ready here:');
  expect(stdout).not.toContain('=== Response ===');
});

test('renders a fight start with enemy digest and enemy team label', () => {
  const stdout = output('arena_fight', arenaFightFixture);
  expect(stdout).toContain('=== Trial started: Two on One ===');
  expect(stdout).toContain('Battle: btl-7e1   Challenge: two_on_one');
  expect(stdout).toContain('Your side: 2   Enemy side: 1');
  expect(stdout).toContain('Enemies: 2× Ring Cleaver (Fighter)');
  expect(stdout).toContain('enemy');
  expect(stdout).toContain('Coin (you)');
  expect(stdout).toContain('Ring Cleaver 1');
  expect(stdout).not.toContain('opponent');
  expect(stdout).not.toContain('Trial started: Two on One\n');
  expect(stdout).not.toContain('=== Response ===');
});

test('an arena fight with an empty enemies array prints the trial heading and omits Enemies', () => {
  const stdout = output('arena_fight', {
    details: {
      ...arenaFightDetails,
      enemies: [],
    },
  });
  expect(stdout).toContain('=== Trial started: Two on One ===');
  expect(stdout).not.toContain('Enemies:');
});

test('a distinct trial-start message prints that message and the heading', () => {
  const message = 'Boarding horns sound.';
  const stdout = output('arena_fight', {
    details: {
      ...arenaFightDetails,
      message,
    },
  });
  expect(stdout).toContain(message);
  expect(stdout).toContain('=== Trial started: Two on One ===');
});

test('a wrapped trial-start message is not printed twice', () => {
  const message = '=== Trial started: Two on One ===';
  const stdout = output('arena_fight', {
    details: {
      ...arenaFightDetails,
      message,
    },
  });
  expect(stdout.split(message).length - 1).toBe(1);
});

test('accept still says opponent after the shared participant helper', () => {
  const stdout = output('arena_accept', arenaAcceptFixture);
  expect(stdout).toContain('opponent');
  expect(stdout).not.toContain('enemy');
});

test('declines malformed catalog and fight shapes', () => {
  expect(output('arena_challenges', { action: 'challenges' })).toContain('=== Response ===');
  expect(output('arena_challenges', { action: 'challenges', challenges: [{ challenge_id: 'x' }] })).toContain(
    '=== Response ===',
  );
  expect(output('arena_fight', { details: { action: 'fight', battle_id: 'btl-7e1' } })).toContain('=== Response ===');
});

test('suppresses shape fallback when an arena formatter declines', () => {
  const stdout = output('arena_decline', {
    details: { action: 'decline', message: 'not enough' },
    ship: { id: 'ship-wayfarer' },
    location: { poi_id: '36_ophiuchi_belt' },
  });
  expect(stdout).toContain('=== Response ===');
  expect(stdout).toContain('not enough');
  expect(stdout).not.toContain('Challenge');
});

test('catalog declines when one trial has a malformed objective', () => {
  const trial = trialDef({
    challenge_id: 'first_blood',
    name: 'First Blood',
    series: 'Blood Arena',
    stage: 1,
  });
  const stdout = output('arena_challenges', {
    action: 'challenges',
    challenges: [{ ...trial, objective: { survive_ticks: 'forty' } }],
  });
  expect(stdout).toContain('=== Response ===');
  expect(stdout).not.toContain('=== NPC Trials ===');
});

test('fight start omits malformed waves without declining the battle', () => {
  const stdout = output('arena_fight', {
    details: {
      ...arenaFightDetails,
      waves: [{ name: 1, enemies: [] }],
    },
  });
  expect(stdout).toContain('Battle: btl-7e1');
  expect(stdout).toContain('Enemies: 2× Ring Cleaver (Fighter)');
  expect(stdout).not.toContain('Waves:');
  expect(stdout).not.toContain('=== Response ===');
});

test('fight start omits a malformed survive_ticks objective without declining the battle', () => {
  const stdout = output('arena_fight', {
    details: {
      ...arenaFightDetails,
      objective: { survive_ticks: 'forty' },
    },
  });
  expect(stdout).toContain('Battle: btl-7e1');
  expect(stdout).not.toContain('Objective:');
});

test('asTrialStart copies well-typed objective and waves onto fight start', () => {
  const objective = { survive_ticks: 40 };
  const waves = [
    {
      name: 'Second Wind',
      after_ticks: 20,
      when_enemies_remaining: 2,
      enemies: secondWindEnemies,
    },
  ];
  const start = asTrialStart({
    ...arenaFightDetails,
    objective,
    waves,
  });
  expect(start?.objective).toEqual(objective);
  expect(start?.waves).toEqual(waves);

  const stdout = output('arena_fight', { details: { ...arenaFightDetails, objective, waves } });
  expect(stdout).toContain('Objective: survive 40 ticks');
  expect(stdout).toContain('Waves: Second Wind @ tick 20 and when 2 left (2× Crimson Skirmisher (Fighter))');
  expect(stdout).not.toContain('=== Response ===');
});

test('skips a malformed match and still renders the lobby', () => {
  const idle = output('arena_status', { ...arenaStatusIdleFixture, match: { challenge_id: 1 } });
  expect(idle).toContain('=== Arena ===');
  expect(idle).toContain('At arena POI: yes');
  expect(idle).not.toContain('Elapsed:');
  expect(idle).not.toContain('=== Response ===');

  const inBattle = output('arena_status', { ...arenaStatusInBattleFixture, match: { ticks_remaining: 'soon' } });
  expect(inBattle).toContain('In battle: btl-5c3');
  expect(inBattle).toContain('Next: get_battle_status');
  expect(inBattle).not.toContain('Elapsed:');
  expect(inBattle).not.toContain('=== Response ===');
});

test('renders objective catalog briefing including dual-trigger waves and silent last-side rows', () => {
  const stdout = output('arena_challenges', arenaChallengesObjectivesFixture);
  expect(stdout).toContain('+ Second Wind @ tick 20 and when 2 left');
  expect(stdout).toContain(
    '3× Crimson Skirmisher (Fighter) · survive 40 ticks · + Second Wind @ tick 20 and when 2 left · up to 3 ships per side · max tier 4',
  );
  expect(stdout).toContain(
    '4× Solarian Interceptor (Fighter) · time limit 60 ticks · up to 10 ships per side · max tier 4',
  );
  expect(stdout).toContain('1× Ring Runner (Fighter, flees) · 2× Ring Cleaver (Fighter) · no escape · solo duel');
  expect(stdout).toContain('2× Ring Cleaver (Fighter) · solo duel');
  expect(stdout).not.toContain('last side standing');
  expect(stdout).not.toMatch(/Locked Wave[^\n]*\n {13}/);
  expect(stdout).not.toContain('=== Response ===');
});

test('renders a fight start with objective and wave composition', () => {
  const stdout = output('arena_fight', arenaFightObjectiveFixture);
  expect(stdout).toContain('=== Trial started: Survive Wave ===');
  expect(stdout).toContain('Battle: btl-obj-survive   Challenge: obj_survive_wave');
  expect(stdout).toContain('Enemies: 3× Crimson Skirmisher (Fighter)');
  expect(stdout).toContain('Objective: survive 40 ticks');
  expect(stdout).toContain('Waves: Second Wind @ tick 20 and when 2 left (2× Crimson Skirmisher (Fighter))');
  expect(stdout).not.toContain('=== Response ===');
});

test('nests live match under In battle and treats omitted ticks_remaining unlike 0', () => {
  const running = output('arena_status', arenaStatusMatchFixture);
  expect(running).toContain('In battle: btl-obj-survive');
  expect(running).toContain('  Survive Wave (obj_survive_wave)');
  expect(running).toContain('  Elapsed: 12 ticks   Remaining: 28 ticks');
  expect(running).toContain('  Enemies: 3   Waves remaining: 1');
  expect(running).toContain('  Objective: survive 40 ticks');
  expect(running.indexOf('Waves remaining')).toBeLessThan(running.indexOf('Next: get_battle_status'));
  expect(running).not.toContain('=== Response ===');

  const deadline = output('arena_status', arenaStatusMatchDeadlineFixture);
  expect(deadline).toContain('  Elapsed: 60 ticks   Remaining: 0 ticks');
  expect(deadline).toContain('  Enemies: 2   Waves remaining: 0');
  expect(deadline).toContain('  Objective: time limit 60 ticks');
  expect(deadline).not.toContain('=== Response ===');

  const lastSide = output('arena_status', arenaStatusMatchLastSideFixture);
  expect(lastSide).toContain('  Last Side (obj_last_side)');
  expect(lastSide).toContain('  Elapsed: 8 ticks');
  expect(lastSide).not.toContain('Remaining:');
  expect(lastSide).toContain('  Enemies: 2   Waves remaining: 0');
  expect(lastSide).not.toContain('Objective:');
  expect(lastSide).not.toContain('=== Response ===');
});

test('renders a well-typed match even when battle_id is omitted', () => {
  const stdout = output('arena_status', {
    ...arenaStatusIdleFixture,
    match: arenaStatusMatchFixture.match,
  });
  expect(stdout).toContain('Survive Wave (obj_survive_wave)');
  expect(stdout).not.toContain('In battle:');
  expect(stdout).not.toContain('Next: get_battle_status');
  expect(stdout).not.toContain('=== Response ===');
});

test('a single win renders one ready trial with wins 1', () => {
  const trial = trialDef({
    challenge_id: 'first_blood',
    name: 'First Blood',
    series: 'Blood Arena',
    stage: 1,
    wins: 1,
  });
  const stdout = output('arena_challenges', { action: 'challenges', challenges: [trial] });

  expect(stdout).toContain('1 win\n');
});

test('an all-locked catalog says to win a required trial', () => {
  const trial = trialDef({
    challenge_id: 'trial_master',
    name: 'The Trial Master',
    series: 'Blood Arena',
    stage: 1,
    locked: true,
    requires: ['two_on_one'],
  });
  const stdout = output('arena_challenges', { action: 'challenges', challenges: [trial] });

  expect(stdout).toContain('Next: win a required trial to unlock the next stage');
});

test('a locked trial with no requirements omits the needs badge', () => {
  const trial = trialDef({
    challenge_id: 'trial_master',
    name: 'The Trial Master',
    series: 'Blood Arena',
    stage: 1,
    locked: true,
    requires: [],
  });
  const stdout = output('arena_challenges', { action: 'challenges', challenges: [trial] });

  expect(stdout).toContain('LOCKED');
  expect(stdout).not.toContain('needs ');
});

test('multiple allowed damage types format as only energy, kinetic', () => {
  expect(formatRuleDigest({ max_side_size: 1, allowed_damage_types: ['energy', 'kinetic'] })).toBe(
    'solo duel · only energy, kinetic',
  );
});
