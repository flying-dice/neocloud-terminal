// Pure rules of the Terminal window: what the Session sheet says, what a key sends and how pasted text is counted.

/** The touch keys a screen keyboard lacks (decision 007): test id suffix, label or symbol, and accessible name. */
export const touchKeys = [
  { key: 'esc', label: 'Esc' },
  { key: 'tab', label: 'Tab' },
  { key: 'ctrl', label: 'Ctrl' },
  { key: 'up', symbol: 'arrow.up', name: 'Up' },
  { key: 'down', symbol: 'arrow.down', name: 'Down' },
  { key: 'left', symbol: 'arrow.left', name: 'Left' },
  { key: 'right', symbol: 'arrow.right', name: 'Right' },
];

/** What a touch key sends. Arrows follow the application cursor mode the program asked for. */
export function keySequence(key, applicationCursor) {
  const prefix = applicationCursor ? '\x1bO' : '\x1b[';
  return { esc: '\x1b', tab: '\t', up: prefix + 'A', down: prefix + 'B', right: prefix + 'C', left: prefix + 'D' }[key];
}

/** A held Ctrl turns the next letter (or @ [ \ ] ^ _ ?) into its control character. */
export function withControl(text) {
  if (!/^[a-z@[\\\]^_?]$/i.test(text)) return text;
  return String.fromCharCode(text === '?' ? 127 : text.toUpperCase().charCodeAt(0) & 31);
}

/** Pasted text with CRLF and CR as one break, and how many lines it runs (a trailing break adds none). */
export function pasted(text) {
  const normalized = text.replace(/\r\n?/g, '\n');
  return { normalized, lines: normalized.replace(/\n$/, '').split('\n').length };
}

/**
 * The shell and folder a provider with an authorized PTY scope reports for the session (NEOC-614), or null. The
 * qualified provider runs the operator's fixed program and reports neither, so the sheet says the operator sets them.
 */
export function sessionScope(scope) {
  const text = value => typeof value === 'string' && value.trim() && value.length <= 4096 ? value : null;
  const shell = text(scope?.shell);
  const directory = text(scope?.directory);
  return shell && directory ? { shell, directory } : null;
}

/** The Session sheet's status word for a window state; an ended session repeats the bar's sentence. */
export function statusWord(state, message) {
  return { failed: 'Could not start', starting: 'Starting', running: 'Running', away: 'Connection away', ended: message }[state];
}

/** The size as the sheet reads it: “123 columns, 32 rows”. */
export const sizeWords = (cols, rows) => cols + ' columns, ' + rows + ' rows';

/**
 * The terminal's sixteen colours, from the kit's tones as the dark console island draws them: the state tones, the
 * accent, a cyan between green and the accent, gray labels for black and white, and each bright colour a step lighter.
 */
const tones = [
  'var(--fleet-label-tertiary)', 'var(--fleet-red)', 'var(--fleet-green)', 'var(--fleet-orange)',
  'var(--fleet-tint)', 'var(--fleet-purple)', 'color-mix(in srgb, var(--fleet-green), var(--fleet-tint))', 'var(--fleet-label-secondary)',
];
const brighter = tone => 'color-mix(in srgb, ' + tone + ' 70%, white)';
const ansiNames = ['black', 'red', 'green', 'yellow', 'blue', 'magenta', 'cyan', 'white'];
export const consoleColors = {
  background: 'var(--ui-console-surface)',
  foreground: 'currentColor',
  cursor: 'var(--fleet-green)',
  cursorAccent: 'var(--ui-console-surface)',
  selectionBackground: 'color-mix(in srgb, var(--fleet-tint) 35%, var(--ui-console-surface))',
  ...Object.fromEntries(ansiNames.map((name, index) => [name, tones[index]])),
  ...Object.fromEntries(ansiNames.map((name, index) => ['bright' + name[0].toUpperCase() + name.slice(1),
    index === 0 ? 'var(--fleet-label-secondary)' : index === 7 ? 'var(--fleet-label)' : brighter(tones[index])])),
};
