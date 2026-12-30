// Synthetic accounts only. Set NODE_PATH to a playwright-core installation for the Chrome check.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { build } from 'esbuild';

const options = {
  bundle: true, write: false, define: { 'import.meta.env': '{}' },
  jsx: 'automatic', format: 'iife', globalName: 'app',
};
const backend = await build({ ...options, entryPoints: ['src/services/golfBackend.ts'] });
const records = new Map();
const service = new Function('localStorage', backend.outputFiles[0].text + '\nreturn app;')({
  getItem: key => records.get(key) ?? null,
  setItem: (key, value) => records.set(key, value),
  removeItem: key => records.delete(key),
});
assert.equal(service.STORAGE_MODE, 'local');
const target = await service.registerUser('demo-player', 'previous', null);
await assert.rejects(service.adminResetUserPassword(target.id, 'changed'), /无权/);
await service.registerUser('demo-admin', 'admin-demo', 'jmh');
await assert.rejects(service.adminResetUserPassword(target.id, '123'), /至少/);
await service.adminResetUserPassword(target.id, 'changed');
await assert.rejects(service.loginUser(target.username, 'previous'), /密码错误/);
assert.equal((await service.loginUser(target.username, 'changed')).id, target.id);
console.log('Local admin reset, permissions and login passed.');

const require = createRequire(import.meta.url);
try {
  require.resolve('playwright-core');
} catch {
  console.log('Skipping browser check (requires playwright-core and Chrome).');
  process.exit(0);
}

const ui = await build({
  ...options,
  stdin: { loader: 'tsx', resolveDir: process.cwd(), contents: `
    import { createRoot } from 'react-dom/client';
    import { AdminUsersSection } from './src/components/AdminUsersSection';
    import { registerUser } from './src/services/golfBackend';
    export async function start() {
      for (let i = 0; i < 40; i++) await registerUser('player-' + i, 'previous', null);
      const admin = await registerUser('demo-admin', 'admin-demo', 'jmh');
      createRoot(document.getElementById('root')).render(
        <AdminUsersSection currentUser={admin} storageMode="local" onRefreshState={async () => {}} />
      );
    }
  ` },
});
const browser = await require('playwright-core').chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage({ viewport: { width: 360, height: 640 } });
  page.setDefaultTimeout(5000);
  await page.route('**/*', route => route.fulfill({ contentType: 'text/html', body: '<div id="root"></div>' }));
  await page.goto('http://localhost/');
  await page.addScriptTag({ content: ui.outputFiles[0].text });
  await page.evaluate(() => app.start());
  const reset = page.getByRole('button', { name: '重置密码', exact: true }).last();
  await reset.click();
  assert(await page.evaluate(() => scrollY > innerHeight));
  const dialog = page.getByRole('dialog', { name: '重置密码' });
  const input = dialog.locator('input[type=password]');
  await input.waitFor();
  assert(await input.evaluate(el => {
    const box = el.getBoundingClientRect();
    return el === document.activeElement && box.top >= 0 && box.bottom <= innerHeight;
  }));
  await input.fill('discard');
  await page.keyboard.press('Escape');
  await reset.click();
  assert.equal(await input.inputValue(), '');
  await input.fill('replacement');
  await dialog.getByText('确认重置密码').click();
  await dialog.getByRole('status').waitFor();
  assert.equal(await dialog.locator('input').count(), 0);
  await dialog.getByText('完成').click();
  assert.equal(await dialog.count(), 0);
  console.log('Long-list password dialog, cancel and confirmation passed.');
} finally {
  await browser.close();
}
