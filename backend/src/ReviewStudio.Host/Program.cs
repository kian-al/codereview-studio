using ReviewStudio.Application;
using ReviewStudio.Infrastructure;
using Microsoft.Data.Sqlite;
using System.Text.Json;

if (args is not ["--data-dir", var directory] || !Path.IsPathFullyQualified(directory))
    return 2;
try
{
    using var db = WorkspaceStore.Open(directory);
    using var input = Console.OpenStandardInput();
    using var output = Console.OpenStandardOutput();
    return new Session(db, directory, output).Run(input) ? 0 : 3;
}
catch (StorageRefusedException failure)
{
    Console.Error.WriteLine($"Storage preflight: {failure.Issue}");
    return 1;
}
catch (Exception)
{
    Console.Error.WriteLine("Verification host failed.");
    return 1;
}

sealed class Session(SqliteConnection db, string directory, Stream output)
{
    private readonly LocalProjects projects = new(new CommitProbe(), new ProjectCatalog(db));
    private readonly Workspace workspace = new(new ProjectCatalog(db), new GitRuntimeProbe());
    private int limit = 16 * 1024 * 1024;
    private bool ready;
    private bool done;

    private readonly object gate = new();
    private readonly Dictionary<long, (CancellationTokenSource Stop, Task Worker)> pending = new();
    private readonly SemaphoreSlim writer = new(1, 1);
    private sealed record StatusRequest(int MinimumLaunchCount, int TimeoutMs);
    private sealed record Status(string sqliteVersion, long schemaVersion, long launchCount);

    private int Drain()
    {
        Task[] workers;
        lock (gate)
        {
            workers = pending.Values.Select(x => x.Worker).ToArray();
            foreach (var job in pending.Values.ToArray()) job.Stop.Cancel();
        }
        Task.WaitAll(workers);
        return workers.Length;
    }

    private void Start(long id, StatusRequest request)
    {
        lock (gate)
        {
            if (pending.Count >= 4) { Error(id, -32003, "Busy"); return; }
            var stop = new CancellationTokenSource();
            var connectionString = db.ConnectionString;
            var worker = Task.Run(async () =>
            {
                using var deadline = new CancellationTokenSource(request.TimeoutMs);
                using var linked = CancellationTokenSource.CreateLinkedTokenSource(stop.Token, deadline.Token);
                Status? status = null;
                try
                {
                    using var reader = new SqliteConnection(connectionString);
                    reader.Open();
                    using var query = reader.CreateCommand();
                    query.CommandText = "SELECT sqlite_version(), (SELECT schema_version FROM pragma_schema_version), launches FROM startup WHERE id=1";
                    while (true)
                    {
                        linked.Token.ThrowIfCancellationRequested();
                        using (var row = query.ExecuteReader())
                        {
                            if (!row.Read()) break;
                            if (row.GetInt64(2) >= request.MinimumLaunchCount)
                            {
                                status = new(row.GetString(0), row.GetInt64(1), row.GetInt64(2));
                                break;
                            }
                        }
                        await Task.Delay(100, linked.Token);
                    }
                }
                catch (OperationCanceledException) when (linked.IsCancellationRequested) { }
                catch (SqliteException) { status = null; }
                finally
                {
                    lock (gate)
                    {
                        pending.Remove(id);
                        bool cancelled = stop.IsCancellationRequested;
                        stop.Dispose();
                        if (cancelled) Error(id, -32800, "Request cancelled");
                        else if (deadline.IsCancellationRequested) Error(id, -32098, "Request timeout");
                        else if (status is null) Error(id, -32603, "Storage failure");
                        else Write(new { jsonrpc = "2.0", id, result = status });
                    }
                }
            });
            pending.Add(id, (stop, worker));
        }
    }

    public bool Run(Stream input)
    {
        try { return ReadFrames(input); }
        finally { Drain(); }
    }

    private bool ReadFrames(Stream input)
    {
        var buffer = new byte[8192];
        using var frame = new MemoryStream();
        bool overflow = false;
        int count;
        while ((count = input.Read(buffer)) > 0)
        {
            for (int i = 0; i < count; i++)
            {
                if (buffer[i] != '\n')
                {
                    if (frame.Length < limit) frame.WriteByte(buffer[i]);
                    else overflow = true;
                    continue;
                }
                if (overflow) Error(null, -32600, "Frame too large");
                else Dispatch(frame.GetBuffer().AsMemory(0, (int)frame.Length));
                if (done) return true;
                overflow = false;
                frame.SetLength(0);
            }
        }
        return false; // EOF without an acknowledged checkpoint
    }

