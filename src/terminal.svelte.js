// The Terminal window's state, its xterm canvas and the requests behind them. One window, one session (decision 002).
import { flushSync } from 'svelte';
import { FitAddon } from '@xterm/addon-fit';
import { Terminal } from '@xterm/xterm';
import { followVisualViewport, observeWorkspaceBreakpointFocus } from 'uikit-lit/foundation';
import { UIMenu, UIMenuAction, presentMenu } from '../node_modules/uikit-lit/dist/foundation/menu.js';
import { TerminalConnection } from './connection.js';
import { consoleColors, keySequence, pasted, sessionScope, sizeWords, statusWord, withControl } from './session.js';

// Below 350 the large title cannot fit beside three round buttons: the bar uses the prototype's inline title.
const narrow = matchMedia('(width < 350px)');

/** What the window shows. */
export const ui = $state({
  narrow: narrow.matches,
  state: 'starting',
  message: 'Starting the shell…',
  scope: null,
  size: '80 columns, 24 rows',
  ctrl: false,
  latest: false,
  selection: false,
  notice: '',
  confirmation: null,
});

/** Elements the window registers when it mounts: the workspace, canvas, buttons and dialogs. */
export const elements = {};

let terminal;
let fit;
let font;
let menu;
let noticeTimer;
let confirmationAction = null;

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

export function usable() {
  return ['running', 'away'].includes(ui.state);
}

function menuOpen() {
  return !!menu?.isPresented;
}

export function focusTerminal() {
  if (usable() && !elements.info?.open && !elements.confirmation?.open && !menuOpen()) terminal.focus();
}

function renderState(state, message = '') {
  ui.state = state;
  ui.message = message;
  ui.scope = state === 'starting' || state === 'failed' ? null : sessionScope(connection.scope);
  const active = usable();
  terminal.options.disableStdin = !active;
  terminal.textarea.tabIndex = active ? 0 : -1;
  flushSync();
  if (!active) {
    setCtrl(false);
    terminal.blur();
    if (state === 'ended') elements.restart.focus();
  } else if (state === 'running' && [document.body, elements.retry, elements.restart].includes(document.activeElement)) {
    focusTerminal();
  }
}

function notice(message) {
  clearTimeout(noticeTimer);
  ui.notice = message;
  noticeTimer = setTimeout(() => { ui.notice = ''; }, 6500);
}

/**
 * The lineHeight option that draws xterm's rows `pitch` CSS pixels apart. xterm multiplies its font's own cell height
 * (the canvas font bounding box, as its character measure takes it, rounded up to device pixels) by lineHeight and
 * rounds down, so a CSS line height read as a ratio of the font size draws rows taller than the CSS says.
 */
function rowLineHeight(fontSize, family, pitch) {
  const dpr = window.devicePixelRatio || 1;
  const context = typeof OffscreenCanvas === 'function'
    ? new OffscreenCanvas(1, 1).getContext('2d')
    : document.createElement('canvas').getContext('2d');
  context.font = fontSize + 'px ' + family;
  const metrics = context.measureText('W');
  let cell = metrics.fontBoundingBoxAscent + metrics.fontBoundingBoxDescent;
  if (!(cell > 0)) {
    // xterm's own fallback: the height of a line of the font set in the page.
    const probe = document.createElement('span');
    probe.style.cssText = 'position: absolute; visibility: hidden; white-space: pre; line-height: normal';
    probe.style.fontFamily = family;
    probe.style.fontSize = fontSize + 'px';
    probe.textContent = 'W';
    elements.canvas.append(probe);
    cell = probe.offsetHeight;
    probe.remove();
  }
  const deviceCell = Math.ceil(cell * dpr);
  if (!deviceCell) return 1;
  // Half a device pixel over the target keeps xterm's rounding down on the target.
  return Math.max(1, (Math.round(pitch * dpr) + 0.5) / deviceCell);
}

