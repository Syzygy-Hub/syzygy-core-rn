import {
  RequiredValidator,
  MinLengthValidator,
  MaxLengthValidator,
  EmailValidator,
  RegexValidator,
  ValidationPipeline,
  ValidationMode,
} from '../../validation/Validator';

describe('Validation', () => {
  it('RequiredValidator rejects empty/null/undefined', () => {
    const v = new RequiredValidator();
    expect(v.validate(null).isValid).toBe(false);
    expect(v.validate(undefined).isValid).toBe(false);
    expect(v.validate('  ').isValid).toBe(false);
    expect(v.validate('hello').isValid).toBe(true);
  });

  it('MinLength and MaxLength validators', () => {
    expect(new MinLengthValidator(3).validate('ab').isValid).toBe(false);
    expect(new MinLengthValidator(3).validate('abc').isValid).toBe(true);
    expect(new MaxLengthValidator(5).validate('abcdef').isValid).toBe(false);
    expect(new MaxLengthValidator(5).validate('abcde').isValid).toBe(true);
  });

  it('EmailValidator accepts valid and rejects invalid emails', () => {
    const v = new EmailValidator();
    expect(v.validate('user@example.com').isValid).toBe(true);
    expect(v.validate('bad').isValid).toBe(false);
    expect(v.validate('@no-local.com').isValid).toBe(false);
  });

  it('RegexValidator works with custom patterns', () => {
    const v = new RegexValidator(/^\d{3}$/, 'Must be 3 digits');
    expect(v.validate('123').isValid).toBe(true);
    const result = v.validate('12');
    expect(result.isValid).toBe(false);
    if (result.kind === 'invalid') expect(result.messages[0]).toBe('Must be 3 digits');
  });

  it('ValidationPipeline short-circuits on first failure', () => {
    const pipeline = new ValidationPipeline<string>(ValidationMode.ShortCircuit)
      .add(new MinLengthValidator(5))
      .add(new MaxLengthValidator(3));
    const result = pipeline.validate('ab');
    expect(result.isValid).toBe(false);
    if (result.kind === 'invalid') expect(result.messages[0]).toContain('at least 5');
  });

  it('strict mode accepts valid email', () => {
    const v = new EmailValidator(true);
    expect(v.validate('user@example.com').isValid).toBe(true);
  });

  it('strict mode rejects local part over 64 chars', () => {
    const v = new EmailValidator(true);
    const local = 'a'.repeat(65);
    expect(v.validate(`${local}@example.com`).isValid).toBe(false);
  });

  it.each([false, true])('limits email length to 254 (strict: %s)', (strict) => {
    const v = new EmailValidator(strict);
    const address = (length: number): string => `user@${'b'.repeat(length - 9)}.com`;
    expect(v.validate(address(254)).isValid).toBe(true);
    expect(v.validate(address(255)).isValid).toBe(false);
  });

  it('strict mode rejects consecutive dots', () => {
    const v = new EmailValidator(true);
    expect(v.validate('user..name@example.com').isValid).toBe(false);
  });

  it('ValidationPipeline collects all errors in CollectAll mode', () => {
    const pipeline = new ValidationPipeline<string>(ValidationMode.CollectAll)
      .add(new MinLengthValidator(10))
      .add(new RegexValidator(/^[A-Z]/, 'Must start with uppercase'));
    const result = pipeline.validate('abc');
    expect(result.isValid).toBe(false);
    if (result.kind === 'invalid') {
      const joined = result.messages.join(' ');
      expect(joined).toContain('at least 10');
      expect(joined).toContain('uppercase');
    }
  });

  it('rejects crafted email input quickly', () => {
    const started = Date.now();
    const result = new EmailValidator().validate(`a@${'a.'.repeat(100_000)} `);
    expect(result.isValid).toBe(false);
    expect(Date.now() - started).toBeLessThan(500);
  });

  it('counts length in code points', () => {
    expect(new MinLengthValidator(2).validate('😀').isValid).toBe(false);
    expect(new MaxLengthValidator(2).validate('😀😀').isValid).toBe(true);
  });

  it('RegexValidator requires a full match', () => {
    expect(new RegexValidator(/\d{3}/).validate('a123b').isValid).toBe(false);
    expect(new RegexValidator(/a|ab/).validate('ab').isValid).toBe(true);
    expect(new RegexValidator(/^b$/m).validate('a\nb').isValid).toBe(false);
    expect(new RegexValidator('[a-z]+').validate('abc').isValid).toBe(true);
    expect(new RegexValidator(/abc/i).validate('ABC').isValid).toBe(true);
  });

  it('RegexValidator gives the same answer every time with stateful flags', () => {
    const v = new RegexValidator(/a/gy);
    expect([v.validate('a').isValid, v.validate('a').isValid]).toEqual([true, true]);
  });

  it.each(['(', 'a)|(b'])('an invalid pattern %s gives an invalid result', (pattern) => {
    expect(new RegexValidator(pattern, 'bad').validate('a')).toEqual({
      kind: 'invalid',
      isValid: false,
      messages: ['bad'],
    });
  });
});

describe('EmailValidator on adversarial input', () => {
  const n = 100_000;
  it.each([
    ['dots then a space', `a@${'.'.repeat(n)} `],
    ['repeated !@!.', `!@${'!.'.repeat(n)} `],
    ['many @', '@'.repeat(n)],
    ['the longest accepted length', `a@${'.'.repeat(251)} `],
  ])('rejects %s in under one second', (_name, value) => {
    const started = Date.now();
    for (const strict of [false, true]) {
      expect(new EmailValidator(strict).validate(value).isValid).toBe(false);
    }
    expect(Date.now() - started).toBeLessThan(1000);
  });
});
