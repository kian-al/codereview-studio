using Microsoft.Data.Sqlite;
using ReviewStudio.Application;
using ReviewStudio.Infrastructure;
using Xunit;

public sealed class WorkspaceTests : IDisposable
{
    private readonly DirectoryInfo directory = Directory.CreateTempSubdirectory("crs-workspace-");
    private sealed class OfflineGit : IGitRuntimeProbe
    {
        public GitRuntime Read() => new(false, null);
    }

    private static Workspace Open(SqliteConnection db) => new(new ProjectCatalog(db), new OfflineGit());

    private static LocalProject Register(ProjectCatalog catalog, string name) =>
        catalog.Save(name, new(Guid.CreateVersion7(), name, new string('a', 40), "local"));

    [Fact]
    public void PageIsBoundToSnapshotAndSession()
    {
        using var db = WorkspaceStore.Open(directory.FullName);
        var catalog = new ProjectCatalog(db);
        var workspace = Open(db);
        var first = Register(catalog, "first");
        var second = Register(catalog, "second");
        var page = workspace.Bootstrap(limit: 1);
        Assert.Empty(page.consents);
        Assert.False(page.runtime.gitAvailable);
        Assert.Null(page.runtime.gitVersion);
        Assert.Equal(second.projectId, Assert.Single(page.summaries).projectId);
        Assert.NotNull(page.nextCursor);
        var last = workspace.Bootstrap(page.nextCursor);
        Assert.Equal(first.projectId, Assert.Single(last.summaries).projectId);
        Assert.Null(last.nextCursor);
        Assert.Throws<ArgumentException>(() => Open(db).Bootstrap(page.nextCursor));
        Register(catalog, "third");
        Assert.Throws<ArgumentException>(() => workspace.Bootstrap(page.nextCursor));
        Assert.Throws<ArgumentOutOfRangeException>(() => workspace.Bootstrap(limit: 101));
        Assert.Throws<ArgumentOutOfRangeException>(() => workspace.Bootstrap(limit: 0));
    }

    [Fact]
    public void ConcurrentSettingsRoundTripInvalidatesCursor()
    {
        using var db = WorkspaceStore.Open(directory.FullName);
        var catalog = new ProjectCatalog(db);
        Register(catalog, "a");
        Register(catalog, "b");
        var reader = Open(db);
        var page = reader.Bootstrap(limit: 1);
        Assert.Equal("2", page.revision);
        using var second = WorkspaceStore.Open(directory.FullName);
        var writer = Open(second);
        writer.SaveSettings(new(5000, 2));
        writer.SaveSettings(page.settings);
        Assert.Throws<ArgumentException>(() => reader.Bootstrap(page.nextCursor));
        Assert.Equal("4", reader.Bootstrap().revision);
    }

    [Fact]
    public void LocalSettingsSurviveRestartAndRejectedWrites()
    {
        Guid id;
        using (var db = WorkspaceStore.Open(directory.FullName))
        {
            var workspace = Open(db);
            id = Register(new ProjectCatalog(db), "example").projectId;
            Assert.Equal(new WorkspaceSettings(120000, 3), workspace.Bootstrap().settings);
            workspace.SaveSettings(new(200000, 8));
            workspace.SaveInstructions(new(id, "Read locally\nCheck constraints"));
            Assert.Throws<KeyNotFoundException>(() => workspace.SaveInstructions(new(Guid.CreateVersion7(), "missing")));
            foreach (var text in new[] { "password=fixture", "line\0two", new string('a', 2001) })
                Assert.Throws<InvalidDataException>(() => workspace.SaveInstructions(new(id, text)));
            foreach (var (budget, workers) in new[] { (999, 1), (200001, 1), (1000, 0), (1000, 9) })
                Assert.Throws<ArgumentOutOfRangeException>(() => workspace.SaveSettings(new(budget, workers)));
        }
        using var restarted = WorkspaceStore.Open(directory.FullName);
        var restored = Open(restarted).Bootstrap();
        Assert.Equal("3", restored.revision);
        Assert.Equal(new WorkspaceSettings(200000, 8), restored.settings);
        var project = Assert.Single(restored.summaries);
        Assert.Equal(id, project.projectId);
        Assert.Equal("Read locally\nCheck constraints", project.instructions);
    }

    [Fact]
    public void GitRuntimeReturnsOnlyParsedVersion()
    {
        var runtime = new GitRuntimeProbe().Read();
        Assert.True(runtime.gitAvailable);
        Assert.Matches(@"^\d+\.\d+\.\d+$", runtime.gitVersion);
    }

    public void Dispose() => directory.Delete(true);
}
