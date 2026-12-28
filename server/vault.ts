import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { SqliteDatabase } from './db';

/**
 * Local encrypted credential vault backed by SQLite + AES-256-GCM.
 * In Tauri desktop builds, OS keyring (Windows Credential Manager / macOS Keychain / Linux Secret Service)
 * handles secret storage via `src-tauri/src/lib.rs`. In the local Node runtime, secrets are encrypted
 * at rest with a per-installation 256-bit key stored with 0600 file permissions, and plaintext secrets
 * are never returned over JSON-RPC.
 */
export class LocalCredentialVault {
  private readonly store: SqliteDatabase;
  private readonly masterKey: Buffer;

  constructor(store: SqliteDatabase) {
    this.store = store;
    this.masterKey = this.loadOrCreateMasterKey(path.dirname(store.dbPath));
  }

  private loadOrCreateMasterKey(dataDir: string): Buffer {
    const envKey = process.env.CODEREVIEW_VAULT_KEY;
    if (envKey && envKey.trim().length >= 32) {
      return crypto.createHash('sha256').update(envKey.trim()).digest();
    }

    const keyFile = path.join(dataDir, '.vault.key');
    if (fs.existsSync(keyFile)) {
      const hex = fs.readFileSync(keyFile, 'utf8').trim();
      if (/^[a-f0-9]{64}$/i.test(hex)) {
        return Buffer.from(hex, 'hex');
      }
    }

    const generated = crypto.randomBytes(32);
    fs.mkdirSync(dataDir, { recursive: true });
    fs.writeFileSync(keyFile, generated.toString('hex'), { mode: 0o600 });
    return generated;
  }

  public storeSecret(providerId: string, secret: string): { hint: string } {
    const cleanId = providerId.trim();
    const cleanSecret = secret.trim();
    if (!cleanId || !cleanSecret) {
      throw new Error('Provider ID and secret value are required.');
    }

    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', this.masterKey, iv);
    const encrypted = Buffer.concat([cipher.update(cleanSecret, 'utf8'), cipher.final()]);
    const authTag = cipher.getAuthTag();
    const hint = cleanSecret.length >= 4 ? `••••${cleanSecret.slice(-4)}` : '••••';

    this.store.db
      .prepare(
        `INSERT INTO encrypted_secrets (provider_id, ciphertext, iv, auth_tag, hint, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(provider_id) DO UPDATE SET
           ciphertext = excluded.ciphertext,
           iv = excluded.iv,
           auth_tag = excluded.auth_tag,
           hint = excluded.hint,
           updated_at = excluded.updated_at`
      )
      .run(
        cleanId,
        encrypted.toString('base64'),
        iv.toString('base64'),
        authTag.toString('base64'),
        hint,
        new Date().toISOString()
      );

    return { hint };
  }

  public getSecret(providerId: string): string | null {
    const row = this.store.db
      .prepare('SELECT ciphertext, iv, auth_tag FROM encrypted_secrets WHERE provider_id = ?')
      .get(providerId.trim()) as { ciphertext: string; iv: string; auth_tag: string } | undefined;

    if (!row) return null;

    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      this.masterKey,
      Buffer.from(row.iv, 'base64')
    );
    decipher.setAuthTag(Buffer.from(row.auth_tag, 'base64'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(row.ciphertext, 'base64')),
      decipher.final(),
    ]);
    return decrypted.toString('utf8');
  }

  public getSecretStatus(providerId: string): { hasSecret: boolean; hint: string } {
    if (providerId === 'gemini' && process.env.GEMINI_API_KEY) {
      return { hasSecret: true, hint: 'env:GEMINI_API_KEY' };
    }
    const row = this.store.db
      .prepare('SELECT hint FROM encrypted_secrets WHERE provider_id = ?')
      .get(providerId.trim()) as { hint: string } | undefined;

    return row ? { hasSecret: true, hint: row.hint } : { hasSecret: false, hint: '' };
  }

  public deleteSecret(providerId: string): void {
    this.store.db.prepare('DELETE FROM encrypted_secrets WHERE provider_id = ?').run(providerId.trim());
  }
}
