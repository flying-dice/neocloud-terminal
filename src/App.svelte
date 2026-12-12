<script>
  import { onMount } from 'svelte';
  import { touchKeys } from './session.js';
  import {
    answer, dropConfirmation, elements, focusTerminal, infoState, jumpToLatest, newSession, openActions, openInfo, pressKey,
    retry, start, ui, usable,
  } from './terminal.svelte.js';

  onMount(start);
</script>

<ui-window draws-system-chrome="false">
  <main bind:this={elements.workspace} class="ui-workspace ui-workspace--hide-primary ui-workspace--no-detail terminal"
    data-testid="terminal-workspace">
    <section class="ui-workspace-list ui-workspace-pane" aria-labelledby="terminal-title">
      <header class="ui-title-bar" data-testid="terminal-toolbar">
        <h1 id="terminal-title" class="ui-title-bar-title" class:ui-title-bar-title--inline={ui.narrow} data-testid="terminal-title">Terminal</h1>
        <div class="ui-title-bar-actions">
          <button bind:this={elements.sessionInfo} type="button" class="ui-toolbar-icon ui-toolbar-icon--glass" aria-label="Session"
            aria-haspopup="dialog" data-testid="terminal-session-info" onclick={openInfo}>
            <ui-image-view image="info.circle" tint-color="currentColor" aria-hidden="true" data-testid="terminal-session-info-icon"></ui-image-view>
          </button>
          <button type="button" class="ui-toolbar-icon ui-toolbar-icon--glass" aria-label="New Session" data-testid="terminal-new-session"
            disabled={ui.state === 'starting'} onclick={newSession}>
            <ui-image-view image="plus" tint-color="currentColor" aria-hidden="true" data-testid="terminal-new-session-icon"></ui-image-view>
          </button>
          <button type="button" class="ui-toolbar-icon ui-toolbar-icon--glass" aria-label="More" aria-haspopup="menu" data-testid="terminal-more"
            onclick={event => openActions(event.currentTarget)}>
            <ui-image-view image="ellipsis" tint-color="currentColor" aria-hidden="true" data-testid="terminal-more-icon"></ui-image-view>
          </button>
        </div>
      </header>

      <div bind:this={elements.screen} class="screen ui-console" data-testid="terminal-screen">
        <div bind:this={elements.canvas} class="canvas" aria-label="Terminal output" data-testid="terminal-canvas"></div>
        <button type="button" class="latest ui-action-button ui-action-button--prominent" data-testid="terminal-latest" hidden={!ui.latest}
          onclick={jumpToLatest}>
          <ui-image-view image="arrow.down" tint-color="currentColor" aria-hidden="true"></ui-image-view>Latest
        </button>
      </div>

      <section class="status" data-state={ui.state} data-testid="terminal-status" hidden={ui.state === 'running'}>
        {#if ui.state === 'starting'}<ui-activity-indicator-view indicator-style="medium" aria-hidden="true"></ui-activity-indicator-view>{/if}
        <p class="ui-section-footer" class:ui-section-footer--error={ui.state === 'failed' || ui.state === 'ended'} role="status"
          data-testid="terminal-message">{ui.message}</p>
        <button bind:this={elements.retry} type="button" class="ui-toolbar-back" data-testid="terminal-retry" hidden={ui.state !== 'failed'}
          onclick={retry}>Try Again</button>
        <button bind:this={elements.restart} type="button" class="ui-toolbar-back" data-testid="terminal-restart" hidden={ui.state !== 'ended'}
          onclick={newSession}>New Session</button>
      </section>

      <!-- Pressing a key keeps the on-screen keyboard open: the pointer never takes focus from the terminal. -->
      <div class="keys ui-key-row" role="group" aria-label="Terminal keys" data-testid="terminal-keys" hidden={!usable()}
        onpointerdown={event => { if (event.target.closest('button')) event.preventDefault(); }}>
        {#each touchKeys as { key, label, symbol, name } (key)}
          <button type="button" class="ui-key" data-testid={'terminal-key-' + key} onclick={() => pressKey(key)}
            aria-pressed={key === 'ctrl' ? String(ui.ctrl) : undefined}
            aria-label={key === 'ctrl' ? (ui.ctrl ? 'Ctrl, on for next key' : 'Ctrl') : name}>
            {#if symbol}<ui-image-view image={symbol} point-size="17" tint-color="currentColor" aria-hidden="true"></ui-image-view>{:else}{label}{/if}
          </button>
        {/each}
      </div>
    </section>
  </main>

  <dialog bind:this={elements.info} class="ui-sheet ui-sheet--form session" aria-labelledby="info-title" data-testid="terminal-session-sheet"
    onclose={focusTerminal}>
    <header class="ui-title-bar ui-title-bar--centered ui-sheet-header">
      <h2 id="info-title" class="ui-title-bar-title">Session</h2>
      <div class="ui-title-bar-actions">
        <!-- svelte-ignore a11y_autofocus (Done is the sheet's one action) -->
        <button type="button" class="ui-toolbar-back" data-testid="terminal-done" autofocus onclick={() => elements.info.close()}>Done</button>
      </div>
    </header>
    <section class="ui-section">
      <h3 class="ui-section-header">This session</h3>
      <ul class="ui-list ui-list--inset-grouped">
        <li class="ui-list-row ui-list-row--value"><span class="ui-list-key">Shell</span>
          <span class="ui-list-value" data-testid="terminal-shell">{ui.scope?.shell ?? 'Set by the operator'}</span></li>
        <li class="ui-list-row ui-list-row--value"><span class="ui-list-key">Started in</span>
          <span class="ui-list-value" data-testid="terminal-directory">{ui.scope?.directory ?? 'Set by the operator'}</span></li>
        <li class="ui-list-row ui-list-row--value"><span class="ui-list-key">Terminal</span><span class="ui-list-value">xterm-256color</span></li>
        <li class="ui-list-row ui-list-row--value"><span class="ui-list-key">Size</span>
          <span class="ui-list-value" data-testid="terminal-size">{ui.size}</span></li>
        <li class="ui-list-row ui-list-row--value"><span class="ui-list-key">Scrollback</span><span class="ui-list-value">5,000 lines</span></li>
        <li class="ui-list-row ui-list-row--value"><span class="ui-list-key">Status</span>
          <span class="ui-list-value" data-testid="terminal-info-state">{infoState()}</span></li>
      </ul>
      <p class="ui-section-footer">Closing the window ends the session.</p>
    </section>
  </dialog>

  <dialog bind:this={elements.confirmation} class="ui-sheet confirm" aria-labelledby="confirm-title" aria-describedby="confirm-description"
    data-testid="terminal-confirmation" oncancel={dropConfirmation} onclose={focusTerminal}>
    <h2 id="confirm-title">{ui.confirmation?.title}</h2>
    <p id="confirm-description" class="ui-section-footer">{ui.confirmation?.description}</p>
    <div class="ui-sheet-actions">
      <!-- svelte-ignore a11y_autofocus (keeping the shell is the safe choice) -->
      <button bind:this={elements.cancel} type="button" class="ui-action-button" data-testid="terminal-cancel" autofocus
        onclick={() => answer(false)}>Cancel</button>
      <button type="button" class="ui-action-button" class:ui-action-button--danger={ui.confirmation?.destructive}
        class:ui-action-button--prominent={!ui.confirmation?.destructive} data-testid="terminal-confirm"
        onclick={() => answer(true)}>{ui.confirmation?.label}</button>
    </div>
  </dialog>

  {#if ui.notice}<p class="ui-toast notice" role="status" data-testid="terminal-notice">{ui.notice}</p>{/if}
</ui-window>
