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
  webServer: {
    command: `${python} -m uvicorn app.main:app --host 127.0.0.1 --port 8010`,
    cwd: root,
    url: `${baseURL}/analysis`,
    env: { PUBLIC_API_BASE_URL: '' },
    reuseExistingServer: false,
  },
});
