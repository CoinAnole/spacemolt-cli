import { normalizeCaptorKind } from './display/captor-kind.ts';
import { formatIntegerText } from './display/helpers.ts';
import { formatPrizeCaptureSite, prizeFieldText } from './display/prize-location.ts';
import {
  appendFact,
  attachSite,
  damageLabel,
  detailPreview,
  exactIntegerDigits,
  finiteNumber,
  firstLine,
  firstSafeScalar,
  formatInventoryPreview,
  headlinePreview,
  isRecord,
  type NormalizedNotification,
  type NotificationPreview,
  type NotificationSeverity,
  nonEmptyString,
  type PreviewHandler,
  positiveNumber,
  preferDiplomacyMessage,
  previewToken,
  type ResolvedPreviewOptions,
  safeScalar,
  scalarOr,
  truncate,
} from './notification-format-kernel.ts';

// ── Combat domain pure previews (PR7a) ──────────────────────────────────────
// combat_update, player_died, player_kill, police_*, pirate_*, battle_*
// Table Type stays raw msg_type (K13).

/** Compact wreck site for table Message. Undefined when the server sent no wreck. */
function wreckSiteLabel(data: Record<string, unknown>): string | undefined {
  if (data.wreck_suppressed === true) return 'wreck suppressed';
  const wreckId = safeScalar(data.wreck_id);
  if (wreckId === undefined) return undefined;
  const poi = safeScalar(data.wreck_poi_name) ?? safeScalar(data.wreck_poi_id);
  const system = safeScalar(data.wreck_system_name) ?? safeScalar(data.wreck_system_id);
  if (poi !== undefined && system !== undefined) return `wreck ${wreckId} at ${poi} (${system})`;
  if (poi !== undefined) return `wreck ${wreckId} at ${poi}`;
  if (system !== undefined) return `wreck ${wreckId} in ${system}`;
  return `wreck ${wreckId}`;
}

function wreckContentsLabel(data: Record<string, unknown>): string | undefined {
  const bits: string[] = [];
  if (data.wreck_has_cargo === true) bits.push('cargo');
  if (data.wreck_has_modules === true) bits.push('modules');
  return bits.length ? bits.join('+') : undefined;
}

function attachWreckSite(
  headline: string,
  details: string[],
  data: Record<string, unknown>,
  options: ResolvedPreviewOptions,
): { headline: string; details: string[] } {
  return attachSite(headline, details, wreckSiteLabel(data), options);
}

function combatLogLocationDuplicatesWreck(log: Record<string, unknown>, data: Record<string, unknown>): boolean {
  // Keep Location: unless a non-suppressed wreck site actually names that POI.
  if (data.wreck_suppressed === true) return false;
  if (safeScalar(data.wreck_id) === undefined) return false;

  const wreckPoi = safeScalar(data.wreck_poi_name) ?? safeScalar(data.wreck_poi_id);
  if (wreckPoi === undefined) return false;

  const deathPoi = safeScalar(log.death_location);
  if (deathPoi === undefined) return false;
  if (String(deathPoi) !== String(wreckPoi)) return false;

  const deathSys = safeScalar(log.death_system);
  if (deathSys === undefined) return true; // POI matches; log has no system to disagree

  const wreckSys = safeScalar(data.wreck_system_name) ?? safeScalar(data.wreck_system_id);
  return wreckSys !== undefined && String(deathSys) === String(wreckSys);
}

function previewCombatUpdate(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const attacker = safeScalar(data.attacker) ?? 'unknown';
  const target = safeScalar(data.target) ?? 'unknown';
  const damage = damageLabel(data.damage);
  const damageType = safeScalar(data.damage_type) ?? 'unknown';
  const shield = damageLabel(data.shield_hit);
  const hull = damageLabel(data.hull_hit);
  const destroyed = data.destroyed ? ' - DESTROYED!' : '';
  return headlinePreview(
    'COMBAT',
    `${attacker} hit ${target} for ${damage} ${damageType} damage (shield: ${shield}, hull: ${hull})${destroyed}`,
    options,
  );
}

/**
 * player_died: headline = one-line death summary; combat_log / costs / respawn are details
 * for inline multi-line only (table Message prefers headline via tableMessageFromPreview).
 * Malformed combat_log is skipped — never dumps nested objects as JSON.
 */
