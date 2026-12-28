import { SyzygyError, SyzygyErrorCode, SyzygyErrorSeverity } from 'syzygy-foundation-rn';

/**
 * An error thrown by Core itself. It is a plain `Error` (same name and message
 * as before) that is also a Foundation `SyzygyError`.
 *
 * Codes: `type_mismatch` (configuration or feature flag value of the wrong type),
 * `not_registered`, `circular_dependency` and `disposed`. None is retryable.
 */
export class CoreError extends Error implements SyzygyError {
  readonly code: SyzygyErrorCode;
  readonly severity = SyzygyErrorSeverity.Error;

  constructor(code: string, message: string) {
    super(message);
    this.code = new SyzygyErrorCode(code);
  }
}
