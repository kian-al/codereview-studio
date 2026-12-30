using Microsoft.Data.Sqlite;
using System.Security.Cryptography;
using System.Text;

namespace ReviewStudio.Infrastructure;

internal static class WorkspaceRevision
{
    private const string Column = "target_branch TEXT";
    private static readonly Dictionary<string,string> Objects = new()
    {
        ["workspace_revision"] = "CREATE TABLE workspace_revision(id INTEGER PRIMARY KEY CHECK(id=1), revision INTEGER NOT NULL CHECK(revision>=0)) STRICT",
        ["project_created"] = Trigger("project_created", "INSERT", "projects"),
        ["project_updated"] = Trigger("project_updated", "UPDATE", "projects"),
        ["project_deleted"] = Trigger("project_deleted", "DELETE", "projects"),
        ["settings_updated"] = Trigger("settings_updated", "UPDATE", "app_settings")
    };

    private static string Trigger(string name, string operation, string table) =>
        $"CREATE TRIGGER {name} AFTER {operation} ON {table} BEGIN " +
        "UPDATE workspace_revision SET revision=revision+1 WHERE id=1; " +
        "SELECT CASE WHEN changes()!=1 THEN RAISE(ABORT,'Missing workspace revision') END; END";

    private static readonly string Sql = $"ALTER TABLE projects ADD COLUMN {Column};" +
        string.Join(";", Objects.Values) + "; INSERT INTO workspace_revision VALUES(1,0);" +
        "INSERT INTO schema_migrations VALUES(3,'workspace_revision',$checksum); PRAGMA user_version=3;";
    private static readonly string Checksum = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(Sql)));

    internal static void Apply(SqliteCommand cmd)
    {
        if (cmd.Transaction is null) throw new InvalidOperationException();
        cmd.CommandText = Sql;
        cmd.Parameters.AddWithValue("$checksum", Checksum);
        cmd.ExecuteNonQuery();
        cmd.Parameters.Clear();
    }

    internal static void Verify(SqliteCommand cmd, Dictionary<string,string> definitions)
    {
        foreach (var (name, sql) in Objects)
            if (!definitions.Remove(name, out var actual) || sql != actual)
                throw new StorageRefusedException(StorageIssue.Unrecognized);
        // SQLite inserts the new column immediately before the closing parenthesis.
        var projects = WorkspaceCore.Projects.Replace(") STRICT", $", {Column}) STRICT");
        WorkspaceCore.Verify(cmd, definitions, projects, 2);
        cmd.CommandText = """
            SELECT checksum FROM schema_migrations WHERE version=3 AND name='workspace_revision'
              AND EXISTS(SELECT 1 FROM workspace_revision WHERE id=1 AND revision>=0);
            """;
        if (cmd.ExecuteScalar() as string != Checksum)
            throw new StorageRefusedException(StorageIssue.Changed);
    }
}
