using Microsoft.Data.Sqlite;

namespace ReviewStudio.Infrastructure;

public sealed record CatalogStatus(string sqliteVersion, long schemaVersion, long launchCount);

public sealed class CatalogLifecycle(SqliteConnection db)
{
    public long LaunchCount() => Scalar("SELECT launches FROM startup WHERE id=1");
    public bool Checkpoint()
    {
        // A competing checkpoint can return a busy row immediately even with
        // a connection timeout. Only an explicit zero permits a shutdown ACK.
        var timer = System.Diagnostics.Stopwatch.StartNew();
        do
        {
            if (Scalar("PRAGMA wal_checkpoint(TRUNCATE)") == 0) return true;
            Thread.Sleep(25);
        } while (timer.ElapsedMilliseconds < 500);
        return false;
    }

    private long Scalar(string statement)
    {
        using var command = db.CreateCommand();
        command.CommandText = statement;
        return (long)command.ExecuteScalar()!;
    }

    // Capture connection settings on the session thread. Workers never share the writer.
    private readonly string readerSettings = new SqliteConnectionStringBuilder(db.ConnectionString)
        { Mode = SqliteOpenMode.ReadOnly, Pooling = false }.ToString();

    public async Task<CatalogStatus?> WaitForLaunch(int minimum, CancellationToken token)
    {
        using var reader = new SqliteConnection(readerSettings);
        reader.Open();
        using var query = reader.CreateCommand();
        query.CommandText = "SELECT sqlite_version(), (SELECT user_version FROM pragma_user_version), launches FROM startup WHERE id=1";
        while (true)
        {
            token.ThrowIfCancellationRequested();
            using (var row = query.ExecuteReader())
            {
                if (!row.Read()) return null;
                if (row.GetInt64(2) >= minimum)
                    return new(row.GetString(0), row.GetInt64(1), row.GetInt64(2));
            }
            await Task.Delay(100, token);
        }
    }
}
