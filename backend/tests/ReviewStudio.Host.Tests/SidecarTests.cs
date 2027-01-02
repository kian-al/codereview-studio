using System.Diagnostics;
using System.Text.Json;
using Xunit;

public sealed class SidecarTests : IDisposable
{
    private readonly DirectoryInfo dir = Directory.CreateTempSubdirectory("crs-");
    public void Dispose()
    {
        // Git marks loose objects read-only on Windows.
        if (OperatingSystem.IsWindows())
            foreach (var file in dir.EnumerateFiles("*", new EnumerationOptions
                     { RecurseSubdirectories = true, AttributesToSkip = FileAttributes.ReparsePoint }))
                if (file.IsReadOnly) file.IsReadOnly = false;
        dir.Delete(true);
    }

    private const string Init = """{"jsonrpc":"2.0","id":1,"method":"system.initialize","params":{"protocolVersion":"1.0","clientVersion":"test","maxFrameBytes":4096}}""";
    private const string Health = """{"jsonrpc":"2.0","id":2,"method":"system.health","params":{}}""";
    private const string Stop = """{"jsonrpc":"2.0","id":3,"method":"system.shutdown","params":{}}""";

    private async Task<JsonElement[]> Exchange(params string[] frames)
    {
        using var process = Process.Start(new ProcessStartInfo("dotnet")
        {
            ArgumentList = { Path.Combine(AppContext.BaseDirectory, "codereview-backend.dll"), "--data-dir", dir.FullName },
            RedirectStandardInput = true, RedirectStandardOutput = true, UseShellExecute = false
        })!;
        using var deadline = new CancellationTokenSource(TimeSpan.FromSeconds(15));
        try
        {
            var output = process.StandardOutput.ReadToEndAsync(deadline.Token);
            await process.StandardInput.WriteAsync((string.Join('\n', frames) + "\n").AsMemory(), deadline.Token);
            await process.StandardInput.FlushAsync(deadline.Token);
            await process.WaitForExitAsync(deadline.Token);
            Assert.Equal(0, process.ExitCode);
            var text = await output;
            Assert.EndsWith("\n", text);
            Assert.DoesNotContain("\r", text);
            var replies = text[..^1].Split('\n').Select(line => JsonSerializer.Deserialize<JsonElement>(line)).ToArray();
            Assert.Equal(frames.Length, replies.Length);
            foreach (var reply in replies)
            {
                Assert.Equal("2.0", reply.GetProperty("jsonrpc").GetString());
                Assert.True(reply.TryGetProperty("result", out _) ^ reply.TryGetProperty("error", out _));
            }
            return replies;
        }
        finally { if (!process.HasExited) process.Kill(); }
    }

