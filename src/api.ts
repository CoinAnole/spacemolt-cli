import { applyCommandPayloadTransforms, applyPayloadTransforms, reservedRoutingActionError } from './args.ts';
import {
  applyPathParams,
  buildRequestUrl,
  type CommandConfig,
  sanitizeListBattlesPayload,
  V2_TOOL_MAP,
  type V2Route,
} from './commands.ts';
import { getErrorSuggestion, ServiceUnavailableError } from './errors.ts';
import { stringifyApiJson } from './json-number.ts';
import { isRateLimitAutoRetryWait, normalizeRateLimitError } from './rate-limit.ts';
import { getObjectResult, getStructuredResult, isRecord, trimTrailingSlash } from './response.ts';
import { requestWithServiceUnavailableRetry } from './retry-after.ts';
import {
  createDefaultConfig,
  DEFAULT_SERVICE_UNAVAILABLE_WAIT_SECONDS,
  MAX_RATE_LIMIT_RETRIES,
  MAX_SESSION_RECOVERY_ATTEMPTS,
  type SpaceMoltConfig,
} from './runtime.ts';
import { profileNameForUsername, SessionManager } from './session.ts';
import { requestJson } from './transport.ts';
import type { APIResponse, JsonRequestOptions, JsonResponse, Session } from './types.ts';

const SESSION_BOOTSTRAP_ERROR_CODES = new Set([
  'not_authenticated',
  'session_expired',
  'session_invalid',
  'invalid_session',
]);

const SESSION_RECOVERY_ERROR_CODES = new Set([
  'not_authenticated',
  'session_expired',
  'session_invalid',
  'invalid_session',
]);

const PUBLIC_SESSION_COMMANDS = new Set(['get_empire_info', 'server-help']);

function isFullyUnauthenticated(command: string, route?: V2Route): boolean {
  if (PUBLIC_SESSION_COMMANDS.has(command)) return false;
  return route?.publicUnauthenticated === true;
}

function formatDebugError(data: APIResponse): string | undefined {
  if (!isRecord(data) || data.error === undefined) return undefined;
  const err = (data as Record<string, unknown>).error;
  if (typeof err === 'string') {
    const message = (data as Record<string, unknown>).message;
    return typeof message === 'string' && message ? `${err} - ${message}` : err;
  }
  if (isRecord(err)) {
    const code = err.code !== undefined ? String(err.code) : 'unknown';
    const message = err.message !== undefined ? String(err.message) : '';
    return message ? `${code} - ${message}` : code;
  }
  return undefined;
}

function normalizeBareResponse(
  data: APIResponse,
  route: V2Route,
  fullyUnauthenticated: boolean,
  status: number,
): APIResponse {
  if (!fullyUnauthenticated || !route.bareResponse || !isRecord(data)) {
    return data;
  }

  // Public web endpoints return flat errors: { error: "code", message: "..." }
  // rather than the v2 envelope { error: { code, message } }. Only rewrite on
  // non-2xx so a 2xx body that happens to include a string `error` field is not
  // misclassified as a failure.
  const rawError = (data as Record<string, unknown>).error;
  const rawMessage = (data as Record<string, unknown>).message;
  if (status >= 400 && typeof rawError === 'string' && data.structuredContent === undefined) {
    const message = typeof rawMessage === 'string' && rawMessage ? rawMessage : rawError;
    return { error: { code: rawError, message } };
  }

  // Bare success (and 2xx bodies with a string `error` field): wrap as structuredContent.
  // Skip when the body is already a v2 envelope (object-form error or structuredContent).
  if (data.structuredContent === undefined && !isRecord(rawError)) {
    return { structuredContent: data as unknown as Record<string, unknown> };
  }
  return data;
}

function isMissingDefaultProfileError(error: unknown): boolean {
  return error instanceof Error && error.message.startsWith('No default profile set.');
}

function knownCredentials(
  payload: Record<string, unknown> | undefined,
): Pick<Session, 'username' | 'password'> | undefined {
  if (typeof payload?.username !== 'string' || payload.username.length === 0) return undefined;
  if (typeof payload?.password !== 'string' || payload.password.length === 0) return undefined;
  return { username: payload.username, password: payload.password };
}

function hasTextPassword(password: string | undefined): password is string {
  return typeof password === 'string' && password.length > 0;
}

interface CommandSession {
  session: Session;
  transient: boolean;
}

