using System.Diagnostics;
using ReviewStudio.Application;

namespace ReviewStudio.Infrastructure;

public sealed class CommitProbe : ICommitProbe
{
    private static void DirectoryOnly(string path)
    {
        if ((File.GetAttributes(path) & (FileAttributes.Directory | FileAttributes.ReparsePoint)) != FileAttributes.Directory)
            throw new InvalidDataException();
    }

    private static string? CheckMetadata(string metadata)
    {
        foreach (var file in new[] { "config", "config.worktree", "packed-refs", "objects/info" })
        {
            var path = Path.Combine(metadata, file);
            if (new FileInfo(path).LinkTarget != null ||
                (Path.Exists(path) && File.GetAttributes(path).HasFlag(FileAttributes.ReparsePoint)))
                throw new InvalidDataException();
        }

        // Permit detached commits or a direct local branch, including packed refs.
        var head = ReadRef(Path.Combine(metadata, "HEAD"));
        if (!head.StartsWith("ref: refs/heads/", StringComparison.Ordinal))
        {
            ValidateOid(head);
            return null;
        }
        CheckDirectRef(metadata, head[5..]);
        return head["ref: refs/heads/".Length..];
    }

    private static void CheckDirectRef(string metadata, string reference)
    {
        var current = metadata;
        var parts = reference.Split('/');
        for (int i = 0; i < parts.Length; i++)
        {
            var part = parts[i];
            if (part.Length == 0 || part.StartsWith('.') || part.EndsWith('.') || part.EndsWith(' ') ||
                part.Contains('\\') || part.Contains(':') || part.Any(char.IsControl))
                throw new InvalidDataException();
            current = Path.Combine(current, part);
            if (new FileInfo(current).LinkTarget != null) throw new InvalidDataException();
            if (!Path.Exists(current)) break;
            if (i + 1 == parts.Length) ValidateOid(ReadRef(current));
            else DirectoryOnly(current);
        }
    }

    private static string ReadRef(string path)
    {
        var file = new FileInfo(path);
        if ((file.Attributes & (FileAttributes.Directory | FileAttributes.ReparsePoint)) != 0 ||
            file.Length > 4096) throw new InvalidDataException();
        return File.ReadAllText(path).TrimEnd('\r', '\n');
    }

    private static void ValidateOid(string value)
    {
        if (value.Length is not (40 or 64) || !value.All(char.IsAsciiHexDigitLower))
            throw new InvalidDataException();
    }

    public string ReadHead(string root) => ReadReference(root).HeadSha;

    public CommitReference ReadReference(string root) => Resolve(root, null);

    public string BranchTip(string root, string name)
    {
        if (!GitRef.Valid(name)) throw new InvalidDataException();
        return Resolve(root, "refs/heads/" + name).HeadSha;
    }

    private static CommitReference Resolve(string root, string? reference)
    {
        if (OperatingSystem.IsWindows() &&
            (root[2..].Contains(':') || new DriveInfo(root[..3]).DriveType != DriveType.Fixed))
            throw new InvalidDataException();
        foreach (var part in Ancestors(new DirectoryInfo(root)).Reverse()) DirectoryOnly(part);
        var metadata = Path.Combine(root, ".git");
        DirectoryOnly(metadata);
        DirectoryOnly(Path.Combine(metadata, "objects"));
        DirectoryOnly(Path.Combine(metadata, "refs"));
        var branch = CheckMetadata(metadata);
        foreach (var item in new[] { "commondir", "objects/info/alternates" })
            if (Path.Exists(Path.Combine(metadata, item))) throw new InvalidDataException();

        if (reference != null) CheckDirectRef(metadata, reference);
        var sha = reference == null
            ? Git(metadata, "rev-parse", "--verify", "--quiet", "HEAD^{commit}")
            : Git(metadata, "show-ref", "--verify", "--hash", reference);
        ValidateOid(sha);
        if (reference != null)
        {
            CheckDirectRef(metadata, reference);
            if (Git(metadata, "cat-file", "-t", sha) != "commit") throw new InvalidDataException();
        }
        if (branch != CheckMetadata(metadata)) throw new InvalidDataException();
        return new(sha, branch);
    }

    private static string Git(string metadata, params string[] args)
    {
        var start = new ProcessStartInfo("git")
        {
            UseShellExecute = false, CreateNoWindow = true,
            RedirectStandardInput = true, RedirectStandardOutput = true, RedirectStandardError = true,
            ArgumentList = { "--no-replace-objects", "--git-dir", metadata,
                "-c", "core.fsmonitor=false", "-c", "core.hooksPath=" }
        };
        foreach (var arg in args) start.ArgumentList.Add(arg);
        start.Environment.Clear();
        foreach (var key in new[] { "PATH", "SystemRoot", "WINDIR" })
            if (Environment.GetEnvironmentVariable(key) is string value) start.Environment[key] = value;
        start.Environment["GIT_CONFIG_NOSYSTEM"] = "1";
        start.Environment["GIT_CONFIG_GLOBAL"] = OperatingSystem.IsWindows() ? "NUL" : "/dev/null";
        start.Environment["GIT_NO_LAZY_FETCH"] = "1";
        start.Environment["GIT_ALLOW_PROTOCOL"] = "";
        start.Environment["GIT_TERMINAL_PROMPT"] = "0";
        using var git = Process.Start(start) ?? throw new InvalidDataException();
        git.StandardInput.Close();
        if (!git.WaitForExit(5000))
        {
            git.Kill(true);
            throw new InvalidDataException();
        }
        if (git.ExitCode != 0) throw new InvalidDataException();
        return git.StandardOutput.ReadToEnd().TrimEnd('\r', '\n');
    }

    private static IEnumerable<string> Ancestors(DirectoryInfo dir)
    {
        for (DirectoryInfo? step = dir; step != null; step = step.Parent) yield return step.FullName;
    }
}
