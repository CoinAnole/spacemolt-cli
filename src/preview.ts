import { applyCommandPayloadTransforms, applyPayloadTransforms, reservedRoutingActionError } from './args.ts';
import {
  applyPathParams,
  buildRequestUrl,
  COMMANDS,
  type CommandConfig,
  sanitizeListBattlesPayload,
  V2_TOOL_MAP,
  type V2Route,
} from './commands.ts';
import { stringifyApiJson } from './json-number.ts';
import { API_BASE } from './runtime.ts';
import type { APIResponse } from './types.ts';

export function getRoutePreview(command: string, payload: Record<string, unknown>): Record<string, unknown> {
  const mapping = V2_TOOL_MAP[command];
  if (!mapping) throw new Error(`Command "${command}" has no v2 route mapping.`);

  const normalizedPayload = applyPayloadTransforms(command, { ...payload });
  return buildRoutePreview(command, mapping, normalizedPayload, COMMANDS[command]?.risk);
}

export function getCommandConfigRoutePreview(
  command: string,
  commandConfig: Pick<CommandConfig, 'arrayFields' | 'route' | 'stateSections' | 'risk'>,
  payload: Record<string, unknown>,
): Record<string, unknown> {
  const normalizedPayload = applyCommandPayloadTransforms(commandConfig, { ...payload });
  return buildRoutePreview(
    command,
    commandConfig.route,
    normalizedPayload,
    commandConfig.risk,
    commandConfig.stateSections,
  );
}

function buildRoutePreview(
  command: string,
  mapping: V2Route,
  payload: Record<string, unknown>,
  risk?: string,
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
  const warning = risk?.trim();
  preview.notes = warning ? [warning] : ['No mutation was sent. This is a client-side route and payload preview.'];

  return preview;
}

export function createDryRunResponse(command: string, payload: Record<string, unknown>): APIResponse {
  const preview = getRoutePreview(command, payload);
  return createDryRunResponseFromPreview(command, preview);
}

export function createCommandConfigDryRunResponse(
  command: string,
  commandConfig: Pick<CommandConfig, 'arrayFields' | 'route' | 'stateSections' | 'risk'>,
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
