import crypto from 'node:crypto';
import type { SqliteDatabase } from './db';

/** Isolated migration fixtures only. Production credentials belong to the OS store. */
export class LocalCredentialVault {
  private readonly store: SqliteDatabase;
  private readonly masterKey?: Buffer;

  constructor(store: SqliteDatabase, fixtureKey?: Buffer) {
    this.store = store;
    if (fixtureKey?.length === 32) this.masterKey = Buffer.from(fixtureKey);
  }

  public storeSecret(providerId: string, secret: string): { hint: string } {
    if (!this.masterKey) throw new Error('Credential storage unavailable in the reference runtime.');
    const cleanId = providerId.trim();
    const cleanSecret = secret.trim();
    if (!cleanId || !cleanSecret) {
      throw new Error('Provider ID and secret value are required.');
    }

    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', this.masterKey, iv);
    const encrypted = Buffer.concat([cipher.update(cleanSecret, 'utf8'), cipher.final()]);
    const authTag = cipher.getAuthTag();
    const hint = '••••';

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

    if (!this.masterKey) return null;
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
    if (!this.masterKey) return { hasSecret: false, hint: '' };
    const row = this.store.db
      .prepare('SELECT hint FROM encrypted_secrets WHERE provider_id = ?')
      .get(providerId.trim()) as { hint: string } | undefined;

    return row ? { hasSecret: true, hint: '••••' } : { hasSecret: false, hint: '' };
  }

  public deleteSecret(providerId: string): void {
    this.store.db.prepare('DELETE FROM encrypted_secrets WHERE provider_id = ?').run(providerId.trim());
  }
}
