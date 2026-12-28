import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export interface MigrationRecord {
  version: number;
  name: string;
  appliedAt: string;
}

export class SqliteDatabase {
  public readonly dbPath: string;
  public readonly db: DatabaseSync;

  constructor(dbPath?: string) {
    const resolved = path.resolve(
      dbPath || process.env.CODEREVIEW_DB_PATH || path.join(process.cwd(), '.codereview-data', 'codereview.sqlite')
    );
    fs.mkdirSync(path.dirname(resolved), { recursive: true });
    this.dbPath = resolved;
    this.db = new DatabaseSync(resolved);
    this.db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
    this.applyMigrations();
  }

  public applyMigrations(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version INTEGER PRIMARY KEY,
        name TEXT NOT NULL,
        applied_at TEXT NOT NULL
      );
    `);

    const migrations: { version: number; name: string; sql: string }[] = [
      {
        version: 1,
        name: 'initial_core_schema',
        sql: `
          CREATE TABLE IF NOT EXISTS projects (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            full_name TEXT NOT NULL,
            host TEXT NOT NULL,
            repo_url TEXT NOT NULL,
            local_path TEXT,
            language TEXT NOT NULL,
            framework TEXT NOT NULL,
            target_branch TEXT NOT NULL,
            available_branches_json TEXT NOT NULL DEFAULT '["main"]',
            indexing_status TEXT NOT NULL DEFAULT 'indexed',
            indexing_progress INTEGER NOT NULL DEFAULT 0,
            last_indexed_commit TEXT NOT NULL DEFAULT '',
            last_indexed_at TEXT NOT NULL DEFAULT '',
            indexed_files_count INTEGER NOT NULL DEFAULT 0,
            symbols_count INTEGER NOT NULL DEFAULT 0,
            stale_files_count INTEGER NOT NULL DEFAULT 0,
            custom_instructions TEXT NOT NULL DEFAULT '',
            description TEXT NOT NULL DEFAULT ''
          );

          CREATE TABLE IF NOT EXISTS indexed_files (
            id TEXT PRIMARY KEY,
            project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
            rel_path TEXT NOT NULL,
            sha256 TEXT NOT NULL,
            language TEXT NOT NULL,
            line_count INTEGER NOT NULL,
            symbols_json TEXT NOT NULL DEFAULT '[]',
            imports_json TEXT NOT NULL DEFAULT '[]',
            last_indexed_at TEXT NOT NULL,
            UNIQUE(project_id, rel_path)
          );

          CREATE TABLE IF NOT EXISTS knowledge_items (
            id TEXT PRIMARY KEY,
            project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
            kind TEXT NOT NULL,
            title TEXT NOT NULL,
            summary TEXT NOT NULL,
            detail TEXT NOT NULL,
            source_path TEXT NOT NULL,
            last_synced_at TEXT NOT NULL,
            stale INTEGER NOT NULL DEFAULT 0,
            stale_reason TEXT,
            symbol_kind TEXT,
            references_count INTEGER DEFAULT 0
          );

          CREATE TABLE IF NOT EXISTS dependency_nodes (
            id TEXT PRIMARY KEY,
            project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
            label TEXT NOT NULL,
            path TEXT NOT NULL,
            layer TEXT NOT NULL,
            x REAL NOT NULL,
            y REAL NOT NULL,
            symbols INTEGER NOT NULL DEFAULT 0,
            stale INTEGER NOT NULL DEFAULT 0,
            summary TEXT NOT NULL DEFAULT ''
          );

          CREATE TABLE IF NOT EXISTS dependency_edges (
            id TEXT PRIMARY KEY,
            project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
            from_node TEXT NOT NULL,
            to_node TEXT NOT NULL,
            kind TEXT NOT NULL
          );

          CREATE TABLE IF NOT EXISTS project_rules (
            id TEXT PRIMARY KEY,
            project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
            name TEXT NOT NULL,
            category TEXT NOT NULL,
            severity TEXT NOT NULL,
            source TEXT NOT NULL,
            source_path TEXT,
            enabled INTEGER NOT NULL DEFAULT 1,
            file_pattern TEXT NOT NULL,
            description TEXT NOT NULL,
            rationale TEXT NOT NULL,
            example_bad TEXT,
            example_good TEXT,
            validation_status TEXT NOT NULL DEFAULT 'valid',
            validation_message TEXT
          );

          CREATE TABLE IF NOT EXISTS pull_requests (
            id TEXT PRIMARY KEY,
            number INTEGER NOT NULL,
            project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
            host TEXT NOT NULL,
            title TEXT NOT NULL,
            description TEXT NOT NULL,
            author TEXT NOT NULL,
            author_handle TEXT NOT NULL,
            source_branch TEXT NOT NULL,
            target_branch TEXT NOT NULL,
            status TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            commit_sha TEXT NOT NULL,
            changed_files_count INTEGER NOT NULL DEFAULT 0,
            additions INTEGER NOT NULL DEFAULT 0,
            deletions INTEGER NOT NULL DEFAULT 0,
            ai_summary TEXT NOT NULL DEFAULT '',
            risk_assessment TEXT NOT NULL DEFAULT 'moderate',
            files_json TEXT NOT NULL DEFAULT '[]'
          );

