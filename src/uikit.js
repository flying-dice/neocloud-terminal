import 'uikit-lit/styles/fleet-base';
import 'uikit-lit/styles/fleet-list';
import 'uikit-lit/styles/fleet-toolbar';
import 'uikit-lit/styles/fleet-workspace';
import 'uikit-lit/styles/fleet-dialog';
import '../node_modules/uikit-lit/dist/foundation/system-fonts.js';
import '../node_modules/uikit-lit/dist/components/templates/window.js';
import '../node_modules/uikit-lit/dist/components/atoms/image-view.js';
import '../node_modules/uikit-lit/dist/components/atoms/activity-indicator-view.js';
import '../node_modules/uikit-lit/dist/components/organisms/menu.js';
import { UIImage } from '../node_modules/uikit-lit/dist/foundation/image.js';

// The card's touch keys draw their arrows as symbols. The kit's open set has arrow.up and arrow.down but not these two.
const files = import.meta.glob('../node_modules/@phosphor-icons/core/assets/regular/arrow-{left,right}.svg', {
  eager: true, query: '?raw', import: 'default',
});
UIImage.registerBundledSvgSymbols({
  'arrow.left': files['../node_modules/@phosphor-icons/core/assets/regular/arrow-left.svg'],
  'arrow.right': files['../node_modules/@phosphor-icons/core/assets/regular/arrow-right.svg'],
});
