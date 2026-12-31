namespace ReviewStudio.Application;

public sealed record LegacyProject(string Path, string Description, string Instructions, string Branch);

// Legacy paths are untrusted. Resolve the live Git commit instead of trusting index metadata.
public sealed class ImportProjects(LocalProjects projects, Workspace workspace, IBranchStore branches)
{
    public void Execute(IReadOnlyList<LegacyProject> source)
    {
        if (source.Count is < 1 or > 100) throw new InvalidDataException();
        var paths = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (var item in source)
        {
            if (!paths.Add(item.Path) || !SourceScreen.AllowsLocalPath(item.Path)) throw new InvalidDataException();
            var preview = projects.Inspect(item.Path);
            var saved = projects.Register(item.Path, preview.headSha, item.Description);
            projects.UpdateBranch(saved.projectId, item.Branch, branches);
            workspace.SaveInstructions(new(saved.projectId, item.Instructions));
        }
    }
}