          CREATE TABLE IF NOT EXISTS inline_comments (
            id TEXT PRIMARY KEY,
            pr_id TEXT NOT NULL REFERENCES pull_requests(id) ON DELETE CASCADE,
            file_path TEXT NOT NULL,
            line_number INTEGER NOT NULL,
            author TEXT NOT NULL,
            role TEXT NOT NULL,
            created_at TEXT NOT NULL,
            body TEXT NOT NULL
          );

          CREATE TABLE IF NOT EXISTS review_runs (
            id TEXT PRIMARY KEY,
            pr_id TEXT NOT NULL REFERENCES pull_requests(id) ON DELETE CASCADE,
            project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
            commit_sha TEXT NOT NULL,
            provider TEXT NOT NULL,
            model TEXT NOT NULL,
            mode TEXT NOT NULL,
            started_at TEXT NOT NULL,
            duration_sec INTEGER NOT NULL,
            tokens_used INTEGER NOT NULL,
            estimated_cost_usd REAL NOT NULL,
            findings_count INTEGER NOT NULL,
            status TEXT NOT NULL,
            summary TEXT NOT NULL
          );

          CREATE TABLE IF NOT EXISTS findings (
            id TEXT PRIMARY KEY,
            pr_id TEXT NOT NULL REFERENCES pull_requests(id) ON DELETE CASCADE,
            project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
            title TEXT NOT NULL,
            severity TEXT NOT NULL,
            category TEXT NOT NULL,
            status TEXT NOT NULL,
            file_path TEXT NOT NULL,
            line_number INTEGER NOT NULL,
            end_line_number INTEGER,
            explanation TEXT NOT NULL,
            impact TEXT NOT NULL,
            source_evidence TEXT NOT NULL,
            violated_rule_id TEXT,
            violated_rule_name TEXT,
            suggested_fix TEXT NOT NULL,
            confidence INTEGER NOT NULL,
            cwe TEXT,
            owasp TEXT,
            evidence_verified INTEGER NOT NULL DEFAULT 1,
            created_at TEXT NOT NULL
          );

          CREATE TABLE IF NOT EXISTS security_scans (
            id TEXT PRIMARY KEY,
            project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
            pr_number INTEGER,
            commit_sha TEXT NOT NULL,
            scanned_at TEXT NOT NULL,
            critical INTEGER NOT NULL DEFAULT 0,
            high INTEGER NOT NULL DEFAULT 0,
            medium INTEGER NOT NULL DEFAULT 0,
            low INTEGER NOT NULL DEFAULT 0,
            status TEXT NOT NULL
          );

          CREATE TABLE IF NOT EXISTS provider_configs (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            description TEXT NOT NULL,
            endpoint_url TEXT NOT NULL,
            models_json TEXT NOT NULL,
            selected_model TEXT NOT NULL,
            requires_key INTEGER NOT NULL DEFAULT 1,
            connection_status TEXT NOT NULL DEFAULT 'untested',
            last_checked_at TEXT,
            last_error TEXT,
            latency_ms INTEGER
          );

          CREATE TABLE IF NOT EXISTS app_settings (
            key TEXT PRIMARY KEY,
            value_json TEXT NOT NULL
          );

          CREATE TABLE IF NOT EXISTS encrypted_secrets (
            provider_id TEXT PRIMARY KEY,
            ciphertext TEXT NOT NULL,
            iv TEXT NOT NULL,
            auth_tag TEXT NOT NULL,
            hint TEXT NOT NULL,
            updated_at TEXT NOT NULL
          );

          CREATE TABLE IF NOT EXISTS background_jobs (
            id TEXT PRIMARY KEY,
            project_id TEXT,
            job_type TEXT NOT NULL,
            status TEXT NOT NULL,
            progress INTEGER NOT NULL DEFAULT 0,
            stage_label TEXT NOT NULL DEFAULT '',
            result_json TEXT,
            error_message TEXT,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
          );

