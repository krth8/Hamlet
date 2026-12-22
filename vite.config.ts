import { defineConfig, type Plugin } from 'vite';

/** Puts script and styles into index.html, so the game is one file that runs anywhere. */
const singleFile = (): Plugin => ({
  name: 'single-file',
  enforce: 'post',
  generateBundle(_, bundle) {
    const page = bundle['index.html'];
    if (page?.type !== 'asset') return;
    let html = String(page.source),
      script = '';
    for (const [name, f] of Object.entries(bundle)) {
      if (f.type === 'chunk') script += f.code.replaceAll('</script', '<\\/script');
      else if (name.endsWith('.css'))
        html = html.replace(/<link rel="stylesheet"[^>]*assets[^>]*>/, () => `<style>${f.source}</style>`);
      else continue;
      delete bundle[name];
    }
    html = html.replace(/<script type="module"[^>]*><\/script>/, '');
    page.source = html.replace('</body>', () => `<script type="module">${script}</script></body>`);
  },
});
export default defineConfig({ base: './', plugins: [singleFile()], build: { chunkSizeWarningLimit: 900 } });
