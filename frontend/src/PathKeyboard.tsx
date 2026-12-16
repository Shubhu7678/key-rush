const rows = ['QWERTYUIOP', 'ASDFGHJKL;', 'ZXCVBNM,.'];

// The single keys a lesson teaches. Word and sentence lessons name a category instead, so they give none.
export function taughtKeys(keys: string) {
  const parts = keys.split(/\s+/);
  return parts.every((part) => part.length === 1) ? parts : [];
}

export default function PathKeyboard({ learned, next }: { learned: Set<string>; next: Set<string> }) {
  const needsNumbers = [...learned, ...next].some((key) => /\d/.test(key));
  return (
    <div className="path-keyboard" aria-hidden="true">
      {(needsNumbers ? ['1234567890', ...rows] : rows).map((row) => (
        <div key={row}>
          {[...row].map((key) => <kbd key={key} className={learned.has(key) ? 'pk-learned' : next.has(key) ? 'pk-next' : ''}>{key}</kbd>)}
        </div>
      ))}
      <i />
    </div>
  );
}
