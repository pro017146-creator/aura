import { execSync } from 'node:child_process';

// The published build names its own commit, so anyone can tell which version a page is: <meta name="aura-build"> and version.json.
const sha = process.env.GITHUB_SHA || (() => { try { return execSync('git rev-parse HEAD').toString().trim(); } catch { return 'unknown'; } })();
const built = new Date().toISOString().slice(0, 16) + 'Z';

export default {
  base: './',
  plugins: [{
    name: 'aura-build',
    transformIndexHtml: (html) => html.replace('%AURA_BUILD%', `${sha} ${built}`),
    // the same id as a file, for an auditor: /version.json
    generateBundle() { this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ name: 'AURA', commit: sha, built }, null, 2) }); },
  }],
};
