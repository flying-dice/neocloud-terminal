import { FitAddon, Terminal } from './uikit.js';
import { TerminalConnection } from './connection.js';

const byId = id => document.getElementById(id);
const canvas = byId('canvas');
const access = byId('access');
const accessCode = byId('access-code');
const actions = byId('actions');
const info = byId('session-info');
const confirmation = byId('confirmation');
const keys = byId('keys');
const ctrl = keys.querySelector('[data-key="ctrl"]');
const latest = byId('latest');

const colors = {
  background: '#0f141c', foreground: '#cdd8eb', cursor: '#7fe2c4', cursorAccent: '#0f141c',
  selectionBackground: '#3e526c',
  black: '#8190a7', red: '#ff8998', green: '#7fe2c4', yellow: '#f0d589',
  blue: '#8fbaff', magenta: '#dbabf2', cyan: '#8dd7ef', white: '#d6dfed',
  brightBlack: '#9aabc3', brightRed: '#ffb3bc', brightGreen: '#a0efd2', brightYellow: '#ffe5a5',
  brightBlue: '#a5caff', brightMagenta: '#edbdf9', brightCyan: '#acecff', brightWhite: '#f4f7fc',
};

const terminal = new Terminal({
  cols: 80, rows: 24, scrollback: 5000, fontFamily: 'ui-monospace, Menlo, Consolas, monospace',
  fontSize: 13, lineHeight: 1.35, fontWeightBold: 600, cursorBlink: false,
  cursorInactiveStyle: 'none', convertEol: false, disableStdin: true, screenReaderMode: true, theme: colors,
});
const fit = new FitAddon();
terminal.loadAddon(fit);
terminal.open(canvas);
terminal.textarea.dataset.testid = 'terminal-input';
terminal.textarea.setAttribute('aria-label', 'Terminal input');
terminal.textarea.tabIndex = -1;

let noticeTimer;
let confirmationAction;
let ctrlHeld = false;

const connection = new TerminalConnection({
  state: renderState,
  output: data => new Promise(resolve => {
    if (data.length) terminal.write(data, resolve);
    else resolve();
  }),
  notice,
  reset() {
    terminal.reset();
    terminal.clear();
    setCtrl(false);
    updateLatest();
  },
});

function usable() {
  return ['running', 'away'].includes(connection.state);
}

function focusTerminal() {
  if (usable() && !info.open && !confirmation.open && !actions.matches(':popover-open')) terminal.focus();
}

function renderState(state, message) {
  const active = usable();
  const status = byId('status');
  status.dataset.state = state;
  status.hidden = state === 'running';
  byId('spinner').hidden = state !== 'starting';
  byId('message').textContent = message;
  byId('retry').hidden = state !== 'failed';
  byId('restart').hidden = state !== 'ended';
  byId('new-session').disabled = state === 'starting' || state === 'access';
  byId('menu-new').disabled = byId('new-session').disabled;
  byId('paste').disabled = !active;
  byId('lock').hidden = !connection.code;
  access.hidden = state !== 'access';
  keys.hidden = !active;
  terminal.options.disableStdin = !active;
  terminal.textarea.tabIndex = active ? 0 : -1;
  if (!active) {
    setCtrl(false);
    terminal.blur();
    if (state === 'access') accessCode.focus();
    if (state === 'ended') byId('restart').focus();
  } else if (state === 'running' && [document.body, byId('retry'), accessCode, byId('restart')].includes(document.activeElement)) {
    focusTerminal();
  }
  updateInfo();
}

function notice(message) {
  const banner = byId('notice');
  clearTimeout(noticeTimer);
  banner.textContent = message;
  banner.hidden = false;
  noticeTimer = setTimeout(() => { banner.hidden = true; }, 6500);
}

function measure() {
  const rootSize = parseFloat(getComputedStyle(document.documentElement).fontSize);
  terminal.options.fontSize = Math.max(10, Math.round(13 * rootSize / 16));
  const dims = fit.proposeDimensions();
  if (!dims) return;
  const cols = Math.min(500, Math.max(2, dims.cols));
  const rows = Math.min(200, Math.max(2, dims.rows));
  if (cols !== terminal.cols || rows !== terminal.rows) terminal.resize(cols, rows);
  if (cols !== connection.size?.cols || rows !== connection.size?.rows) connection.resize(cols, rows);
  updateInfo();
}
new ResizeObserver(measure).observe(canvas);
window.addEventListener('resize', measure);
if (visualViewport) visualViewport.addEventListener('resize', () => {
  document.documentElement.style.setProperty('--window-height', visualViewport.height + 'px');
  measure();
});

function updateInfo() {
  byId('size').textContent = terminal.cols + ' columns, ' + terminal.rows + ' rows';
  byId('info-state').textContent = {
    access: 'Access needed', failed: 'Could not start', starting: 'Starting', running: 'Running',
    away: 'Connection away', ended: byId('message').textContent,
  }[connection.state];
}
function openInfo() {
  updateInfo();
  info.showModal();
}
byId('info').addEventListener('click', openInfo);
byId('done').addEventListener('click', () => info.close());
info.addEventListener('close', focusTerminal);

