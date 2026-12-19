import { finiteNumber, isRecord } from './helpers.ts';

const STAGE_HOPS = ['incoming_damage', 'after_shield_resist', 'after_type_resist', 'after_flat_reduction'] as const;

export type BattleDefenseLineKind = 'component' | 'attack';

export type BattleLogAttackRow = {
  tick: unknown;
  from: string;
  to: string;
  hit: string;
  shieldHull: string;
  defense: string;
  reflectedEnergy?: string;
  shockDamage?: string;
};

export function formatBattleHitScale(value: unknown): string | undefined {
  const n = finiteNumber(value);
  if (n === undefined) return undefined;
  const pct = Math.abs(n) <= 1 ? n * 100 : n;
  return Number.isInteger(pct) ? pct.toFixed(0) : pct.toFixed(1);
}

export function formatBattleHitChance(value: unknown): string | undefined {
  const scale = formatBattleHitScale(value);
  return scale === undefined ? undefined : `${scale}%`;
}

export function formatShieldHull(shield: unknown, hull: unknown): string {
  const s = finiteNumber(shield);
  const h = finiteNumber(hull);
  if (s !== undefined && h !== undefined) return `${s}/${h}`;
  if (s !== undefined) return `${s}s`;
  if (h !== undefined) return `${h}h`;
  return '';
}

export function resolveCombatantLabel(id: unknown, snapshots: unknown): string {
  const fallback = id === undefined || id === null ? '' : String(id);
  if (!Array.isArray(snapshots)) return fallback;
  for (const snapshot of snapshots) {
    if (!isRecord(snapshot) || snapshot.player_id !== id) continue;
    const base = stringLabel(snapshot.username) ?? fallback;
    return snapshot.is_boss === true ? `Boss ${base}` : base;
  }
  return fallback;
}

export function formatBattleDefenseLine(source: Record<string, unknown>, kind: BattleDefenseLineKind): string {
  if (kind === 'attack') {
    return [
      firstWeaponName(source),
      stringLabel(source.damage_type),
      formatResistBuckets(source),
      formatIgnoredFlag(source),
    ]
      .filter(Boolean)
      .join(' ');
  }

  return [
    stringLabel(source.weapon_name),
    stringLabel(source.damage_type),
    formatStageChain(source),
    formatResistBuckets(source),
    formatComponentFlags(source),
  ]
    .filter(Boolean)
    .join(' ');
}

export function battleLogAttackRows(entries: unknown): BattleLogAttackRow[] {
  if (!Array.isArray(entries)) return [];
  const rows: BattleLogAttackRow[] = [];
  for (const [index, entry] of entries.entries()) {
    if (!isRecord(entry)) continue;
    const tick = entry.tick ?? entry.battle_tick ?? index;
    const snapshots = entry.snapshots;
    const attacks = Array.isArray(entry.attacks) ? entry.attacks.filter(isRecord) : [];
    for (const attack of attacks) {
      const fired = firedWeapons(attack);
      if (fired.length === 0) {
        if (attack.hit_success === false) {
          rows.push(combatantRow(tick, attack, snapshots, 'miss', '', missDefense(attack)));
          continue;
        }
        const components = recordComponents(attack.defense_components);
        if (components.length > 0) {
          for (const component of components) {
            rows.push(
              combatantRow(
                tick,
                attack,
                snapshots,
                hitCell(attack.hit_success),
                formatShieldHull(component.shield_damage, component.hull_damage),
                formatBattleDefenseLine(component, 'component'),
              ),
            );
          }
          continue;
        }
        rows.push(
          combatantRow(
            tick,
            attack,
            snapshots,
            hitCell(attack.hit_success),
            formatShieldHull(attack.shield_damage, attack.hull_damage),
            formatBattleDefenseLine(attack, 'attack'),
          ),
        );
        continue;
      }

      const hitLabel = volleyHitCell(attack, fired);
      const byId = new Map<string, Record<string, unknown>>();
      for (const component of recordComponents(attack.defense_components)) {
        const id = stringLabel(component.weapon_instance_id);
        if (id && !byId.has(id)) byId.set(id, component);
      }

      for (const weapon of fired) {
        const id = stringLabel(weapon.instance_id);
        const component = id ? byId.get(id) : undefined;
        if (weaponConnected(weapon) && component) {
          rows.push(
            combatantRow(
              tick,
              attack,
              snapshots,
              hitLabel,
              formatShieldHull(component.shield_damage, component.hull_damage),
              formatBattleDefenseLine(component, 'component'),
            ),
          );
          continue;
        }
        if (weaponConnected(weapon)) {
          rows.push(combatantRow(tick, attack, snapshots, hitLabel, '', unmatchedHitDefense(weapon)));
          continue;
        }
        rows.push(combatantRow(tick, attack, snapshots, hitLabel, '', weaponMissDefense(weapon, attack)));
      }
    }
  }
  return rows;
}

export function battleLogCombatantRows(entries: unknown): Array<Record<string, unknown>> {
  if (!Array.isArray(entries)) return [];
  const roster = new Map<unknown, Record<string, unknown>>();
  for (const entry of entries) {
    if (!isRecord(entry) || !Array.isArray(entry.snapshots)) continue;
    for (const snapshot of entry.snapshots) {
      if (!isRecord(snapshot) || snapshot.player_id === undefined || snapshot.player_id === null) continue;
      roster.set(snapshot.player_id, snapshot);
    }
  }
  return [...roster.values()];
}

