using ReviewStudio.Application;
using Xunit;

public sealed class CredentialTests
{
    private sealed class FixtureStore : ICredentialStore
    {
        public CredentialBackend Backend => CredentialBackend.WindowsCredentialManager;
        public int Writes;
        public int Deletes;
        public bool Fail;
        private CredentialSlot? current;
        private byte[] value = [];
        public bool Matches(ReadOnlySpan<byte> expected) => expected.SequenceEqual(value);
        public bool Contains(CredentialSlot slot) => current == slot;
        public void Replace(CredentialSlot slot, ReadOnlySpan<byte> secret)
        {
            if (Fail) throw new IOException("private-marker");
            var replacement = secret.ToArray();
            Array.Clear(value);
            value = replacement;
            current = slot;
            Writes++;
        }
        public void Delete(CredentialSlot slot) { Deletes++; Array.Clear(value); value = []; current = null; }
    }

    [Fact]
    public void NoAdapterFailsClosedAndClearsInput()
    {
        byte[] buffer = "fixture"u8.ToArray();
        var result = new CredentialLifecycle().Replace("openai", buffer);
        Assert.Equal(CredentialOutcome.Unavailable, result.Outcome);
        Assert.Null(result.HasSecret);
        Assert.All(buffer, value => Assert.Equal(0, value));
    }

    [Fact]
    public void FailedRotationDoesNotDeleteOrLeak()
    {
        var store = new FixtureStore();
        var service = new CredentialLifecycle(store);
        Assert.True(service.Replace("github-token", "first"u8.ToArray()).HasSecret);
        Assert.True(service.Replace("github-token", "second"u8.ToArray()).HasSecret);
        Assert.True(store.Matches("second"u8));
        Assert.Equal(2, store.Writes);
        store.Fail = true;
        byte[] buffer = "third"u8.ToArray();
        var receipt = service.Replace("github-token", buffer);
        Assert.All(buffer, value => Assert.Equal(0, value));
        Assert.Equal(CredentialOutcome.Indeterminate, receipt.Outcome);
        Assert.Null(receipt.HasSecret);
        Assert.DoesNotContain("private-marker", receipt.ToString());
        Assert.True(store.Contains(CredentialSlot.GitHub));
        Assert.True(store.Matches("second"u8));
        Assert.Equal(0, store.Deletes);
        Assert.False(service.Delete("github-token").HasSecret);
        Assert.False(service.Delete("github-token").HasSecret);
        Assert.Equal(1, store.Deletes);
        Assert.True(store.Matches([]));
    }

    [Fact]
    public void UnverifiedProvidersAndMalformedInputCannotWrite()
    {
        var store = new FixtureStore();
        var service = new CredentialLifecycle(store);
        foreach (var provider in new[] { "gemini", "unknown", "openai-compatible", "ollama" })
        {
            var bytes = "fixture"u8.ToArray();
            Assert.Equal(CredentialOutcome.Invalid, service.Replace(provider, bytes).Outcome);
            Assert.All(bytes, value => Assert.Equal(0, value));
        }
        Assert.Equal(CredentialOutcome.Invalid, service.Replace("openai", "line\nbreak"u8.ToArray()).Outcome);
        Assert.Equal(0, store.Writes);
    }
}