function ask(title, description, label, action, destructive = false) {
  if (confirmation.open) return;
  confirmationAction = action;
  byId('confirm-title').textContent = title;
  byId('confirm-description').textContent = description;
  byId('confirm').textContent = label;
  byId('confirm').classList.toggle('danger', destructive);
  confirmation.showModal();
  byId('cancel').focus();
}
byId('cancel').addEventListener('click', () => {
  confirmationAction = null;
  confirmation.close();
});
byId('confirm').addEventListener('click', () => {
  const action = confirmationAction;
  confirmationAction = null;
  confirmation.close();
  action?.();
});
confirmation.addEventListener('cancel', () => { confirmationAction = null; });
confirmation.addEventListener('close', focusTerminal);
function hideActions() {
  if (actions.matches(':popover-open')) actions.hidePopover();
}

function newSession() {
  hideActions();
  if (usable()) {
    ask('Start a new session?', 'The shell and what it is doing will end.', 'New Session', () => connection.replace(), true);
  } else if (byId('new-session').disabled === false) {
    void connection.replace();
  }
}
for (const id of ['new-session', 'menu-new', 'restart']) byId(id).addEventListener('click', newSession);
byId('lock').addEventListener('click', () => {
  hideActions();
  if (usable()) {
    ask('Lock Terminal?', 'The shell and what it is doing will end.', 'Lock', () => connection.replace({ lock: true }), true);
  } else {
    void connection.replace({ lock: true });
  }
});

function updateLatest() {
  const { baseY, viewportY } = terminal.buffer.active;
  latest.hidden = viewportY >= baseY;
}
terminal.onScroll(updateLatest);
terminal.onWriteParsed(updateLatest);
latest.addEventListener('click', () => {
  terminal.scrollToBottom();
  focusTerminal();
});

function setCtrl(held) {
  ctrlHeld = held;
  ctrl.setAttribute('aria-pressed', String(held));
  ctrl.setAttribute('aria-label', held ? 'Ctrl, on for next key' : 'Ctrl');
}
function input(text) {
  if (!usable()) return;
  terminal.scrollToBottom();
  if (ctrlHeld) {
    setCtrl(false);
    if (/^[a-z@[\\\]^_?]$/i.test(text)) {
      text = String.fromCharCode(text === '?' ? 127 : text.toUpperCase().charCodeAt(0) & 31);
    }
  }
  connection.send(text);
}
terminal.onData(input);
keys.addEventListener('pointerdown', event => {
  // Keep the virtual keyboard open while a touch key is pressed.
  if (event.target.closest('button')) event.preventDefault();
});
keys.addEventListener('click', event => {
  const key = event.target.closest('button')?.dataset.key;
  if (!key) return;
  if (key === 'ctrl') setCtrl(!ctrlHeld);
  else {
    const prefix = terminal.modes.applicationCursorKeysMode ? '\x1bO' : '\x1b[';
    const sequence = { esc: '\x1b', tab: '\t', up: prefix + 'A', down: prefix + 'B', right: prefix + 'C', left: prefix + 'D' };
    input(sequence[key]);
  }
  focusTerminal();
});

function paste(text) {
  if (!usable() || !text) return;
  const normalized = text.replace(/\r\n?/g, '\n');
  const lines = normalized.replace(/\n$/, '').split('\n').length;
  const send = () => {
    if (!usable()) return;
    terminal.scrollToBottom();
    connection.send(normalized.replace(/\n/g, '\r'));
    focusTerminal();
  };
  if (lines > 1) ask('Paste ' + lines + ' lines?', 'The shell runs each line as soon as it arrives.', 'Paste', send);
  else send();
}
canvas.addEventListener('paste', event => {
  event.preventDefault();
  event.stopImmediatePropagation();
  paste(event.clipboardData?.getData('text/plain'));
}, true);
byId('paste').addEventListener('click', async () => {
  hideActions();
  try {
    paste(await navigator.clipboard.readText());
  } catch {
    notice('Clipboard access was unavailable. Focus the terminal and use your device’s Paste action.');
    focusTerminal();
  }
});
terminal.onSelectionChange(() => {
  byId('copy').disabled = !terminal.hasSelection();
});
async function copy() {
  hideActions();
  if (!terminal.hasSelection()) return;
  try {
    await navigator.clipboard.writeText(terminal.getSelection());
    notice('Copied');
  } catch {
    notice('Clipboard access was unavailable.');
  }
  focusTerminal();
}
byId('copy').addEventListener('click', copy);
document.addEventListener('keydown', event => {
  if (info.open || confirmation.open || access.contains(event.target)) return;
  const key = event.key.toLowerCase();
  if (key === 'f6') {
    event.preventDefault();
    event.stopPropagation();
    if (canvas.contains(event.target)) byId('info').focus();
    else focusTerminal();
  } else if (event.metaKey && key === 'i') {
    event.preventDefault();
    event.stopPropagation();
    openInfo();
  } else if (event.metaKey && key === 'n') {
    event.preventDefault();
    event.stopPropagation();
    newSession();
  } else if ((event.metaKey || event.ctrlKey) && key === 'c' && terminal.hasSelection() && canvas.contains(event.target)) {
    event.preventDefault();
    event.stopPropagation();
    void copy();
  }
}, true);

access.addEventListener('submit', event => {
  event.preventDefault();
  if (connection.state !== 'access') return;
  connection.authorize(accessCode.value);
  accessCode.value = '';
  if (connection.session) void connection.replace();
  else void connection.start();
});
byId('retry').addEventListener('click', () => { void connection.start(); });
window.addEventListener('focus', () => {
  if (document.activeElement === document.body) focusTerminal();
});
window.addEventListener('pagehide', () => connection.close());
window.addEventListener('pageshow', event => {
  if (event.persisted) void connection.replace();
});
void connection.start();
