using Microsoft.Data.Sqlite;
using System.Security.Cryptography;

namespace ReviewStudio.Infrastructure;

public enum StorageIssue { Malformed, Unrecognized, Newer, Unsupported, LegacyNode, LegacyDotNet, Changed, Busy }

public sealed class StorageRefusedException(StorageIssue issue) : Exception
{
    public StorageIssue Issue { get; } = issue;
}

public static class WorkspaceStore
{
    private const string Startup = "CREATE TABLE startup(id INTEGER PRIMARY KEY CHECK(id=1), launches INTEGER NOT NULL)";
    internal const string CurrentProjects = WorkspaceCore.Projects;
    internal const string Projects = """
        CREATE TABLE projects(
            id TEXT PRIMARY KEY NOT NULL,
            path TEXT UNIQUE NOT NULL,
            name TEXT NOT NULL CHECK(length(name) BETWEEN 1 AND 255),
            head_sha TEXT NOT NULL CHECK(length(head_sha) IN (40,64)),
            description TEXT NOT NULL CHECK(length(description)<=256)
        ) STRICT
        """;

    public static SqliteConnection Open(string directory)
    {
        var path = Path.GetFullPath(Path.Combine(directory, "verification.sqlite"));
        var identity = OperatingSystem.IsWindows() ? path.ToUpperInvariant() : path;
        var key = SHA256.HashData(System.Text.Encoding.UTF8.GetBytes(identity));
        using var mutex = new Mutex(false, "crs-start-" + Convert.ToHexString(key));
        try
        {
            if (!mutex.WaitOne(TimeSpan.FromSeconds(10))) throw new StorageRefusedException(StorageIssue.Busy);
        }
        catch (AbandonedMutexException) { /* Acquired. Always recheck disk after a crash. */ }
        try
        {
            Directory.CreateDirectory(directory);
            return Initialize(path);
        }
        finally { mutex.ReleaseMutex(); }
    }

    private static SqliteConnection Connect(string path, bool create = false)
    {
        var db = new SqliteConnection(new SqliteConnectionStringBuilder
        {
            DataSource = path, Pooling = false, DefaultTimeout = 2,
            Mode = create ? SqliteOpenMode.ReadWriteCreate : SqliteOpenMode.ReadWrite,
            ForeignKeys = true
        }.ToString());
        try
        {
            db.Open();
            using var cmd = db.CreateCommand();
            cmd.CommandText = "PRAGMA trusted_schema=OFF; PRAGMA secure_delete=ON; PRAGMA busy_timeout=5000;";
            cmd.ExecuteNonQuery();
            return db;
        }
        catch { db.Dispose(); throw; }
    }

    private static SqliteConnection Initialize(string path)
    {
        // Never allow SQLite to recover a journal or rebuild shared memory on an
        // unverified original. Only SQLite's disposable copy may be touched here.
        var stamp = CatalogSnapshot.Fingerprint(path);
        bool fresh = stamp.Length == 0;
        long expectedVersion = 3;
        if (fresh)
        {
            var stage = path + "." + Guid.NewGuid().ToString("N") + ".new";
            using (var seed = Connect(stage, create: true))
            using (var tx = seed.BeginTransaction())
            {
                using var cmd = seed.CreateCommand();
                cmd.Transaction = tx;
                cmd.CommandText = Startup + "; INSERT INTO startup VALUES(1,1);";
                cmd.ExecuteNonQuery();
                WorkspaceCore.Apply(cmd, false);
                WorkspaceRevision.Apply(cmd);
                Inspect(cmd);
                tx.Commit();
            }
            if (CatalogSnapshot.Fingerprint(path).Length != 0) throw new StorageRefusedException(StorageIssue.Changed);
            File.Move(stage, path, overwrite: false);
        }
        else
        {
            using (var snapshot = new CatalogSnapshot(path))
            {
                try
                {
                    if (CatalogSnapshot.Fingerprint(snapshot.Path) != stamp)
                        throw new StorageRefusedException(StorageIssue.Changed);
                    using var copy = Connect(snapshot.Path);
                    using var check = copy.CreateCommand();
                    check.CommandText = "PRAGMA query_only=ON";
                    check.ExecuteNonQuery();
                    expectedVersion = Inspect(check);
                    if (expectedVersion < 3) Backup(copy, path, expectedVersion);
                }
                catch (SqliteException) { throw new StorageRefusedException(StorageIssue.Malformed); }
            }
            if (CatalogSnapshot.Fingerprint(path) != stamp) throw new StorageRefusedException(StorageIssue.Changed);
        }

        var db = Connect(path);
        try
        {
            using var cmd = db.CreateCommand();
            cmd.CommandText = "PRAGMA journal_mode=WAL";
            if (cmd.ExecuteScalar() is not "wal") throw new StorageRefusedException(StorageIssue.Busy);
            using var tx = db.BeginTransaction();
            cmd.Transaction = tx;
            var version = Inspect(cmd);
            if (version != expectedVersion) throw new StorageRefusedException(StorageIssue.Changed);
            if (version < 3)
            {
                if (version < 2) WorkspaceCore.Apply(cmd, version == 1);
                WorkspaceRevision.Apply(cmd);
                Inspect(cmd);
            }
            if (!fresh)
            {
                cmd.CommandText = "UPDATE startup SET launches=launches+1 WHERE id=1";
                if (cmd.ExecuteNonQuery() != 1) throw new StorageRefusedException(StorageIssue.Malformed);
            }
            tx.Commit();
            return db;
        }
        catch { db.Dispose(); throw; }
    }

