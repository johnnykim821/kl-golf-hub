// Run with node tests/app_update.mjs. No browser storage, navigation or external requests.
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const {outputFiles} = await build({
  entryPoints: ['src/hooks/useAutoAppUpdate.ts'], bundle: true, format: 'cjs', write: false,
  external: ['react'], define: {
    __APP_BUILD_VERSION__: '"aaaaaaaaaaaaaaaa"', 'import.meta.env.PROD': 'true', 'import.meta.env.BASE_URL': '"./"',
  },
});
const old = 'aaaaaaaaaaaaaaaa';
const latest = 'bbbbbbbbbbbbbbbb';
const href = 'https://example.org/golf/?lang=zh#masters-2026-panel';
function fixture({ url = href, busy = false, draft = false, storage = true, online = true } = {}) {
  const calls = [], requests = [], effects = [], state = [], timers = [], cache = new Map();
  const document = Object.assign(new EventTarget(), {
    hidden: false, visibilityState: 'visible', querySelector: () => draft, activeElement: null,
  });
  const window = Object.assign(new EventTarget(), {
    location: { href: url, hash: new URL(url).hash, replace: target => calls.push(target) },
    sessionStorage: {
      getItem: key => { if (!storage) throw Error(); return cache.get(key); },
      setItem: (key, value) => { if (!storage) throw Error(); cache.set(key,value); },
    },
    setTimeout(fn, ms) { if (!ms) timers.push(fn); }, clearTimeout() {},
    setInterval(fn) { this.tick = fn; }, clearInterval() {}, confirm: () => false, alert() {},
  });
  const hooks = {
    useState(initial) { const i = state.push(initial)-1; return [initial, value => state[i] = value]; },
    useRef(current) { return {current}; }, useCallback: fn => fn, useEffect: fn => effects.push(fn),
  };
  const bundle = {exports:{}};
  const fetch = async (path, options) => {
    requests.push([path,options]);
    return {ok:true,json:async () => ({version:window.remote})};
  };
  new Function('module','require','window','document','navigator','fetch',outputFiles[0].text)(
    bundle, () => hooks, window, document, {onLine:online}, fetch);
  const {reloadNow} = bundle.exports.useAutoAppUpdate({isBusy:busy});
  effects.forEach(fn => fn());
  async function check(remote = latest, event = 'init') {
    window.remote = remote;
    if (event === 'init') timers[0]();
    else if (event === 'periodic') window.tick();
    else if (event === 'resume') document.dispatchEvent(new Event('visibilitychange'));
    else window.dispatchEvent(Object.assign(new Event(event), {persisted:true}));
    await new Promise(resolve => setImmediate(resolve));
  }
  return {check, calls, requests, state, cache, document, reloadNow};
}
for (const trigger of ['init','focus','pageshow','resume']) {
  const f = fixture();
  await f.check(latest, trigger);
  assert.equal(f.calls.length,1);
  const target = new URL(f.calls[0]);
  assert.equal(target.hash, '#masters-2026-panel');
  assert.equal(target.searchParams.get('lang'),'zh');
  assert.match(target.searchParams.get('_kl'),/^bbbbbbbbbbbbbbbb-\d+$/);
  assert.equal(f.requests[0][0].pathname, '/golf/version.json');
  assert.equal(f.requests[0][1].cache,'no-store');
}
for (const opts of [{busy:true},{draft:true},{online:false}]) {
  const f = fixture(opts);
  await f.check();
  f.reloadNow();
  assert.deepEqual(f.calls,[]);
}
const stale = fixture({storage:false,url:href.replace('?','?_kl='+latest+'-1&')});
await stale.check();
assert.equal(stale.calls.length,0);
assert(stale.state.includes(latest));
stale.reloadNow();
assert.equal(stale.calls.length,1);
assert.notEqual(new URL(stale.calls[0]).searchParams.get('_kl'),latest+'-1');
const idle = fixture();
await idle.check(old);
await idle.check('invalid');
await idle.check(latest,'periodic');
assert.equal(idle.calls.length,0);
assert(idle.state.includes(latest));
await idle.check(old,'periodic');
assert(!idle.state.includes(latest));
const active = fixture();
const checking = active.check();
active.document.dispatchEvent(new Event('pointerdown'));
await checking;
assert.equal(active.calls.length,0);
const manual = fixture();
manual.reloadNow();
assert.match(manual.calls[0], /_kl=refresh-\d+#masters-2026-panel/);
console.log('Version checks, home-screen resumes, drafts, offline, URL preservation and reload guards passed.');
