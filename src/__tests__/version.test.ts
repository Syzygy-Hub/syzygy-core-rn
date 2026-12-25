import { readFileSync } from 'fs';
import { join } from 'path';
import { SYZYGY_CORE_VERSION } from '../index';

const read = (file: string): string => readFileSync(join(__dirname, '../..', file), 'utf8');

describe('SYZYGY_CORE_VERSION', () => {
  it('matches syzygy.yml', () => {
    expect(/^version: (\S+)$/m.exec(read('syzygy.yml'))?.[1]).toBe(SYZYGY_CORE_VERSION);
  });

  it('matches package.json and package-lock.json', () => {
    expect(JSON.parse(read('package.json')).version).toBe(SYZYGY_CORE_VERSION);
    const lock = JSON.parse(read('package-lock.json'));
    expect([lock.version, lock.packages[''].version]).toEqual([
      SYZYGY_CORE_VERSION,
      SYZYGY_CORE_VERSION,
    ]);
  });
});
