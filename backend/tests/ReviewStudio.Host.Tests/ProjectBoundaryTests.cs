using Microsoft.Data.Sqlite;
using ReviewStudio.Application;
using ReviewStudio.Infrastructure;
using Xunit;

public sealed class ProjectBoundaryTests
{
    [Fact]
    public void RegistrationRespectsPlatformPathIdentity()
    {
        using var db = new SqliteConnection("Data Source=:memory:");
        db.Open();
        using var create = db.CreateCommand();
        create.CommandText = WorkspaceStore.CurrentProjects;
        create.ExecuteNonQuery();
        var catalog = new ProjectCatalog(db);
        var original = new LocalProject(Guid.CreateVersion7(), "Åbc", new string('a', 40), "initial");
        catalog.Save("Åbc", original);
        var saved = catalog.Save("åBC", original with { projectId = Guid.CreateVersion7(), description = "updated" });
        Assert.Equal(OperatingSystem.IsWindows(), original.projectId == saved.projectId);
        Assert.Equal(OperatingSystem.IsWindows() ? 1 : 2, catalog.List().Count);
        Assert.Equal("updated", saved.description);
    }

    [Theory]
    [InlineData("config")]
    [InlineData("refs/heads/main")]
    public void RejectsLinkedMetadataOnUnix(string relative)
    {
        // Windows fixture creation would require symlink privileges.
        if (OperatingSystem.IsWindows()) return;
        var temp = Directory.CreateTempSubdirectory("crs-metadata-");
        try
        {
            var root = temp.FullName;
            if (OperatingSystem.IsMacOS() && root.StartsWith("/var/")) root = "/private" + root;
            void Git(params string[] args)
            {
                var start = new System.Diagnostics.ProcessStartInfo("git")
                {
                    WorkingDirectory = root, UseShellExecute = false
                };
                foreach (var arg in args) start.ArgumentList.Add(arg);
                using var git = System.Diagnostics.Process.Start(start)!;
                Assert.True(git.WaitForExit(5000));
                Assert.Equal(0, git.ExitCode);
            }
            Git("init", "--quiet", "-b", "main");
            Git("-c", "user.name=Fixture", "-c", "user.email=fixture@example.invalid",
                "-c", "core.hooksPath=", "commit", "--quiet", "--no-gpg-sign", "--allow-empty", "-m", "fixture");
            var probe = new CommitProbe();
            var expected = probe.ReadHead(root);
            var original = Path.Combine(root, ".git", relative);
            var target = Path.Combine(root, "fixture");
            File.Move(original, target);
            File.CreateSymbolicLink(original, target);
            Assert.Throws<InvalidDataException>(() => probe.ReadHead(root));
            File.Delete(original);
            File.Move(target, original);
            Assert.Equal(expected, probe.ReadHead(root));
        }
        finally { temp.Delete(true); }
    }
}
