import { signalStorageReady } from './services/rpcClient';
import { useEffect, useState } from 'react';
import { inspectNativeStorage, NativeStorageError } from './services/nativeStorage';

export default function NativeVerification() {
  const [attempt, retry] = useState(0);
  const [status, setStatus] = useState('Checking local storage…');
  useEffect(() => {
    let active = true;
    setStatus('Checking local storage…');
    inspectNativeStorage().then(async ({ launchCount, sqliteVersion, schemaVersion }) => {
      if (!active) return;
      await signalStorageReady(launchCount);
      if (active) setStatus('SQLite ' + sqliteVersion + ' · Schema ' + schemaVersion + ' · Sidecar launches ' + launchCount);
    }).catch((error: unknown) => {
      if (active) setStatus(error instanceof NativeStorageError ? error.message : 'Native verification failed. Check the sidecar installation.');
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
