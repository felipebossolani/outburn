// Drives headless Chrome over the DevTools protocol, with no dependencies.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export async function openBrowser() {
  const profile = mkdtempSync(join(tmpdir(), 'outburn-chrome-'));
  const chrome = spawn(process.env.CHROME ?? 'google-chrome', ['--headless=new', '--remote-debugging-port=0',
    `--user-data-dir=${profile}`, '--no-first-run', '--hide-scrollbars', '--mute-audio', '--disable-extensions',
    ...(process.env.CI ? ['--no-sandbox'] : []), 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const endpoint = await new Promise((resolve, reject) => {
    let log = '';
    chrome.stderr.on('data', (chunk) => {
      log += chunk;
      const found = log.match(/ws:\/\/\S+/);
      if (found) resolve(found[0]);
    });
    chrome.on('exit', () => reject(new Error(`chrome exited: ${log}`)));
  });
  const socket = new WebSocket(endpoint);
  await new Promise((resolve) => socket.addEventListener('open', resolve, { once: true }));

  let nextId = 0;
  const waiting = new Map();
  const listeners = new Set();
  socket.addEventListener('message', ({ data }) => {
    const message = JSON.parse(data);
    if (message.id) {
      const { resolve, reject } = waiting.get(message.id);
      waiting.delete(message.id);
      if (message.error) reject(new Error(message.error.message));
      else resolve(message.result);
    } else for (const listen of listeners) listen(message);
  });
  const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
    nextId += 1;
    waiting.set(nextId, { resolve, reject });
    socket.send(JSON.stringify({ id: nextId, method, params, sessionId }));
  });

  async function openPage(url, { width, height, scale = 1, touch = false }) {
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const call = (method, params) => send(method, params, sessionId);
    const errors = [];
    listeners.add((m) => {
      if (m.sessionId !== sessionId) return;
      if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
    });
    await call('Runtime.enable');
    await call('Page.enable');
    await call('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile: touch });
    await call('Emulation.setTouchEmulationEnabled', { enabled: touch, maxTouchPoints: touch ? 5 : 1 });
    await call('Emulation.setFocusEmulationEnabled', { enabled: true });
    await call('Page.navigate', { url });
    const page = {
      errors,
      call,
      async run(expression) {
        const { result, exceptionDetails } = await call('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
        if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
        return result.value;
      },
      async until(expression, ms = 15000) {
        const end = Date.now() + ms;
        while (!(await page.run(expression).catch(() => false))) {
          if (Date.now() > end) throw new Error(`timed out waiting for ${expression}; ${errors.join('; ')}`);
          await new Promise((r) => { setTimeout(r, 50); });
        }
      },
      key: (code, down) => call('Input.dispatchKeyEvent', { type: down ? 'rawKeyDown' : 'keyUp', code, key: code }),
      screenshot: async () => Buffer.from((await call('Page.captureScreenshot', { format: 'png' })).data, 'base64'),
      close: () => send('Target.closeTarget', { targetId }),
    };
    return page;
  }

  return {
    openPage,
    async close() {
      const gone = new Promise((resolve) => chrome.on('exit', resolve));
      await send('Browser.close').catch(() => {});
      await gone;
      rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
    },
  };
}