    [Fact]
    public async Task RegisterOnlyConfirmedCommitAndRestoreSettings()
    {
        var repoPath = dir.CreateSubdirectory("example repository").FullName;
        if (OperatingSystem.IsMacOS() && repoPath.StartsWith("/var/")) repoPath = "/private" + repoPath;
        void Git(params string[] args)
        {
            var start = new ProcessStartInfo("git")
            {
                UseShellExecute = false, WorkingDirectory = repoPath
            };
            foreach (var arg in args) start.ArgumentList.Add(arg);
            using var git = Process.Start(start)!;
            Assert.True(git.WaitForExit(5000));
            Assert.Equal(0, git.ExitCode);
        }
        static string Request(string method, object parameters) => JsonSerializer.Serialize(
            new { jsonrpc = "2.0", id = 4, method, @params = parameters });
        var inspect = Request("projects.inspect", new { repoPath });
        var list = Request("projects.list", new { });
        var rejected = await Exchange(Init, inspect, Stop);
        Assert.True(rejected[1].TryGetProperty("error", out _));
        Git("init", "--quiet", "-b", "main");
        void Commit() => Git("-c", "user.name=Fixture", "-c", "user.email=fixture@example.invalid",
            "-c", "core.hooksPath=", "commit", "--quiet", "--no-gpg-sign", "--allow-empty", "-m", "fixture");
        Commit();
        var preview = await Exchange(Init, inspect, Stop);
        string Register(JsonElement[] messages, string description) => Request("projects.register",
            new { repoPath, headSha = messages[1].GetProperty("result").GetProperty("headSha").GetString(), description });
        Commit();
        var changed = await Exchange(Init, Register(preview, "stale"), list, Stop);
        Assert.True(changed[1].TryGetProperty("error", out _));
        Assert.Empty(changed[2].GetProperty("result").GetProperty("projects").EnumerateArray());
        var current = await Exchange(Init, inspect, Stop);
        // Each Exchange starts a fresh process. Registration screens the description first.
        var coldDenied = await Exchange(Init, Register(current, "Authorization: Bearer synthetic-value"), list, Stop);
        Assert.True(coldDenied[1].TryGetProperty("error", out _));
        Assert.Empty(coldDenied[2].GetProperty("result").GetProperty("projects").EnumerateArray());
        var coldAllowed = await Exchange(Init, Register(current, "Review locally"), Stop);
        Assert.Equal("Review locally", coldAllowed[1].GetProperty("result").GetProperty("description").GetString());
        var saved = await Exchange(Init, Register(current, "initial"), Register(current, "updated"),
            Register(current, "password=fixture"), Register(current, new string('x', 257)), Stop);
        Assert.True(saved[3].TryGetProperty("error", out _));
        Assert.True(saved[4].TryGetProperty("error", out _));
        var restarted = await Exchange(Init, list, Stop);
        var project = Assert.Single(restarted[1].GetProperty("result").GetProperty("projects").EnumerateArray());
        Assert.Equal(saved[1].GetProperty("result").GetProperty("projectId").GetGuid(), project.GetProperty("projectId").GetGuid());
        Assert.Equal("updated", project.GetProperty("description").GetString());
        Assert.Equal("example repository", project.GetProperty("name").GetString());
        Assert.False(project.TryGetProperty("repoPath", out _));

        var projectId = project.GetProperty("projectId").GetGuid();
        Git("branch", "review/base", "HEAD~1");
        string Change(string branch) => Request("projects.updateBranch", new { projectId, branch });
        var selected = await Exchange(Init, Change("review/base"), Change("missing"), Change("../main"),
            Change("--help"), Change("HEAD"), Change("main~1"),
            Request("projects.updateBranch", new { projectId, branch = "main", repoPath }),
            Request("projects.updateBranch", new { projectId = Guid.CreateVersion7(), branch = "main" }), Stop);
        Assert.Equal(preview[1].GetProperty("result").GetProperty("headSha").GetString(),
            selected[1].GetProperty("result").GetProperty("headSha").GetString());
        foreach (var invalid in selected[2..8])
            Assert.Equal(-32602, invalid.GetProperty("error").GetProperty("code").GetInt32());
        Assert.Equal(-32001, selected[8].GetProperty("error").GetProperty("code").GetInt32());
        var restored = await Exchange(Init, Request("workspace.bootstrap", new { }), Stop);
        Assert.Equal("review/base", restored[1].GetProperty("result").GetProperty("summaries")[0]
            .GetProperty("targetBranch").GetString());
        var query = Request("git.inspect", new { projectId });
        string Resolve(string branch) => Request("git.resolveBranch", new { projectId, branch });
        var probes = await Exchange(Init, Resolve("main"), Resolve("../main"), Resolve("missing"),
            Request("git.resolveBranch", new { projectId, branch = "main", repoPath }), query, Stop);
        Assert.Equal(project.GetProperty("headSha").GetString(), probes[1].GetProperty("result").GetProperty("headSha").GetString());
        foreach (var invalidProbe in probes[2..5])
            Assert.Equal(-32602, invalidProbe.GetProperty("error").GetProperty("code").GetInt32());
        Assert.Equal("review/base", probes[5].GetProperty("result").GetProperty("targetBranch").GetString());
        var inspected = await Exchange(Init, query,
            Request("git.inspect", new { projectId = Guid.CreateVersion7() }),
            Request("git.inspect", new { projectId, repoPath }), Stop);
        var unchanged = await Exchange(Init, Request("workspace.bootstrap", new { }), Stop);
        Assert.Equal(restored[1].GetProperty("result").GetProperty("revision").GetString(),
            unchanged[1].GetProperty("result").GetProperty("revision").GetString());
        var metadata = inspected[1].GetProperty("result");
        Assert.Equal(6, metadata.EnumerateObject().Count());
        Assert.Equal("review/base", metadata.GetProperty("targetBranch").GetString());
        Assert.Equal(selected[1].GetProperty("result").GetProperty("headSha").GetString(),
            metadata.GetProperty("targetSha").GetString());
        Assert.Equal("main", metadata.GetProperty("branch").GetString());
        Assert.Equal(projectId, metadata.GetProperty("projectId").GetGuid());
        Assert.False(metadata.GetProperty("changed").GetBoolean());
        Assert.Equal(-32001, inspected[2].GetProperty("error").GetProperty("code").GetInt32());
        Assert.Equal(-32602, inspected[3].GetProperty("error").GetProperty("code").GetInt32());
        Commit();
        Git("update-ref", "--no-deref", "HEAD", "HEAD");
        var fresh = await Exchange(Init, query, list, Stop);
        var detached = fresh[1].GetProperty("result");
        Assert.Null(detached.GetProperty("branch").GetString());
        Assert.True(detached.GetProperty("changed").GetBoolean());
        Assert.NotEqual(metadata.GetProperty("headSha").GetString(), detached.GetProperty("headSha").GetString());
        Assert.Equal(project.GetRawText(), fresh[2].GetProperty("result").GetProperty("projects")[0].GetRawText());
        Git("branch", "-f", "review/base", "HEAD");
        var moved = await Exchange(Init, query, Stop);
        Assert.Equal(detached.GetProperty("headSha").GetString(), moved[1].GetProperty("result").GetProperty("targetSha").GetString());
        Git("branch", "-D", "review/base");
        var unavailable = await Exchange(Init, query, Stop);
        Assert.Equal(JsonValueKind.Null, unavailable[1].GetProperty("result").GetProperty("targetSha").ValueKind);
        Assert.Equal("review/base", unavailable[1].GetProperty("result").GetProperty("targetBranch").GetString());
        Git("branch", "ghp_fixture_only_");
        Git("symbolic-ref", "HEAD", "refs/heads/ghp_fixture_only_");
        var withheld = await Exchange(Init, query, Stop);
        Assert.Equal(-32602, withheld[1].GetProperty("error").GetProperty("code").GetInt32());
        Assert.DoesNotContain("fixture_only", withheld[1].GetRawText());
        Directory.Move(repoPath, Path.Combine(dir.FullName, "moved"));
        var missing = await Exchange(Init, query, Stop);
        Assert.Equal(-32602, missing[1].GetProperty("error").GetProperty("code").GetInt32());
    }