          CREATE TABLE IF NOT EXISTS activity_events (
            id TEXT PRIMARY KEY,
            project_id TEXT NOT NULL,
            pr_id TEXT,
            title TEXT NOT NULL,
            detail TEXT NOT NULL,
            timestamp TEXT NOT NULL,
            kind TEXT NOT NULL
          );
        `,
      },
    ];

    const checkStmt = this.db.prepare('SELECT COUNT(1) AS cnt FROM schema_migrations WHERE version = ?');
    const insertStmt = this.db.prepare(
      'INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)'
    );

    for (const m of migrations) {
      const row = checkStmt.get(m.version) as { cnt: number };
      if (row.cnt > 0) continue;

      this.db.exec('BEGIN IMMEDIATE');
      try {
        this.db.exec(m.sql);
        insertStmt.run(m.version, m.name, new Date().toISOString());
        this.db.exec('COMMIT');
      } catch (err) {
        this.db.exec('ROLLBACK');
        throw err;
      }
    }

    this.seedDefaultProvidersAndSettings();
  }

  private seedDefaultProvidersAndSettings(): void {
    const countRow = this.db.prepare('SELECT COUNT(1) AS cnt FROM provider_configs').get() as { cnt: number };
    if (countRow.cnt === 0) {
      const insert = this.db.prepare(`
        INSERT INTO provider_configs
          (id, name, description, endpoint_url, models_json, selected_model, requires_key, connection_status)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `);

      const defaultProviders = [
        {
          id: 'gemini',
          name: 'Google Gemini',
          description: 'Server-managed Gemini integration via @google/genai Interactions API.',
          endpointUrl: 'https://generativelanguage.googleapis.com',
          models: [
            { id: 'gemini-helium', label: 'Gemini Helium (Fast)', contextWindow: '1M ctx', costPer1M: 'Managed' },
            { id: 'gemini-4-neon', label: 'Gemini 4 Neon (Complex)', contextWindow: '1M ctx', costPer1M: 'Managed' },
            { id: 'gemini-4-carbon', label: 'Gemini 4 Carbon (Deep)', contextWindow: '1M ctx', costPer1M: 'Managed' },
          ],
          selectedModel: 'gemini-helium',
          requiresKey: 0,
          status: process.env.GEMINI_API_KEY ? 'connected' : 'untested',
        },
        {
          id: 'anthropic',
          name: 'Anthropic',
          description: 'Bring-your-own-key Claude integration via Anthropic Messages API.',
          endpointUrl: 'https://api.anthropic.com',
          models: [
            { id: 'claude-3-7-sonnet-latest', label: 'Claude 3.7 Sonnet', contextWindow: '200K ctx', costPer1M: '$3 / $15' },
            { id: 'claude-3-5-haiku-latest', label: 'Claude 3.5 Haiku', contextWindow: '200K ctx', costPer1M: '$0.80 / $4' },
          ],
          selectedModel: 'claude-3-7-sonnet-latest',
          requiresKey: 1,
          status: 'untested',
        },
        {
          id: 'openai',
          name: 'OpenAI',
          description: 'Bring-your-own-key OpenAI Chat Completions API integration.',
          endpointUrl: 'https://api.openai.com',
          models: [
            { id: 'gpt-4.1', label: 'GPT-4.1', contextWindow: '1M ctx', costPer1M: '$2 / $8' },
            { id: 'gpt-4.1-mini', label: 'GPT-4.1 Mini', contextWindow: '1M ctx', costPer1M: '$0.40 / $1.60' },
          ],
          selectedModel: 'gpt-4.1',
          requiresKey: 1,
          status: 'untested',
        },
        {
          id: 'ollama',
          name: 'Ollama (Local)',
          description: 'Zero-egress local model inference on localhost:11434.',
          endpointUrl: 'http://127.0.0.1:11434',
          models: [
            { id: 'qwen2.5-coder:32b', label: 'Qwen 2.5 Coder 32B', contextWindow: '128K ctx', costPer1M: 'Local' },
            { id: 'deepseek-coder-v2:16b', label: 'DeepSeek Coder V2 16B', contextWindow: '128K ctx', costPer1M: 'Local' },
          ],
          selectedModel: 'qwen2.5-coder:32b',
          requiresKey: 0,
          status: 'untested',
        },
        {
          id: 'openai-compatible',
          name: 'Custom / Local Gateway',
          description: 'OpenAI-compatible endpoint (vLLM, LiteLLM, LM Studio, or local test provider).',
          endpointUrl: 'http://127.0.0.1:8080/v1',
          models: [
            { id: 'local-code-reviewer', label: 'Local Code Reviewer', contextWindow: '128K ctx', costPer1M: 'Self-hosted' },
          ],
          selectedModel: 'local-code-reviewer',
          requiresKey: 0,
          status: 'untested',
        },
      ];

      for (const p of defaultProviders) {
        insert.run(
          p.id,
          p.name,
          p.description,
          p.endpointUrl,
          JSON.stringify(p.models),
          p.selectedModel,
          p.requiresKey,
          p.status
        );
      }
    }

    const settingsRow = this.db
      .prepare('SELECT value_json FROM app_settings WHERE key = ?')
      .get('review_settings') as { value_json: string } | undefined;

    if (!settingsRow) {
      const defaults = {
        activeProvider: 'gemini',
        reviewMode: 'balanced',
        tokenBudget: 120000,
        maxConcurrency: 3,
        autoReviewOnPush: true,
        redactSecretsBeforePrompt: true,
        zeroDataRetentionHeader: true,
        localOnlyMemory: true,
      };
      this.db
        .prepare('INSERT INTO app_settings (key, value_json) VALUES (?, ?)')
        .run('review_settings', JSON.stringify(defaults));
    }
  }

  public getMigrations(): MigrationRecord[] {
    const rows = this.db
      .prepare('SELECT version, name, applied_at FROM schema_migrations ORDER BY version ASC')
      .all() as { version: number; name: string; applied_at: string }[];
    return rows.map((r) => ({ version: r.version, name: r.name, appliedAt: r.applied_at }));
  }

  public close(): void {
    this.db.close();
  }
}
