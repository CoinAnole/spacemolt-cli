import { formatDockStateLine } from './display/dock-state.ts';
import { activeMissionProgressEntries, isV2MissionsEnvelope } from './display/generic.ts';
import { formatIntegerText } from './display/helpers.ts';
import { jumpArrivalLawLines } from './display/local-laws.ts';
import {
  formatMissingMaterialsPreview,
  isMissingMaterialErrorCode,
  parseMissingMaterialRows,
} from './error-details.ts';
import { NON_COMPLETION_ACTION_RESULT_COMMANDS, normalizeActionResultCommand } from './notification-events.ts';
import {
  appendFact,
  collectScalarBits,
  detailPreview,
  finiteNumber,
  firstLine,
  formatCountMap,
  GENERIC_SCALAR_KEYS,
  headlinePreview,
  isRecord,
  type NormalizedNotification,
  type NotificationPreview,
  omittedBulkyHint,
  optionalCount,
  type PairLeaf,
  type PreviewHandler,
  type ResolvedPreviewOptions,
  safeScalar,
  scalarOr,
  TABLE_DETAIL_FOLD_LIMIT,
  truncate,
} from './notification-format-kernel.ts';
import { fleetDockIdentity, MOVE_STATUS_HINT, UNSOLICITED_MOVE_FALLBACK } from './notification-format-move.ts';

/**
 * Compact action_result details (Policy 3 field priority for details tree).
 * Prefers details.message, then selected scalars — never nested ship/location dumps.
 */
export function formatActionResultDetails(details: Record<string, unknown>): string | undefined {
  const message = safeScalar(details.message);
  if (message !== undefined) return String(message);

  const bits: string[] = [];
  const action = safeScalar(details.action);
  if (action !== undefined) bits.push(String(action));
  const system = safeScalar(details.system) ?? safeScalar(details.system_id);
  if (system !== undefined) bits.push(`→ ${system}`);
  const poi = safeScalar(details.poi) ?? safeScalar(details.poi_name);
  if (poi !== undefined) bits.push(`@ ${poi}`);
  const item = safeScalar(details.item_name) ?? safeScalar(details.item_id);
  if (item !== undefined) {
    const quantity = optionalCount(details.quantity);
    bits.push(quantity !== undefined ? `${quantity.text}× ${item}` : String(item));
  }
  for (const key of ['module_id', 'storage_total', 'cargo_remaining'] as const) {
    const value = safeScalar(details[key]);
    if (value !== undefined) bits.push(`${key}=${value}`);
  }
  return bits.length ? bits.join(' ') : undefined;
}

const MISSION_PROGRESS_LINE_LIMIT = 8;

interface ActionResultLeafFlags {
  stringResult?: boolean;
  appendJumpLaws?: boolean;
  suppressDockWhenIdentity?: boolean;
  useGetStatus?: boolean;
  missionEnvelope?: boolean;
}

/** Event copy for an action_result command. Default is `{command} (tick N)`. */
export function actionResultEventHeadline(command: string, tick: unknown, data?: Record<string, unknown>): string {
  const tickLabel = tick ?? '?';
  switch (command) {
    case 'player_died':
      return `You died (tick ${tickLabel})`;
    case 'ship_captured': {
      const result = data && isRecord(data.result) ? data.result : undefined;
      const dockLine = formatDockStateLine(result?.location);
      const resultMessage = result ? safeScalar(result.message) : undefined;
      if (dockLine === undefined && resultMessage !== undefined) {
        const messageLine = firstLine(String(resultMessage));
        if (messageLine) return `${messageLine} (tick ${tickLabel})`;
      }
      return `You were captured (tick ${tickLabel})`;
    }
    case 'emergency_warp_stabilizer':
    case 'passenger_stranded':
    case 'fleet_kicked':
    case 'fleet_disbanded':
    case 'mobile_capital_transit':
      return `${UNSOLICITED_MOVE_FALLBACK[command]} (tick ${tickLabel})`;
    case 'fleet_dock': {
      const identity = data ? fleetDockIdentity(data) : undefined;
      return identity ? `Fleet docked at ${identity} (tick ${tickLabel})` : `Fleet docked (tick ${tickLabel})`;
    }
    case 'mission_objective_completed':
      return `Mission objective completed (tick ${tickLabel})`;
    case 'pathfinder_arrival':
      return `Pathfinder arrival (tick ${tickLabel})`;
    default:
      return `${command} (tick ${tickLabel})`;
  }
}