    private void Write(object value)
    {
        var bytes = JsonSerializer.SerializeToUtf8Bytes(value);
        if (bytes.Length > limit) throw new InvalidDataException();
        writer.Wait();
        try
        {
            output.Write(bytes);
            output.WriteByte(10);
            output.Flush();
        }
        finally { writer.Release(); }
    }

    private void Error(long? id, int code, string message) =>
        Write(new { jsonrpc = "2.0", id, error = new { code, message } });

    private static bool Shape(JsonElement value, params string[] names) =>
        value.ValueKind == JsonValueKind.Object &&
        value.EnumerateObject().Count() == names.Length &&
        names.All(n => value.TryGetProperty(n, out _));

    private void Dispatch(ReadOnlyMemory<byte> frame)
    {
        long? id = null;
        try
        {
            _ = new System.Text.UTF8Encoding(false, true).GetCharCount(frame.Span);
            using var doc = JsonDocument.Parse(frame, new JsonDocumentOptions { MaxDepth = 32 });
            var r = doc.RootElement;
            if (!Shape(r, "jsonrpc", "id", "method", "params") ||
                r.GetProperty("jsonrpc").GetString() != "2.0" ||
                !r.GetProperty("id").TryGetInt64(out long key) || key < 1 || key > 9007199254740991 ||
                r.GetProperty("method").GetString() is not string method)
            {
                Error(null, -32600, "Invalid Request");
                return;
            }
            lock (gate)
            {
                if (pending.ContainsKey(key)) { Error(null, -32600, "Duplicate request"); return; }
            }
            id = key;
            var p = r.GetProperty("params");
            void Reply(object result) => Write(new { jsonrpc = "2.0", id, result });
            if (method == "system.initialize")
            {
                if (ready || !Shape(p, "protocolVersion", "clientVersion", "maxFrameBytes") ||
                    p.GetProperty("protocolVersion").GetString() != "1.0" ||
                    string.IsNullOrEmpty(p.GetProperty("clientVersion").GetString()) ||
                    !p.GetProperty("maxFrameBytes").TryGetInt32(out int requested) || requested < 4096)
                {
                    Error(id, -32602, "Invalid initialization");
                    return;
                }
                limit = Math.Min(requested, limit);
                Reply(new { protocolVersion = "1.0", backendVersion = "0.1.0", maxFrameBytes = limit,
                    workspace.Runtime.gitAvailable, workspace.Runtime.gitVersion, appDataDir = directory,
                    osCredentialBackend = "unavailable", capabilities = new[] { "system.health", "system.shutdown", "storage.status", "system.cancel", "projects.inspect", "projects.register", "projects.list", "workspace.bootstrap", "settings.update", "projects.updateInstructions", "git.inspect", "projects.updateBranch" } });
                ready = true;
                return;
            }
            if (!ready) { Error(id, -32001, "Initialize first"); return; }
            using var sql = db.CreateCommand();
            switch (method)
            {
                case "projects.updateBranch" when Shape(p, "projectId", "branch") &&
                    p.GetProperty("projectId").TryGetGuid(out var branchId) &&
                    p.GetProperty("branch").GetString() is string targetBranch:
                    Reply(projects.UpdateBranch(branchId, targetBranch, new BranchStore(db)));
                    break;
                case "git.inspect" when Shape(p, "projectId") &&
                    p.GetProperty("projectId").TryGetGuid(out var registeredId):
                    Reply(projects.InspectRegistered(registeredId));
                    break;
                case "workspace.bootstrap" when Shape(p) || Shape(p, "cursor") ||
                    Shape(p, "limit") || Shape(p, "cursor", "limit"):
                    string? cursor = null;
                    if (p.TryGetProperty("cursor", out var token))
                        cursor = token.GetString() ?? throw new InvalidDataException();
                    int pageSize = p.TryGetProperty("limit", out var size) ? size.GetInt32() : 50;
                    var page = workspace.Bootstrap(cursor, pageSize);
                    if (JsonSerializer.SerializeToUtf8Bytes(page).Length + 64 >= Math.Min(limit, 2 * 1024 * 1024))
                        Error(id, -32003, "Response too large");
                    else Reply(page);
                    break;
                case "settings.update" when Shape(p, "tokenBudget", "maxConcurrency"):
                    Reply(workspace.SaveSettings(new(p.GetProperty("tokenBudget").GetInt32(),
                        p.GetProperty("maxConcurrency").GetInt32())));
                    break;
                case "projects.updateInstructions" when Shape(p, "projectId", "instructions") &&
                    p.GetProperty("projectId").TryGetGuid(out var projectId) &&
                    p.GetProperty("instructions").GetString() is string instructions:
                    var change = new ProjectInstructions(projectId, instructions);
                    if (JsonSerializer.SerializeToUtf8Bytes(change).Length + 64 > limit)
                        Error(id, -32602, "Instructions exceed negotiated frame");
                    else Reply(workspace.SaveInstructions(change));
                    break;
                case "projects.updateBranch" or "git.inspect" or "workspace.bootstrap" or "settings.update" or "projects.updateInstructions":
                    Error(id, -32602, "Invalid params");
                    break;
                case "projects.inspect" when Shape(p, "repoPath") &&
                    p.GetProperty("repoPath").GetString() is string path:
                    Reply(projects.Inspect(path));
                    break;
                case "projects.register" when Shape(p, "repoPath", "headSha", "description") &&
                    p.GetProperty("repoPath").GetString() is string root &&
                    p.GetProperty("headSha").GetString() is string expected &&
                    p.GetProperty("description").GetString() is string description:
                    Reply(projects.Register(root, expected, description));
                    break;
                case "projects.list" when Shape(p):
                    var result = new { projects = projects.List() };
                    if (JsonSerializer.SerializeToUtf8Bytes(result).Length + 64 > limit)
                        Error(id, -32003, "Response too large");
                    else Reply(result);
                    break;
                case "projects.inspect" or "projects.register" or "projects.list":
                    Error(id, -32602, "Invalid params");
                    break;
                case "storage.status" when Shape(p):
                    Start(key, new(1, 30000));
                    break;
                case "storage.status" when Shape(p, "minimumLaunchCount", "timeoutMs") &&
                    p.GetProperty("minimumLaunchCount").TryGetInt32(out int minimum) && minimum > 0 &&
                    p.GetProperty("timeoutMs").TryGetInt32(out int timeout) && timeout is >= 1 and <= 30000:
                    Start(key, new(minimum, timeout));
                    break;
                case "system.cancel" when Shape(p, "requestId") &&
                    p.GetProperty("requestId").TryGetInt64(out long target) && target is >= 1 and <= 9007199254740991:
                    lock (gate)
                    {
                        bool cancelled = pending.TryGetValue(target, out var job) && !job.Stop.IsCancellationRequested;
                        if (cancelled) job.Stop.Cancel();
                        Reply(new { cancelled });
                    }
                    break;
                case "system.health" when Shape(p):
                    sql.CommandText = "SELECT launches FROM startup WHERE id=1";
                    Reply(new { ok = true, launchCount = (long)sql.ExecuteScalar()!, workspace.Runtime.gitAvailable,
                        workspace.Runtime.gitVersion, protocolVersion = "1.0",
                        guidance = workspace.Runtime.gitAvailable ? "" : "Install Git and restart the desktop" });
                    break;
                case "system.shutdown" when Shape(p) || (Shape(p, "timeoutMs") &&
                    p.GetProperty("timeoutMs").TryGetInt32(out var ms) && ms == 3000):
                    int cancelledJobs = Drain();
                    sql.CommandText = "PRAGMA wal_checkpoint(TRUNCATE)";
                    if ((long)sql.ExecuteScalar()! != 0) { Error(id, -32603, "Checkpoint busy"); return; }
                    Reply(new { ok = true, walCheckpointed = true, cancelledJobs });
                    done = true;
                    break;
                case "system.health" or "system.shutdown" or "system.cancel" or "storage.status":
                    Error(id, -32602, "Invalid params");
                    break;
                default:
                    Error(id, -32601, "Method not found");
                    break;
            }
        }
        catch (Exception ex) when (ex is JsonException or System.Text.DecoderFallbackException)
        { Error(null, -32700, "Parse error"); }
        catch (Exception ex) when (ex is IOException or InvalidDataException or UnauthorizedAccessException or ArgumentException or System.ComponentModel.Win32Exception or FormatException)
        { Error(id, -32602, "Project unavailable"); }
        catch (InvalidOperationException)
        { Error(id, id.HasValue ? -32602 : -32600, "Invalid request"); }
        catch (KeyNotFoundException)
        { Error(id, -32001, "Project not found"); }
        catch (SqliteException)
        { Error(id, -32603, "Storage failure"); }
    }
}
