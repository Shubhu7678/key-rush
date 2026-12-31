import { describe, expect, it } from 'vitest';
import { OWN_MOST, typeable, withIndent } from './ownText';

describe('own text', () => {
  it('replaces what a keyboard cannot type', () => {
    expect(typeable('\u201cIt\u2019s\u00a0done\u201d \u2014 he said\u2026  \r\n\r\n\r\n\r\nNext')).toBe('"It\'s done" - he said...\n\nNext');
  });
  it('keeps code in shape and long texts within the limit', () => {
    expect(typeable('if (a) {\n\treturn;\n}')).toBe('if (a) {\n  return;\n}');
    expect(typeable('a'.repeat(9000))).toHaveLength(OWN_MOST);
  });
  it('fills in the start of a new line, but not while deleting or after a wrong key', () => {
    expect(withIndent('a\n  b', 'a', 'a\n')).toBe('a\n  ');
    expect(withIndent('a\n  b', 'a\n  ', 'a\n')).toBe('a\n');
    expect(withIndent('ab', 'a', 'a\n')).toBe('a\n');
  });
});