function previewPlayerDied(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const cause = safeScalar(data.cause);
  const killerName = safeScalar(data.killer_name);
  let headline: string;
  if (cause === 'self_destruct') {
    headline = 'Self-destructed!';
  } else if (cause === 'police' && typeof killerName === 'string') {
    headline = `Destroyed by system police (${killerName})!`;
  } else if (cause === 'police') {
    headline = 'Destroyed by system police!';
  } else if (cause === 'hazard' && typeof killerName !== 'string') {
    headline = 'Destroyed by a hazard; no killer name was sent!';
  } else {
    headline = `Destroyed by ${killerName ?? 'unknown'}!`;
  }

  const details: string[] = [];
  if (isRecord(data.combat_log)) {
    const log = data.combat_log;
    const logMessage = safeScalar(log.message);
    if (logMessage !== undefined) details.push(truncate(firstLine(String(logMessage)), options));

    const attackerShip = safeScalar(log.attacker_ship);
    if (attackerShip !== undefined) details.push(truncate(`Attacker ship: ${attackerShip}`, options));

    if (isRecord(log.weapons_used)) {
      const weapons = Object.entries(log.weapons_used)
        .map(([weapon, count]) => {
          const n = finiteNumber(count);
          if (n !== undefined) return `${weapon} (x${n})`;
          if (typeof count !== 'bigint') return undefined;
          const digits = formatIntegerText(count);
          return digits === undefined ? undefined : `${weapon} (x${digits})`;
        })
        .filter((entry): entry is string => Boolean(entry));
      if (weapons.length) details.push(truncate(`Weapons: ${weapons.join(', ')}`, options));
    }

    const totalDamage = positiveNumber(log.total_damage);
    if (totalDamage !== undefined) {
      const shield = finiteNumber(log.shield_damage) ?? exactIntegerDigits(log.shield_damage) ?? 0;
      const hull = finiteNumber(log.hull_damage) ?? exactIntegerDigits(log.hull_damage) ?? 0;
      const rounds = finiteNumber(log.combat_rounds) ?? exactIntegerDigits(log.combat_rounds) ?? 0;
      details.push(
        truncate(
          `Damage taken: ${totalDamage} total (${shield} shield, ${hull} hull) over ${rounds} round${rounds !== 1 ? 's' : ''}`,
          options,
        ),
      );
    }

    const deathLocation = safeScalar(log.death_location);
    if (deathLocation !== undefined && !combatLogLocationDuplicatesWreck(log, data)) {
      details.push(truncate(`Location: ${deathLocation} in ${safeScalar(log.death_system) ?? 'unknown'}`, options));
    }
  }

  const shipLost = safeScalar(data.ship_lost);
  if (shipLost !== undefined) details.push(truncate(`Ship lost: ${shipLost}`, options));

  const cloneCost = positiveNumber(data.clone_cost);
  if (cloneCost !== undefined) {
    details.push(truncate(`Clone cost: ${cloneCost} credits`, options));
  }

  const selfDestructFee = positiveNumber(data.self_destruct_fee);
  if (selfDestructFee !== undefined) {
    details.push(truncate(`Self-destruct fee: ${selfDestructFee} credits`, options));
  }

  const insurance = positiveNumber(data.insurance_payout);
  if (insurance !== undefined) {
    details.push(truncate(`Insurance payout: ${insurance} credits`, options));
  }

  details.push(truncate(`Respawned at: ${safeScalar(data.respawn_base) ?? 'home'} with ship fully repaired`, options));

  const attached = attachWreckSite(headline, details, data, options);
  return {
    tag: 'DEATH',
    headline: attached.headline,
    details: attached.details,
  };
}

function previewPlayerKill(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const rawVictim = firstSafeScalar(data, ['victim', 'victim_name', 'target_name']);
  const victim = rawVictim !== undefined ? String(rawVictim) : 'unknown';
  const details: string[] = [];
  // Match legacy writeLine: truthy bounty only (0 / empty omitted).
  const bountyN = positiveNumber(data.bounty);
  if (bountyN !== undefined) {
    details.push(truncate(`Bounty: ${bountyN} credits`, options));
  } else if (typeof data.bounty !== 'bigint') {
    const bountyScalar = safeScalar(data.bounty);
    if (bountyScalar !== undefined && bountyScalar !== 0 && bountyScalar !== false) {
      details.push(truncate(`Bounty: ${bountyScalar} credits`, options));
    }
  }
  const attached = attachWreckSite(`You destroyed ${victim}!`, details, data, options);
  const contents = wreckContentsLabel(data);
  if (contents !== undefined) attached.details.push(truncate(contents, options));
  return {
    tag: 'KILL',
    headline: attached.headline,
    details: attached.details,
  };
}

function previewPoliceWarning(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const message = safeScalar(data.message);
  const details = [
    truncate(
      `Security level: ${damageLabel(data.police_level, 0)}, Response in: ${damageLabel(data.response_ticks, 0)} tick(s)`,
      options,
    ),
  ];
  return {
    tag: 'POLICE',
    headline: truncate(message !== undefined ? firstLine(String(message)) : 'Police warning', options),
    details,
  };
}

function previewPoliceSpawn(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  return headlinePreview('POLICE', `${damageLabel(data.num_drones, 0)} police drone(s) arrived!`, options);
}

function previewPoliceCombat(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const destroyed = data.destroyed ? ' - YOU WERE DESTROYED!' : '';
  return headlinePreview('POLICE', `Police drone dealt ${damageLabel(data.damage, 0)} damage${destroyed}`, options);
}

