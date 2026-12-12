import { mount } from 'svelte';
import { keepControlsInTabOrder } from 'uikit-lit/foundation';
import './uikit.js';
import '@xterm/xterm/css/xterm.css';
import './style.css';
import App from './App.svelte';

// Safari and macOS WebKit skip buttons without a tabindex: keep the actions and touch keys reachable by Tab.
keepControlsInTabOrder(document.body);
mount(App, { target: document.body });
