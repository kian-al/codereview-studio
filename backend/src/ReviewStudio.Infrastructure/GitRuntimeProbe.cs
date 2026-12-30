using System.Diagnostics;
using ReviewStudio.Application;

namespace ReviewStudio.Infrastructure;

public sealed class GitRuntimeProbe : IGitRuntimeProbe
{
    public GitRuntime Read()
    {
        var unavailable = new GitRuntime(false, null);
        var start = new ProcessStartInfo("git")
        {
            UseShellExecute = false, CreateNoWindow = true,
            RedirectStandardInput = true, RedirectStandardOutput = true, RedirectStandardError = true,
            ArgumentList = { "--version" }
        };
        start.Environment.Clear();
        foreach (var key in new[] { "PATH", "SystemRoot", "WINDIR" })
            if (Environment.GetEnvironmentVariable(key) is string value) start.Environment[key] = value;
        start.Environment["GIT_CONFIG_NOSYSTEM"] = "1";
        start.Environment["GIT_CONFIG_GLOBAL"] = OperatingSystem.IsWindows() ? "NUL" : "/dev/null";
        start.Environment["GIT_ALLOW_PROTOCOL"] = "";
        start.Environment["GIT_TERMINAL_PROMPT"] = "0";
        try
        {
            using var git = Process.Start(start);
            if (git == null) return unavailable;
            git.StandardInput.Close();
            if (!git.WaitForExit(3000))
            {
                git.Kill(true);
                return unavailable;
            }
            if (git.ExitCode != 0) return unavailable;
            var text = git.StandardOutput.ReadLine();
            const string prefix = "git version ";
            if (text == null || !text.StartsWith(prefix, StringComparison.Ordinal)) return unavailable;
            var parts = text[prefix.Length..].Split('.', ' ');
            if (parts.Length < 3 || parts.Take(3).Any(p => p.Length is 0 or > 4 || !p.All(char.IsAsciiDigit)))
                return unavailable;
            return new(true, string.Join(".", parts.Take(3)));
        }
        catch (Exception ex) when (ex is IOException or InvalidOperationException or
            UnauthorizedAccessException or System.ComponentModel.Win32Exception)
        {
            return unavailable;
        }
    }
}