function previewPirateWarning(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const message = safeScalar(data.message);
  return headlinePreview(
    'PIRATES',
    message !== undefined ? firstLine(String(message)) : 'Pirates detected nearby!',
    options,
  );
}

function previewPirateSpawn(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  return headlinePreview('PIRATES', `${damageLabel(data.num_pirates, 1)} pirate(s) appeared!`, options);
}

function previewPirateCombat(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const destroyed = data.destroyed ? ' - YOU WERE DESTROYED!' : '';
  return headlinePreview('PIRATES', `Pirate dealt ${damageLabel(data.damage, 0)} damage${destroyed}`, options);
}

const PRIVATE_PIRATE_KEYS = [
  'wreck_id',
  'credits_earned',
  'combat_xp',
  'operator_id',
  'wreck_has_cargo',
  'wreck_has_modules',
] as const;

function isPirateDestroyedBroadcast(data: Record<string, unknown>): boolean {
  const hasPrivate = PRIVATE_PIRATE_KEYS.some((key) => data[key] !== undefined && data[key] !== null);
  if (hasPrivate) return false;
  return safeScalar(data.killer) !== undefined || safeScalar(data.message) !== undefined;
}

/** pirate_destroyed uses formatInventoryPreview for loot (PR6 / K15) — never JSON.stringify. */
function previewPirateDestroyed(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  if (isPirateDestroyedBroadcast(data)) {
    const name = scalarOr(data.pirate_name, 'Pirate');
    const boss = data.is_boss === true ? 'Boss ' : '';
    const killer = safeScalar(data.killer);
    const system = safeScalar(data.system_name) ?? safeScalar(data.system_id);
    let synthesized: string;
    if (killer !== undefined && system !== undefined) {
      synthesized = `${boss}${name} destroyed by ${killer} in ${system}!`;
    } else if (killer !== undefined) {
      synthesized = `${boss}${name} destroyed by ${killer}!`;
    } else {
      synthesized = `${boss}${name} destroyed!`;
    }
    const headline = preferDiplomacyMessage(data, synthesized);
    const attached = attachWreckSite(headline, [], data, options);
    return { tag: 'PIRATES', headline: attached.headline, details: attached.details };
  }

  const boss = data.is_boss === true ? 'Boss ' : '';
  const name = scalarOr(data.pirate_name, 'Pirate');
  const details: string[] = [];

  const credits = positiveNumber(data.credits_earned);
  if (credits !== undefined) details.push(truncate(`Credits: ${credits} credits`, options));

  const xp = positiveNumber(data.combat_xp);
  if (xp !== undefined) details.push(truncate(`Weapons XP: ${xp}`, options));

  const contents = wreckContentsLabel(data);
  if (contents !== undefined) details.push(truncate(contents, options));

  const operator = safeScalar(data.operator_id);
  if (operator !== undefined) details.push(truncate(`Drone operator: ${operator}`, options));

  if (data.loot !== undefined && data.loot !== null) {
    const lootPreview = formatInventoryPreview(data.loot);
    if (lootPreview) details.push(truncate(`Loot: ${lootPreview}`, options));
  }

  const attached = attachWreckSite(`${boss}${name} destroyed!`, details, data, options);
  const role = safeScalar(data.pirate_role);
  // Role is inline-only; append after wreck/credits/XP/loot so it never occupies the fold slot.
  if (role !== undefined) attached.details.push(truncate(`Role: ${role}`, options));
  return {
    tag: 'PIRATES',
    headline: attached.headline,
    details: attached.details,
  };
}

function quotedTransmission(message: string): string {
  const trimmed = firstLine(message);
  if (!trimmed) return '';
  const doubleQuoted = trimmed.startsWith('"') && trimmed.endsWith('"') && trimmed.length >= 2;
  if (doubleQuoted) return trimmed;
  return `"${trimmed}"`;
}

function radioLocationLabel(data: Record<string, unknown>): string | undefined {
  const poi = safeScalar(data.source_poi);
  const system = safeScalar(data.source_system);
  if (poi !== undefined && system !== undefined) return `${poi} (${system})`;
  return poi !== undefined ? String(poi) : system !== undefined ? String(system) : undefined;
}

function radioCrewLine(data: Record<string, unknown>): string | undefined {
  const crew = safeScalar(data.faction_name);
  const category = safeScalar(data.speaker_category);
  const actor = safeScalar(data.actor_name);
  const speaker = safeScalar(data.pirate_name);
  const location = radioLocationLabel(data);

  const headBits: string[] = [];
  if (crew !== undefined) {
    headBits.push(category !== undefined ? `${crew} (${category})` : String(crew));
  } else if (category !== undefined) {
    headBits.push(String(category));
  }
  if (actor !== undefined && String(actor) !== String(speaker ?? '')) {
    headBits.push(`via ${actor}`);
  }
  if (location !== undefined) headBits.push(`at ${location}`);
  if (!headBits.length) return undefined;
  return `Crew: ${headBits.join(' ')}`;
}

