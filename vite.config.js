import { readdir, readFile } from 'node:fs/promises';
import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';

const read = path => readFile(new URL(path, import.meta.url), 'utf8');

export default defineConfig({
  base: './',
  publicDir: false,
  plugins: [
    svelte(),
    {
      name: 'terminal-release-notices',
      apply: 'build',
      transformIndexHtml: {
        order: 'post',
        handler(html) {
          // Wait for the mount to have a trailing slash before the browser preloads relative assets.
          const tags = [];
          const entry = html.replace(/^ *<(?:script type="module"[^>]+><\/script|link rel="stylesheet"[^>]+)>/gm, tag => {
            tags.push(tag);
            return '';
          });
          if (tags.length !== 2) throw new Error('Expected the Terminal module and stylesheet');
          return entry.replace('</body>', `  <template id="terminal-assets">${tags.join('\n')}</template>
  <script>document.head.append(document.getElementById('terminal-assets').content);</script>
</body>`);
        },
      },
      async generateBundle() {
        const kit = './node_modules/uikit-lit/';
        const manifest = JSON.parse(await read('./package.json'));
        const fonts = (await readdir(new URL(kit + 'src/assets/fonts/', import.meta.url)))
          .filter(name => name.startsWith('OFL-')).sort();
        const files = [
          kit + 'THIRD_PARTY_NOTICES.md',
          ...fonts.map(name => kit + 'src/assets/fonts/' + name),
          ...['lit', 'lit-html', 'lit-element', '@lit/reactive-element', '@lit/context', '@xterm/xterm', '@xterm/addon-fit']
            .map(name => './node_modules/' + name + '/LICENSE'),
          './node_modules/kiwi.js/COPYING.txt',
          './node_modules/svelte/LICENSE.md',
        ];
        const texts = await Promise.all(files.map(async file => file.split('/').slice(2).join('/') + '\n\n' + await read(file)));
        this.emitFile({ type: 'asset', fileName: 'notices.txt',
          source: ['Fleet uikit-lit (MIT)\nSource: ' + manifest.devDependencies['uikit-lit'], ...texts,
            'The Terminal window uses glyphs from @phosphor-icons/core 2.1.1 under the Phosphor Icons license above.'].join('\n\n') });
      },
    },
  ],
  build: {
    outDir: 'app/public',
    emptyOutDir: true,
    target: 'es2022',
    // Keep the kit's light-dark() colours native: lowered, they resolve once on :root, so the terminal's .ui-console
    // canvas (color-scheme: dark) would draw its colours in the page's appearance instead of its own.
    cssTarget: ['chrome123', 'edge123', 'firefox120', 'safari17.5'],
    // NeoCloud's app source storage preserves UTF-8 assets. Inline binary font files into the build.
    assetsInlineLimit: file => file.endsWith('.woff2'),
  },
  server: {
    ...(process.env.TERMINAL_API_ORIGIN && {
      proxy: { '/api': { target: process.env.TERMINAL_API_ORIGIN,
        changeOrigin: true, rewrite: path => '/apps/terminal' + path } },
    }),
  },
});
