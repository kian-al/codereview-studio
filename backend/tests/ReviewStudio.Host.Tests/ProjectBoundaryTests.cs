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
            var metadata = Path.Combine(root, ".git");
            Directory.CreateDirectory(Path.Combine(metadata, "objects"));
            Directory.CreateDirectory(Path.Combine(metadata, "refs/heads"));
            File.WriteAllText(Path.Combine(metadata, "HEAD"), "ref: refs/heads/main\n");
            var target = Path.Combine(root, "fixture");
            File.WriteAllText(target, "");
            File.CreateSymbolicLink(Path.Combine(metadata, relative), target);
            Assert.Throws<InvalidDataException>(() => new CommitProbe().ReadHead(root));
        }
        finally { temp.Delete(true); }
    }
}
