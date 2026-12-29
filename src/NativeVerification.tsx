import { useEffect, useState } from 'react';
import { rpcCall } from './services/rpcClient';

export async function verifyStorage() {
  const results = await Promise.all([rpcCall<unknown>('system.health'), rpcCall<unknown>('system.health')]);
  const counts = results.map(result => {
    if (!result || typeof result !== 'object' || !('launchCount' in result)
      || typeof result.launchCount !== 'number' || !Number.isSafeInteger(result.launchCount)
      || result.launchCount < 1 || result.launchCount > 0xffffffff) {
      throw new Error('Invalid storage health response');
    }
    return result.launchCount;
  });
  if (counts[0] !== counts[1]) throw new Error('Inconsistent storage state');
  return counts[0];
}

/** Standalone diagnostics for the health-only native candidate. Never start the reference app. */
export default function NativeVerification() {
  const [attempt, retry] = useState(0);
  const [status, setStatus] = useState('Checking local storage…');
  useEffect(() => {
    let active = true;
    setStatus('Checking local storage…');
    verifyStorage().then(async count => {
      if (!active) return;
      await window.__TAURI_INTERNALS__!.invoke('verification_ready', { launchCount: count });
      if (active) setStatus('Local storage responded. Sidecar launches: ' + count);
    }).catch(() => {
      if (active) setStatus('Native verification failed. Check the sidecar installation.');
    });
    return () => { active = false; };
  }, [attempt]);
  return <main className="p-8">
    <h1 className="text-xl font-semibold">CodeReview Studio · Native verification</h1>
    <p role="status" className="my-4">{status}</p>
    <button className="rounded border px-3 py-2" disabled={status.startsWith('Checking')}
      onClick={() => retry(n => n + 1)}>Check again</button>
  </main>;
}
