using Microsoft.Data.Sqlite;
using ReviewStudio.Application;

namespace ReviewStudio.Infrastructure;

public sealed class ProjectCatalog : IProjectCatalog, IWorkspaceStore
{
    private readonly SqliteConnection db;

    public ProjectCatalog(SqliteConnection connection) => db = connection;

    private static LocalProject Read(SqliteDataReader row) =>
        new(row.GetGuid(0), row.GetString(1), row.GetString(2), row.GetString(3));

    public (string Path, string HeadSha, string? TargetBranch)? Find(Guid id)
    {
        using var cmd = db.CreateCommand();
        cmd.CommandText = "SELECT path,head_sha,target_branch FROM projects WHERE id=$id";
        cmd.Parameters.AddWithValue("$id", id.ToString("D"));
        using var row = cmd.ExecuteReader();
        return row.Read() ? (row.GetString(0), row.GetString(1), row.IsDBNull(2) ? null : row.GetString(2)) : null;
    }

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

    public WorkspaceSnapshot Snapshot()
    {
        using var tx = db.BeginTransaction(deferred: true);
        using var cmd = db.CreateCommand();
        cmd.Transaction = tx;
        cmd.CommandText = "SELECT token_budget,max_concurrency,revision FROM app_settings CROSS JOIN workspace_revision WHERE app_settings.id=1 AND workspace_revision.id=1";
        WorkspaceSettings settings;
        long revision;
        using (var row = cmd.ExecuteReader())
        {
            if (!row.Read()) throw new InvalidDataException();
            revision = row.GetInt64(2);
            settings = new(row.GetInt32(0), row.GetInt32(1));
        }
        cmd.CommandText = "SELECT id,name,head_sha,description,custom_instructions,target_branch FROM projects ORDER BY rowid DESC LIMIT 101";
        var summaries = new List<ProjectSummary>();
        using (var row = cmd.ExecuteReader())
        {
            while (row.Read())
                summaries.Add(new(row.GetGuid(0), row.GetString(1), row.GetString(2), row.GetString(3), row.GetString(4), row.IsDBNull(5) ? null : row.GetString(5)));
        }
        if (summaries.Count > 100) throw new InvalidDataException();
        tx.Commit();
        return new(settings, summaries, revision);
    }

    public void Update(WorkspaceSettings settings)
    {
        using var cmd = db.CreateCommand();
        cmd.CommandText = "UPDATE app_settings SET token_budget=$budget,max_concurrency=$workers WHERE id=1";
        cmd.Parameters.AddWithValue("$budget", settings.tokenBudget);
        cmd.Parameters.AddWithValue("$workers", settings.maxConcurrency);
        if (cmd.ExecuteNonQuery() != 1) throw new InvalidDataException();
    }

    public bool Update(ProjectInstructions value)
    {
        using var cmd = db.CreateCommand();
        cmd.CommandText = "UPDATE projects SET custom_instructions=$text WHERE id=$id";
        cmd.Parameters.AddWithValue("$text", value.instructions);
        cmd.Parameters.AddWithValue("$id", value.projectId.ToString("D"));
        return cmd.ExecuteNonQuery() == 1;
    }
}