function previewActionResult(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
  flags: ActionResultLeafFlags = {},
): NotificationPreview {
  const command = normalizeActionResultCommand(data.command);
  const tick = safeScalar(data.tick);
  const result = isRecord(data.result) ? data.result : undefined;

  let headline =
    command !== undefined && NON_COMPLETION_ACTION_RESULT_COMMANDS.has(command)
      ? actionResultEventHeadline(command, tick, data)
      : `${command ?? 'action'} completed (tick ${tick ?? '?'})`;

  const details: string[] = [];
  if (flags.stringResult && typeof data.result === 'string') {
    const messageLine = firstLine(data.result);
    if (messageLine && !headline.startsWith(messageLine)) {
      details.push(truncate(messageLine, options));
    }
  } else if (result) {
    const resultMessage = safeScalar(result.message);
    if (resultMessage !== undefined) {
      const messageLine = firstLine(String(resultMessage));
      // Empty first line is pushed on purpose (`"\nfoo"`). A non-empty guard would drop it.
      if (!messageLine || !headline.startsWith(messageLine)) {
        details.push(truncate(messageLine, options));
      }
    } else {
      const nested = isRecord(result.details) ? result.details : undefined;
      const summary = nested ? formatActionResultDetails(nested) : undefined;
      if (summary) details.push(truncate(summary, options));
    }
  }

  if (data.auto_docked === true) details.push('auto-docked');
  if (data.auto_undocked === true) details.push('auto-undocked');

  if (flags.appendJumpLaws && result && isRecord(result.details)) {
    for (const line of jumpArrivalLawLines(result.details)) {
      const text = truncate(line, options);
      if (text) details.push(text);
    }
  }

  const dockLine = formatDockStateLine(result?.location);
  if (dockLine && !(flags.suppressDockWhenIdentity && fleetDockIdentity(data))) {
    details.push(truncate(dockLine, options));
  }

  if (flags.useGetStatus) {
    details.push('Use: get_status');
  }

  let skipBulky: ReadonlySet<string> | undefined;
  if (flags.missionEnvelope && result && isV2MissionsEnvelope(result.missions)) {
    skipBulky = new Set(['missions']);
    const entries = activeMissionProgressEntries(result.missions);
    if (entries.length === 0) {
      const maxMissions = finiteNumber(result.missions.max_missions);
      details.push(
        maxMissions === undefined ? 'Active missions: (none)' : `Active missions: (none) (0/${maxMissions})`,
      );
    } else {
      const ordered = [...entries.filter((entry) => entry.completed), ...entries.filter((entry) => !entry.completed)];
      const visibleCount = MISSION_PROGRESS_LINE_LIMIT - 1;
      const visible = ordered.length > MISSION_PROGRESS_LINE_LIMIT ? ordered.slice(0, visibleCount) : ordered;
      for (const entry of visible) details.push(truncate(entry.line, options));
      if (ordered.length > MISSION_PROGRESS_LINE_LIMIT) {
        details.push(`+${ordered.length - visibleCount} more missions`);
      }
      const summary = ordered[0]?.summary;
      if (summary) headline = `${headline}: ${summary}`;
    }
  }

  headline = truncate(headline, options);
  const omittedHint = omittedBulkyHint(result ?? data, skipBulky);
  return { tag: 'ACTION RESULT', headline, details, ...(omittedHint ? { omittedHint } : {}) };
}

function previewGameplayTip(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const message = safeScalar(data.message);
  return {
    tag: 'TIP',
    headline: truncate(message !== undefined ? firstLine(String(message)) : 'gameplay tip', options),
    details: [],
  };
}

