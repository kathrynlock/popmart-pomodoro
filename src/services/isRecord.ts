// For reading data nothing has checked yet, such as a save: each field still has to be.
export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}