export interface SpaceMoltClientOptions {
  config?: SpaceMoltConfig;
  transport?: {
    requestJson<T>(
      url: string,
      options?: JsonRequestOptions,
    ): Promise<Pick<JsonResponse<T>, 'status' | 'data'> & Partial<Pick<JsonResponse<T>, 'ok' | 'retryAfterHeader'>>>;
  };
  sessionStore?: {
    getSession(profile?: string): Promise<Session>;
    loadSession(profile?: string): Promise<Session | null>;
    saveSession(session: Session, profile?: string): Promise<void>;
    createSession(profile?: string, savedCredentials?: Pick<Session, 'username' | 'password'>): Promise<Session>;
    createTransientSession?(): Promise<Session>;
    authenticateProfileSession(session: Session): Promise<APIResponse | null>;
    ensureDefaultProfile?(profile?: string): void;
  };
  clock?: {
    now(): number;
  };
  sleep?: (ms: number) => Promise<void>;
  logger?: {
    debug(message: string): void;
    error(message: string): void;
    warn(message: string): void;
  };
}

export class SpaceMoltClient {
  public readonly config: SpaceMoltConfig;
  private readonly transport: NonNullable<SpaceMoltClientOptions['transport']>;
  private readonly sessionStore: NonNullable<SpaceMoltClientOptions['sessionStore']>;
  private readonly clock: NonNullable<SpaceMoltClientOptions['clock']>;
  private readonly sleep: NonNullable<SpaceMoltClientOptions['sleep']>;
  private readonly logger: NonNullable<SpaceMoltClientOptions['logger']>;
  private readonly maxSessionRecoveryAttempts: number;
  private readonly maxRateLimitRetries: number;

  constructor(options: SpaceMoltClientOptions = {}) {
    this.config = options.config ?? createDefaultConfig();
    this.transport = options.transport ?? { requestJson };
    this.clock = options.clock ?? { now: Date.now };
    this.sleep = options.sleep ?? ((ms) => Bun.sleep(ms));
    this.logger = options.logger ?? {
      debug: (msg) => console.log(`[DEBUG] ${msg}`),
      error: (msg) => console.error(msg),
      warn: (msg) => console.log(msg),
    };
    this.sessionStore =
      options.sessionStore ??
      new SessionManager({
        apiBase: this.config.apiBase,
        profile: this.config.profile,
        profileIsExplicit: this.config.profileIsExplicit,
        debug: this.config.debug,
        plain: this.config.plain,
        userAgent: this.config.userAgent,
        transport: this.transport.requestJson,
        clock: () => this.clock.now(),
        sleep: this.sleep,
        onRetryWait: this.jsonOutput
          ? undefined
          : (seconds) =>
              this.logger.warn(
                `[UNAVAILABLE] Authentication provider unreachable. Waiting ${Math.ceil(seconds)} seconds before retry...`,
              ),
        onRateLimitWait: this.jsonOutput
          ? undefined
          : (seconds) => this.logger.warn(`[RATE LIMITED] Waiting ${Math.ceil(seconds)} seconds before retry...`),
      });
    this.maxSessionRecoveryAttempts = MAX_SESSION_RECOVERY_ATTEMPTS;
    this.maxRateLimitRetries = MAX_RATE_LIMIT_RETRIES;
  }

  private serviceUnavailableRetryOpts() {
    return {
      sleep: this.sleep,
      now: () => this.clock.now(),
      warn: this.jsonOutput ? undefined : (message: string) => this.logger.warn(message),
    };
  }

  get baseUrl(): string {
    return trimTrailingSlash(this.config.apiBase);
  }

  get jsonOutput(): boolean {
    return this.config.jsonOutput;
  }

  get debug(): boolean {
    return this.config.debug;
  }

  async execute(command: string, payload?: Record<string, unknown>): Promise<APIResponse> {
    const mapping = V2_TOOL_MAP[command];
    if (!mapping) throw new Error(`Command "${command}" has no v2 route mapping.`);

    payload = applyPayloadTransforms(command, payload ?? {});

    return this.executeRoute(command, mapping, payload);
  }

  async executeCommandConfig(
    command: string,
    commandConfig: Pick<CommandConfig, 'arrayFields' | 'route'>,
    payload?: Record<string, unknown>,
  ): Promise<APIResponse> {
    const transformedPayload = applyCommandPayloadTransforms(commandConfig, payload ?? {});
    return this.executeRoute(command, commandConfig.route, transformedPayload);
  }

