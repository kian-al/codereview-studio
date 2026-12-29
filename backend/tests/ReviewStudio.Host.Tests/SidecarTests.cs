using System.Diagnostics;
using System.Text.Json;
using Xunit;

public sealed class SidecarTests : IDisposable
{
    private readonly DirectoryInfo dir = Directory.CreateTempSubdirectory("crs-");
    public void Dispose() => dir.Delete(true);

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
}