function radioClassLine(data: Record<string, unknown>): string | undefined {
  const editorial = safeScalar(data.editorial_class) ?? safeScalar(data.category);
  const reason = safeScalar(data.reason_code);
  const bits: string[] = [];
  if (editorial !== undefined) bits.push(`Class: ${editorial}`);
  if (reason !== undefined) bits.push(`reason=${reason}`);
  return bits.length ? bits.join('  ') : undefined;
}

function previewPirateRadio(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const speaker = safeScalar(data.pirate_name);
  const eventKey = safeScalar(data.event_key);
  const message = safeScalar(data.message);
  const quoted = message !== undefined ? quotedTransmission(String(message)) : '';

  const head: string[] = [];
  if (speaker !== undefined) head.push(String(speaker));
  if (eventKey !== undefined) head.push(`(${eventKey})`);
  let headline: string;
  if (head.length && quoted) {
    headline = `${head.join(' ')} — ${quoted}`;
  } else if (head.length) {
    headline = head.join(' ');
  } else if (quoted) {
    headline = quoted;
  } else {
    headline = 'Pirate radio';
  }

  const details: string[] = [];
  const crew = radioCrewLine(data);
  if (crew !== undefined) details.push(crew);
  const klass = radioClassLine(data);
  if (klass !== undefined) details.push(klass);

  return details.length > 0
    ? detailPreview('PIRATE RADIO', headline, details, options)
    : headlinePreview('PIRATE RADIO', headline, options);
}

function battlePoiDetail(data: Record<string, unknown>, headline: string): string | undefined {
  const poiId = nonEmptyString(data.poi_id);
  if (poiId === undefined) return undefined;
  const line = `POI: ${poiId}`;
  const details: string[] = [];
  appendFact(headline, details, line);
  return details[0];
}

function previewBattleStarted(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const headline = `Battle started! ID: ${safeScalar(data.battle_id) ?? 'unknown'}`;
  const poi = battlePoiDetail(data, headline);
  return poi === undefined
    ? headlinePreview('BATTLE', headline, options)
    : detailPreview('BATTLE', headline, [poi], options);
}

function previewBattleUpdate(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const tickScalar = safeScalar(data.tick);
  const tick = tickScalar !== undefined ? String(tickScalar) : '?';
  const message = safeScalar(data.message);
  return headlinePreview(
    'BATTLE',
    `Battle tick ${tick} - ${message !== undefined ? firstLine(String(message)) : 'combat continues'}`,
    options,
  );
}

function previewBattleDamage(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  return headlinePreview(
    'BATTLE',
    `${safeScalar(data.attacker) ?? 'unknown'} hit ${safeScalar(data.target) ?? 'unknown'} for ${damageLabel(data.damage, 0)} damage`,
    options,
  );
}

function previewBattleJoined(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  return headlinePreview('BATTLE', `${safeScalar(data.username) ?? 'Someone'} joined the battle`, options);
}

const BATTLE_LEFT_REASON_HEADLINES: Readonly<Record<string, (name: string) => string>> = {
  fled: (name) => `${name} fled the battle`,
  destroyed: (name) => `${name} was destroyed — combat over`,
  knocked_out: (name) => `${name} was knocked out of the arena — ship restored`,
  emergency_warp: (name) => `${name} emergency-warped out of the battle`,
  emergency_cloak: (name) => `${name} emergency-cloaked out of the battle`,
};

type ArenaChallengeRenderInput = {
  challenger: string;
  challenged: string;
  battleId?: string;
  matchContext?: string;
};

type ArenaChallengeRender = (input: ArenaChallengeRenderInput) => { headline: string; details: string[] };

const ARENA_CHALLENGE_EVENT_RENDERS: Readonly<Record<string, ArenaChallengeRender>> = {
  received: ({ challenger, matchContext }) => ({
    headline: `${challenger} challenged you to an arena match`,
    details: [...(matchContext !== undefined ? [matchContext] : []), 'Use: arena accept | arena decline'],
  }),
  accepted: ({ challenged, battleId }) => ({
    headline:
      battleId !== undefined
        ? `${challenged} accepted your arena challenge — battle ${battleId}`
        : `${challenged} accepted your arena challenge`,
    details: [...(battleId !== undefined ? [`Battle started (ID: ${battleId})`] : []), 'Next: get_battle_status'],
  }),
  declined: ({ challenged }) => ({
    headline: `${challenged} declined your arena challenge`,
    details: [],
  }),
  cancelled: ({ challenger }) => ({
    headline: `${challenger} cancelled the arena challenge`,
    details: [],
  }),
};

