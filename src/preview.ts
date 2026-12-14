import { applyCommandPayloadTransforms, applyPayloadTransforms, reservedRoutingActionError } from './args.ts';
import { REFUSED_HOME_BASE_RESPAWN_HELP } from './command-descriptions.ts';
import {
  applyPathParams,
  buildRequestUrl,
  type CommandConfig,
  sanitizeListBattlesPayload,
  V2_TOOL_MAP,
  type V2Route,
} from './commands.ts';
import { stringifyApiJson } from './json-number.ts';
import { API_BASE } from './runtime.ts';
import type { APIResponse } from './types.ts';

const RISK_NOTES: Record<string, string[]> = {
  sell: [
    'Sells cargo from your active ship.',
    'auto_list=true may create a player sell order for unsold quantity at the average fill price and pays no listing fee.',
  ],
  buy: [
    'Buys from the current market.',
    'auto_list=true may create a buy order for unfilled quantity. It pays no listing fee and escrows sales tax or the station market fee.',
    'Use a quantity to allow server-side market estimate_purchase preview.',
  ],
  jump: ['Moves your ship to a connected system and may consume fuel or time.'],
  scrap_ship: ['Permanently destroys a stored ship. This cannot be undone.'],
  self_destruct: [
    `Destroys your active ship, creates a wreck, and respawns you at your home base (or empire home). ${REFUSED_HOME_BASE_RESPAWN_HELP}`,
  ],
  claim_prize: [
    'Assigns minimum crew from the active ship (must keep one fit crew); starts interceptable autonomous recovery.',
  ],
  service_prize: [
    'refuel spends fuel from your own ship (omit quantity or 0 = safe maximum); repair spends any repair item from your cargo (omit item_id = cheapest; omit quantity or 0 = one item); redirect changes destination; stop/resume do not rewind transit.',
    'stop/resume/redirect are claimant-only; refuel/repair also accept a faction-mate once that faction runs an operational Prize Recovery Yard at any station; a yard under construction or damaged does not unlock it.',
  ],
  facility_build: [
    'Builds a facility at the current base and spends required resources/credits; faction facility types are accepted by the server.',
  ],
  facility_upgrade: ['Upgrades a facility and spends required resources/credits.'],
  facility_list_for_sale: ['Lists a facility for sale at the requested price.'],
  facility_buy_listing: ['Buys a player-listed facility and spends credits.'],
  facility_cancel_listing: ['Cancels a facility sale listing.'],
  faction_build: ['Builds a faction facility and spends faction resources/credits.'],
  faction_facility_upgrade: ['Upgrades a faction facility and spends faction resources/credits.'],
  faction_personnel: [
    'status is read-only; recruit and withdraw require ManageTreasury; deposit does not; recruit also spends faction credits from station pools.',
  ],
  refuel: [
    'Station credit refueling ignores quantity and fills the tank to full.',
    'quantity applies only to fuel cells or ship-to-ship transfers.',
  ],
  recruit_personnel: [
    'Spends credits; draws from finite station crew/marine pools; at least one of crew/marines must be positive.',
  ],
  treat_personnel: [
    'Spends credits and/or medical supplies; reserve=true mutates faction reserve and requires ManageTreasury.',
  ],
  transfer_personnel: ['Moves personnel off your ship; the active hull keeps at least one fit crew.'],
};

export function getRoutePreview(command: string, payload: Record<string, unknown>): Record<string, unknown> {
  const mapping = V2_TOOL_MAP[command];
  if (!mapping) throw new Error(`Command "${command}" has no v2 route mapping.`);

  const normalizedPayload = applyPayloadTransforms(command, { ...payload });
  return buildRoutePreview(command, mapping, normalizedPayload);
}

export function getCommandConfigRoutePreview(
  command: string,
  commandConfig: Pick<CommandConfig, 'arrayFields' | 'route' | 'stateSections'>,
  payload: Record<string, unknown>,
): Record<string, unknown> {
  const normalizedPayload = applyCommandPayloadTransforms(commandConfig, { ...payload });
  return buildRoutePreview(command, commandConfig.route, normalizedPayload, commandConfig.stateSections);
}

function buildRoutePreview(
  command: string,
  mapping: V2Route,
  payload: Record<string, unknown>,
  stateSections?: string[],
): Record<string, unknown> {
  const reserved = reservedRoutingActionError(command, payload);
  if (reserved) {
    return {
      dry_run: true,
      command,
      method: mapping.method || 'POST',
      server_request_sent: false,
      error: { code: reserved.code, message: reserved.message },
      notes: [reserved.message, 'No mutation was sent. This is a client-side route and payload preview.'],
    };
  }

  const mergedPayload = mapping.defaults ? { ...mapping.defaults, ...payload } : payload;
  const requestPayload = command === 'list_battles' ? sanitizeListBattlesPayload(mergedPayload) : mergedPayload;
  let url: string;
  let residualPayload: Record<string, unknown>;
  try {
    ({ url, residualPayload } = applyPathParams(mapping, buildRequestUrl(API_BASE, mapping), requestPayload));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      dry_run: true,
      command,
      method: mapping.method || 'POST',
      server_request_sent: false,
      error: { code: 'missing_path_parameter', message },
      notes: [message, 'No mutation was sent. This is a client-side route and payload preview.'],
    };
  }
  const preview: Record<string, unknown> = {
    dry_run: true,
    command,
    method: mapping.method || 'POST',
    url,
    payload: residualPayload,
    server_request_sent: false,
  };
  if (stateSections?.length) preview.state_sections = stateSections;
  preview.notes = RISK_NOTES[command] || ['No mutation was sent. This is a client-side route and payload preview.'];

  return preview;
}

export function createDryRunResponse(command: string, payload: Record<string, unknown>): APIResponse {
  const preview = getRoutePreview(command, payload);
  return createDryRunResponseFromPreview(command, preview);
}

export function createCommandConfigDryRunResponse(
  command: string,
  commandConfig: Pick<CommandConfig, 'arrayFields' | 'route' | 'stateSections'>,
  payload: Record<string, unknown>,
): APIResponse {
  const preview = getCommandConfigRoutePreview(command, commandConfig, payload);
  return createDryRunResponseFromPreview(command, preview);
}

function createDryRunResponseFromPreview(command: string, preview: Record<string, unknown>): APIResponse {
  if (isRecord(preview.error)) {
    const err = preview.error as { code?: unknown; message?: unknown };
    const code = typeof err.code === 'string' ? err.code : 'missing_path_parameter';
    const message = typeof err.message === 'string' ? err.message : 'Missing path parameter';
    return {
      error: { code, message },
      structuredContent: preview,
      result: [`Dry run: ${command}`, `Error: ${code} - ${message}`, 'No request was sent.'].join('\n'),
    };
  }
  return {
    structuredContent: preview,
    result: [
      `Dry run: ${command}`,
      `${preview.method} ${preview.url}`,
      `Payload: ${stringifyApiJson(preview.payload)}`,
      ...(Array.isArray(preview.state_sections)
        ? [`State sections: ${preview.state_sections.filter((section) => typeof section === 'string').join(', ')}`]
        : []),
      ...(Array.isArray(preview.notes) ? preview.notes.map((note) => `- ${note}`) : []),
      'No request was sent.',
    ].join('\n'),
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function getServerPreviewCommand(command: string, payload: Record<string, unknown>): string | null {
  if (command === 'buy' && payload.item_id && payload.quantity !== undefined) return 'market_estimate_purchase';
  return null;
}
