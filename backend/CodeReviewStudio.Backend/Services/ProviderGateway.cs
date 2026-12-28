using System.Diagnostics;
using System.Net.Http.Headers;

namespace CodeReviewStudio.Backend.Services;

public sealed class ProviderGateway
{
    private readonly HttpClient _http;
    private static readonly HashSet<string> CloudAllowlist = new(StringComparer.OrdinalIgnoreCase)
    {
        "api.openai.com",
        "api.anthropic.com",
        "generativelanguage.googleapis.com"
    };

    public ProviderGateway(HttpClient http)
    {
        _http = http;
    }

    public async Task<object> TestConnectionAsync(string providerId, string endpointUrl, string apiKey)
    {
        if (!Uri.TryCreate(endpointUrl, UriKind.Absolute, out var uri) ||
            (uri.Scheme != Uri.UriSchemeHttp && uri.Scheme != Uri.UriSchemeHttps))
        {
            return new { ok = false, message = "Invalid endpoint URL scheme." };
        }

        var isLocal = providerId is "ollama" or "openai-compatible";
        if (!isLocal && !CloudAllowlist.Contains(uri.Host))
        {
            return new { ok = false, message = $"Endpoint host '{uri.Host}' is not allowlisted for provider '{providerId}'." };
        }

        var sw = Stopwatch.StartNew();
        using var req = new HttpRequestMessage(HttpMethod.Get, providerId == "ollama"
            ? new Uri(uri, "/api/tags")
            : new Uri(uri, "/v1/models"));

        if (!string.IsNullOrWhiteSpace(apiKey))
        {
            if (providerId == "anthropic")
            {
                req.Headers.Add("x-api-key", apiKey);
                req.Headers.Add("anthropic-version", "2023-06-01");
            }
            else
            {
                req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", apiKey);
            }
        }

        try
        {
            using var res = await _http.SendAsync(req);
            sw.Stop();
            return new
            {
                ok = res.IsSuccessStatusCode,
                latencyMs = (int)sw.ElapsedMilliseconds,
                message = res.IsSuccessStatusCode
                    ? $"Connected to {providerId} ({(int)res.StatusCode})"
                    : $"Provider returned HTTP {(int)res.StatusCode}"
            };
        }
        catch (Exception ex)
        {
            sw.Stop();
            return new { ok = false, latencyMs = (int)sw.ElapsedMilliseconds, message = ex.Message };
        }
    }
}
