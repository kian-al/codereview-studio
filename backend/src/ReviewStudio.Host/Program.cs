using Microsoft.Data.Sqlite;
using System.Text.Json;

if (args is not ["--data-dir", var directory] || !Path.IsPathFullyQualified(directory))
    return 2;
try
{
    Directory.CreateDirectory(directory);
    var settings = new SqliteConnectionStringBuilder
    {
        DataSource = Path.Combine(directory, "verification.sqlite"),
        Pooling = false,
        DefaultTimeout = 1
    };
    using var db = new SqliteConnection(settings.ToString());
    db.Open();
    using var sql = db.CreateCommand();
    sql.CommandText = """
        PRAGMA journal_mode=WAL;
        CREATE TABLE IF NOT EXISTS startup(id INTEGER PRIMARY KEY CHECK(id=1), launches INTEGER NOT NULL);
        INSERT INTO startup VALUES(1,1) ON CONFLICT(id) DO UPDATE SET launches=launches+1;
        """;
    sql.ExecuteNonQuery();
    using var input = Console.OpenStandardInput();
    using var output = Console.OpenStandardOutput();
    return new Session(db, directory, output).Run(input) ? 0 : 3;
}
catch (Exception)
{
    Console.Error.WriteLine("Verification host failed.");
    return 1;
}

sealed class Session(SqliteConnection db, string directory, Stream output)
{
    private int limit = 16 * 1024 * 1024;
    private bool ready;
    private bool done;

    public bool Run(Stream input)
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
        output.Write(bytes);
        output.WriteByte(10);
        output.Flush();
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
                    gitAvailable = false, gitVersion = (string?)null, appDataDir = directory,
                    osCredentialBackend = "unavailable", capabilities = new[] { "system.health", "system.shutdown" } });
                ready = true;
                return;
            }
            if (!ready) { Error(id, -32001, "Initialize first"); return; }
            using var sql = db.CreateCommand();
            switch (method)
            {
                case "system.health" when Shape(p):
                    sql.CommandText = "SELECT launches FROM startup WHERE id=1";
                    Reply(new { ok = true, launchCount = (long)sql.ExecuteScalar()!, gitAvailable = false,
                        guidance = "Git disabled in verification host" });
                    break;
                case "system.shutdown" when Shape(p) || (Shape(p, "timeoutMs") &&
                    p.GetProperty("timeoutMs").TryGetInt32(out var ms) && ms == 3000):
                    sql.CommandText = "PRAGMA wal_checkpoint(TRUNCATE)";
                    if ((long)sql.ExecuteScalar()! != 0) { Error(id, -32603, "Checkpoint busy"); return; }
                    Reply(new { ok = true, walCheckpointed = true, cancelledJobs = 0 });
                    done = true;
                    break;
                case "system.health" or "system.shutdown":
                    Error(id, -32602, "Invalid params");
                    break;
                default:
                    Error(id, -32601, "Method not found");
                    break;
            }
        }
        catch (Exception ex) when (ex is JsonException or System.Text.DecoderFallbackException)
        { Error(null, -32700, "Parse error"); }
        catch (InvalidOperationException)
        { Error(id, id.HasValue ? -32602 : -32600, "Invalid request"); }
        catch (SqliteException)
        { Error(id, -32603, "Storage failure"); }
    }
}