    [Fact]
    public async Task CanReachMaximumNativeLaunchCount()
    {
        await Exchange(Init, Stop);
        using var db = new Microsoft.Data.Sqlite.SqliteConnection(new Microsoft.Data.Sqlite.SqliteConnectionStringBuilder
        {
            DataSource = Path.Combine(dir.FullName, "verification.sqlite"),
            Pooling = false
        }.ToString());
        db.Open();
        using var sql = db.CreateCommand();
        sql.CommandText = "UPDATE startup SET launches=4294967294";
        Assert.Equal(1, sql.ExecuteNonQuery());
        db.Close();
        var replies = await Exchange(Init, Health, Stop);
        Assert.Equal(uint.MaxValue, replies[1].GetProperty("result").GetProperty("launchCount").GetUInt32());
    }

    [Theory]
    [InlineData("invalid")]
    [InlineData("0")]
    [InlineData("4294967295")]
    [InlineData("-1")]
    [InlineData("9223372036854775807")]
    public async Task RejectsInvalidLaunchCounterWithoutMutatingIt(string value)
    {
        await Exchange(Init, Stop);
        var settings = new Microsoft.Data.Sqlite.SqliteConnectionStringBuilder
        {
            DataSource = Path.Combine(dir.FullName, "verification.sqlite"),
            Pooling = false
        };
        using var db = new Microsoft.Data.Sqlite.SqliteConnection(settings.ToString());
        db.Open();
        using var sql = db.CreateCommand();
        sql.CommandText = "UPDATE startup SET launches=$value";
        sql.Parameters.AddWithValue("$value", value);
        Assert.Equal(1, sql.ExecuteNonQuery());
        db.Close();

        using var process = Process.Start(new ProcessStartInfo("dotnet")
        {
            ArgumentList = { Path.Combine(AppContext.BaseDirectory, "codereview-backend.dll"), "--data-dir", dir.FullName },
            RedirectStandardInput = true, RedirectStandardOutput = true, UseShellExecute = false
        })!;
        using var deadline = new CancellationTokenSource(TimeSpan.FromSeconds(15));
        try
        {
            process.StandardInput.Close();
            await process.WaitForExitAsync(deadline.Token);
            db.Open();
            sql.CommandText = "SELECT CAST(launches AS TEXT) FROM startup";
            Assert.Equal(value, sql.ExecuteScalar());
            Assert.Equal(1, process.ExitCode);
            Assert.Empty(await process.StandardOutput.ReadToEndAsync(deadline.Token));
        }
        finally { if (!process.HasExited) process.Kill(); }
    }