  private async executeRoute(
    command: string,
    mapping: V2Route,
    payload: Record<string, unknown>,
  ): Promise<APIResponse> {
    try {
      const reserved = reservedRoutingActionError(command, payload);
      if (reserved) {
        return { error: { code: reserved.code, message: reserved.message } };
      }

      if (mapping.defaults) {
        payload = { ...mapping.defaults, ...payload };
      }
      if (command === 'list_battles') {
        payload = sanitizeListBattlesPayload(payload);
      }

      let url: string;
      let residualPayload: Record<string, unknown>;
      try {
        ({ url, residualPayload } = applyPathParams(mapping, buildRequestUrl(this.baseUrl, mapping), payload));
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        return { error: { code: 'missing_path_parameter', message } };
      }

      const method = mapping.method || 'POST';
      const publicSessionCommand = PUBLIC_SESSION_COMMANDS.has(command);
      const fullyUnauth = isFullyUnauthenticated(command, mapping);

      const sessionProfile = this.sessionProfileForCommand(command, payload);
      const commandSession = fullyUnauth
        ? { session: { id: '', created_at: '', expires_at: '' } as Session, transient: true }
        : await this.getSessionForCommand(command, sessionProfile, payload);
      let session = commandSession.session;
      let transientSession = commandSession.transient;
      let sessionRecoveryAttempts = 0;
      let rateLimitRetries = 0;

      while (true) {
        if (command !== 'login' && command !== 'register' && !publicSessionCommand && !fullyUnauth) {
          const authError = await this.sessionStore.authenticateProfileSession(session);
          if (authError) return authError;
        }

        const {
          status,
          data: rawData,
          retryAfterHeader,
        } = await requestWithServiceUnavailableRetry(
          () =>
            this.sendRequest(session, url, method, residualPayload, sessionProfile, {
              persistSession: !transientSession && !fullyUnauth,
              fullyUnauthenticated: fullyUnauth,
            }),
          this.serviceUnavailableRetryOpts(),
        );
        const data = normalizeBareResponse(
          normalizeRateLimitError(rawData, {
            status,
            retryAfterHeader,
            nowMs: this.clock.now(),
          }),
          mapping,
          fullyUnauth,
          status,
        );

        if (!fullyUnauth && data.error && SESSION_RECOVERY_ERROR_CODES.has(data.error.code)) {
          if (
            (command === 'login' || command === 'register') &&
            SESSION_BOOTSTRAP_ERROR_CODES.has(data.error.code) &&
            sessionRecoveryAttempts < this.maxSessionRecoveryAttempts
          ) {
            sessionRecoveryAttempts += 1;
            const savedCredentials = command === 'login' ? knownCredentials(payload) : undefined;
            if (savedCredentials) {
              session = await this.sessionStore.createSession(sessionProfile, savedCredentials);
              transientSession = false;
            } else {
              session = await this.requireTransientSession();
              transientSession = true;
            }
            continue;
          }
          if (
            command === 'login' ||
            command === 'register' ||
            sessionRecoveryAttempts >= this.maxSessionRecoveryAttempts
          ) {
            return data;
          }
          sessionRecoveryAttempts += 1;
          const recoveredSession = await this.recoverSession();
          if (!recoveredSession) return data;
          session = recoveredSession;
          transientSession = false;
          continue;
        }

        const retryAfter = isRateLimitAutoRetryWait(data.error);
        if (retryAfter !== undefined) {
          if (rateLimitRetries >= this.maxRateLimitRetries) return data;
          rateLimitRetries += 1;
          const waitMs = Math.ceil(retryAfter) * 1000;
          if (!this.jsonOutput) {
            this.logger.warn(`[RATE LIMITED] Waiting ${Math.ceil(retryAfter)} seconds before retry...`);
          }
          await this.sleep(waitMs);
          continue;
        }

        if (command === 'login' || command === 'register') {
          await this.persistSuccessfulCredentials(command, payload, data, session);
        }

        return data;
      }
    } catch (error) {
      if (error instanceof ServiceUnavailableError) return error.toAPIResponse();
      throw error;
    }
  }

