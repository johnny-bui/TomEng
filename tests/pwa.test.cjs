const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
const handlers = {};
const cacheShell = [];
const deleted = [];
let skipped = false;
let claimed = false;
const cache = { addAll: async assets => cacheShell.push(...assets), put: async () => {} };
const sandbox = {
  self: {
    location: { origin: 'https://example.test' },
    clients: { claim: async () => { claimed = true; } },
    addEventListener: (name, callback) => { handlers[name] = callback; },
    skipWaiting: async () => { skipped = true; }
  },
  caches: {
    open: async () => cache,
    keys: async () => ['tomeng-v11-native', 'tomeng-v12-native', 'tomeng-v13-native', 'tomeng-v14-native', 'tomeng-v15-native', 'tomeng-v16-native', 'tomeng-v17-native', 'tomeng-v18-native', 'tomeng-v19-native', 'tomeng-v20-native', 'tomeng-v21-native', 'tomeng-v22-native', 'tomeng-v23-native', 'tomeng-v24-native', 'tomeng-v33-native', 'tomeng-v34-native', 'tomeng-v35-native'],
    delete: async key => { deleted.push(key); return true; },
    match: async () => null
  },
  URL,
  fetch: async request => ({ ok: true, clone(){return this;}, request }),
  Response: { error: () => ({ error: true }) }
};
vm.runInNewContext(source, sandbox);
assert.match(source, /const CACHE = 'tomeng-v42-ios-speech-recovery'/, 'updated worker creates a new cache version');

(async () => {
  let installPromise;
  handlers.install({ waitUntil: promise => { installPromise = promise; } });
  await installPromise;
  assert.ok(skipped, 'install activates the updated worker without waiting for an old tab');
  assert.ok(cacheShell.includes('./legacy-lesson-plan-v3.js?v=3.13.1'));
  assert.ok(cacheShell.includes('./legacy-lesson-plan-v3_1.js?v=3.13.1'));
  assert.ok(cacheShell.includes('./legacy-lesson-plan-v3_2.js?v=3.13.1'));
  assert.ok(cacheShell.includes('./legacy-lesson-plan-v3_3.js?v=3.13.1'));
  assert.ok(cacheShell.includes('./app.js?v=3.13.1'));
  assert.ok(cacheShell.includes('./sync-merge.js?v=3.13.1'));
  assert.ok(cacheShell.includes('./auth-session.js?v=3.13.1'));
  assert.ok(cacheShell.includes('./cloud-sync.js?v=3.13.1'));
  assert.ok(cacheShell.includes('./lesson-chat.js?v=3.13.1'));
  assert.ok(cacheShell.includes('./lesson-chat.css?v=3.13.1'));
  assert.ok(cacheShell.includes('./vocabulary.js?v=3.13.1'));

  let activatePromise;
  handlers.activate({ waitUntil: promise => { activatePromise = promise; } });
  await activatePromise;
  assert.deepEqual(deleted, ['tomeng-v11-native', 'tomeng-v12-native', 'tomeng-v13-native', 'tomeng-v14-native', 'tomeng-v15-native', 'tomeng-v16-native', 'tomeng-v17-native', 'tomeng-v18-native', 'tomeng-v19-native', 'tomeng-v20-native', 'tomeng-v21-native', 'tomeng-v22-native', 'tomeng-v23-native', 'tomeng-v24-native', 'tomeng-v33-native', 'tomeng-v34-native', 'tomeng-v35-native']);
  assert.ok(claimed, 'new worker controls open clients');

  const index = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.match(index, /sw\.js\?v=41-chat-actions/);
  assert.ok(index.indexOf('legacy-lesson-plan-v3.js') < index.indexOf('app.js'));
  const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
  const sync = fs.readFileSync(path.join(root, 'cloud-sync.js'), 'utf8');
  assert.ok(index.includes('<div id="modal-root"></div>\n  <div id="sync-root"></div>'), 'sync dialog has a dedicated mount outside the app-cleared phrase modal root');
  assert.ok(sync.includes("(document.querySelector('#sync-root') || document.body).append(dialog);"), 'sync dialog mounts outside the phrase modal lifecycle');
  assert.ok(sync.includes("import('https://esm.sh/@neondatabase/neon-js/auth/vanilla/adapters?bundle')"), 'browser auth imports the supported vanilla adapter');
  assert.ok(sync.includes("BetterAuthVanillaAdapter({fetchOptions:{credentials:'include'}})"), 'cross-origin auth sends the session cookie to Neon Auth');
  assert.ok(sync.includes('authSession.getJWTToken(state.auth)'), 'sync requests the current Auth session JWT');
  assert.ok(!sync.includes('state.auth.token()'), 'sync does not parse Better Auth token endpoint as if it were the Neon JWT helper');
  assert.ok(!sync.includes('createAuthClient(config.authUrl,{fetchOptions:'), 'fetch credentials are not passed at the unsupported createAuthClient config level');
  const css = fs.readFileSync(path.join(root, 'style.css'), 'utf8');
  assert.equal((app.match(/const APP_VERSION =/g) || []).length, 1, 'SemVer has one source of truth');
  assert.match(app, /data-app-version=\"\$\{APP_VERSION\}\"/);
  assert.match(app, /appVersion:APP_VERSION/);
  assert.match(css, /\.brand-lockup \.app-version\{display:block\}/);
  assert.match(css, /\.app-version\{font:500 10px\/1\.2/);
  assert.match(css, /@media\(max-width:1160px\)\{\.brand-lockup \.app-version\{display:none\}\.brand-word\{display:flex\}\}/);
  assert.match(app, /class="subcategory-panel" aria-labelledby="subcategory-panel-title"/);
  assert.match(app, /class="subcategory-group" aria-labelledby="subcategory-/);
  assert.match(app, /class="category-tabs" aria-label="Danh mục chính"/);
  assert.match(app, /class="view-switch" role="group" aria-label="Chế độ xem nội dung"/);
  assert.match(css, /\.view-switch button\[aria-pressed="true"\]/, 'view mode has its own segmented selected state');
  assert.match(css, /\.category-tab\.selected\{[^}]*background:#292925/, 'primary category uses a strong selected state');
  assert.match(css, /\.subcategory-chip\.selected\{[^}]*background:#f9e1dd/, 'subcategory uses a lighter selected state');
  assert.match(css, /@media\(max-width:720px\)\{[\s\S]*?\.category-tabs\{flex-wrap:nowrap;overflow-x:auto/, 'mobile category tabs scroll without shrinking labels');
  assert.ok(index.indexOf('legacy-lesson-plan-v3_1.js') < index.indexOf('app.js'));
  assert.ok(index.indexOf('legacy-lesson-plan-v3_2.js') < index.indexOf('app.js'));
  assert.ok(index.indexOf('legacy-lesson-plan-v3_3.js') < index.indexOf('app.js'));
  assert.ok(index.indexOf('sync-merge.js') < index.indexOf('auth-session.js'));
  assert.ok(index.indexOf('auth-session.js') < index.indexOf('cloud-sync.js'));
  assert.ok(sync.includes('authSession.resolve(current,result)'), 'sign-in and verification accept Neon SDK data.user');
  for (const asset of cacheShell) assert.ok(fs.existsSync(path.join(root, asset.replace(/^\.\//, '').replace(/\?.*$/, ''))), `precache asset exists: ${asset}`);
  console.log('PASS: service worker cache version, migration-plan precache, install/activate and asset existence');
})().catch(error => { console.error(error); process.exitCode = 1; });