function previewBattleLeft(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const name = String(safeScalar(data.username) ?? 'Someone');
  const token = previewToken(data.reason);
  const gloss =
    token !== undefined && Object.hasOwn(BATTLE_LEFT_REASON_HEADLINES, token)
      ? BATTLE_LEFT_REASON_HEADLINES[token]
      : undefined;
  const headline = gloss !== undefined ? gloss(name) : `${name} left the battle`;
  return headlinePreview('BATTLE', headline, options);
}

/** max_side_size 0 is the full-fleet sentinel, not "zero ships". */
function arenaReceivedMatchContext(data: Record<string, unknown>): string | undefined {
  const sizeAndPlace: string[] = [];
  const sideSize = finiteNumber(data.max_side_size);
  if (sideSize === 1) sizeAndPlace.push('solo');
  else if (sideSize === 0) sizeAndPlace.push('full fleet');
  else if (sideSize !== undefined && Number.isInteger(sideSize) && sideSize > 1) {
    sizeAndPlace.push(`up to ${sideSize} ships per side`);
  }

  const poi = safeScalar(data.poi_id);
  if (poi !== undefined) sizeAndPlace.push(`at ${poi}`);

  const expiresTick = finiteNumber(data.expires_tick);
  const expires = expiresTick !== undefined ? `expires tick ${expiresTick}` : undefined;
  if (sizeAndPlace.length === 0) return expires;
  if (expires === undefined) return sizeAndPlace.join(' ');
  return `${sizeAndPlace.join(' ')} · ${expires}`;
}

function previewArenaChallenge(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const token = previewToken(data.event);
  const render =
    token !== undefined && Object.hasOwn(ARENA_CHALLENGE_EVENT_RENDERS, token)
      ? ARENA_CHALLENGE_EVENT_RENDERS[token]
      : undefined;
  if (render === undefined) {
    return headlinePreview('ARENA', 'Arena challenge updated', options);
  }

  const battleScalar = safeScalar(data.battle_id);
  const { headline, details } = render({
    challenger: scalarOr(data.challenger_name, 'Someone'),
    challenged: scalarOr(data.challenged_name, 'Someone'),
    battleId: battleScalar !== undefined ? String(battleScalar) : undefined,
    matchContext: arenaReceivedMatchContext(data),
  });
  return details.length > 0
    ? detailPreview('ARENA', headline, details, options)
    : headlinePreview('ARENA', headline, options);
}

const ARENA_OBJECTIVE_LABELS: Readonly<Record<string, string>> = {
  survive_ticks: 'survive ticks',
  time_limit: 'time limit',
  enemy_escaped: 'enemy escaped',
};

type ArenaObjectiveRender = (input: { waveName?: string; enemiesLine?: string; objectiveLabel?: string }) => {
  headline: string;
  details: string[];
};

const ARENA_OBJECTIVE_EVENT_RENDERS: Readonly<Record<string, ArenaObjectiveRender>> = {
  wave_arrived: ({ waveName, enemiesLine }) => ({
    headline: waveName !== undefined ? `Wave arrived: ${waveName}` : 'Wave arrived',
    details: [enemiesLine].filter((line): line is string => typeof line === 'string' && line.length > 0),
  }),
  objective_won: ({ objectiveLabel }) => ({
    headline: objectiveLabel !== undefined ? `Objective won (${objectiveLabel})` : 'Objective won',
    details: [],
  }),
  objective_lost: ({ objectiveLabel }) => ({
    headline: objectiveLabel !== undefined ? `Objective lost (${objectiveLabel})` : 'Objective lost',
    details: [],
  }),
};

function formatArenaObjectiveEnemyDigest(value: unknown, limit = 6): string | undefined {
  if (!Array.isArray(value)) return undefined;
  const parts: string[] = [];
  for (const entry of value) {
    if (!isRecord(entry)) continue;
    const name = safeScalar(entry.name);
    if (name === undefined) continue;
    const shipClass = safeScalar(entry.ship_class);
    const flees = entry.flees === true;
    const tags: string[] = [];
    if (shipClass !== undefined) tags.push(String(shipClass));
    if (flees) tags.push('flees');
    parts.push(tags.length ? `${name} (${tags.join(', ')})` : String(name));
  }
  if (!parts.length) return undefined;
  const preview = parts.slice(0, limit).join(' · ');
  const extra = parts.length > limit ? `, +${parts.length - limit} more` : '';
  return `${preview}${extra}`;
}

function previewArenaObjective(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const token = previewToken(data.event);
  const render =
    token !== undefined && Object.hasOwn(ARENA_OBJECTIVE_EVENT_RENDERS, token)
      ? ARENA_OBJECTIVE_EVENT_RENDERS[token]
      : undefined;

  const message = safeScalar(data.message);
  const messageLine = message !== undefined ? firstLine(String(message)) : '';

  if (render === undefined) {
    return headlinePreview('ARENA', messageLine || 'Arena objective updated', options);
  }

  const objectiveToken = previewToken(data.objective);
  const objectiveLabel =
    objectiveToken !== undefined && Object.hasOwn(ARENA_OBJECTIVE_LABELS, objectiveToken)
      ? ARENA_OBJECTIVE_LABELS[objectiveToken]
      : undefined;

  const { headline, details } = render({
    waveName: safeScalar(data.wave_name) !== undefined ? String(safeScalar(data.wave_name)) : undefined,
    enemiesLine: formatArenaObjectiveEnemyDigest(data.enemies),
    objectiveLabel,
  });

  if (messageLine && messageLine !== token && !details.includes(messageLine)) {
    appendFact(headline, details, messageLine);
  }

  return details.length > 0
    ? detailPreview('ARENA', headline, details, options)
    : headlinePreview('ARENA', headline, options);
}