  private async sendRequest(
    currentSession: Session,
    requestUrl: string,
    requestMethod: string,
    requestPayload?: Record<string, unknown>,
    sessionProfile?: string,
    options: { persistSession?: boolean; fullyUnauthenticated?: boolean } = {},
  ): Promise<JsonResponse<APIResponse>> {
    let finalRequestUrl = requestUrl;
    if (requestMethod === 'GET' && requestPayload && Object.keys(requestPayload).length > 0) {
      const parsedUrl = new URL(requestUrl);
      for (const [key, value] of Object.entries(requestPayload)) {
        if (value === undefined) continue;
        const values = Array.isArray(value) ? value : [value];
        for (const item of values) {
          if (item === undefined) continue;
          parsedUrl.searchParams.append(key, String(item));
        }
      }
      finalRequestUrl = parsedUrl.toString();
    }
    const fullyUnauth = options.fullyUnauthenticated === true;

    if (this.debug) {
      this.logger.debug(`Request: ${requestMethod} ${finalRequestUrl}`);
      this.logger.debug(`Route: v2`);
      if (!fullyUnauth && currentSession.id) {
        this.logger.debug(`Session: ${currentSession.id.substring(0, 8)}...`);
      } else {
        this.logger.debug(`Session: (none - public unauthenticated)`);
      }
      if (requestPayload) {
        const safePayload = { ...requestPayload };
        if (safePayload.password) safePayload.password = '***';
        this.logger.debug(`${requestMethod === 'GET' ? 'Query' : 'Payload'}: ${stringifyApiJson(safePayload)}`);
      }
    }

    const startTime = this.clock.now();
    const response = await this.transport.requestJson<APIResponse>(finalRequestUrl, {
      method: requestMethod,
      sessionId: fullyUnauth || !currentSession.id ? undefined : currentSession.id,
      payload: requestMethod === 'POST' && requestPayload ? requestPayload : undefined,
      userAgent: this.config.userAgent,
    });
    const elapsed = this.clock.now() - startTime;

    const data = response.data;

    if (this.debug) {
      const retryAfterSuffix = response.retryAfterHeader ? ` Retry-After: ${response.retryAfterHeader}` : '';
      this.logger.debug(`Response: ${response.status} (${elapsed}ms)${retryAfterSuffix}`);
      const errorText = formatDebugError(data);
      if (errorText) this.logger.debug(`Error: ${errorText}`);
      if (data?.notifications?.length) this.logger.debug(`Notifications: ${data.notifications.length}`);
    }

    if (data?.session && options.persistSession !== false && !fullyUnauth && response.status < 400 && !data.error) {
      currentSession.expires_at = data.session.expires_at;
      if (data.session.player_id) currentSession.player_id = data.session.player_id;
      await this.sessionStore.saveSession(currentSession, sessionProfile);
    }

    return {
      status: response.status,
      ok: response.ok ?? (response.status >= 200 && response.status < 400),
      data,
      retryAfterHeader: response.retryAfterHeader,
    };
  }

  private async loginWithSession(currentSession: Session, username: string, password: string): Promise<APIResponse> {
    const loginMapping = V2_TOOL_MAP.login;
    if (!loginMapping) throw new Error('Command "login" has no v2 route mapping.');
    const loginPayload = applyPayloadTransforms('login', { username, password });
    const loginUrl = buildRequestUrl(this.baseUrl, loginMapping);
    const { data } = await requestWithServiceUnavailableRetry(
      () => this.sendRequest(currentSession, loginUrl, loginMapping.method || 'POST', loginPayload),
      this.serviceUnavailableRetryOpts(),
    );
    return data;
  }

  private sessionProfileForCommand(command: string, payload: Record<string, unknown>): string | undefined {
    if (command !== 'login' && command !== 'register') return undefined;
    if (this.config.profileIsExplicit) return undefined;
    return typeof payload.username === 'string' ? profileNameForUsername(payload.username) : undefined;
  }

  private async persistSuccessfulCredentials(
    command: string,
    payload: Record<string, unknown>,
    response: APIResponse,
    currentSession: Session,
  ): Promise<void> {
    if (response.error) return;

    const profileForDefault = this.sessionProfileForCommand(command, payload);

    if (command === 'register') {
      const session = currentSession;
      if (typeof response.session?.expires_at === 'string') session.expires_at = response.session.expires_at;
      if (typeof response.session?.player_id === 'string') session.player_id = response.session.player_id;
      if (typeof payload.username === 'string') session.username = payload.username;
      const resultRecord = getStructuredResult(response) || getObjectResult(response);
      const password = typeof resultRecord?.password === 'string' ? resultRecord.password : undefined;
      if (password) session.password = password;
      const playerId = this.extractPlayerId(response);
      if (playerId) session.player_id = playerId;
      if (!hasTextPassword(session.password)) return;
      await this.sessionStore.saveSession(session, profileForDefault);
      if (this.debug) this.logger.debug(`Saved ${command} credentials to session`);
      if (!this.config.profileIsExplicit && hasTextPassword(session.password)) {
        this.sessionStore.ensureDefaultProfile?.(profileForDefault);
      }
      return;
    }

    if (command !== 'login') return;

    const session = await this.sessionStore.loadSession(profileForDefault);
    if (!session) return;

    let changed = false;
    if (typeof payload.username === 'string' && typeof payload.password === 'string') {
      session.username = payload.username;
      session.password = payload.password;
      changed = true;
    }
    const playerId = this.extractPlayerId(response);
    if (playerId) {
      session.player_id = playerId;
      changed = true;
    }

    if (changed) {
      await this.sessionStore.saveSession(session, profileForDefault);
      if (this.debug) this.logger.debug(`Saved ${command} credentials to session`);
      if (!this.config.profileIsExplicit && hasTextPassword(session.password)) {
        this.sessionStore.ensureDefaultProfile?.(profileForDefault);
      }
    }
  }

