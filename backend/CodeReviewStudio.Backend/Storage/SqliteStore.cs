using Microsoft.Data.Sqlite;

namespace CodeReviewStudio.Backend.Storage;

public sealed class SqliteStore : IDisposable
{
    public string DbPath { get; }
    private readonly SqliteConnection _connection;

    public SqliteStore(string dbPath)
    {
        DbPath = Path.GetFullPath(dbPath);
        _connection = new SqliteConnection($"Data Source={DbPath};Mode=ReadWriteCreate;Cache=Shared");
        _connection.Open();
        using var pragma = _connection.CreateCommand();
        pragma.CommandText = "PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;";
        pragma.ExecuteNonQuery();
    }

    public void ApplyMigrations()
    {
        using var init = _connection.CreateCommand();
        init.CommandText = """
            CREATE TABLE IF NOT EXISTS schema_migrations (
                version INTEGER PRIMARY KEY,
                name TEXT NOT NULL,
                applied_at TEXT NOT NULL
            );
            """;
        init.ExecuteNonQuery();

        ApplyMigration(1, "initial_core_schema", """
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
                indexing_status TEXT NOT NULL,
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
                validation_status TEXT NOT NULL DEFAULT 'valid'
            );

            CREATE TABLE IF NOT EXISTS review_runs (
                id TEXT PRIMARY KEY,
                pr_id TEXT NOT NULL,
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
                pr_id TEXT NOT NULL,
                project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
                title TEXT NOT NULL,
                severity TEXT NOT NULL,
                category TEXT NOT NULL,
                status TEXT NOT NULL,
                file_path TEXT NOT NULL,
                line_number INTEGER NOT NULL,
                explanation TEXT NOT NULL,
                impact TEXT NOT NULL,
                source_evidence TEXT NOT NULL,
                violated_rule_id TEXT,
                violated_rule_name TEXT,
                suggested_fix TEXT NOT NULL,
                confidence INTEGER NOT NULL,
                cwe TEXT,
                owasp TEXT,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS background_jobs (
                id TEXT PRIMARY KEY,
                project_id TEXT,
                job_type TEXT NOT NULL,
                status TEXT NOT NULL,
                progress INTEGER NOT NULL DEFAULT 0,
                stage_label TEXT NOT NULL DEFAULT '',
                error_message TEXT,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );
            """);
    }

    private void ApplyMigration(int version, string name, string sql)
    {
        using var check = _connection.CreateCommand();
        check.CommandText = "SELECT COUNT(1) FROM schema_migrations WHERE version = $version;";
        check.Parameters.AddWithValue("$version", version);
        var exists = Convert.ToInt64(check.ExecuteScalar()) > 0;
        if (exists) return;

        using var tx = _connection.BeginTransaction();
        using var cmd = _connection.CreateCommand();
        cmd.Transaction = tx;
        cmd.CommandText = sql;
        cmd.ExecuteNonQuery();

        using var record = _connection.CreateCommand();
        record.Transaction = tx;
        record.CommandText = "INSERT INTO schema_migrations (version, name, applied_at) VALUES ($v, $n, $t);";
        record.Parameters.AddWithValue("$v", version);
        record.Parameters.AddWithValue("$n", name);
        record.Parameters.AddWithValue("$t", DateTimeOffset.UtcNow.ToString("O"));
        record.ExecuteNonQuery();
        tx.Commit();
    }

    public int GetAppliedMigrationsCount()
    {
        using var cmd = _connection.CreateCommand();
        cmd.CommandText = "SELECT COUNT(1) FROM schema_migrations;";
        return Convert.ToInt32(cmd.ExecuteScalar());
    }

    public void UpsertProject(string id, string name, string fullName, string localPath, string branch, string commit)
    {
        using var cmd = _connection.CreateCommand();
        cmd.CommandText = """
            INSERT INTO projects (id, name, full_name, host, repo_url, local_path, language, framework, target_branch, indexing_status, last_indexed_commit, last_indexed_at)
            VALUES ($id, $name, $full, 'local', $path, $path, 'Multi-language', 'Local Git', $branch, 'indexed', $commit, $now)
            ON CONFLICT(id) DO UPDATE SET
                target_branch = excluded.target_branch,
                last_indexed_commit = excluded.last_indexed_commit,
                last_indexed_at = excluded.last_indexed_at;
            """;
        cmd.Parameters.AddWithValue("$id", id);
        cmd.Parameters.AddWithValue("$name", name);
        cmd.Parameters.AddWithValue("$full", fullName);
        cmd.Parameters.AddWithValue("$path", localPath);
        cmd.Parameters.AddWithValue("$branch", branch);
        cmd.Parameters.AddWithValue("$commit", commit);
        cmd.Parameters.AddWithValue("$now", DateTimeOffset.UtcNow.ToString("O"));
        cmd.ExecuteNonQuery();
    }

    public List<Dictionary<string, object?>> ListProjects()
    {
        var list = new List<Dictionary<string, object?>>();
        using var cmd = _connection.CreateCommand();
        cmd.CommandText = "SELECT id, name, full_name, host, local_path, target_branch, indexing_status, last_indexed_commit, indexed_files_count, symbols_count, stale_files_count FROM projects ORDER BY last_indexed_at DESC;";
        using var reader = cmd.ExecuteReader();
        while (reader.Read())
        {
            list.Add(new Dictionary<string, object?>
            {
                ["id"] = reader.GetString(0),
                ["name"] = reader.GetString(1),
                ["fullName"] = reader.GetString(2),
                ["host"] = reader.GetString(3),
                ["localPath"] = reader.IsDBNull(4) ? null : reader.GetString(4),
                ["targetBranch"] = reader.GetString(5),
                ["indexingStatus"] = reader.GetString(6),
                ["lastIndexedCommit"] = reader.GetString(7),
                ["indexedFilesCount"] = reader.GetInt32(8),
                ["symbolsCount"] = reader.GetInt32(9),
                ["staleFilesCount"] = reader.GetInt32(10),
            });
        }
        return list;
    }

    public List<Dictionary<string, object?>> ListJobs()
    {
        var list = new List<Dictionary<string, object?>>();
        using var cmd = _connection.CreateCommand();
        cmd.CommandText = "SELECT id, project_id, job_type, status, progress, stage_label, created_at, updated_at FROM background_jobs ORDER BY created_at DESC LIMIT 50;";
        using var reader = cmd.ExecuteReader();
        while (reader.Read())
        {
            list.Add(new Dictionary<string, object?>
            {
                ["id"] = reader.GetString(0),
                ["projectId"] = reader.IsDBNull(1) ? null : reader.GetString(1),
                ["jobType"] = reader.GetString(2),
                ["status"] = reader.GetString(3),
                ["progress"] = reader.GetInt32(4),
                ["stageLabel"] = reader.GetString(5),
                ["createdAt"] = reader.GetString(6),
                ["updatedAt"] = reader.GetString(7),
            });
        }
        return list;
    }

    public void Dispose() => _connection.Dispose();
}
