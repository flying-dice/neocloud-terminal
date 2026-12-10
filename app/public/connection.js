const MAX_PENDING_INPUT = 1024 * 1024;
const MAX_WRITE = 2048;
const WAIT_TO_RECONNECT = 900;
const encoder = new TextEncoder();

class ReplyError extends Error {
  constructor(status, body) {
    super(body.error);
    this.status = status;
    this.code = body.code;
  }
}

const sleep = delay => new Promise(resolve => setTimeout(resolve, delay));
const bytes = data => Uint8Array.from(atob(data), char => char.charCodeAt(0));

export class TerminalConnection {
  window = Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('');
  code = '';
  state = 'starting';
  session = null;
  offset = 0;
  pending = [];
  pendingBytes = 0;
  size = null;
  sentSize = null;
  drawing = Promise.resolve();
  writeInProgress = false;
  generation = 0;

  constructor(view) {
    this.view = view;
  }

  authorize(code) {
    this.code = code;
  }

  setState(state, message = '') {
    this.state = state;
    this.view.state(state, message);
  }

  async request(method, path, body, keepalive = false) {
    const headers = { 'x-window': this.window };
    if (this.code) headers.Authorization = 'Bearer ' + this.code;
    if (body) headers['content-type'] = 'application/json';
    const response = await fetch('./api/' + path, {
      method, cache: 'no-store', headers, keepalive,
      body: body ? JSON.stringify(body) : undefined,
      signal: keepalive ? undefined : AbortSignal.timeout(12000),
    });
    const reply = await response.json();
    if (!response.ok) throw new ReplyError(response.status, reply);
    return reply;
  }

  async start() {
    const generation = ++this.generation;
    this.setState('starting', 'Starting the shell…');
    try {
      await this.request('GET', 'session');
      if (generation !== this.generation) return;
      const { id } = await this.request('POST', 'session', {});
      if (generation !== this.generation) {
        void this.request('DELETE', 'session/' + id, null, true).catch(() => {});
        return;
      }
      this.session = id;
      this.offset = 0;
      this.sentSize = null;
      this.setState('running');
      void this.flush();
      void this.poll(id, generation);
    } catch (error) {
      if (generation !== this.generation) return;
      if (error.status === 401) {
        this.authorize('');
        this.setState('access', 'Enter the application access code from your node operator.');
      } else {
        this.setState('failed', error.status === 429 ? 'All terminal sessions are in use. Close one first.'
          : error instanceof ReplyError && (error.status >= 500 || error.code === 'wrong-origin') ? error.message
          : 'The shell could not be started. Check the NeoCloud connection and try again.');
      }
    }
  }

  async poll(id, generation) {
    while (generation === this.generation && (this.state === 'running' || this.state === 'away')) {
      try {
        const result = await this.request('GET', 'session/' + id + '/output?after=' + this.offset);
        if (generation !== this.generation) return;
        if (result.truncated) {
          this.drawing = this.view.output(encoder.encode('\r\n[Earlier terminal output was lost.]\r\n'));
          await this.drawing;
          if (generation !== this.generation) return;
        }
        this.drawing = this.view.output(bytes(result.data));
        await this.drawing;
        if (generation !== this.generation) return;
        this.offset = result.next;
        if (result.state === 'exited') {
          this.clearInput();
          this.setState('ended', exitMessage(result.exit));
          return;
        }
        if (this.state === 'away') {
          this.sentSize = null;
          this.setState('running');
        }
        void this.flush();
        await sleep(result.data ? 0 : 120);
      } catch (error) {
        if (generation !== this.generation) return;
        if ([401, 404, 409].includes(error.status)) {
          this.clearInput();
          if (error.status === 401) {
            this.authorize('');
            this.setState('access', 'Enter the application access code from your node operator.');
          } else {
            this.session = null;
            this.setState('ended', 'This session has ended. The host no longer has this window’s session.');
          }
          return;
        }
        this.away();
        await sleep(WAIT_TO_RECONNECT);
      }
    }
  }

  away() {
    this.setState('away', 'The host isn’t answering. What you type is sent when the connection is back.');
  }

