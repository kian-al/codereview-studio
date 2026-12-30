using Microsoft.Data.Sqlite;
using ReviewStudio.Application;

namespace ReviewStudio.Infrastructure;

public sealed class BranchStore(SqliteConnection db) : IBranchStore
{
    public void Save(Guid id, string path, string branch)
    {
        using var cmd = db.CreateCommand();
        cmd.CommandText = "UPDATE projects SET target_branch=$branch WHERE id=$id AND path=$path";
        cmd.Parameters.AddWithValue("$branch", branch);
        cmd.Parameters.AddWithValue("$id", id.ToString("D"));
        cmd.Parameters.AddWithValue("$path", path);
        if (cmd.ExecuteNonQuery() != 1) throw new KeyNotFoundException();
    }
}
