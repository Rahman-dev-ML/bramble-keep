import * as esbuild from 'esbuild';
import path from 'path';
const shim = path.resolve('tools/three-shim.ts');
await esbuild.build({
  entryPoints: ['src/main.ts'], bundle: true, format: 'esm', platform: 'browser', outfile: '/tmp/nb-smoke.js',
  loader: { '.css': 'empty' }, logLevel: 'error',
  plugins: [{ name: 'shim', setup(b) { b.onResolve({ filter: /^three$/ }, (a) => (a.importer === shim ? undefined : { path: shim })); } }],
});
