const test = require('node:test');
const assert = require('node:assert');
const { scanFailure } = require('../lib/site-scan');

const httpErr = status => Object.assign(new Error(`status ${status}`), { status });

test('bad or unknown addresses are reported as an address problem', () => {
  assert.strictEqual(scanFailure(new Error('invalid url')), 'address');
  assert.strictEqual(scanFailure(new Error('blocked host')), 'address');
  assert.strictEqual(scanFailure(new Error('unknown host')), 'address');
  assert.strictEqual(scanFailure(Object.assign(new Error('getaddrinfo ENOTFOUND nope.example'), { code: 'ENOTFOUND' })), 'address');
});

test('sites that refuse automated readers are reported as blocked', () => {
  for (const status of [401, 403, 429, 503, 520]) assert.strictEqual(scanFailure(httpErr(status)), 'blocked', `status ${status}`);
});

test('anything else falls back to the general message', () => {
  assert.strictEqual(scanFailure(httpErr(404)), 'unknown');
  assert.strictEqual(scanFailure(new Error('not html')), 'unknown');
  assert.strictEqual(scanFailure(Object.assign(new Error('aborted'), { name: 'AbortError' })), 'unknown');
  assert.strictEqual(scanFailure(undefined), 'unknown');
});
