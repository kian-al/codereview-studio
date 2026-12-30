using Microsoft.Data.Sqlite;
using ReviewStudio.Infrastructure;
using Xunit;

public sealed class WorkspaceMigrationTests : IDisposable
{
    private readonly DirectoryInfo dir = Directory.CreateTempSubdirectory("crs-migrations-");
    private string FileName => Path.Combine(dir.FullName, "verification.sqlite");
    public void Dispose() => dir.Delete(true);

    private static SqliteConnection Open(string path, SqliteOpenMode mode)
    {
        var db = new SqliteConnection(new SqliteConnectionStringBuilder
            { DataSource = path, Pooling = false, Mode = mode }.ToString());
        db.Open();
        return db;
    }

    private void Seed()
    {
        using var db = Open(FileName, SqliteOpenMode.ReadWriteCreate);
        using var cmd = db.CreateCommand();
        cmd.CommandText = WorkspaceStore.Projects + """
            ; CREATE TABLE startup(id INTEGER PRIMARY KEY CHECK(id=1), launches INTEGER NOT NULL);
            INSERT INTO startup VALUES(1,9);
            INSERT INTO projects VALUES('fixture','/fixture','Fixture',printf('%040d',0),'keep');
            PRAGMA user_version=1;
            """;
        cmd.ExecuteNonQuery();
    }

    [Fact]
    public void UpgradePreservesProjectAndCreatesReadOnlyVerifiableBackup()
    {
        Seed();
        using (var db = WorkspaceStore.Open(dir.FullName))
        {
            using var cmd = db.CreateCommand();
            cmd.CommandText = "SELECT description || default_egress_policy FROM projects";
            Assert.Equal("keeplocal-only", cmd.ExecuteScalar());
            cmd.CommandText = "PRAGMA user_version";
            Assert.Equal(3L, cmd.ExecuteScalar());
            cmd.CommandText = "SELECT token_budget FROM app_settings WHERE max_concurrency=3";
            Assert.Equal(120000L, cmd.ExecuteScalar());
        }
        using var backup = Open(FileName + ".bak", SqliteOpenMode.ReadOnly);
        using var check = backup.CreateCommand();
        check.CommandText = "PRAGMA user_version";
        Assert.Equal(1L, check.ExecuteScalar());
        check.CommandText = "SELECT launches FROM startup";
        Assert.Equal(9L, check.ExecuteScalar());
        check.CommandText = "SELECT description FROM projects";
        Assert.Equal("keep", check.ExecuteScalar());
    }

    [Fact]
    public void UpgradeVersionTwoPreservesDataAndBackup()
    {
        Seed();
        using (var db = Open(FileName, SqliteOpenMode.ReadWrite))
        using (var tx = db.BeginTransaction())
        using (var cmd = db.CreateCommand())
        {
            cmd.Transaction = tx;
            WorkspaceCore.Apply(cmd, true);
            tx.Commit();
        }
        using var migrated = WorkspaceStore.Open(dir.FullName);
        using var query = migrated.CreateCommand();
        query.CommandText = "SELECT description FROM projects WHERE target_branch IS NULL";
        Assert.Equal("keep", query.ExecuteScalar());
        using var backup = Open(FileName + ".bak", SqliteOpenMode.ReadOnly);
        using var check = backup.CreateCommand();
        check.CommandText = "PRAGMA user_version";
        Assert.Equal(2L, check.ExecuteScalar());
    }

    [Fact]
    public void DriftRefusesWithoutRepair()
    {
        using (var db = WorkspaceStore.Open(dir.FullName))
        {
            using var cmd = db.CreateCommand();
            cmd.CommandText = "UPDATE schema_migrations SET checksum='drift'";
            cmd.ExecuteNonQuery();
        }
        var bytes = File.ReadAllBytes(FileName);
        Assert.Throws<StorageRefusedException>(() => { using var ignored = WorkspaceStore.Open(dir.FullName); });
        Assert.Equal(bytes, File.ReadAllBytes(FileName));
    }

    [Fact]
    public void InterruptedUpgradeRollsBackSettingsAndProjectCopy()
    {
        Seed();
        using var db = Open(FileName, SqliteOpenMode.ReadWrite);
        using var cmd = db.CreateCommand();
        using (var tx = db.BeginTransaction())
        {
            cmd.Transaction = tx;
            WorkspaceCore.Apply(cmd, true);
            tx.Rollback();
        }
        cmd.Transaction = null;
        cmd.CommandText = "PRAGMA user_version";
        Assert.Equal(1L, cmd.ExecuteScalar());
        cmd.CommandText = "SELECT description FROM projects";
        Assert.Equal("keep", cmd.ExecuteScalar());
        cmd.CommandText = "SELECT count(*) FROM sqlite_schema WHERE name='app_settings'";
        Assert.Equal(0L, cmd.ExecuteScalar());
    }
}
