using System.Runtime.InteropServices;
using System.Security.Cryptography;
using ReviewStudio.Application;

namespace ReviewStudio.Infrastructure;

// No registration until verified in a disposable Windows profile.
internal sealed class WindowsCredentialStore : ICredentialStore
{
    private const uint Generic = 1;
    private const uint LocalMachine = 2; // Current user's logons on this device only.
    private const int NotFound = 1168;

    public CredentialBackend Backend => OperatingSystem.IsWindows()
        ? CredentialBackend.WindowsCredentialManager : CredentialBackend.Unavailable;

    private static string Target(CredentialSlot slot)
    {
        if (!Enum.IsDefined(slot)) throw new ArgumentOutOfRangeException(nameof(slot));
        if (!OperatingSystem.IsWindows()) throw new PlatformNotSupportedException();
        return slot switch
        {
            CredentialSlot.OpenAi => "CodeReviewStudio/v1/openai",
            CredentialSlot.Anthropic => "CodeReviewStudio/v1/anthropic",
            CredentialSlot.GitHub => "CodeReviewStudio/v1/github-token",
            CredentialSlot.GitLab => "CodeReviewStudio/v1/gitlab-token",
            _ => throw new ArgumentOutOfRangeException(nameof(slot))
        };
    }

    public bool Contains(CredentialSlot slot)
    {
        if (!CredReadW(Target(slot), Generic, 0, out var pointer))
        {
            if (Marshal.GetLastPInvokeError() == NotFound) return false;
            throw new InvalidOperationException("Credential lookup failed.");
        }
        try
        {
            var item = Marshal.PtrToStructure<Credential>(pointer);
            if (item.BlobSize != 0 && item.Blob == 0)
                throw new InvalidOperationException("Invalid credential.");
            // CredRead returns a private copy even for an existence check.
            for (int i = 0; i < checked((int)item.BlobSize); i++)
                Marshal.WriteByte(item.Blob, i, 0);
            if (item.Type != Generic || item.BlobSize is 0 or > 2048)
                throw new InvalidOperationException("Invalid credential.");
            return true;
        }
        finally { CredFree(pointer); }
    }

    public void Replace(CredentialSlot slot, ReadOnlySpan<byte> secret)
    {
        if (secret.Length is 0 or > 2048) throw new ArgumentException("Invalid secret.");
        foreach (byte value in secret)
            if (value is < 33 or > 126) throw new ArgumentException("Invalid secret.");

        var target = Target(slot);
        byte[] buffer = GC.AllocateArray<byte>(secret.Length, pinned: true);
        var name = Marshal.StringToHGlobalUni(target);
        try
        {
            secret.CopyTo(buffer);
            var item = new Credential
            {
                Type = Generic,
                TargetName = name,
                BlobSize = (uint)buffer.Length,
                Blob = Marshal.UnsafeAddrOfPinnedArrayElement(buffer, 0),
                Persist = LocalMachine
            };
            if (!CredWriteW(ref item, 0))
                throw new InvalidOperationException("Credential update failed.");
        }
        finally
        {
            CryptographicOperations.ZeroMemory(buffer);
            Marshal.FreeHGlobal(name);
        }
    }

    public void Delete(CredentialSlot slot)
    {
        if (!CredDeleteW(Target(slot), Generic, 0) && Marshal.GetLastPInvokeError() != NotFound)
            throw new InvalidOperationException("Credential removal failed.");
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct Credential
    {
        public uint Flags, Type;
        public nint TargetName, Comment;
        public System.Runtime.InteropServices.ComTypes.FILETIME LastWritten;
        public uint BlobSize;
        public nint Blob;
        public uint Persist, AttributeCount;
        public nint Attributes, TargetAlias, UserName;
    }

    [DefaultDllImportSearchPaths(DllImportSearchPath.System32)]
    [DllImport("advapi32.dll", ExactSpelling = true, CharSet = CharSet.Unicode, SetLastError = true)]
    private static extern bool CredReadW(string target, uint type, uint flags, out nint credential);

    [DefaultDllImportSearchPaths(DllImportSearchPath.System32)]
    [DllImport("advapi32.dll", ExactSpelling = true, SetLastError = true)]
    private static extern bool CredWriteW(ref Credential credential, uint flags);

    [DefaultDllImportSearchPaths(DllImportSearchPath.System32)]
    [DllImport("advapi32.dll", ExactSpelling = true, CharSet = CharSet.Unicode, SetLastError = true)]
    private static extern bool CredDeleteW(string target, uint type, uint flags);

    [DefaultDllImportSearchPaths(DllImportSearchPath.System32)]
    [DllImport("advapi32.dll", ExactSpelling = true)]
    private static extern void CredFree(nint pointer);
}
