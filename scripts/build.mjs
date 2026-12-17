import { build } from 'esbuild'
import { fileURLToPath } from 'node:url'

const root = new URL('../', import.meta.url)
await build({
  absWorkingDir: fileURLToPath(root),
  entryPoints: ['src/client.js'],
  outfile: 'lib/client.js',
  bundle: true,
  loader: { '.css': 'text' },
  external: ['react'],
  format: 'cjs',
  platform: 'browser',
  target: 'chrome120',
  banner: { js: 'window.__ModuleLoader__.load({id:"dsh-conversation-search",factory(require) {\nconst module = { exports: {} };' },
  footer: { js: 'return module.exports;\n}});' },
})
