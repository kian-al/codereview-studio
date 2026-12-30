namespace ReviewStudio.Application;

public sealed record RepositoryPreview(string name, string headSha);
public sealed record LocalProject(Guid projectId, string name, string headSha, string description);
public interface ICommitProbe { string ReadHead(string root); }
public interface IProjectCatalog
{
    LocalProject Save(string path, LocalProject project);
    IReadOnlyList<LocalProject> List();
}

public sealed class LocalProjects(ICommitProbe probe, IProjectCatalog catalog)
{
    public RepositoryPreview Inspect(string path)
    {
        if (path.Length is 0 or > 4096 || path.Any(char.IsControl) ||
            !Path.IsPathFullyQualified(path) || path.StartsWith("//") || path.StartsWith(@"\\") ||
            Path.GetFullPath(path) != path || Path.EndsInDirectorySeparator(path))
            throw new InvalidDataException();
        var name = Path.GetFileName(path);
        if (name.Length is 0 or > 255 || !SourceScreen.Allows(name)) throw new InvalidDataException();
        return new(name, probe.ReadHead(path));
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