function weaponFired(weapon: Record<string, unknown>): boolean {
  return (
    finiteNumber(weapon.hit_chance) !== undefined ||
    finiteNumber(weapon.hit_roll) !== undefined ||
    weapon.hit_success === true ||
    weapon.hit_success === false
  );
}

function weaponConnected(weapon: Record<string, unknown>): boolean {
  return weapon.hit_success === true;
}

function firedWeapons(attack: Record<string, unknown>): Array<Record<string, unknown>> {
  if (!Array.isArray(attack.weapons)) return [];
  return attack.weapons.filter(isRecord).filter(weaponFired);
}

function volleyHitCell(attack: Record<string, unknown>, fired: Array<Record<string, unknown>>): string {
  if (fired.length === 0) {
    if (attack.hit_success === true) return 'hit';
    if (attack.hit_success === false) return 'miss';
    return '';
  }
  const n = fired.filter(weaponConnected).length;
  const m = fired.length;
  if (n === 0) return 'miss';
  if (m === 1) return 'hit';
  return `hit ${n}/${m}`;
}

function recordComponents(value: unknown): Array<Record<string, unknown>> {
  return Array.isArray(value) ? value.filter(isRecord) : [];
}

function unmatchedHitDefense(weapon: Record<string, unknown>): string {
  return [stringLabel(weapon.name), stringLabel(weapon.damage_type)].filter(Boolean).join(' ');
}

function weaponMissDefense(weapon: Record<string, unknown>, attack: Record<string, unknown>): string {
  const parts: string[] = [];
  const name = stringLabel(weapon.name);
  if (name) parts.push(name);
  const chance = formatBattleHitChance(weapon.hit_chance) ?? formatBattleHitChance(attack.hit_chance);
  if (chance !== undefined) parts.push(`chance ${chance}`);
  const roll = formatBattleHitScale(weapon.hit_roll); // never attack.hit_roll
  if (roll !== undefined) parts.push(`roll ${roll}`);
  return parts.join(' ');
}

function combatantRow(
  tick: unknown,
  attack: Record<string, unknown>,
  snapshots: unknown,
  hit: string,
  shieldHull: string,
  defense: string,
): BattleLogAttackRow {
  const row: BattleLogAttackRow = {
    tick,
    from: resolveCombatantLabel(attack.attacker_id, snapshots),
    to: resolveCombatantLabel(attack.target_id, snapshots),
    hit,
    shieldHull,
    defense,
  };
  const reflected = formatFiniteAsSent(attack.reflected_energy);
  if (reflected !== undefined) row.reflectedEnergy = reflected;
  const shock = formatFiniteAsSent(attack.shock_damage);
  if (shock !== undefined) row.shockDamage = shock;
  return row;
}

/** Finite number or bigint as sent, including 0. Strings are not coerced. */
export function formatFiniteAsSent(value: unknown): string | undefined {
  if (typeof value === 'bigint') return value.toString();
  if (typeof value === 'number' && Number.isFinite(value)) return Object.is(value, -0) ? '0' : String(value);
  return undefined;
}

function hitCell(hitSuccess: unknown): string {
  if (hitSuccess === true) return 'hit';
  if (hitSuccess === false) return 'miss';
  return '';
}

function missDefense(attack: Record<string, unknown>): string {
  const parts: string[] = [];
  const chance = formatBattleHitChance(attack.hit_chance);
  if (chance !== undefined) parts.push(`chance ${chance}`);
  const roll = formatBattleHitScale(attack.hit_roll);
  if (roll !== undefined) parts.push(`roll ${roll}`);
  return parts.join(' ');
}

function stringLabel(value: unknown): string | undefined {
  return typeof value === 'string' && value ? value : undefined;
}

function firstWeaponName(source: Record<string, unknown>): string | undefined {
  if (!Array.isArray(source.weapons)) return undefined;
  const weapon = source.weapons.find(isRecord);
  return weapon ? stringLabel(weapon.name) : undefined;
}

function formatStageChain(source: Record<string, unknown>): string {
  return STAGE_HOPS.map((key) => finiteNumber(source[key]))
    .filter((n): n is number => n !== undefined)
    .join('→');
}

function formatResistBuckets(source: Record<string, unknown>): string {
  const parts = (
    [
      ['S', source.shield_resist_pct],
      ['T', source.type_resist_pct],
      ['F', source.flat_reduction_pct],
    ] as const
  )
    .filter(([, value]) => finiteNumber(value) !== undefined)
    .map(([label, value]) => `${label}${finiteNumber(value)}`);
  return parts.length ? `(${parts.join(' ')})` : '';
}

function formatIgnoredFlag(source: Record<string, unknown>): string | undefined {
  const n = finiteNumber(source.ignored_resistance_pct);
  const ign = n === undefined ? undefined : `${n}%`;
  return ign ? `ign ${ign}` : undefined;
}

function formatComponentFlags(source: Record<string, unknown>): string {
  const flags: string[] = [];
  if (source.ignore_all_defense === true) flags.push('bypass');
  const ign = formatIgnoredFlag(source);
  if (ign) flags.push(ign);
  const sbypass = finiteNumber(source.shield_bypass_pct);
  if (sbypass !== undefined && sbypass !== 0) flags.push(`sbypass ${sbypass}%`);
  const abypass = finiteNumber(source.armor_bypass_pct);
  if (abypass !== undefined && abypass !== 0) flags.push(`abypass ${abypass}%`);
  return flags.join(' ');
}
