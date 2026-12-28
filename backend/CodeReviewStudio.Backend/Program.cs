using System.Text.Json;
using CodeReviewStudio.Backend.Protocol;
using CodeReviewStudio.Backend.Services;
using CodeReviewStudio.Backend.Storage;

var dbPath = ParseArg(args, "--db")
    ?? Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
        "CodeReviewStudio",
        "codereview.sqlite"
    );

Directory.CreateDirectory(Path.GetDirectoryName(Path.GetFullPath(dbPath))!);

using var store = new SqliteStore(dbPath);
store.ApplyMigrations();

var gitService = new GitCliService();
var providerGateway = new ProviderGateway(new HttpClient { Timeout = TimeSpan.FromSeconds(30) });
var router = new JsonRpcRouter(store, gitService, providerGateway);

var jsonOptions = new JsonSerializerOptions
{
    PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
    WriteIndented = false
};

string? line;
while ((line = await Console.In.ReadLineAsync()) is not null)
{
    if (string.IsNullOrWhiteSpace(line)) continue;
    var response = await router.HandleLineAsync(line);
    await Console.Out.WriteLineAsync(JsonSerializer.Serialize(response, jsonOptions));
    await Console.Out.FlushAsync();
}

static string? ParseArg(string[] argv, string flag)
{
    for (var i = 0; i < argv.Length - 1; i++)
    {
        if (string.Equals(argv[i], flag, StringComparison.Ordinal))
        {
            return argv[i + 1];
        }
    }
    return null;
}
