export function packMessages(messages: Record<string, unknown>): Record<string, unknown>;
export function localeFiles(): Array<{ file: string; ids: string[]; messages: Record<string, unknown> }>;
export function localeExports(): Record<string, { types: string; default: string }>;
