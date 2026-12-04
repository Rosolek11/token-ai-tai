const { existsSync } = require('node:fs');
const path = require('node:path');
const { defineConfig } = require('@playwright/test');

const root = path.resolve(__dirname, '../..');
const venvPython = process.platform === 'win32' ? '.venv/Scripts/python.exe' : '.venv/bin/python';
const python = existsSync(path.join(root, venvPython)) ? `"${path.normalize(venvPython)}"` : 'python';
const baseURL = 'http://127.0.0.1:8010';

module.exports = defineConfig({
  testDir: __dirname,
  use: {
    baseURL,
    browserName: 'chromium',
    reducedMotion: 'reduce',
    trace: 'retain-on-failure',
  },
  webServer: [{
    command: `${python} -m uvicorn app.main:app --host 127.0.0.1 --port 8010`,
    cwd: root,
    url: `${baseURL}/health`,
    env: { PUBLIC_API_BASE_URL: '', TAI_WALLET_AUTH: '0' },
    reuseExistingServer: false,
  }, {
    command: `${python} -m uvicorn app.main:app --host 127.0.0.1 --port 8011 --no-access-log`,
    cwd: root,
    url: 'http://127.0.0.1:8011/health',
    env: { TAI_PUBLIC_ORIGIN:'http://127.0.0.1:8011', TAI_WALLET_AUTH:'1', DATABASE_URL:'sqlite:///:memory:' },
    reuseExistingServer: false,
  }],
});