function previewBattleEnded(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const reason = safeScalar(data.reason);
  const message = safeScalar(data.message);
  const reasonToken = nonEmptyString(reason) ?? '';
  const messageLine = message !== undefined ? firstLine(String(message)) : '';

  let headline: string;
  if (reasonToken) {
    headline = `Battle ended (${reasonToken})`;
  } else if (messageLine) {
    headline = `Battle ended! ${messageLine}`;
  } else {
    headline = 'Battle ended!';
  }

  const details: string[] = [];
  if (data.winning_side === -1 || data.winning_side === -1n) {
    details.push('no winning side');
  } else if (typeof data.winning_side !== 'bigint') {
    const winningSide = Number(data.winning_side);
    if (finiteNumber(winningSide) === -1) details.push('no winning side');
  }
  if (reasonToken && messageLine && messageLine !== reasonToken) {
    appendFact(headline, details, messageLine);
  }

  return details.length > 0
    ? detailPreview('BATTLE', headline, details, options)
    : headlinePreview('BATTLE', headline, options);
}

function prizeShipLabel(data: Record<string, unknown>): string | undefined {
  const name = safeScalar(data.ship_name);
  const shipClass = safeScalar(data.ship_class);
  const nameText = name !== undefined ? String(name) : undefined;
  const classText = shipClass !== undefined ? String(shipClass) : undefined;
  return nameText ?? classText;
}

function prizeLocationLabel(data: Record<string, unknown>): string | undefined {
  const poi = safeScalar(data.poi_id);
  const system = safeScalar(data.system_id);
  if (poi !== undefined && system !== undefined) return `${poi} (${system})`;
  return poi !== undefined ? String(poi) : system !== undefined ? String(system) : undefined;
}

function prizeWreckLine(data: Record<string, unknown>): string | undefined {
  const wreckId = safeScalar(data.wreck_id);
  if (wreckId === undefined) return undefined;
  const poi = safeScalar(data.poi_id);
  const system = safeScalar(data.system_id);
  if (poi !== undefined && system !== undefined) return `wreck ${wreckId} at ${poi} (${system})`;
  if (poi !== undefined) return `wreck ${wreckId} at ${poi}`;
  if (system !== undefined) return `wreck ${wreckId} in ${system}`;
  return `wreck ${wreckId}`;
}

function formatCaptorSubject(username: string | undefined, captorKind: unknown): string {
  const kind = normalizeCaptorKind(captorKind);
  if (kind === undefined) return username ?? 'Someone';
  if (kind === 'player') return username ?? 'A player';
  if (kind === 'pirate') return username !== undefined ? `Pirate ${username}` : 'A pirate';
  if (kind === 'npc') return username !== undefined ? `NPC ${username}` : 'An NPC';
  return username !== undefined ? `${username} (${kind})` : kind;
}

function previewShipCaptured(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const captor = safeScalar(data.captor_username);
  const formerOwner = safeScalar(data.former_owner_username);
  const shipClass = safeScalar(data.ship_class);
  if (captor === undefined && formerOwner === undefined && shipClass === undefined) {
    return { ...headlinePreview('CAPTURE', 'Ship captured', options), severity: 'success' };
  }

  const username = captor !== undefined ? String(captor) : undefined;
  const subject = formatCaptorSubject(username, data.captor_kind);
  const classText = shipClass !== undefined ? String(shipClass) : 'ship';
  const formerText = formerOwner !== undefined ? String(formerOwner) : 'Someone';
  const headline = `${subject} captured ${classText} from ${formerText}`;

  const prizeId = prizeFieldText(data.prize_id);
  const details: string[] = [];
  if (prizeId !== undefined) {
    details.push(truncate(`Use: claim_prize prize_id=${prizeId}`, options));
  }

  const attached = attachSite(headline, details, formatPrizeCaptureSite(data), options);
  return {
    tag: 'CAPTURE',
    headline: attached.headline,
    details: attached.details,
    severity: 'success',
  };
}

