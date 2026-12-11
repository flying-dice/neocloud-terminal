import 'uikit-lit/styles/fleet-dialog';
import 'uikit-lit/styles/fleet-toolbar';
import '../node_modules/uikit-lit/dist/foundation/system-fonts.js';
import '../node_modules/uikit-lit/dist/components/templates/window.js';
import '../node_modules/uikit-lit/dist/components/atoms/button.js';
import { UIImage } from '../node_modules/uikit-lit/dist/foundation/image.js';

const files = import.meta.glob('../node_modules/@phosphor-icons/core/assets/regular/{info,plus,dots-three}.svg', {
  eager: true, query: '?raw', import: 'default',
});
UIImage.registerBundledSvgSymbols(files);

export { Terminal } from '@xterm/xterm';
export { FitAddon } from '@xterm/addon-fit';
