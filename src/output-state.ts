import type { CliEnv } from './cli-context.ts';
import type { GlobalOptionParseError } from './global-options.ts';
import type { SpaceMoltConfig } from './runtime.ts';
import type { GlobalOptions, OutputFormat } from './types.ts';

export type ImmutableSpaceMoltConfig = Readonly<SpaceMoltConfig>;

export interface OutputRuntimeState {
  jsonOutput: boolean;
  debug: boolean;
  plain: boolean;
  quiet: boolean;
  format: OutputFormat;
  compact: boolean;
}

export function outputStateFromOptions(options: GlobalOptions, env: CliEnv = process.env): OutputRuntimeState {
  const format = options.format ?? (options.json ? 'json' : 'table');
  const jsonOutput = options.json || format === 'json' || env.SPACEMOLT_OUTPUT === 'json';
  return {
    jsonOutput,
    debug: Boolean(options.debug || env.DEBUG === 'true'),
    plain: options.plain,
    quiet: options.quiet,
    format,
    compact: options.compact,
  };
}

export function wantsMachineReadableErrorOutput(
  options: Pick<GlobalOptions, 'json' | 'format' | 'structured'>,
): boolean {
  return Boolean(options.json || options.format === 'json' || options.structured);
}

export function outputStateFromGlobalOptionError(
  error: GlobalOptionParseError,
  env: CliEnv = process.env,
): OutputRuntimeState {
  const jsonOutput = Boolean(error.json || error.structured || env.SPACEMOLT_OUTPUT === 'json');
  return {
    jsonOutput,
    debug: Boolean(error.debug || env.DEBUG === 'true'),
    plain: Boolean(error.plain),
    quiet: Boolean(error.quiet),
    format: jsonOutput ? 'json' : 'table',
    compact: false,
  };
}
