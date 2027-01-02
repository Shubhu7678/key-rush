import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { lessons, stages } from '../features/lessons/lessons';
import { hindiWords } from './hindiWords';

const files = import.meta.glob<string>(['../**/*.{ts,tsx}', '!../**/*.test.ts', '!../lib/i18n.ts'], { query: '?raw', import: 'default', eager: true });

/** Every text the code hands to t, tx, plural or wordFor. */
function textsInCode() {
  const found = new Map<string, string>();
  for (const [file, code] of Object.entries(files)) {
    const note = (node: ts.Node) => {
      if (ts.isStringLiteralLike(node)) found.set(node.text, file);
      else if (ts.isConditionalExpression(node)) { note(node.whenTrue); note(node.whenFalse); }
    };
    const visit = (node: ts.Node) => {
      if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) {
        const [first, one, many] = node.arguments;
        if (['t', 'tx'].includes(node.expression.text) && first) note(first);
        if (['plural', 'wordFor'].includes(node.expression.text) && one && ts.isStringLiteral(one)) {
          note(one);
          if (many) note(many); else found.set(`${one.text}s`, file);
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(ts.createSourceFile(file, code, ts.ScriptTarget.Latest, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS));
  }
  return found;
}

const gaps = (text: string) => [...new Set(text.match(/\{\d+\}/g))].sort().join();

describe('the app in Hindi', () => {
  it('has Hindi for every text in the code', () => {
    const texts = textsInCode();
    expect(texts.size).toBeGreaterThan(1000);
    expect([...texts].filter(([text]) => !(text in hindiWords)).map(([text, file]) => `${file}: ${text}`)).toEqual([]);
  });

  it('has Hindi for the lessons and their stages', () => {
    const names = [...lessons.map((lesson) => lesson.title), ...stages.map((stage) => stage.replace(/^Stage \d+: /, ''))];
    expect(names.filter((name) => !(name in hindiWords))).toEqual([]);
  });

  it('keeps the places for names and numbers', () => {
    expect(Object.entries(hindiWords).filter(([english, hindi]) => gaps(english) !== gaps(hindi))).toEqual([]);
  });
});