function measure() {
  // Follow the browser's text size setting: its medium size against the usual 16 px.
  const probe = document.createElement('i');
  probe.style.cssText = 'position: absolute; visibility: hidden; font: medium sans-serif';
  document.body.append(probe);
  const scale = parseFloat(getComputedStyle(probe).fontSize) / 16;
  probe.remove();
  // The console island's type changes at 700 (the card's iPad output is larger than the phone's).
  const style = getComputedStyle(elements.screen);
  const size = parseFloat(style.fontSize);
  terminal.options.fontSize = Math.max(10, Math.round(size * scale));
  terminal.options.lineHeight = rowLineHeight(terminal.options.fontSize, font.family, parseFloat(style.lineHeight) * scale);
  const dims = fit.proposeDimensions();
  if (!dims) return false;
  const cols = Math.min(500, Math.max(2, dims.cols));
  const rows = Math.min(200, Math.max(2, dims.rows));
  if (cols !== terminal.cols || rows !== terminal.rows) terminal.resize(cols, rows);
  if (cols !== connection.size?.cols || rows !== connection.size?.rows) connection.resize(cols, rows);
  ui.size = sizeWords(terminal.cols, terminal.rows);
  return true;
}

export const infoState = () => statusWord(ui.state, ui.message);

export function openInfo() {
  hideActions();
  ui.size = sizeWords(terminal.cols, terminal.rows);
  elements.info.showModal();
}

function ask(title, description, label, action, destructive = false) {
  if (elements.confirmation.open) return;
  confirmationAction = action;
  ui.confirmation = { title, description, label, destructive };
  flushSync();
  elements.confirmation.showModal();
  elements.cancel.focus();
}

export function answer(confirmed) {
  const action = confirmationAction;
  confirmationAction = null;
  elements.confirmation.close();
  if (confirmed) action?.();
}

export function dropConfirmation() {
  confirmationAction = null;
}

function hideActions() {
  if (menuOpen()) menu.dismiss();
}

export function newSession() {
  hideActions();
  if (usable()) {
    ask('Start a new session?', 'The shell and what it is doing will end.', 'New Session', () => connection.replace(), true);
  } else if (ui.state !== 'starting') {
    void connection.replace();
  }
}

export function retry() {
  void connection.start();
}

/** More: Copy, Paste and New Session, as the prototype's pull-down orders them. */
export function openActions(source) {
  hideActions();
  const action = (title, image, enabled, handler) => new UIMenuAction({ title, image, handler, attributes: enabled ? [] : ['disabled'] });
  menu = presentMenu(new UIMenu({ children: [
    action('Copy', 'doc.on.doc', ui.selection, () => void copy()),
    action('Paste', 'doc.on.clipboard', usable(), () => void pasteFromClipboard()),
    action(usable() ? 'New Session…' : 'New Session', 'plus', ui.state !== 'starting', newSession),
  ] }), source);
}

function updateLatest() {
  const { baseY, viewportY } = terminal.buffer.active;
  ui.latest = viewportY < baseY;
}

export function jumpToLatest() {
  terminal.scrollToBottom();
  focusTerminal();
}

function setCtrl(held) {
  ui.ctrl = held;
}

function input(text) {
  if (!usable()) return;
  terminal.scrollToBottom();
  if (ui.ctrl) {
    setCtrl(false);
    text = withControl(text);
  }
  connection.send(text);
}

export function pressKey(key) {
  if (key === 'ctrl') setCtrl(!ui.ctrl);
  else input(keySequence(key, terminal.modes.applicationCursorKeysMode));
  focusTerminal();
}

function paste(text) {
  if (!usable() || !text) return;
  const { normalized, lines } = pasted(text);
  const send = () => {
    if (!usable()) return;
    terminal.scrollToBottom();
    connection.send(normalized.replace(/\n/g, '\r'));
    focusTerminal();
  };
  if (lines > 1) ask('Paste ' + lines + ' lines?', 'The shell runs each line as soon as it arrives.', 'Paste', send);
  else send();
}

async function pasteFromClipboard() {
  hideActions();
  try {
    paste(await navigator.clipboard.readText());
  } catch {
    notice('Clipboard access was unavailable. Focus the terminal and use your device’s Paste action.');
    focusTerminal();
  }
}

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

function shortcuts(event) {
  if (elements.info.open || elements.confirmation.open) return;
  const key = event.key.toLowerCase();
  const take = () => { event.preventDefault(); event.stopPropagation(); };
  if (key === 'f6') {
    take();
    if (elements.canvas.contains(event.target)) elements.sessionInfo.focus();
    else focusTerminal();
  } else if (event.metaKey && key === 'i') {
    take();
    openInfo();
  } else if (event.metaKey && key === 'n') {
    take();
    newSession();
  } else if ((event.metaKey || event.ctrlKey) && key === 'c' && terminal.hasSelection() && elements.canvas.contains(event.target)) {
    take();
    void copy();
  }
}

