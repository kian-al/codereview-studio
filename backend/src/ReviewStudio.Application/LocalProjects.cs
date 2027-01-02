namespace ReviewStudio.Application;

public sealed record RepositoryPreview(string name, string headSha);
public sealed record LocalProject(Guid projectId, string name, string headSha, string description);
public sealed record CommitReference(string HeadSha, string? Branch);
public sealed record GitInspection(Guid projectId, string headSha, string? branch, bool changed,
    string? targetBranch, string? targetSha);
public sealed record BranchSelection(Guid projectId, string branch, string headSha);
public interface IBranchStore { void Save(Guid id, string path, string branch); }
public interface ICommitProbe
{
    CommitReference ReadReference(string root);
    string BranchTip(string root, string name);
}
public interface IProjectCatalog
{
    (string Path, string HeadSha, string? TargetBranch)? Find(Guid id);
    LocalProject Save(string path, LocalProject project);
    IReadOnlyList<LocalProject> List();
}

public sealed class LocalProjects(ICommitProbe probe, IProjectCatalog catalog)
{
    private static string ValidatedName(string path)
    {
        if (path.Length is 0 or > 4096 || path.Any(char.IsControl) ||
            !Path.IsPathFullyQualified(path) || path.StartsWith("//") || path.StartsWith(@"\\") ||
            Path.GetFullPath(path) != path || Path.EndsInDirectorySeparator(path))
            throw new InvalidDataException();
        var name = Path.GetFileName(path);
        if (name.Length is 0 or > 255 || !SourceScreen.Allows(name)) throw new InvalidDataException();
        return name;
    }

    public RepositoryPreview Inspect(string path) => new(ValidatedName(path), probe.ReadReference(path).HeadSha);

    public GitInspection InspectRegistered(Guid id)
    {
        if (id.Version != 7) throw new InvalidDataException();
        var saved = catalog.Find(id) ?? throw new KeyNotFoundException();
        ValidatedName(saved.Path);
        var current = probe.ReadReference(saved.Path);
        if (current.Branch is string branch &&
            (branch.Length is 0 or > 255 || branch.StartsWith('-') || branch.Contains("..") ||
             branch.Split('/').Any(part => part.EndsWith(".lock", StringComparison.Ordinal)) ||
             branch.Any(c => !char.IsAsciiLetterOrDigit(c) && c is not ('.' or '_' or '/' or '-')) ||
             !SourceScreen.Allows(branch)))
            throw new InvalidDataException();
        string? targetSha = null;
        if (saved.TargetBranch is string target)
        {
            if (!GitRef.Valid(target)) throw new InvalidDataException();
            try { targetSha = probe.BranchTip(saved.Path, target); }
            catch (Exception ex) when (ex is InvalidDataException or IOException or UnauthorizedAccessException)
            {
                // A missing or inaccessible target cannot serve as review evidence.
                // Preserve the setting and report the independent checkout observation.
                targetSha = null;
            }
        }
        return new(id, current.HeadSha, current.Branch, current.HeadSha != saved.HeadSha,
            saved.TargetBranch, targetSha);
    }

    public BranchSelection UpdateBranch(Guid id, string branch, IBranchStore store)
    {
        if (id.Version != 7 || !GitRef.Valid(branch)) throw new InvalidDataException();
        var saved = catalog.Find(id) ?? throw new KeyNotFoundException();
        ValidatedName(saved.Path);
        var result = ResolveBranch(id, branch, saved.Path);
        store.Save(id, saved.Path, branch);
        return result;
    }

    public BranchSelection ResolveBranch(Guid id, string branch)
    {
        if (id.Version != 7 || !GitRef.Valid(branch)) throw new InvalidDataException();
        var saved = catalog.Find(id) ?? throw new KeyNotFoundException();
        ValidatedName(saved.Path);
        return ResolveBranch(id, branch, saved.Path);
    }

    private BranchSelection ResolveBranch(Guid id, string branch, string path)
    {
        return new(id, branch, probe.BranchTip(path, branch));
    }

    public LocalProject Register(string path, string expected, string description)
    {
        if (description.Length > 256 || description.Any(char.IsControl) || !SourceScreen.Allows(description))
            throw new InvalidDataException();
        var preview = Inspect(path);
        if (preview.headSha != expected) throw new InvalidDataException();
        return catalog.Save(path, new(Guid.CreateVersion7(), preview.name, preview.headSha, description));
    }

    public IReadOnlyList<LocalProject> List() => catalog.List();
}