function previewSystemAction(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const action = safeScalar(data.action);
  const bits = [String(action)];
  const destination = safeScalar(data.destination);
  if (destination !== undefined) bits.push(`→ ${destination}`);
  const arrival = safeScalar(data.arrival_tick);
  if (arrival !== undefined) bits.push(`(arrival tick ${arrival})`);
  if (data.is_wormhole === true) bits.push('wormhole');
  return {
    tag: 'SYSTEM',
    headline: truncate(bits.join(' '), options),
    details: [],
  };
}

/** Compact system preview. Never stringifies nested data. */
function previewSystem(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const message = safeScalar(data.message);
  if (message !== undefined) {
    return {
      tag: 'SYSTEM',
      headline: truncate(firstLine(String(message)), options),
      details: [],
    };
  }

  // No message: compact scalar bag — never nested JSON dumps of the whole data object.
  const bits = collectScalarBits(data, {
    preferredKeys: GENERIC_SCALAR_KEYS,
    maxKeys: options.maxDetails,
  });
  if (bits.length) {
    const omittedHint = omittedBulkyHint(data);
    return {
      tag: 'SYSTEM',
      headline: truncate(bits.join(', '), options),
      details: [],
      ...(omittedHint ? { omittedHint } : {}),
    };
  }

  const omittedHint = omittedBulkyHint(data);
  return {
    tag: 'SYSTEM',
    headline: 'system notification',
    details: [],
    ...(omittedHint ? { omittedHint } : {}),
  };
}

// Countdown owns the headline so table Message still shows Ns when message is long.
function previewServerRestartWarning(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const seconds = finiteNumber(data.seconds_until_restart);
  const targetVersion = safeScalar(data.target_version);
  const message = safeScalar(data.message);
  const messageLine = message !== undefined ? firstLine(String(message)) : undefined;

  let headline: string;
  if (seconds !== undefined) {
    headline = `Server restart in ${seconds}s`;
    if (targetVersion !== undefined) headline += ` (${targetVersion})`;
  } else if (messageLine) {
    headline = messageLine;
  } else {
    headline = 'Server restart warning';
  }

  const details: string[] = [];
  if (messageLine && messageLine !== headline) {
    appendFact(headline, details, messageLine);
  }

  return {
    ...detailPreview('SYSTEM', headline, details, options),
    severity: 'warning',
  };
}

function previewActionError(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const command = scalarOr(data.command, 'action');
  const tick = safeScalar(data.tick);
  const tickLabel = tick !== undefined ? String(tick) : '?';
  const code = safeScalar(data.code);
  const error = safeScalar(data.message) ?? code ?? 'unknown error';
  const headline = truncate(`${command} failed (tick ${tickLabel}): ${firstLine(String(error))}`, options);

  const details: string[] = [];
  const codeText = code !== undefined ? String(code) : undefined;
  const willAppendCode = Boolean(codeText && String(error) !== codeText);

  if (codeText && isMissingMaterialErrorCode(codeText)) {
    const rows = parseMissingMaterialRows(data.details);
    const missingLine = formatMissingMaterialsPreview(rows, {
      limit: options.maxDetails,
      maxChars: Math.min(options.maxLineLength, TABLE_DETAIL_FOLD_LIMIT),
    });
    if (missingLine && details.length < options.maxDetails) details.push(missingLine);
  }

  if (isRecord(data.details)) {
    const codeReserve = willAppendCode && details.length < options.maxDetails ? 1 : 0;
    const maxKeys = Math.max(0, options.maxDetails - details.length - codeReserve);
    for (const bit of collectScalarBits(data.details, {
      preferredKeys: GENERIC_SCALAR_KEYS,
      maxKeys,
    })) {
      details.push(truncate(bit, options));
    }
  }

  if (willAppendCode && details.length < options.maxDetails) {
    details.push(`code=${codeText}`);
  }

  return { tag: 'ACTION FAILED', headline, details };
}

function formatMissionAutoCompleteRewards(value: unknown): string | undefined {
  if (!isRecord(value)) return undefined;
  const bits: string[] = [];
  const credits = formatIntegerText(value.credits);
  if (credits !== undefined) bits.push(`${credits} cr`);
  const xp = formatCountMap(value.skill_xp);
  if (xp) bits.push(`XP: ${xp}`);
  return bits.length ? bits.join(', ') : undefined;
}