function previewPrizeUpdate(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const prizeId = safeScalar(data.prize_id);
  const statusScalar = safeScalar(data.status);
  const status = typeof statusScalar === 'string' ? statusScalar.trim() : undefined;
  const nameText = safeScalar(data.ship_name);
  const classText = safeScalar(data.ship_class);
  const hasIdentity =
    prizeId !== undefined || nameText !== undefined || classText !== undefined || statusScalar !== undefined;

  if (!hasIdentity) {
    return { ...headlinePreview('PRIZE', 'Prize update', options), severity: 'neutral' };
  }

  const waitReason = safeScalar(data.wait_reason);
  const knownPrizeStatuses = new Set([
    'available',
    'claimed',
    'in_transit',
    'delivered',
    'destroyed',
    'expired',
    'recaptured',
  ]);
  const isUnknown = status !== undefined && !knownPrizeStatuses.has(status);
  const isInTransit = status === 'in_transit';
  const showWait = (isInTransit || isUnknown) && waitReason !== undefined;
  const showLocation = isInTransit || (isUnknown && waitReason !== undefined);

  let clause: string;
  let severity: NotificationSeverity;
  const details: string[] = [];

  if (status === 'delivered') {
    clause = 'delivered';
    severity = 'success';
  } else if (status === 'destroyed') {
    clause = 'destroyed';
    severity = 'danger';
    const wreckLine = prizeWreckLine(data);
    if (wreckLine !== undefined) details.push(wreckLine);
  } else if (status === 'expired') {
    clause = 'expired';
    severity = 'warning';
    const wreckLine = prizeWreckLine(data);
    if (wreckLine !== undefined) details.push(wreckLine);
  } else if (status === 'recaptured') {
    clause = 'recaptured';
    severity = 'danger';
  } else if (status === 'available') {
    clause = 'available';
    severity = 'info';
    details.push(prizeId !== undefined ? `Use: claim_prize prize_id=${prizeId}` : 'Use: get_nearby then claim_prize');
  } else if (status === 'claimed') {
    clause = 'claimed';
    severity = 'info';
    if (prizeId !== undefined) details.push(`Use: service_prize prize_id=${prizeId}`);
  } else if (isInTransit && waitReason !== undefined) {
    clause = 'in transit';
    severity = 'warning';
    if (prizeId !== undefined) details.push(`Use: service_prize prize_id=${prizeId}`);
  } else if (isInTransit) {
    clause = 'in transit';
    severity = 'info';
  } else if (status) {
    clause = `(${status})`;
    severity = 'warning';
    if (prizeId !== undefined) details.push(`Use: service_prize prize_id=${prizeId}`);
  } else {
    clause = 'updated';
    severity = 'neutral';
    if (prizeId !== undefined) details.push(`Use: service_prize prize_id=${prizeId}`);
  }

  const shipLabel = prizeShipLabel(data);
  let headline = 'Prize';
  if (prizeId !== undefined) headline += ` ${prizeId}`;
  if (shipLabel !== undefined) headline += ` (${shipLabel})`;
  headline += ` ${clause}`;
  if (showWait) headline += ` (${waitReason})`;
  if (showLocation) {
    const location = prizeLocationLabel(data);
    if (location !== undefined) headline += ` at ${location}`;
  }
  if (status === 'delivered') {
    const destination = safeScalar(data.destination_base_id);
    if (destination !== undefined) headline += ` to ${destination}`;
  }

  const message = safeScalar(data.message);
  const messageLine = message !== undefined ? firstLine(String(message)) : '';
  if (details.length > 0 && messageLine && messageLine !== headline) {
    appendFact(headline, details, messageLine);
  }

  return {
    ...(details.length > 0
      ? detailPreview('PRIZE', headline, details, options)
      : headlinePreview('PRIZE', headline, options)),
    severity,
  };
}

function formatBattleSidesDigest(value: unknown): string | undefined {
  if (!Array.isArray(value) || value.length === 0) return undefined;
  const sides: Array<{ sideId: number; playerCount: number }> = [];
  for (const entry of value) {
    if (!isRecord(entry)) return undefined;
    const sideId = finiteNumber(entry.side_id);
    const playerCount = finiteNumber(entry.player_count);
    if (sideId === undefined || playerCount === undefined) return undefined;
    sides.push({ sideId, playerCount });
  }
  sides.sort((left, right) => left.sideId - right.sideId);
  return sides.map((side) => String(side.playerCount)).join('v');
}

/** Integer tick as sent, including 0. Floats, strings, and other values are omitted. */
function battleFeedTickText(value: unknown): string | undefined {
  if (typeof value === 'bigint') return value.toString();
  if (typeof value === 'number' && Number.isInteger(value)) return Object.is(value, -0) ? '0' : String(value);
  return undefined;
}

/** First line, trimmed. Blank and non-strings are omitted. */
function battleFeedText(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const text = (value.split(/\r?\n/, 1)[0] ?? '').trim();
  return text || undefined;
}

