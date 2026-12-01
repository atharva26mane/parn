import { isKeyMismatchError } from './recovery';

describe('key mismatch detection', () => {
  it('accepts only SQLite NOTADB code 26 or its exact message', () => {
    expect(isKeyMismatchError({ code: 26 })).toBe(true);
    expect(isKeyMismatchError({ code: '26' })).toBe(true);
    expect(isKeyMismatchError(new Error('file is not a database'))).toBe(true);
    expect(isKeyMismatchError(new Error('database is locked'))).toBe(false);
    expect(isKeyMismatchError(new Error('disk full'))).toBe(false);
    expect(isKeyMismatchError({ code: 5 })).toBe(false);
  });
});
