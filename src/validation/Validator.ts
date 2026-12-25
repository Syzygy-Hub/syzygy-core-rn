/**
 * Composable validation pipeline with built-in validators.
 * Uses Foundation's ValidationResult and ValidationRule types.
 */

import { ValidationResult, ValidationRule } from 'syzygy-foundation-rn';

export type { ValidationResult, ValidationRule };

/** Controls how a validation pipeline reports failures. */
export enum ValidationMode {
  /** Stop at the first failure. */
  ShortCircuit = 'shortCircuit',
  /** Run all validators and collect all failures. */
  CollectAll = 'collectAll',
}

/** Validates that a string value is present and non-empty. */
export class RequiredValidator implements ValidationRule<string | null | undefined> {
  /** Validate that the value is not null, undefined, or blank. */
  validate(value: string | null | undefined): ValidationResult {
    if (value === null || value === undefined || value.trim().length === 0) {
      return ValidationResult.invalid(['Value is required']);
    }
    return ValidationResult.valid();
  }
}

/** Number of Unicode code points in a string. */
function codePointLength(value: string): number {
  return [...value].length;
}

/** Validates that a string meets a minimum length, counted in Unicode code points. */
export class MinLengthValidator implements ValidationRule<string> {
  private readonly min: number;

  constructor(min: number) {
    this.min = min;
  }

  /** Validate that the string length is at least the minimum. */
  validate(value: string): ValidationResult {
    if (codePointLength(value) < this.min) {
      return ValidationResult.invalid([`Must be at least ${this.min} characters`]);
    }
    return ValidationResult.valid();
  }
}

/** Validates that a string does not exceed a maximum length, counted in Unicode code points. */
export class MaxLengthValidator implements ValidationRule<string> {
  private readonly max: number;

  constructor(max: number) {
    this.max = max;
  }

  /** Validate that the string length does not exceed the maximum. */
  validate(value: string): ValidationResult {
    if (codePointLength(value) > this.max) {
      return ValidationResult.invalid([`Must be at most ${this.max} characters`]);
    }
    return ValidationResult.valid();
  }
}

/**
 * Validates that a string is a well-formed email address of at most 254 characters.
 *
 * Uses a heuristic pattern, not full RFC 5321 parsing.
 * When `strict` is true, the local part is also limited to 64 characters, must
 * not start or end with a dot, and the address must not contain consecutive dots.
 */
export class EmailValidator implements ValidationRule<string> {
  private static readonly maxLength = 254;
  private static readonly pattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  private readonly strict: boolean;

  constructor(strict: boolean = false) {
    this.strict = strict;
  }

  /** Validate that the string is an email address. */
  validate(value: string): ValidationResult {
    // Length is checked first so the pattern only ever sees short input.
    if (codePointLength(value) > EmailValidator.maxLength || !EmailValidator.pattern.test(value)) {
      return ValidationResult.invalid(['Invalid email address']);
    }
    if (this.strict) {
      const local = value.substring(0, value.indexOf('@'));
      if (codePointLength(local) > 64) {
        return ValidationResult.invalid(['Local part must be at most 64 characters']);
      }
      if (value.includes('..')) {
        return ValidationResult.invalid(['Email address must not contain consecutive dots']);
      }
      if (local.startsWith('.') || local.endsWith('.')) {
        return ValidationResult.invalid(['Local part must not start or end with a dot']);
      }
    }
    return ValidationResult.valid();
  }
}

/**
 * Compile a pattern that must match the whole value, without the stateful
 * `g`/`y` flags or line-anchoring `m`. Returns undefined for an invalid pattern.
 */
function compileFullMatch(pattern: RegExp | string): RegExp | undefined {
  try {
    const regex = typeof pattern === 'string' ? new RegExp(pattern) : pattern;
    return new RegExp(`^(?:${regex.source})$`, regex.flags.replace(/[gmy]/g, ''));
  } catch {
    return undefined;
  }
}

/**
 * Validates that a whole string matches a regular expression.
 * An invalid pattern string makes every value invalid instead of throwing.
 * Matching time depends on the pattern you supply.
 */
export class RegexValidator implements ValidationRule<string> {
  private readonly pattern: RegExp | undefined;
  private readonly errorMessage: string;

  constructor(
    pattern: RegExp | string,
    errorMessage: string = 'Value does not match the required pattern',
  ) {
    this.pattern = compileFullMatch(pattern);
    this.errorMessage = errorMessage;
  }

  /** Validate that the whole string matches the pattern. */
  validate(value: string): ValidationResult {
    if (!this.pattern?.test(value)) {
      return ValidationResult.invalid([this.errorMessage]);
    }
    return ValidationResult.valid();
  }
}

/**
 * Pipeline that runs multiple validators in sequence.
 *
 * @typeParam T - The type of value being validated.
 *
 * @example
 * ```typescript
 * const pipeline = new ValidationPipeline<string>(ValidationMode.CollectAll)
 *   .add(new MinLengthValidator(3))
 *   .add(new MaxLengthValidator(20));
 * pipeline.validate('ab'); // { kind: 'invalid', isValid: false, messages: ['Must be at least 3 characters'] }
 * ```
 */
export class ValidationPipeline<T> implements ValidationRule<T> {
  private validators: ValidationRule<T>[] = [];
  private mode: ValidationMode;

  constructor(mode: ValidationMode = ValidationMode.ShortCircuit) {
    this.mode = mode;
  }

  /**
   * Add a validator to the pipeline.
   * @param validator - The validator to add.
   * @returns This pipeline for chaining.
   */
  add(validator: ValidationRule<T>): this {
    this.validators.push(validator);
    return this;
  }

  /**
   * Run all validators against the value.
   * @param value - The value to validate.
   * @returns A validation result. In CollectAll mode, all failure messages are collected into one Invalid.
   */
  validate(value: T): ValidationResult {
    const errors: string[] = [];
    for (const validator of this.validators) {
      const result = validator.validate(value);
      if (result.kind === 'invalid') {
        if (this.mode === ValidationMode.ShortCircuit) {
          return result;
        }
        errors.push(...result.messages);
      }
    }
    if (errors.length > 0) {
      return ValidationResult.invalid(errors);
    }
    return ValidationResult.valid();
  }
}