  send(text) {
    if (!['running', 'away'].includes(this.state)) return;
    const data = encoder.encode(text);
    if (!data.length) return;
    if (this.pendingBytes + data.length > MAX_PENDING_INPUT) {
      this.view.notice('The input queue is full. Wait for the connection and try again.');
      return;
    }
    let offset = 0;
    while (offset < data.length) {
      let batch = this.pending.at(-1);
      if (!batch || batch.length === MAX_WRITE) {
        batch = { bytes: new Uint8Array(MAX_WRITE), length: 0 };
        this.pending.push(batch);
      }
      const count = Math.min(MAX_WRITE - batch.length, data.length - offset);
      batch.bytes.set(data.subarray(offset, offset + count), batch.length);
      batch.length += count;
      offset += count;
    }
    this.pendingBytes += data.length;
    void this.flush();
  }

  clearInput() {
    this.pending = [];
    this.pendingBytes = 0;
  }

  resize(cols, rows) {
    this.size = { cols, rows };
    void this.flush();
  }

  async flush() {
    if (this.writeInProgress || this.state !== 'running' || !this.session) return;
    this.writeInProgress = true;
    const id = this.session;
    const generation = this.generation;
    try {
      while (this.state === 'running' && generation === this.generation) {
        if (this.size && this.sentSize !== this.size) {
          const size = this.size;
          await this.request('POST', 'session/' + id + '/resize', size);
          if (generation !== this.generation) break;
          this.sentSize = size;
          continue;
        }
        const batch = this.pending.shift();
        if (!batch) break;
        const data = batch.bytes.subarray(0, batch.length);
        this.pendingBytes -= data.length;
        try {
          const result = await this.request('POST', 'session/' + id + '/input', { data: btoa(String.fromCharCode(...data)) });
          if (result.accepted !== data.length && generation === this.generation) {
            this.view.notice('The shell did not confirm all of the last input.');
          }
        } catch (error) {
          if (generation === this.generation) {
            this.view.notice(error instanceof ReplyError && error.status < 500
              ? 'The shell refused the last input.'
              : 'The last input may have reached the shell. Check the output before sending it again.');
          }
          throw error;
        }
      }
    } catch (error) {
      if (generation === this.generation && ![401, 404, 409, 413].includes(error.status)) this.away();
    } finally {
      this.writeInProgress = false;
    }
  }

  async replace({ lock = false } = {}) {
    const id = this.session;
    const generation = ++this.generation;
    const previous = this.state;
    this.setState('starting', lock ? 'Closing the shell…' : 'Starting the shell…');
    if (id) {
      try {
        await this.request('DELETE', 'session/' + id);
      } catch (error) {
        if (generation !== this.generation) return;
        if (error.status !== 404 && !(error.status === 401 && previous === 'access')) {
          if (previous === 'running' || previous === 'away') {
            this.away();
            void this.poll(id, this.generation);
          } else {
            this.setState(previous, previous === 'access' ? 'Enter the application access code.' : 'The previous session could not be closed.');
          }
          this.view.notice('The previous session could not be closed.');
          return;
        }
      }
    }
    if (generation !== this.generation) return;
    this.session = null;
    this.clearInput();
    await this.drawing;
    if (generation !== this.generation) return;
    this.view.reset();
    if (lock) {
      this.authorize('');
      this.setState('access', 'Enter the application access code from your node operator.');
    } else {
      void this.start();
    }
  }

  close() {
    this.generation++;
    if (this.session) {
      void this.request('DELETE', 'session/' + this.session, null, true).catch(() => {});
      this.session = null;
    }
  }
}

function exitMessage(code) {
  if (!code) return 'The shell exited.';
  if (code > 0) return 'The shell exited with code ' + code + '.';
  const signal = { 1: 'SIGHUP', 2: 'SIGINT', 3: 'SIGQUIT', 9: 'SIGKILL', 11: 'SIGSEGV', 15: 'SIGTERM' }[-code] ?? 'signal ' + (-code);
  return 'The shell was ended (' + signal + ').';
}