  private extractPlayerId(response: APIResponse): string | undefined {
    const resultRecord = getStructuredResult(response) || getObjectResult(response);
    const player = isRecord(resultRecord?.player) ? resultRecord.player : undefined;
    return typeof player?.id === 'string'
      ? player.id
      : typeof resultRecord?.player_id === 'string'
        ? resultRecord.player_id
        : response.session?.player_id;
  }

  private async recoverSession(): Promise<Session | null> {
    if (this.debug) this.logger.debug(`Session expired, creating new session...`);
    const oldSession = await this.sessionStore.loadSession();
    if (!oldSession?.username || !oldSession?.password) {
      if (this.debug) this.logger.debug(`Session recovery skipped: no saved credentials`);
      return null;
    }

    const newSession = await this.sessionStore.createSession(undefined, {
      username: oldSession.username,
      password: oldSession.password,
    });
    if (this.debug) this.logger.debug(`Re-authenticating as ${oldSession.username}...`);
    const loginResp = await this.loginWithSession(newSession, oldSession.username, oldSession.password);
    if (loginResp.error?.code === 'service_unavailable') {
      if (!this.jsonOutput) {
        this.logger.warn(`[UNAVAILABLE] Authentication provider unreachable. ${loginResp.error.message}`);
        const suggestion = getErrorSuggestion('service_unavailable');
        if (suggestion) this.logger.warn(suggestion);
      }
      throw new ServiceUnavailableError(
        loginResp.error.message,
        typeof loginResp.error.retry_after === 'number'
          ? loginResp.error.retry_after
          : DEFAULT_SERVICE_UNAVAILABLE_WAIT_SECONDS,
      );
    }
    if (loginResp.error) {
      if (!this.jsonOutput) {
        this.logger.error(`[SESSION] Session expired and auto-login failed: ${loginResp.error.message}`);
        this.logger.error(`Run "spacemolt login <username> <password>" to re-authenticate.`);
      }
      return null;
    }
    if (!this.jsonOutput) {
      this.logger.debug(`[SESSION] Session recovered, re-authenticated as ${oldSession.username}`);
    }
    return newSession;
  }

  private async requireTransientSession(): Promise<Session> {
    if (!this.sessionStore.createTransientSession) {
      throw new Error('Session store cannot create a transient session.');
    }
    return this.sessionStore.createTransientSession();
  }

  private async getSessionForCommand(
    command: string,
    sessionProfile?: string,
    payload?: Record<string, unknown>,
  ): Promise<CommandSession> {
    if (command === 'login') {
      const savedCredentials = knownCredentials(payload);
      if (savedCredentials) {
        return {
          session: await this.sessionStore.createSession(sessionProfile, savedCredentials),
          transient: false,
        };
      }
      return { session: await this.requireTransientSession(), transient: true };
    }
    if (command === 'register') {
      return { session: await this.requireTransientSession(), transient: true };
    }

    try {
      return { session: await this.sessionStore.getSession(sessionProfile), transient: false };
    } catch (error) {
      if (PUBLIC_SESSION_COMMANDS.has(command) && isMissingDefaultProfileError(error)) {
        const session = this.sessionStore.createTransientSession
          ? await this.sessionStore.createTransientSession()
          : await this.sessionStore.createSession(sessionProfile);
        return { session, transient: true };
      }
      throw error;
    }
  }
}

export const defaultClient = new SpaceMoltClient();

export async function execute(command: string, payload?: Record<string, unknown>): Promise<APIResponse> {
  return defaultClient.execute(command, payload);
}
