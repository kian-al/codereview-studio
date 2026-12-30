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

    public string ReadHead(string root)
    {
        if (OperatingSystem.IsWindows() &&
            (root[2..].Contains(':') || new DriveInfo(root[..3]).DriveType != DriveType.Fixed))
            throw new InvalidDataException();
        foreach (var part in Ancestors(new DirectoryInfo(root)).Reverse()) DirectoryOnly(part);
        var metadata = Path.Combine(root, ".git");
        DirectoryOnly(metadata);
        DirectoryOnly(Path.Combine(metadata, "objects"));
        DirectoryOnly(Path.Combine(metadata, "refs"));
        if ((File.GetAttributes(Path.Combine(metadata, "HEAD")) & (FileAttributes.ReparsePoint | FileAttributes.Directory)) != 0)
            throw new InvalidDataException();
        foreach (var item in new[] { "commondir", "objects/info/alternates" })
            if (Path.Exists(Path.Combine(metadata, item))) throw new InvalidDataException();

        // Resolve only the fixed HEAD expression. Never check out a tree, invoke hooks or fetch objects.
        var start = new ProcessStartInfo("git")
        {
            UseShellExecute = false, CreateNoWindow = true,
            RedirectStandardInput = true, RedirectStandardOutput = true, RedirectStandardError = true,
            ArgumentList = { "--no-replace-objects", "--git-dir", metadata,
                "-c", "core.fsmonitor=false", "-c", "core.hooksPath=",
                "rev-parse", "--verify", "--quiet", "HEAD^{commit}" }
        };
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
        var sha = git.StandardOutput.ReadToEnd().TrimEnd('\r', '\n');
        if (git.ExitCode != 0 || sha.Length is not (40 or 64) || !sha.All(char.IsAsciiHexDigitLower))
            throw new InvalidDataException();
        return sha;
    }

    private static IEnumerable<string> Ancestors(DirectoryInfo dir)
    {
        for (DirectoryInfo? step = dir; step != null; step = step.Parent) yield return step.FullName;
    }
}