    // Legacy formats are identified for an offline importer only. Neither is
    // eligible for an in-place migration, even when the version number matches.
    private static StorageIssue ClassifyLegacy(SqliteCommand cmd)
    {
        cmd.CommandText = "SELECT name FROM sqlite_schema WHERE type='table'";
        var tables = new HashSet<string>(StringComparer.Ordinal);
        using (var rows = cmd.ExecuteReader())
            while (rows.Read()) tables.Add(rows.GetString(0));
        string[] common = ["schema_migrations", "projects", "indexed_files", "knowledge_items",
            "project_rules", "review_runs", "findings", "background_jobs"];
        string[] node = ["dependency_nodes", "dependency_edges", "pull_requests", "inline_comments",
            "security_scans", "provider_configs", "app_settings", "encrypted_secrets", "activity_events"];
        bool legacyNode = tables.SetEquals(common.Concat(node));
        if (!legacyNode && !tables.SetEquals(common)) return StorageIssue.Unrecognized;
        cmd.CommandText = "SELECT name FROM pragma_table_info('projects')";
        var columns = new HashSet<string>(StringComparer.Ordinal);
        using (var rows = cmd.ExecuteReader())
            while (rows.Read()) columns.Add(rows.GetString(0));
        if (!columns.IsSupersetOf(["id", "full_name", "host", "local_path", "target_branch",
                "last_indexed_commit", "custom_instructions"]) ||
            columns.Contains("available_branches_json") != legacyNode) return StorageIssue.Unrecognized;
        cmd.CommandText = "SELECT count(*) FROM schema_migrations WHERE version=1 AND name='initial_core_schema'";
        if (cmd.ExecuteScalar() is not 1L) return StorageIssue.Unrecognized;
        return legacyNode ? StorageIssue.LegacyNode : StorageIssue.LegacyDotNet;
    }

    // Create the backup from the checked snapshot, never from an unvalidated original.
    private static void Backup(SqliteConnection copy, string path, long version)
    {
        var stage = path + "." + Guid.NewGuid().ToString("N") + ".bak";
        using (var backup = Connect(stage, create: true))
        {
            copy.BackupDatabase(backup);
            using var check = backup.CreateCommand();
            check.CommandText = "PRAGMA journal_mode=DELETE";
            if (check.ExecuteScalar() is not "delete" || Inspect(check) != version)
                throw new StorageRefusedException(StorageIssue.Malformed);
        }
        // Preserve any existing backup. On a later attempt the unique backup remains.
        if (!File.Exists(path + ".bak")) File.Move(stage, path + ".bak", overwrite: false);
    }

    private static long Inspect(SqliteCommand cmd)
    {
        cmd.CommandText = "PRAGMA user_version";
        long version = (long)cmd.ExecuteScalar()!;
        if (version > 3) throw new StorageRefusedException(StorageIssue.Newer);
        if (version < 0) throw new StorageRefusedException(StorageIssue.Unsupported);
        cmd.CommandText = "SELECT name,sql FROM sqlite_schema WHERE sql IS NOT NULL";
        var definitions = new Dictionary<string, string>(StringComparer.Ordinal);
        using (var rows = cmd.ExecuteReader())
        {
            while (rows.Read())
                if (!definitions.TryAdd(rows.GetString(0), rows.GetString(1)))
                    throw new StorageRefusedException(StorageIssue.Unrecognized);
        }
        if (version < 2 && definitions.ContainsKey("schema_migrations"))
            throw new StorageRefusedException(ClassifyLegacy(cmd));
        if (version == 3) WorkspaceRevision.Verify(cmd, definitions);
        if (version == 2) WorkspaceCore.Verify(cmd, definitions);
        if ((version < 2 && definitions.Count != version + 1) || definitions.GetValueOrDefault("startup") != Startup ||
            (version == 1 && definitions.GetValueOrDefault("projects")?.ReplaceLineEndings("\n") != Projects.ReplaceLineEndings("\n")))
            throw new StorageRefusedException(StorageIssue.Unrecognized);
        cmd.CommandText = "PRAGMA integrity_check(1)";
        if (cmd.ExecuteScalar() is not "ok") throw new StorageRefusedException(StorageIssue.Malformed);
        cmd.CommandText = "SELECT launches FROM startup WHERE id=1 AND typeof(launches)='integer'";
        if (cmd.ExecuteScalar() is not long count || count is < 1 or > 4294967294)
            throw new StorageRefusedException(StorageIssue.Malformed);
        return version;
    }
}
