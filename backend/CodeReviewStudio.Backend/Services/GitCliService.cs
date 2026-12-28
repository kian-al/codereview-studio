using System.Diagnostics;

namespace CodeReviewStudio.Backend.Services;

public sealed record GitRepoMetadata(string Name, string FullName, string RepoPath, string CurrentBranch, string HeadCommit);

public sealed class GitCliService
{
    public async Task<GitRepoMetadata> InspectRepositoryAsync(string repoPath)
    {
        var fullPath = Path.GetFullPath(repoPath);
        if (!Directory.Exists(fullPath) || !Directory.Exists(Path.Combine(fullPath, ".git")))
        {
            throw new ArgumentException($"Path '{fullPath}' is not a valid local Git repository.");
        }

        var branch = (await RunGitAsync(fullPath, "rev-parse", "--abbrev-ref", "HEAD")).Trim();
        var commit = (await RunGitAsync(fullPath, "rev-parse", "--short", "HEAD")).Trim();
        var name = Path.GetFileName(fullPath.TrimEnd(Path.DirectorySeparatorChar, Path.AltDirectorySeparatorChar));

        return new GitRepoMetadata(name, $"local/{name}", fullPath, string.IsNullOrEmpty(branch) ? "main" : branch, commit);
    }

    public async Task<string> RunGitAsync(string workingDirectory, params string[] gitArgs)
    {
        var psi = new ProcessStartInfo
        {
            FileName = "git",
            WorkingDirectory = workingDirectory,
            RedirectStandardOutput = true,
            RedirectStandardError = true,
            UseShellExecute = false,
            CreateNoWindow = true
        };
        foreach (var arg in gitArgs)
        {
            psi.ArgumentList.Add(arg);
        }

        using var process = Process.Start(psi) ?? throw new InvalidOperationException("Unable to spawn git process.");
        var stdout = await process.StandardOutput.ReadToEndAsync();
        var stderr = await process.StandardError.ReadToEndAsync();
        await process.WaitForExitAsync();

        if (process.ExitCode != 0)
        {
            throw new InvalidOperationException($"git exited with code {process.ExitCode}: {stderr.Trim()}");
        }
        return stdout;
    }
}
