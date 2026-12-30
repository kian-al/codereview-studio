using Microsoft.Data.Sqlite;
using ReviewStudio.Application;

namespace ReviewStudio.Infrastructure;

public sealed class ProjectCatalog : IProjectCatalog
{
    private readonly SqliteConnection db;

    public ProjectCatalog(SqliteConnection connection)
    {
        db = connection;
        using var tx = db.BeginTransaction();
        using var cmd = db.CreateCommand();
        cmd.Transaction = tx;
        cmd.CommandText = "PRAGMA user_version";
        switch ((long)cmd.ExecuteScalar()!)
        {
            case 0:
                cmd.CommandText = """
                    CREATE TABLE projects(
                        id TEXT PRIMARY KEY NOT NULL,
                        path TEXT UNIQUE NOT NULL,
                        name TEXT NOT NULL CHECK(length(name) BETWEEN 1 AND 255),
                        head_sha TEXT NOT NULL CHECK(length(head_sha) IN (40,64)),
                        description TEXT NOT NULL CHECK(length(description)<=256)
                    ) STRICT;
                    PRAGMA user_version=1;
                    """;
                cmd.ExecuteNonQuery();
                break;
            case 1: break;
            default: throw new InvalidDataException();
        }
        tx.Commit();
    }

    private static LocalProject Read(SqliteDataReader row) =>
        new(row.GetGuid(0), row.GetString(1), row.GetString(2), row.GetString(3));

    public LocalProject Save(string path, LocalProject project)
    {
        using var tx = db.BeginTransaction();
        using var cmd = db.CreateCommand();
        cmd.Transaction = tx;
        // Reuse the original spelling under the same writer transaction, including v1 databases.
        if (OperatingSystem.IsWindows())
        {
            cmd.CommandText = "SELECT path FROM projects";
            using var paths = cmd.ExecuteReader();
            while (paths.Read())
            {
                var existing = paths.GetString(0);
                if (!StringComparer.OrdinalIgnoreCase.Equals(existing, path)) continue;
                path = existing;
                break;
            }
        }
        cmd.CommandText = """
            INSERT INTO projects(id,path,name,head_sha,description)
            SELECT $id,$path,$name,$sha,$description
            WHERE (SELECT COUNT(*) FROM projects)<100 OR EXISTS(SELECT 1 FROM projects WHERE path=$path)
            ON CONFLICT(path) DO UPDATE SET head_sha=excluded.head_sha, description=excluded.description
            RETURNING id,name,head_sha,description
            """;
        cmd.Parameters.AddWithValue("$id", project.projectId.ToString());
        cmd.Parameters.AddWithValue("$path", path);
        cmd.Parameters.AddWithValue("$name", project.name);
        cmd.Parameters.AddWithValue("$sha", project.headSha);
        cmd.Parameters.AddWithValue("$description", project.description);
        LocalProject result;
        using (var row = cmd.ExecuteReader())
        {
            if (!row.Read()) throw new InvalidDataException();
            result = Read(row);
        }
        tx.Commit();
        return result;
    }

    public IReadOnlyList<LocalProject> List()
    {
        using var cmd = db.CreateCommand();
        cmd.CommandText = "SELECT id,name,head_sha,description FROM projects ORDER BY rowid DESC LIMIT 100";
        using var rows = cmd.ExecuteReader();
        var items = new List<LocalProject>();
        while (rows.Read()) items.Add(Read(rows));
        return items;
    }
}
