using System.Text.Json;
using CodeReviewStudio.Backend.Services;
using CodeReviewStudio.Backend.Storage;

namespace CodeReviewStudio.Backend.Protocol;

public sealed record JsonRpcRequest(string Jsonrpc, JsonElement? Id, string Method, JsonElement? Params);
public sealed record JsonRpcError(int Code, string Message);
public sealed record JsonRpcResponse(string Jsonrpc, object? Id, object? Result = null, JsonRpcError? Error = null);

public sealed class JsonRpcRouter
{
    private readonly SqliteStore _store;
    private readonly GitCliService _git;
    private readonly ProviderGateway _providers;

    public JsonRpcRouter(SqliteStore store, GitCliService git, ProviderGateway providers)
    {
        _store = store;
        _git = git;
        _providers = providers;
    }

    public async Task<JsonRpcResponse> HandleLineAsync(string rawJson)
    {
        JsonRpcRequest? req;
        try
        {
            req = JsonSerializer.Deserialize<JsonRpcRequest>(
                rawJson,
                new JsonSerializerOptions { PropertyNameCaseInsensitive = true }
            );
        }
        catch (Exception ex)
        {
            return new JsonRpcResponse("2.0", null, Error: new JsonRpcError(-32700, $"Parse error: {ex.Message}"));
        }

        if (req is null || string.IsNullOrWhiteSpace(req.Method))
        {
            return new JsonRpcResponse("2.0", null, Error: new JsonRpcError(-32600, "Invalid JSON-RPC 2.0 request"));
        }

        object? id = req.Id?.ValueKind switch
        {
            JsonValueKind.Number => req.Id.Value.GetInt64(),
            JsonValueKind.String => req.Id.Value.GetString(),
            _ => null
        };

        try
        {
            object? result = req.Method switch
            {
                "system.health" => new
                {
                    status = "ok",
                    runtime = "dotnet-10",
                    dbPath = _store.DbPath,
                    migrationsApplied = _store.GetAppliedMigrationsCount()
                },
                "projects.list" => _store.ListProjects(),
                "projects.importLocal" => await ImportLocalProjectAsync(req.Params),
                "git.inspect" => await InspectGitAsync(req.Params),
                "providers.testConnection" => await TestProviderAsync(req.Params),
                "jobs.list" => _store.ListJobs(),
                _ => throw new KeyNotFoundException($"Unknown RPC method '{req.Method}'")
            };

            return new JsonRpcResponse("2.0", id, Result: result);
        }
        catch (KeyNotFoundException ex)
        {
            return new JsonRpcResponse("2.0", id, Error: new JsonRpcError(-32601, ex.Message));
        }
        catch (ArgumentException ex)
        {
            return new JsonRpcResponse("2.0", id, Error: new JsonRpcError(-32602, ex.Message));
        }
        catch (Exception ex)
        {
            return new JsonRpcResponse("2.0", id, Error: new JsonRpcError(-32000, ex.Message));
        }
    }

    private async Task<object> ImportLocalProjectAsync(JsonElement? p)
    {
        var repoPath = p?.TryGetProperty("repoPath", out var rp) == true ? rp.GetString() : null;
        if (string.IsNullOrWhiteSpace(repoPath))
        {
            throw new ArgumentException("repoPath is required.");
        }

        var meta = await _git.InspectRepositoryAsync(repoPath);
        var projectId = $"proj-{Guid.NewGuid():N}"[..16];
        _store.UpsertProject(projectId, meta.Name, meta.FullName, meta.RepoPath, meta.CurrentBranch, meta.HeadCommit);
        return new { id = projectId, meta.Name, meta.CurrentBranch, meta.HeadCommit, meta.RepoPath };
    }

    private async Task<object> InspectGitAsync(JsonElement? p)
    {
        var repoPath = p?.TryGetProperty("repoPath", out var rp) == true ? rp.GetString() : null;
        if (string.IsNullOrWhiteSpace(repoPath))
        {
            throw new ArgumentException("repoPath is required.");
        }
        return await _git.InspectRepositoryAsync(repoPath);
    }

    private async Task<object> TestProviderAsync(JsonElement? p)
    {
        var providerId = p?.TryGetProperty("providerId", out var idEl) == true ? idEl.GetString() ?? "" : "";
        var endpointUrl = p?.TryGetProperty("endpointUrl", out var epEl) == true ? epEl.GetString() ?? "" : "";
        var apiKey = p?.TryGetProperty("apiKey", out var keyEl) == true ? keyEl.GetString() ?? "" : "";
        return await _providers.TestConnectionAsync(providerId, endpointUrl, apiKey);
    }
}
