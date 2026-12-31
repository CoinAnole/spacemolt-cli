import type { CommandConfig, LocalCommandConfig } from './commands.ts';

export const GROUPED_COMMANDS = [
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
] as const;

export type GroupedCommandName = (typeof GROUPED_COMMANDS)[number];

export interface CommandGroupAction {
  command: string;
  action: string;
  displayName: string;
  config: CommandConfig;
}

export interface NestedCommandGroup {
  name: GroupedCommandName;
  actions: Record<string, CommandGroupAction>;
}

export interface CommandGroupEntryConfig extends LocalCommandConfig {
  commandGroup: GroupedCommandName;
}

export type CommandGroups = Partial<Record<GroupedCommandName, NestedCommandGroup>>;

const GROUP_DESCRIPTIONS: Record<GroupedCommandName, string> = {
  arena: 'Run arena challenge and lobby actions.',
  battle:
    'List galaxy battles, subscribe to your battle feed, and run in-battle maneuver, stance, targeting, and self-destruct actions.',
  captains_log: "Run captain's log actions.",
  citizenship: 'Run citizenship actions.',
  commission: 'Run shipyard commission actions.',
  facility: 'Run facility actions.',
  faction: 'Run faction actions.',
  fleet: 'Run fleet actions.',
  forum: 'Run forum actions.',
  personal_facility: 'Run personal quarters actions.',
  shipping: 'Run sealed-package freight actions.',
  station: 'Run station administration actions.',
  storage: 'Run station and faction storage actions.',
  trade: 'Run player trade actions.',
  passenger: 'Run passenger transport actions.',
  note: 'Run private note actions.',
  drone: 'Run drone bay, deploy, and script actions.',
  mission: 'Run personal mission board actions.',
  ship_market: 'Run player ship-exchange actions.',
  market: 'Run station item-exchange actions.',
  wreck: 'Run wreck list, loot, tow, and salvage-yard actions.',
  insurance: 'Run ship insurance quote, purchase, and policy actions.',
};

export function groupedCommandParts(command: string): { group: GroupedCommandName; action: string } | undefined {
  for (const group of GROUPED_COMMANDS) {
    const prefix = `${group}_`;
    if (!command.startsWith(prefix)) continue;
    const action = command.slice(prefix.length);
    if (!action) return undefined;
    return { group, action };
  }
  return undefined;
}

export function groupActionCommandName(group: string, action: string): string {
  return `${group}_${action}`;
}

export function groupActionDisplayName(group: string, action: string): string {
  return `${group} ${action}`;
}

export function splitGroupedCommands(commands: Record<string, CommandConfig>): {
  commands: Record<string, CommandConfig>;
  commandGroups: CommandGroups;
  allGroupEntries: Record<GroupedCommandName, CommandGroupEntryConfig>;
} {
  const acceptedCommands: Record<string, CommandConfig> = {};
  const commandGroups: CommandGroups = {};
  const allGroupEntries = Object.fromEntries(
    GROUPED_COMMANDS.map((group) => [
      group,
      {
        commandGroup: group,
        usage: '<action> [args...]',
        description: GROUP_DESCRIPTIONS[group],
        category: 'Command groups',
        args: ['action'],
        required: ['action'],
      },
    ]),
  ) as Record<GroupedCommandName, CommandGroupEntryConfig>;

  for (const [command, config] of Object.entries(commands)) {
    const parts = groupedCommandParts(command);
    if (!parts) {
      acceptedCommands[command] = config;
      continue;
    }
    const group = commandGroups[parts.group] ?? { name: parts.group, actions: {} };
    group.actions[parts.action] = {
      command,
      action: parts.action,
      displayName: groupActionDisplayName(parts.group, parts.action),
      config,
    };
    commandGroups[parts.group] = group;
  }

  return { commands: acceptedCommands, commandGroups, allGroupEntries };
}

export function commandGroupAction(
  commandGroups: CommandGroups | undefined,
  group: string | undefined,
  action: string | undefined,
): CommandGroupAction | undefined {
  if (!group || !action) return undefined;
  return commandGroups?.[group as GroupedCommandName]?.actions[action];
}

export function commandGroup(
  commandGroups: CommandGroups | undefined,
  group: string | undefined,
): NestedCommandGroup | undefined {
  if (!group) return undefined;
  return commandGroups?.[group as GroupedCommandName];
}
