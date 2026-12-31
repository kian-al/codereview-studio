using Microsoft.Data.Sqlite;
using ReviewStudio.Application;
using System.Security.AccessControl;
using System.Security.Cryptography;
using System.Security.Principal;
using System.Text;

namespace ReviewStudio.Infrastructure;

public static class OfflineImport
{
    public static void Run(string source, string target)
    {
        CheckPath(source, false);
        CheckPath(target, true);
        if (Path.Exists(target) || new DirectoryInfo(target).LinkTarget != null) throw new IOException();
        using var held = new FileStream(source, FileMode.Open, FileAccess.Read, FileShare.Read);
        if (held.Length is < 512 or > 536870912) throw new InvalidDataException();
        var fingerprint = ClosedSource(source);
        var stage = PrivateDirectory(Path.GetDirectoryName(target)!);
        var copy = Path.Combine(stage, "snapshot.sqlite");
        var backup = Path.Combine(stage, "legacy.sqlite.bak");
        try
        {
            using (var output = new FileStream(copy, FileMode.CreateNew, FileAccess.Write, FileShare.None))
                held.CopyTo(output);
            if (fingerprint != ClosedSource(copy)) throw new InvalidDataException();
            List<LegacyProject> rows;
            using (var original = Open(copy, SqliteOpenMode.ReadOnly))
            {
                rows = Read(original);
                using var destination = Open(backup, SqliteOpenMode.ReadWriteCreate);
                original.BackupDatabase(destination);
                using var journal = destination.CreateCommand();
                journal.CommandText = "PRAGMA journal_mode=DELETE";
                if (journal.ExecuteScalar() is not "delete") throw new InvalidDataException();
            }
            using (var check = Open(backup, SqliteOpenMode.ReadOnly))
                if (!rows.SequenceEqual(Read(check))) throw new InvalidDataException();
            File.Delete(copy);
            File.Delete(copy + "-wal");
            File.Delete(copy + "-shm");
            using (var db = WorkspaceStore.Open(stage))
            {
                var catalog = new ProjectCatalog(db);
                var importer = new ImportProjects(new(new CommitProbe(), catalog),
                    new(catalog, new GitRuntimeProbe()), new BranchStore(db));
                importer.Execute(rows);
                var snapshot = catalog.Snapshot();
                if (snapshot.Projects.Count != rows.Count) throw new InvalidDataException();
                foreach (var project in snapshot.Projects)
                {
                    var path = catalog.Find(project.projectId)!.Value.Path;
                    if (!rows.Contains(new(path, project.description, project.instructions, project.targetBranch!)))
                        throw new InvalidDataException();
                }
                using var cmd = db.CreateCommand();
                cmd.CommandText = "PRAGMA foreign_key_check";
                if (cmd.ExecuteScalar() != null) throw new InvalidDataException();
                cmd.CommandText = "PRAGMA integrity_check";
                if (cmd.ExecuteScalar() is not "ok" || !new CatalogLifecycle(db).Checkpoint())
                    throw new InvalidDataException();
            }
            if (ClosedSource(source) != fingerprint) throw new InvalidDataException();
            Directory.Move(stage, target);
        }
        catch
        {
            // Only this invocation's unique, private staging files can be discarded.
            foreach (var file in new[] {copy, backup, Path.Combine(stage, "verification.sqlite")})
                foreach (var suffix in new[] {"", "-wal", "-shm", "-journal"}) File.Delete(file + suffix);
            Directory.Delete(stage);
            throw;
        }
    }

    private static string ClosedSource(string path)
    {
        var stamp = CatalogSnapshot.Fingerprint(path);
        if (stamp.Length == 0 || File.Exists(path + "-wal") || File.Exists(path + "-shm"))
            throw new InvalidDataException();
        return stamp;
    }

