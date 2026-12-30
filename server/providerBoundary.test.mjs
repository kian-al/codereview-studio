import test from 'node:test';
import assert from 'node:assert/strict';
import dns from 'node:dns';
import https from 'node:https';
import { EventEmitter } from 'node:events';
import { validateProviderEndpoint, testRealProviderConnection, invokeProviderReview } from './providerGateway.ts';

test('reject ambiguous origins, userinfo, private targets and unpinned providers', () => {
  for (const address of ['https://localhost', 'http://10.0.0.1', 'http://[::1]', 'http://127.0.0.1:8080//other/v1']) {
    assert.throws(() => validateProviderEndpoint('openai-compatible', address));
  }
  for (const address of ['https://user@api.openai.com', 'https://api.openai.com:8443', 'https://api.openai.com?fixture']) {
    assert.throws(() => validateProviderEndpoint('openai', address));
  }
  assert.throws(() => validateProviderEndpoint('gemini', 'https://generativelanguage.googleapis.com'));
});

test('reject mixed DNS answers before connection', async t => {
  // Exercise the real validation callback without ever creating a socket.
  let rejected = false;
  t.mock.method(https, 'request', (target, options) => {
    const request = new EventEmitter();
    request.end = () => options.lookup(target.hostname, {}, error => {
      rejected = Boolean(error);
      request.emit('error', error ?? new Error('Unexpected public address selection'));
    });
    return request;
  });
  const lookup = t.mock.method(dns, 'lookup', (host, opts, done) => {
    queueMicrotask(() => done(null, [{address:'1.1.1.1', family:4}, {address:'127.0.0.1', family:4}]));
  });
  const result = await testRealProviderConnection({
    providerId:'openai', endpointUrl:'https://api.openai.com', model:'fixture', apiKey:'fixture',
  });
  assert.equal(lookup.mock.callCount(), 1);
  assert.equal(rejected, true);
  assert.equal(result.ok, false);
  assert.equal(result.message, 'Provider connection failed.');
});

test('review does not leak provider error body or permit redirects', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => new Response('fixture-only', {status: 401}));
  await assert.rejects(invokeProviderReview({
    providerId:'openai-compatible', endpointUrl:'http://127.0.0.1:49152', model:'fixture',
    systemPrompt:'', diffPayload:'',
  }), {message:'Provider review failed.'});
  assert.equal(fetch.mock.calls[0].arguments[1].redirect, 'error');
});
