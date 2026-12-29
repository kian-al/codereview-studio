using System.Security.Cryptography;

namespace ReviewStudio.Application;

public enum CredentialSlot { OpenAi, Anthropic, GitHub, GitLab }
public enum CredentialBackend { Unavailable, WindowsCredentialManager, MacOSKeychain, LinuxSecretService }
public enum CredentialOutcome { Confirmed, Invalid, Unavailable, Indeterminate }

public readonly record struct CredentialReceipt(CredentialOutcome Outcome, bool? HasSecret,
    CredentialBackend Backend);

/// <summary>Adapters must provide atomic replacement without deleting the old item first.
/// They may not retain input buffers or persist a fallback key. No read API crosses the IPC boundary.</summary>
public interface ICredentialStore
{
    CredentialBackend Backend { get; }
    bool Contains(CredentialSlot slot);
    void Replace(CredentialSlot slot, ReadOnlySpan<byte> secret);
    void Delete(CredentialSlot slot);
}

public sealed class CredentialLifecycle(ICredentialStore? store = null)
{
    private readonly object gate = new();

    // Consume a caller-owned mutable buffer. Never convert key material to a string.
    public CredentialReceipt Replace(string provider, Span<byte> secret)
    {
        try
        {
            if (secret.Length is 0 or > 2048) return Invalid;
            foreach (byte value in secret)
                if (value is < 33 or > 126) return Invalid;
            return Apply(provider, secret, false);
        }
        finally { CryptographicOperations.ZeroMemory(secret); }
    }

    public CredentialReceipt Delete(string provider) => Apply(provider, default, true);

    private static CredentialReceipt Invalid =>
        new(CredentialOutcome.Invalid, null, CredentialBackend.Unavailable);

    private CredentialReceipt Apply(string provider, ReadOnlySpan<byte> secret, bool delete)
    {
        CredentialSlot? slot = provider switch
        {
            "openai" => CredentialSlot.OpenAi,
            "anthropic" => CredentialSlot.Anthropic,
            "github-token" => CredentialSlot.GitHub,
            "gitlab-token" => CredentialSlot.GitLab,
            _ => null
        };
        if (slot is null) return Invalid;
        lock (gate)
        {
            try
            {
                if (store is null || store.Backend is not (CredentialBackend.WindowsCredentialManager
                    or CredentialBackend.MacOSKeychain or CredentialBackend.LinuxSecretService))
                    return new(CredentialOutcome.Unavailable, null, CredentialBackend.Unavailable);
                if (delete)
                {
                    if (store.Contains(slot.Value)) store.Delete(slot.Value);
                }
                else store.Replace(slot.Value, secret);
                if (store.Contains(slot.Value) == delete)
                    return new(CredentialOutcome.Indeterminate, null, store.Backend);
                return new(CredentialOutcome.Confirmed, !delete, store.Backend);
            }
            catch (Exception)
            {
                // Storage could have failed after the mutation. Do not retry or report false success.
                return new(CredentialOutcome.Indeterminate, null, CredentialBackend.Unavailable);
            }
        }
    }
}
