import { CoreError } from '../errors/CoreError';

function typeName(value: unknown): string {
  if (value === null) {
    return 'null';
  }
  return Array.isArray(value) ? 'array' : typeof value;
}

/**
 * Throw if `stored` does not have the same runtime type as `defaultValue`.
 * A null or undefined default accepts any value.
 */
export function assertSameType(label: string, stored: unknown, defaultValue: unknown): void {
  if (defaultValue === null || defaultValue === undefined) {
    return;
  }
  const expected = typeName(defaultValue);
  const actual = typeName(stored);
  if (expected !== actual) {
    throw new CoreError(
      'type_mismatch',
      `Type mismatch for ${label}: expected ${expected}, got ${actual}`,
    );
  }
}
