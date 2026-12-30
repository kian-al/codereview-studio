namespace ReviewStudio.Domain;

public sealed record Endpoint
{
    public string Provider { get; }
    public string Identity { get; }

    private Endpoint(string provider, string origin)
    {
        Provider = provider;
        Identity = provider + "|" + origin;
    }

    // Only fixed origins can be granted here. Custom endpoints need their own validated identity.
    public static Endpoint Resolve(string provider) => provider switch
    {
        "openai" => new(provider, "https://api.openai.com"),
        "anthropic" => new(provider, "https://api.anthropic.com"),
        _ => throw new ArgumentException("Unsupported provider.")
    };
}

public readonly record struct Permissions(bool Diff, bool Memory);