    private static void CheckPath(string path, bool destination)
    {
        if (!Path.IsPathFullyQualified(path) || Path.GetFullPath(path) != path ||
            Path.EndsInDirectorySeparator(path) || path.StartsWith("//") || path.StartsWith(@"\\") ||
            path.Any(char.IsControl) || OperatingSystem.IsWindows() &&
            (path[2..].Contains(':') || new DriveInfo(path[..3]).DriveType != DriveType.Fixed))
            throw new InvalidDataException();
        for (var dir = new FileInfo(path).Directory; dir != null; dir = dir.Parent)
            if (!dir.Exists || dir.Attributes.HasFlag(FileAttributes.ReparsePoint) ||
                destination && (dir.Name.Equals(".git", StringComparison.OrdinalIgnoreCase) ||
                                Path.Exists(Path.Combine(dir.FullName, ".git"))))
                throw new InvalidDataException();
        if (!destination && File.GetAttributes(path).HasFlag(FileAttributes.ReparsePoint))
            throw new InvalidDataException();
    }

    private static string PrivateDirectory(string parent)
    {
        var path = Path.Combine(parent, ".crs-import-" + Guid.NewGuid().ToString("N"));
        if (OperatingSystem.IsWindows())
        {
            using var identity = WindowsIdentity.GetCurrent();
            var acl = new DirectorySecurity();
            acl.SetAccessRuleProtection(true, false);
            acl.AddAccessRule(new FileSystemAccessRule(identity.User!, FileSystemRights.FullControl,
                InheritanceFlags.ContainerInherit | InheritanceFlags.ObjectInherit,
                PropagationFlags.None, AccessControlType.Allow));
            new DirectoryInfo(path).Create(acl);
        }
        else Directory.CreateDirectory(path, UnixFileMode.UserRead | UnixFileMode.UserWrite | UnixFileMode.UserExecute);
        return path;
    }

    private static SqliteConnection Open(string path, SqliteOpenMode mode)
    {
        var db = new SqliteConnection(new SqliteConnectionStringBuilder
            { DataSource = path, Mode = mode, Pooling = false }.ToString());
        try { db.Open(); return db; }
        catch { db.Dispose(); throw; }
    }

    private static List<LegacyProject> Read(SqliteConnection db)
    {
        using var cmd = db.CreateCommand();
        cmd.CommandText = "PRAGMA trusted_schema=OFF; PRAGMA query_only=ON";
        cmd.ExecuteNonQuery();
        cmd.CommandText = "PRAGMA user_version";
        if (cmd.ExecuteScalar() is not 0L) throw new InvalidDataException();
        cmd.CommandText = "SELECT sql FROM sqlite_schema WHERE sql IS NOT NULL ORDER BY name";
        var definitions = new List<string>();
        using (var reader = cmd.ExecuteReader())
            while (reader.Read())
            {
                if (definitions.Count >= 17 || reader.GetString(0).Length > 8192) throw new InvalidDataException();
                definitions.Add(reader.GetString(0));
            }
        // Exact v1 DDL in server/db.ts and SqliteStore.cs, normalized for raw-string indentation.
        var sql = string.Join("\n", string.Join("\n", definitions).ReplaceLineEndings("\n").Split('\n').Select(line => line.TrimStart()));
        var hash = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(sql)));
        if (hash is not ("4BD6DE5DE8BF9F15163B0858E554DD6794230B21EC97351633B7480601594974" or
                         "44BDD4E4609E9AA92B9DA4C104F5935C4133C5C377755D54F8068F6577545C0B"))
            throw new InvalidDataException();
        cmd.CommandText = "PRAGMA integrity_check";
        if (cmd.ExecuteScalar() is not "ok") throw new InvalidDataException();
        cmd.CommandText = "PRAGMA foreign_key_check";
        if (cmd.ExecuteScalar() != null) throw new InvalidDataException();
        cmd.CommandText = "SELECT count(*)=1 AND min(version)=1 AND min(name)='initial_core_schema' FROM schema_migrations";
        if (cmd.ExecuteScalar() is not 1L) throw new InvalidDataException();
        cmd.CommandText = "SELECT local_path,description,custom_instructions,target_branch,host,id FROM projects ORDER BY rowid LIMIT 101";
        var rows = new List<LegacyProject>();
        using var data = cmd.ExecuteReader();
        while (data.Read())
        {
            if (Enumerable.Range(0,6).Any(i => data.GetValue(i) is not string s || s.Length > 4096) ||
                data.GetString(4) != "local" || data.GetString(5).Length == 0) throw new InvalidDataException();
            rows.Add(new(data.GetString(0), data.GetString(1), data.GetString(2), data.GetString(3)));
        }
        return rows;
    }
}
