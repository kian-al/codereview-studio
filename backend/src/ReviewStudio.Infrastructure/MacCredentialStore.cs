using System.Runtime.InteropServices;
using System.Security.Cryptography;
using ReviewStudio.Application;

namespace ReviewStudio.Infrastructure;

// Inert until the signed host's dedicated Keychain access group is verified.
internal sealed class MacCredentialStore : ICredentialStore
{
    private const string Security = "/System/Library/Frameworks/Security.framework/Security";
    private const string Core = "/System/Library/Frameworks/CoreFoundation.framework/CoreFoundation";
    private const int Missing = -25300;

    public CredentialBackend Backend => OperatingSystem.IsMacOSVersionAtLeast(10, 15)
        ? CredentialBackend.MacOSKeychain : CredentialBackend.Unavailable;

    public bool Contains(CredentialSlot slot)
    {
        using var query = Query(slot);
        // No return attributes or secret data requested.
        int status = SecItemCopyMatching(query.Handle, 0);
        if (status == Missing) return false;
        Check(status);
        return true;
    }

    public void Delete(CredentialSlot slot)
    {
        using var query = Query(slot);
        int status = SecItemDelete(query.Handle);
        if (status != Missing) Check(status);
    }

    public void Replace(CredentialSlot slot, ReadOnlySpan<byte> secret)
    {
        if (secret.Length is 0 or > 2048) throw new ArgumentException("Invalid credential.");
        foreach (byte value in secret)
            if (value is < 33 or > 126) throw new ArgumentException("Invalid credential.");

        // Pin before copying. Release every referencing dictionary and CFData
        // before clearing the temporary storage, including on native failures.
        byte[] buffer = GC.AllocateArray<byte>(secret.Length, pinned: true);
        try
        {
            using var query = Query(slot);
            using var changes = new Attributes();
            secret.CopyTo(buffer);
            nint data = Required(CFDataCreateWithBytesNoCopy(0,
                Marshal.UnsafeAddrOfPinnedArrayElement(buffer, 0), buffer.Length,
                Symbols.CoreValue("kCFAllocatorNull")));
            try
            {
                changes.Set("kSecValueData", data);
                changes.Set("kSecAttrAccessible", Symbols.Key("kSecAttrAccessibleWhenUnlockedThisDeviceOnly"));
                int status = SecItemUpdate(query.Handle, changes.Handle);
                if (status == Missing)
                {
                    query.Set("kSecValueData", data);
                    query.Set("kSecAttrAccessible", Symbols.Key("kSecAttrAccessibleWhenUnlockedThisDeviceOnly"));
                    status = SecItemAdd(query.Handle, 0);
                }
                Check(status);
            }
            finally { CFRelease(data); }
        }
        finally
        {
            CryptographicOperations.ZeroMemory(buffer);
            GC.KeepAlive(buffer);
        }
    }

    private Attributes Query(CredentialSlot slot)
    {
        string account = slot switch
        {
            CredentialSlot.OpenAi => "openai",
            CredentialSlot.Anthropic => "anthropic",
            CredentialSlot.GitHub => "github-token",
            CredentialSlot.GitLab => "gitlab-token",
            _ => throw new ArgumentOutOfRangeException(nameof(slot))
        };
        if (Backend == CredentialBackend.Unavailable) throw new PlatformNotSupportedException();
        var query = new Attributes();
        try
        {
            query.Set("kSecClass", Symbols.Key("kSecClassGenericPassword"));
            query.Set("kSecUseDataProtectionKeychain", Symbols.CoreValue("kCFBooleanTrue"));
            query.Set("kSecAttrSynchronizable", Symbols.CoreValue("kCFBooleanFalse"));
            query.Text("kSecAttrService", "com.codereviewstudio.desktop.credentials.v1");
            query.Text("kSecAttrAccount", account);
            return query;
        }
        catch
        {
            query.Dispose();
            throw;
        }
    }

    private static void Check(int status)
    {
        if (status != 0) throw new InvalidOperationException("Keychain operation failed.");
    }

    private static nint Required(nint value) => value != 0 ? value
        : throw new InvalidOperationException("Keychain resource unavailable.");

    // Keep framework handles alive for the lifetime of their borrowed constants.
    private static class Symbols
    {
        private static readonly nint Foundation = NativeLibrary.Load(Core);
        private static readonly nint Keychain = NativeLibrary.Load(Security);
        internal static nint Key(string name) =>
            Required(Marshal.ReadIntPtr(NativeLibrary.GetExport(Keychain, name)));
        internal static nint CoreValue(string name) => Required(Marshal.ReadIntPtr(Address(name)));
        internal static nint Address(string name) => NativeLibrary.GetExport(Foundation, name);
    }

    private sealed class Attributes : IDisposable
    {
        internal nint Handle { get; } = Required(CFDictionaryCreateMutable(0, 0,
            Symbols.Address("kCFTypeDictionaryKeyCallBacks"),
            Symbols.Address("kCFTypeDictionaryValueCallBacks")));

        internal void Set(string key, nint value) => CFDictionarySetValue(Handle, Symbols.Key(key), value);

        internal void Text(string key, string value)
        {
            nint text = Required(CFStringCreateWithCString(0, value, 0x08000100));
            try { Set(key, text); }
            finally { CFRelease(text); }
        }

        public void Dispose() => CFRelease(Handle);
    }

    [DllImport(Security)] private static extern int SecItemCopyMatching(nint query, nint result);
    [DllImport(Security)] private static extern int SecItemUpdate(nint query, nint changes);
    [DllImport(Security)] private static extern int SecItemAdd(nint attributes, nint result);
    [DllImport(Security)] private static extern int SecItemDelete(nint query);
    [DllImport(Core)] private static extern nint CFDictionaryCreateMutable(nint allocator, nint capacity,
        nint keys, nint values);
    [DllImport(Core)] private static extern void CFDictionarySetValue(nint dictionary, nint key, nint value);
    [DllImport(Core)] private static extern nint CFStringCreateWithCString(nint allocator,
        [MarshalAs(UnmanagedType.LPUTF8Str)] string text, uint encoding);
    [DllImport(Core)] private static extern nint CFDataCreateWithBytesNoCopy(nint allocator,
        nint bytes, nint length, nint deallocator);
    [DllImport(Core)] private static extern void CFRelease(nint value);
}