/**
 * The canvas's colours and type from the kit's console island (.ui-console): its surface, label colour and
 * monospaced type and row pitch, with the sixteen colours resolved from the kit's tones in the island's dark appearance.
 */
function consoleLook(screen) {
  const style = getComputedStyle(screen);
  const size = parseFloat(style.fontSize);
  const probe = document.createElement('i');
  const swatch = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  screen.append(probe);
  const theme = {};
  for (const [name, value] of Object.entries(consoleColors)) {
    probe.style.color = value;
    swatch.clearRect(0, 0, 1, 1);
    swatch.fillStyle = getComputedStyle(probe).color;
    swatch.fillRect(0, 0, 1, 1);
    const [r, g, b] = swatch.getImageData(0, 0, 1, 1).data;
    theme[name] = '#' + [r, g, b].map(channel => channel.toString(16).padStart(2, '0')).join('');
  }
  probe.remove();
  return { family: style.fontFamily, size, pitch: parseFloat(style.lineHeight), theme };
}

/** Opens the canvas and the session once the window has mounted. */
export async function start() {
  // The built page adds its stylesheet beside this module; read the kit's console look once that sheet applies.
  const sheet = document.querySelector('link[rel="stylesheet"]');
  if (sheet && !sheet.sheet) {
    await new Promise(resolve => {
      sheet.addEventListener('load', resolve, { once: true });
      sheet.addEventListener('error', resolve, { once: true });
    });
  }
  // The canvas inherits the kit's tokens only once the window has rendered the slot it sits in.
  await customElements.whenDefined('ui-window');
  await elements.workspace.closest('ui-window').updateComplete;
  font = consoleLook(elements.screen);
  // Measure cells in the kit's monospaced face, not a fallback that is swapped out after the first fit.
  await Promise.race([document.fonts.load(font.size + 'px ' + font.family), new Promise(resolve => setTimeout(resolve, 1500))])
    .catch(() => {});
  terminal = new Terminal({
    cols: 80, rows: 24, scrollback: 5000, fontFamily: font.family, fontSize: font.size,
    lineHeight: rowLineHeight(font.size, font.family, font.pitch),
    fontWeightBold: 600, cursorBlink: false, cursorInactiveStyle: 'none', convertEol: false, disableStdin: true,
    screenReaderMode: true, theme: font.theme,
  });
  fit = new FitAddon();
  terminal.loadAddon(fit);
  terminal.open(elements.canvas);
  terminal.textarea.dataset.testid = 'terminal-input';
  terminal.textarea.setAttribute('aria-label', 'Terminal input');
  terminal.textarea.tabIndex = -1;

  // The canvas can settle before xterm has measured its character cells.
  const initialFit = terminal.onRender(() => {
    if (measure()) initialFit.dispose();
  });
  new ResizeObserver(measure).observe(elements.canvas);
  window.addEventListener('resize', measure);
  // An on-screen keyboard shortens the window (the kit's --ui-window-height) instead of covering the prompt; the grid refits.
  followVisualViewport();
  window.visualViewport?.addEventListener('resize', measure);

  terminal.onData(input);
  terminal.onScroll(updateLatest);
  terminal.onWriteParsed(updateLatest);
  terminal.onSelectionChange(() => { ui.selection = terminal.hasSelection(); });
  elements.canvas.addEventListener('paste', event => {
    event.preventDefault();
    event.stopImmediatePropagation();
    paste(event.clipboardData?.getData('text/plain'));
  }, true);
  document.addEventListener('keydown', shortcuts, true);

  // The touch keys appear and go at 700 wide: a focused key falls back to the terminal, or to Session when idle.
  narrow.addEventListener('change', () => { ui.narrow = narrow.matches; });
  observeWorkspaceBreakpointFocus(elements.workspace, {
    breakpoints: [matchMedia('(width >= 700px)')],
    fallback: () => (usable() ? terminal.textarea : elements.sessionInfo),
  });

  window.addEventListener('focus', () => {
    if (document.activeElement === document.body) focusTerminal();
  });
  window.addEventListener('pagehide', () => connection.close());
  window.addEventListener('pageshow', event => {
    if (event.persisted) void connection.replace();
  });
  void connection.start();
}
