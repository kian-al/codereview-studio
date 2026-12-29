using System.Runtime.InteropServices;
using System.Runtime.Versioning;
using System.Security.Cryptography;
using ReviewStudio.Application;

namespace ReviewStudio.Infrastructure;

// Unregistered until isolated Secret Service conformance tests pass. Never use
// a file or session collection when the user's default keyring is unavailable.
[SupportedOSPlatform("linux")]
internal sealed class LinuxCredentialStore : ICredentialStore
{
    private const string Secret = "libsecret-1.so.0";
    private const string Glib = "libglib-2.0.so.0";
    private const string ObjectLib = "libgobject-2.0.so.0";
    public CredentialBackend Backend => OperatingSystem.IsLinux()
        ? CredentialBackend.LinuxSecretService : CredentialBackend.Unavailable;

    public bool Contains(CredentialSlot slot)
    {
        using var attributes = new Attributes(slot);
        // No unlock or load-secrets flags. Request metadata only.
        var list = secret_password_searchv_sync(0, attributes.Table, 0, 0, out var error);
        try
        {
            Check(error);
            return list != 0;
        }
        finally
        {
            if (list != 0)
            {
                for (var item = list; item != 0; item = Marshal.ReadIntPtr(item, IntPtr.Size))
                    g_object_unref(Marshal.ReadIntPtr(item));
                g_list_free(list);
            }
        }
    }

    public void Replace(CredentialSlot slot, ReadOnlySpan<byte> secret)
    {
        if (secret.Length is 0 or > 2048 || secret.Contains((byte)0))
            throw new ArgumentException("Invalid credential.");
        foreach (byte value in secret)
            if (value is < 33 or > 126) throw new ArgumentException("Invalid credential.");
        using var attributes = new Attributes(slot);
        var bytes = GC.AllocateArray<byte>(secret.Length + 1, pinned: true);
        try
        {
            secret.CopyTo(bytes);
            var ok = secret_password_storev_sync(0, attributes.Table, 0, "CodeReview Studio", bytes, 0, out var error);
            Check(error);
            if (ok == 0) throw Unavailable();
        }
        finally { CryptographicOperations.ZeroMemory(bytes); }
    }

    public void Delete(CredentialSlot slot)
    {
        using var attributes = new Attributes(slot);
        var removed = secret_password_clearv_sync(0, attributes.Table, 0, out var error);
        Check(error);
        if (removed == 0 && Contains(slot)) throw Unavailable();
    }

    private static InvalidOperationException Unavailable() => new("Secret Service unavailable.");

    private static void Check(nint error)
    {
        if (error == 0) return;
        g_error_free(error);
        throw Unavailable();
    }

    private sealed class Attributes : IDisposable
    {
        private readonly nint library;
        private readonly List<nint> strings = [];
        internal nint Table { get; }

        internal Attributes(CredentialSlot slot)
        {
            if (!Enum.IsDefined(slot)) throw new ArgumentOutOfRangeException(nameof(slot));
            if (!OperatingSystem.IsLinux()) throw new PlatformNotSupportedException();
            library = NativeLibrary.Load(Glib);
            try
            {
                Table = g_hash_table_new(NativeLibrary.GetExport(library, "g_str_hash"),
                    NativeLibrary.GetExport(library, "g_str_equal"));
                if (Table == 0) throw Unavailable();
                Add("application", "com.codereviewstudio.desktop");
                Add("purpose", "provider-v1");
                Add("account", slot.ToString());
            }
            catch { Dispose(); throw; }
        }

        private void Add(string name, string value)
        {
            var key = Marshal.StringToCoTaskMemUTF8(name);
            strings.Add(key);
            var data = Marshal.StringToCoTaskMemUTF8(value);
            strings.Add(data);
            if (g_hash_table_insert(Table, key, data) == 0) throw Unavailable();
        }

        public void Dispose()
        {
            if (Table != 0) g_hash_table_unref(Table);
            foreach (var value in strings) Marshal.FreeCoTaskMem(value);
            NativeLibrary.Free(library);
        }
    }

    [DllImport(Glib)] private static extern nint g_hash_table_new(nint hash, nint equal);
    [DllImport(Glib)] private static extern int g_hash_table_insert(nint table, nint key, nint value);
    [DllImport(Glib)] private static extern void g_hash_table_unref(nint table);
    [DllImport(Glib)] private static extern void g_error_free(nint error);
    [DllImport(Glib)] private static extern void g_list_free(nint list);
    [DllImport(ObjectLib)] private static extern void g_object_unref(nint item);
    [DllImport(Secret)] private static extern nint secret_password_searchv_sync(
        nint schema, nint attrs, int flags, nint cancel, out nint error);
    [DllImport(Secret)] private static extern int secret_password_storev_sync(
        nint schema, nint attrs, nint collection, [MarshalAs(UnmanagedType.LPUTF8Str)] string label,
        [In] byte[] value, nint cancel, out nint error);
    [DllImport(Secret)] private static extern int secret_password_clearv_sync(
        nint schema, nint attrs, nint cancel, out nint error);
}