function battleFeedShipText(ship: Record<string, unknown>): string | undefined {
  const name = battleFeedText(ship.name);
  const tags: string[] = [];
  const kind = battleFeedText(ship.kind);
  const status = battleFeedText(ship.status);
  if (kind !== undefined) tags.push(kind);
  if (status !== undefined) tags.push(status);
  if (ship.own === true) tags.push('own');
  if (name !== undefined && tags.length > 0) return `${name} (${tags.join(', ')})`;
  if (name !== undefined) return name;
  if (tags.length > 0) return `(${tags.join(', ')})`;
  return undefined;
}

function battleFeedShipsClause(value: unknown): string | undefined {
  if (!Array.isArray(value) || value.length === 0) return undefined;
  const parts: string[] = [];
  for (const entry of value) {
    if (!isRecord(entry)) continue;
    const text = battleFeedShipText(entry);
    if (text !== undefined) parts.push(text);
  }
  return parts.length > 0 ? parts.join(', ') : undefined;
}

function battleFeedUpdateLine(update: unknown): string | undefined {
  if (!isRecord(update)) return undefined;
  const event = battleFeedText(update.event);
  const battle = isRecord(update.battle) ? update.battle : undefined;
  const battleId = battle !== undefined ? battleFeedText(battle.battle_id) : undefined;
  const place =
    battle !== undefined ? (battleFeedText(battle.system_name) ?? battleFeedText(battle.system_id)) : undefined;
  const ships = battle !== undefined ? battleFeedShipsClause(battle.your_ships) : undefined;
  const head = [event, battleId].filter((part): part is string => part !== undefined).join(' ');
  let line = head;
  if (place !== undefined) line = line.length > 0 ? `${line} in ${place}` : place;
  if (ships !== undefined) line = line.length > 0 ? `${line}: ${ships}` : ships;
  return line.length > 0 ? line : undefined;
}

/** Notification_battle_feed_update. Headline is the update count. No cached battle and no invented location or winner. */
function previewBattleFeedUpdate(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const updates = Array.isArray(data.updates) ? data.updates : [];
  const noun = updates.length === 1 ? 'update' : 'updates';
  const tick = battleFeedTickText(data.tick);
  const headline =
    tick !== undefined ? `${updates.length} battle ${noun} (tick ${tick})` : `${updates.length} battle ${noun}`;
  const details = updates
    .map((update) => battleFeedUpdateLine(update))
    .filter((line): line is string => line !== undefined)
    .map((line) => truncate(line, options));
  return {
    tag: 'BATTLE',
    headline: truncate(headline, options),
    details,
  };
}

function previewBattleAlert(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const message = safeScalar(data.message);
  const messageLine = message !== undefined ? firstLine(String(message)) : '';
  const systemId = nonEmptyString(data.system_id);
  const headline = messageLine || (systemId !== undefined ? `Battle in ${systemId}` : 'Battle alert');

  const details: string[] = [];
  const battleId = nonEmptyString(data.battle_id);
  if (battleId !== undefined) appendFact(headline, details, `ID: ${battleId}`);
  const poi = battlePoiDetail(data, headline);
  if (poi !== undefined) details.push(poi);
  appendFact(headline, details, formatBattleSidesDigest(data.sides));

  const preview = details.length
    ? detailPreview('BATTLE', headline, details, options)
    : headlinePreview('BATTLE', headline, options);
  return { ...preview, severity: 'warning' };
}

export const byType: Readonly<Record<string, PreviewHandler>> = {
  combat_update: previewCombatUpdate,
  player_died: previewPlayerDied,
  player_kill: previewPlayerKill,
  police_warning: previewPoliceWarning,
  police_spawn: previewPoliceSpawn,
  police_combat: previewPoliceCombat,
  pirate_warning: previewPirateWarning,
  pirate_spawn: previewPirateSpawn,
  pirate_combat: previewPirateCombat,
  pirate_destroyed: previewPirateDestroyed,
  pirate_radio: previewPirateRadio, // 0.578.1 intercept; coarse type is system, not combat
  battle_started: previewBattleStarted,
  battle_update: previewBattleUpdate,
  battle_damage: previewBattleDamage,
  battle_joined: previewBattleJoined,
  battle_left: previewBattleLeft,
  battle_ended: previewBattleEnded,
  battle_feed_update: previewBattleFeedUpdate,
  battle_alert: previewBattleAlert,
  arena_challenge: previewArenaChallenge,
  arena_objective: previewArenaObjective, // 0.597.0 NPC waves/verdict; coarse type is system, not combat
  ship_captured: previewShipCaptured,
  prize_update: previewPrizeUpdate,
};

type TagColor = 'green' | 'green-bright' | 'red' | 'red-bright' | 'yellow' | 'cyan' | 'blue' | 'magenta';

export const tagColors: Readonly<Record<string, TagColor>> = {
  COMBAT: 'red',
  POLICE: 'red',
  PIRATES: 'red',
  'PIRATE RADIO': 'red',
  BATTLE: 'red',
  ARENA: 'red',
  DEATH: 'red-bright',
  KILL: 'green-bright',
  CAPTURE: 'green-bright',
  PRIZE: 'yellow',
};
