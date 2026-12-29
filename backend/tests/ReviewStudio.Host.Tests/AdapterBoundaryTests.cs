using ReviewStudio.Application;
using ReviewStudio.Infrastructure;
using Xunit;

public sealed class AdapterBoundaryTests
{
    // Only use undefined slots and malformed buffers. These calls must fail
    // before native library lookup, enumeration, or keychain access.
    [Fact]
    public void PlatformAdaptersRejectUnknownSlotsAndInvalidInput()
    {
        Validate(new WindowsCredentialStore());
        Validate(new MacCredentialStore());
        if (OperatingSystem.IsLinux()) Validate(new LinuxCredentialStore());
    }

    private static void Validate(ICredentialStore store)
    {
        const CredentialSlot invalid = (CredentialSlot)100;
        Assert.Throws<ArgumentOutOfRangeException>(() => store.Contains(invalid));
        Assert.Throws<ArgumentOutOfRangeException>(() => store.Delete(invalid));
        Assert.Throws<ArgumentOutOfRangeException>(() => store.Replace(invalid, "fixture"u8));
        Assert.Throws<ArgumentException>(() => store.Replace(CredentialSlot.OpenAi, default));
        Assert.Throws<ArgumentException>(() => store.Replace(CredentialSlot.OpenAi, "bad\ninput"u8));
        Assert.Throws<ArgumentException>(() => store.Replace(CredentialSlot.OpenAi, new byte[2049]));
    }

    [Fact]
    public void NoConcreteStoreIsExposedByTheInfrastructureAssembly()
    {
        var exported = typeof(SqliteConsentLedger).Assembly.GetExportedTypes();
        Assert.DoesNotContain(exported, type => typeof(ICredentialStore).IsAssignableFrom(type));
        Assert.Equal(CredentialOutcome.Unavailable, new CredentialLifecycle().Delete("github-token").Outcome);
    }
}