    [Fact]
    public async Task RejectsEofAfterInvalidShutdown()
    {
        using var process = Process.Start(new ProcessStartInfo("dotnet")
        {
            ArgumentList = { Path.Combine(AppContext.BaseDirectory, "codereview-backend.dll"), "--data-dir", dir.FullName },
            RedirectStandardInput = true, RedirectStandardOutput = true, UseShellExecute = false
        })!;
        using var deadline = new CancellationTokenSource(TimeSpan.FromSeconds(15));
        try
        {
            await process.StandardInput.WriteLineAsync(Init);
            await process.StandardInput.WriteLineAsync(Stop.Replace("{}", "null"));
            process.StandardInput.Close();
            await process.WaitForExitAsync(deadline.Token);
            Assert.Equal(3, process.ExitCode);
            var lines = (await process.StandardOutput.ReadToEndAsync(deadline.Token)).Split('\n');
            Assert.Equal(-32602, JsonSerializer.Deserialize<JsonElement>(lines[1]).GetProperty("error").GetProperty("code").GetInt32());
        }
        finally { if (!process.HasExited) process.Kill(); }
    }

    [Fact]
    public async Task PersistsAndCheckpointsAcrossRestart()
    {
        for (int i = 1; i <= 2; i++)
        {
            var replies = await Exchange(Init, Health, Stop);
            Assert.Equal(new[] { 1, 2, 3 }, replies.Select(r => r.GetProperty("id").GetInt32()));
            Assert.Equal(i, replies[1].GetProperty("result").GetProperty("launchCount").GetInt32());
            Assert.True(replies[2].GetProperty("result").GetProperty("walCheckpointed").GetBoolean());
        }
    }

    [Fact]
    public async Task RejectsInvalidInputAndResynchronizes()
    {
        var replies = await Exchange(Health, "{", Init, new string('a', 8193),
            Health.Replace("system.health", "fake-secret"), Health.Replace("2,", "2.5,"), Stop);
        Assert.Equal(new[] { -32001, -32700, -32600, -32601, -32600 },
            replies.Where(r => r.TryGetProperty("error", out _)).Select(r => r.GetProperty("error").GetProperty("code").GetInt32()));
        Assert.DoesNotContain("fake-secret", replies[4].GetRawText());
        Assert.Equal(JsonValueKind.Null, replies[5].GetProperty("id").ValueKind);
    }
    [Fact]
    public async Task RecoversCommittedCounterAfterAbruptExit()
    {
        using var process = Process.Start(new ProcessStartInfo("dotnet")
        {
            ArgumentList = { Path.Combine(AppContext.BaseDirectory, "codereview-backend.dll"), "--data-dir", dir.FullName },
            RedirectStandardInput = true, RedirectStandardOutput = true, UseShellExecute = false
        })!;
        using var deadline = new CancellationTokenSource(TimeSpan.FromSeconds(20));
        try
        {
            await process.StandardInput.WriteAsync((Init + "\n" + Health + "\n").AsMemory(), deadline.Token);
            await process.StandardInput.FlushAsync(deadline.Token);
            var first = await process.StandardOutput.ReadLineAsync(deadline.Token);
            Assert.Equal(1, JsonSerializer.Deserialize<JsonElement>(first!).GetProperty("id").GetInt32());
            var second = await process.StandardOutput.ReadLineAsync(deadline.Token);
            Assert.Equal(1, JsonSerializer.Deserialize<JsonElement>(second!).GetProperty("result").GetProperty("launchCount").GetInt32());
            Assert.False(process.HasExited);
        }
        finally
        {
            if (!process.HasExited) process.Kill();
            await process.WaitForExitAsync(deadline.Token);
        }
        var restored = await Exchange(Init, Health, Stop);
        Assert.Equal(2, restored[1].GetProperty("result").GetProperty("launchCount").GetInt32());
        Assert.True(restored[2].GetProperty("result").GetProperty("walCheckpointed").GetBoolean());
    }
    [Fact]
    public async Task ControlCallsRemainAvailableWhileWaitingForStorage()
    {
        const string wait = """{"jsonrpc":"2.0","id":9,"method":"storage.status","params":{"minimumLaunchCount":99,"timeoutMs":30000}}""";
        const string cancel = """{"jsonrpc":"2.0","id":7,"method":"system.cancel","params":{"requestId":9}}""";
        var replies = await Exchange(Init, wait, wait, Health, cancel, Stop);
        Assert.Equal(-32600, replies[1].GetProperty("error").GetProperty("code").GetInt32());
        Assert.Equal(JsonValueKind.Null, replies[1].GetProperty("id").ValueKind);
        Assert.True(replies[2].GetProperty("result").GetProperty("ok").GetBoolean());
        var ack = replies.Single(r => r.GetProperty("id").ToString() == "7");
        Assert.True(ack.GetProperty("result").GetProperty("cancelled").GetBoolean());
        var result = replies.Single(r => r.GetProperty("id").ToString() == "9");
        Assert.Equal(-32800, result.GetProperty("error").GetProperty("code").GetInt32());
    }

