namespace ReviewStudio.Application;

public sealed record GitRuntime(bool gitAvailable, string? gitVersion);
public interface IGitRuntimeProbe { GitRuntime Read(); }
public sealed record WorkspaceSettings(int tokenBudget, int maxConcurrency);
public sealed record ProjectInstructions(Guid projectId, string instructions);
public sealed record ProjectSummary(Guid projectId, string name, string headSha, string description, string instructions, string? targetBranch);
public sealed record ConsentSummary(Guid projectId, bool diffAllowed, bool memoryAllowed);
public sealed record WorkspacePage(string protocolVersion, GitRuntime runtime, ConsentSummary[] consents,
    ProjectSummary[] summaries, string? nextCursor, WorkspaceSettings settings, string revision);
public sealed record WorkspaceSnapshot(WorkspaceSettings Settings, IReadOnlyList<ProjectSummary> Projects, long Revision);
public interface IWorkspaceStore
{
    WorkspaceSnapshot Snapshot();
    void Update(WorkspaceSettings settings);
    bool Update(ProjectInstructions instructions);
}

// A single sidecar session owns a bounded snapshot. Never put paths or payloads in cursors.
public sealed class Workspace(IWorkspaceStore store, IGitRuntimeProbe git)
{
    private WorkspaceSnapshot? previous;
    private readonly Dictionary<string, int> offsets = new(StringComparer.Ordinal);
    public GitRuntime Runtime { get; } = git.Read();

    public WorkspacePage Bootstrap(string? cursor = null, int limit = 50)
    {
        if (limit is < 1 or > 100) throw new ArgumentOutOfRangeException(nameof(limit));
        var snapshot = store.Snapshot();
        if (previous is null || previous.Revision != snapshot.Revision || previous.Settings != snapshot.Settings ||
            !previous.Projects.SequenceEqual(snapshot.Projects))
        {
            offsets.Clear();
            previous = snapshot;
        }
        var offset = 0;
        if (cursor != null && !offsets.TryGetValue(cursor, out offset))
            throw new ArgumentException("Invalid workspace cursor");
        var rows = snapshot.Projects.Skip(offset).Take(limit).ToArray();
        foreach (var row in rows)
        {
            if (row.targetBranch is not null && !GitRef.Valid(row.targetBranch)) throw new InvalidDataException();
            if (!SourceScreen.Allows(row.name) || !SourceScreen.Allows(row.description))
                throw new InvalidDataException();
            Validate(new(row.projectId, row.instructions));
        }
        string? next = null;
        if (offset + rows.Length < snapshot.Projects.Count)
        {
            var end = offset + rows.Length;
            next = offsets.FirstOrDefault(entry => entry.Value == end).Key ?? Guid.NewGuid().ToString("N");
            offsets[next] = end;
        }
        // No active cloud providers or egress grants in this local-only slice.
        return new("1.0", Runtime, [], rows, next, snapshot.Settings, snapshot.Revision.ToString(System.Globalization.CultureInfo.InvariantCulture));
    }

    public WorkspaceSettings SaveSettings(WorkspaceSettings value)
    {
        if (value.tokenBudget is < 1000 or > 200000 || value.maxConcurrency is < 1 or > 8)
            throw new ArgumentOutOfRangeException(nameof(value));
        store.Update(value);
        offsets.Clear();
        return value;
    }

    private static void Validate(ProjectInstructions value)
    {
        if (value.projectId.Version != 7 || value.instructions.Length > 2000 ||
            value.instructions.Any(c => char.IsControl(c) && c != '\n') ||
            !SourceScreen.Allows(value.instructions)) throw new InvalidDataException();
    }

    public ProjectInstructions SaveInstructions(ProjectInstructions value)
    {
        Validate(value);
        if (!store.Update(value)) throw new KeyNotFoundException();
        offsets.Clear();
        return value;
    }
}
