using Microsoft.Data.Sqlite;
using System.Security.Cryptography;
using System.Text;

namespace ReviewStudio.Infrastructure;

internal static class WorkspaceCore
{
    internal const string Projects = """
        CREATE TABLE projects(
            id TEXT PRIMARY KEY NOT NULL,
            path TEXT UNIQUE NOT NULL,
            name TEXT NOT NULL CHECK(length(name) BETWEEN 1 AND 255),
            head_sha TEXT NOT NULL CHECK(length(head_sha) IN (40,64)),
            description TEXT NOT NULL CHECK(length(description)<=256),
            default_egress_policy TEXT NOT NULL DEFAULT 'local-only' CHECK(default_egress_policy='local-only'),
            indexed_tree_oid TEXT NOT NULL DEFAULT '',
            custom_instructions TEXT NOT NULL DEFAULT '' CHECK(length(custom_instructions)<=2000)
        ) STRICT
        """;
    private const string Settings = """
        CREATE TABLE app_settings(
            id INTEGER PRIMARY KEY CHECK(id=1),
            token_budget INTEGER NOT NULL DEFAULT 120000 CHECK(token_budget BETWEEN 1000 AND 200000),
            max_concurrency INTEGER NOT NULL DEFAULT 3 CHECK(max_concurrency BETWEEN 1 AND 8)
        ) STRICT
        """;
    private const string History = """
        CREATE TABLE schema_migrations(
            version INTEGER PRIMARY KEY,
            name TEXT NOT NULL,
            checksum TEXT NOT NULL
        ) STRICT
        """;
    private const string ApplySql = Projects + ";" + Settings + ";" + History + """
        ; INSERT INTO app_settings(id) VALUES(1);
        INSERT INTO schema_migrations VALUES(2,'workspace_core',$checksum);
        PRAGMA user_version=2;
        """;
    private const string Stage = "ALTER TABLE projects RENAME TO previous_projects;";
    private const string Copy = """
        INSERT INTO projects(id,path,name,head_sha,description)
        SELECT id,path,name,head_sha,description FROM previous_projects ORDER BY rowid;
        """;
    private const string Finish = "DROP TABLE previous_projects;";
    internal static readonly string Checksum = Convert.ToHexString(SHA256.HashData(
        Encoding.UTF8.GetBytes((Stage + ApplySql + Copy + Finish).ReplaceLineEndings("\n"))));

    internal static void Apply(SqliteCommand cmd, bool upgradeProjects)
    {
        if (cmd.Transaction is null) throw new InvalidOperationException();
        cmd.CommandText = (upgradeProjects ? Stage : "") + ApplySql + (upgradeProjects ? Copy : "");
        cmd.Parameters.AddWithValue("$checksum", Checksum);
        cmd.ExecuteNonQuery();
        cmd.Parameters.Clear();
        if (upgradeProjects)
        {
            cmd.CommandText = """
                SELECT (SELECT count(*) FROM projects) = (SELECT count(*) FROM previous_projects)
                  AND NOT EXISTS(SELECT * FROM previous_projects EXCEPT
                    SELECT id,path,name,head_sha,description FROM projects);
                """;
            if (cmd.ExecuteScalar() is not 1L) throw new StorageRefusedException(StorageIssue.Malformed);
            cmd.CommandText = Finish;
            cmd.ExecuteNonQuery();
        }
        cmd.CommandText = "PRAGMA foreign_key_check";
        if (cmd.ExecuteScalar() != null) throw new StorageRefusedException(StorageIssue.Malformed);
    }

    internal static void Verify(SqliteCommand cmd, IReadOnlyDictionary<string, string> definitions, string projects = Projects, int migrations = 1)
    {
        bool Matches(string name, string sql) =>
            definitions.GetValueOrDefault(name)?.ReplaceLineEndings("\n") == sql.ReplaceLineEndings("\n");
        if (definitions.Count != 4 || !Matches("schema_migrations", History) ||
            !Matches("app_settings", Settings) || !Matches("projects", projects))
            throw new StorageRefusedException(StorageIssue.Unrecognized);
        cmd.CommandText = $"""
            SELECT checksum FROM schema_migrations WHERE version=2 AND name='workspace_core'
                AND (SELECT count(*) FROM schema_migrations)={migrations}
                AND EXISTS(SELECT 1 FROM app_settings WHERE id=1);
            """;
        if (cmd.ExecuteScalar() as string != Checksum)
            throw new StorageRefusedException(StorageIssue.Changed);
    }
}