function previewCompleteMission(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const title = safeScalar(data.mission_title);
  const id = safeScalar(data.mission_id);
  const rewards = formatMissionAutoCompleteRewards(data.rewards);
  const lead = title !== undefined ? `Mission complete: ${firstLine(String(title))}` : 'Mission complete';
  const headline = rewards ? `${lead} — ${rewards}` : lead;
  const details: string[] = [];
  if (id !== undefined && title === undefined) details.push(`id ${id}`);
  const preview = details.length
    ? detailPreview('MISSION', headline, details, options)
    : headlinePreview('MISSION', headline, options);
  return { ...preview, severity: 'success' };
}

function previewError(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const code = safeScalar(data.code);
  const message = safeScalar(data.message);
  const messageLine = message !== undefined ? firstLine(String(message)) : '';
  const codeText = code !== undefined ? String(code) : undefined;

  let headline: string;
  if (messageLine && codeText && messageLine !== codeText) {
    headline = `${codeText}: ${messageLine}`;
  } else if (messageLine) {
    headline = messageLine;
  } else if (codeText) {
    headline = codeText;
  } else {
    headline = 'Error';
  }

  const details: string[] = [];
  const pending = safeScalar(data.pending_command);
  if (pending !== undefined) details.push(`pending: ${pending}`);

  if (isRecord(data.details)) {
    const maxKeys = Math.max(0, options.maxDetails - details.length);
    for (const bit of collectScalarBits(data.details, {
      preferredKeys: GENERIC_SCALAR_KEYS,
      maxKeys,
    })) {
      details.push(truncate(bit, options));
    }
  } else {
    const detailsScalar = safeScalar(data.details);
    if (detailsScalar !== undefined) details.push(truncate(firstLine(String(detailsScalar)), options));
  }

  return {
    ...detailPreview('ERROR', headline, details, options),
    severity: 'danger',
  };
}

function pairCommandLeaf(command: string, flags: ActionResultLeafFlags): PairLeaf {
  return {
    msgType: 'action_result',
    field: 'command',
    when: (data) => normalizeActionResultCommand(data.command) === command,
    handler: (data, notification, options) => previewActionResult(data, notification, options, flags),
  };
}

export const actionPairLeaves: readonly PairLeaf[] = [
  pairCommandLeaf('pathfinder_arrival', { stringResult: true }),
  pairCommandLeaf('jump', { appendJumpLaws: true }),
  pairCommandLeaf('fleet_dock', { suppressDockWhenIdentity: true }),
  ...[...MOVE_STATUS_HINT].map((command) => pairCommandLeaf(command, { useGetStatus: true })),
  pairCommandLeaf('mission_objective_completed', { missionEnvelope: true }),
];

// Case-sensitive gameplay_tip wins before a travel action on the same payload.
export const systemPairLeaves: readonly PairLeaf[] = [
  {
    msgType: 'system',
    field: 'type',
    when: (data) => data.type === 'gameplay_tip',
    handler: previewGameplayTip,
  },
  {
    msgType: 'system',
    field: 'action',
    when: (data) => safeScalar(data.action) !== undefined,
    handler: previewSystemAction,
  },
];

type TagColor = 'green' | 'green-bright' | 'red' | 'red-bright' | 'yellow' | 'cyan' | 'blue' | 'magenta';

export const tagColors: Readonly<Record<string, TagColor>> = {
  'ACTION RESULT': 'green',
  'ACTION FAILED': 'red-bright',
  SYSTEM: 'magenta',
  TIP: 'yellow',
  ERROR: 'red-bright',
  MISSION: 'green',
};

export const byType: Readonly<Record<string, PreviewHandler>> = {
  action_result: previewActionResult,
  action_error: previewActionError,
  system: previewSystem,
  server_restart_warning: previewServerRestartWarning,
  complete_mission: previewCompleteMission,
  error: previewError,
};