    [Fact]
    public async Task StorageStatusAndTimeoutAreCorrelated()
    {
        using var process = Process.Start(new ProcessStartInfo("dotnet")
        {
            ArgumentList = { Path.Combine(AppContext.BaseDirectory, "codereview-backend.dll"), "--data-dir", dir.FullName },
            RedirectStandardInput = true, RedirectStandardOutput = true, UseShellExecute = false
        })!;
        using var deadline = new CancellationTokenSource(TimeSpan.FromSeconds(20));
        try
        {
            const string wait = """{"jsonrpc":"2.0","id":9,"method":"storage.status","params":{"minimumLaunchCount":99,"timeoutMs":50}}""";
            await process.StandardInput.WriteAsync((Init + "\n" + wait + "\n" + Health.Replace("system.health", "storage.status") + "\n").AsMemory(), deadline.Token);
            await process.StandardInput.FlushAsync(deadline.Token);
            var results = new Dictionary<int, JsonElement>();
            for (int i = 0; i < 3; i++)
            {
                var response = JsonSerializer.Deserialize<JsonElement>((await process.StandardOutput.ReadLineAsync(deadline.Token))!);
                results.Add(response.GetProperty("id").GetInt32(), response);
            }
            Assert.Equal(-32098, results[9].GetProperty("error").GetProperty("code").GetInt32());
            var status = results[2].GetProperty("result");
            Assert.Equal(3, status.EnumerateObject().Count());
            Assert.Equal(1, status.GetProperty("launchCount").GetInt32());
            Assert.Equal(3, status.GetProperty("schemaVersion").GetInt32());
            Assert.NotEmpty(status.GetProperty("sqliteVersion").GetString()!);

            await process.StandardInput.WriteAsync((Stop + "\n").AsMemory(), deadline.Token);
            await process.StandardInput.FlushAsync(deadline.Token);
            var ack = JsonSerializer.Deserialize<JsonElement>((await process.StandardOutput.ReadLineAsync(deadline.Token))!);
            Assert.Equal(3, ack.GetProperty("id").GetInt32());
            Assert.True(ack.GetProperty("result").GetProperty("walCheckpointed").GetBoolean());
            await process.WaitForExitAsync(deadline.Token);
            Assert.Equal(0, process.ExitCode);
        }
        finally
        {
            if (!process.HasExited) process.Kill();
            await process.WaitForExitAsync(deadline.Token);
        }
    }
    [Fact]
    public async Task SaturatedStorageStillAcceptsShutdown()
    {
        const string wait = """{"jsonrpc":"2.0","id":9,"method":"storage.status","params":{"minimumLaunchCount":99,"timeoutMs":30000}}""";
        var requests = Enumerable.Range(5, 5).Select(id => wait.Replace(":9,", $":{id},"));
        var replies = await Exchange([Init, .. requests, Stop]);
        Assert.Equal(-32003, replies[1].GetProperty("error").GetProperty("code").GetInt32());
        Assert.Equal(4, replies[^1].GetProperty("result").GetProperty("cancelledJobs").GetInt32());
        Assert.All(replies[2..6], r => Assert.Equal(-32800, r.GetProperty("error").GetProperty("code").GetInt32()));
    }
}
