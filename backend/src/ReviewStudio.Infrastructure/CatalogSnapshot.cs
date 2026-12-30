using System.Buffers.Binary;
using System.Security.Cryptography;

namespace ReviewStudio.Infrastructure;

internal sealed class CatalogSnapshot : IDisposable
{
    private readonly DirectoryInfo scratch = Directory.CreateTempSubdirectory("crs-preflight-");
    public string Path => System.IO.Path.Combine(scratch.FullName, "copy.sqlite");

    public CatalogSnapshot(string source)
    {
        try
        {
            Copy(source, Path);
            if (Exists(source + "-wal"))
            {
                Copy(source + "-wal", Path + "-wal");
                CheckWal(Path + "-wal");
            }
        }
        catch { Dispose(); throw; }
    }

    private static FileStream Read(string file) =>
        new(file, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete);

    private static void Copy(string source, string destination)
    {
        using var input = Read(source);
        using var output = new FileStream(destination, FileMode.CreateNew, FileAccess.Write, FileShare.None);
        input.CopyTo(output);
    }

    private static bool Exists(string file)
    {
        var info = new FileInfo(file);
        if (info.LinkTarget != null) throw new StorageRefusedException(StorageIssue.Malformed);
        try
        {
            if ((File.GetAttributes(file) & (FileAttributes.ReparsePoint | FileAttributes.Directory)) != 0)
                throw new StorageRefusedException(StorageIssue.Malformed);
            return true;
        }
        catch (FileNotFoundException) { return false; }
    }

    internal static string Fingerprint(string file)
    {
        bool db = Exists(file), wal = Exists(file + "-wal"), shm = Exists(file + "-shm");
        // The supported migrator always uses WAL. A rollback journal requires
        // offline recovery, never an implicit repair from application startup.
        if (Exists(file + "-journal") || (!db && (wal || shm)) || (shm && !wal))
            throw new StorageRefusedException(StorageIssue.Malformed);
        if (!db) return "";
        if (shm)
        {
            using var index = Read(file + "-shm");
            if (index.Length < 32768 || index.Length % 32768 != 0)
                throw new StorageRefusedException(StorageIssue.Malformed);
        }
        using var main = Read(file);
        Span<byte> header = stackalloc byte[100];
        if (main.ReadAtLeast(header, header.Length, false) != header.Length ||
            !header[..16].SequenceEqual("SQLite format 3\0"u8))
            throw new StorageRefusedException(StorageIssue.Malformed);
        var page = BinaryPrimitives.ReadUInt16BigEndian(header[16..]);
        int pageSize = page == 1 ? 65536 : page;
        if (pageSize < 512 || (pageSize & (pageSize - 1)) != 0 || main.Length % pageSize != 0)
            throw new StorageRefusedException(StorageIssue.Malformed);
        main.Position = 0;
        var stamp = Convert.ToHexString(SHA256.HashData(main));
        if (!wal) return stamp;
        using var log = Read(file + "-wal");
        if (header[18] != 2 || header[19] != 2)
            throw new StorageRefusedException(StorageIssue.Malformed);
        if (log.Length != 0)
        {
            Span<byte> walHeader = stackalloc byte[12];
            if (log.ReadAtLeast(walHeader, 12, false) != 12 ||
                BinaryPrimitives.ReadUInt32BigEndian(walHeader[8..]) != pageSize)
                throw new StorageRefusedException(StorageIssue.Malformed);
            log.Position = 0;
        }
        return stamp + Convert.ToHexString(SHA256.HashData(log));
    }

    // SQLite ignores invalid WAL tails. Reject them rather than allowing a
    // corrupted commit to hide an incompatible schema in the recovered view.
    private static void CheckWal(string path)
    {
        using var file = Read(path);
        if (file.Length == 0) return;
        Span<byte> header = stackalloc byte[32];
        if (file.ReadAtLeast(header, 32, false) != 32)
            throw new StorageRefusedException(StorageIssue.Malformed);
        uint magic = Big(header), page = Big(header[8..]);
        if (magic is not (0x377f0682 or 0x377f0683) || Big(header[4..]) != 3007000 ||
            page is < 512 or > 65536 || (page & (page - 1)) != 0 || (file.Length - 32) % (page + 24) != 0)
            throw new StorageRefusedException(StorageIssue.Malformed);
        uint a = 0, b = 0;
        static uint Big(ReadOnlySpan<byte> bytes) => BinaryPrimitives.ReadUInt32BigEndian(bytes);
        uint Word(ReadOnlySpan<byte> bytes) => magic == 0x377f0682 ? BinaryPrimitives.ReadUInt32LittleEndian(bytes) : Big(bytes);
        void Sum(ReadOnlySpan<byte> bytes)
        {
            for (int i = 0; i < bytes.Length; i += 8)
            {
                a = unchecked(a + Word(bytes[i..]) + b);
                b = unchecked(b + Word(bytes[(i+4)..]) + a);
            }
        }
        void Verify(ReadOnlySpan<byte> bytes)
        {
            if (a != Big(bytes) || b != Big(bytes[4..])) throw new StorageRefusedException(StorageIssue.Malformed);
        }
        Sum(header[..24]);
        Verify(header[24..]);
        var frame = new byte[page + 24];
        while (file.Position < file.Length)
        {
            file.ReadExactly(frame);
            if (!header[16..24].SequenceEqual(frame.AsSpan(8, 8)))
                break; // Frames left after reuse of a checkpointed WAL have the old salt.
            if (Big(frame) == 0) throw new StorageRefusedException(StorageIssue.Malformed);
            Sum(frame.AsSpan(0, 8));
            Sum(frame.AsSpan(24));
            Verify(frame.AsSpan(16));
        }
    }

    public void Dispose()
    {
        foreach (var suffix in new[] { "", "-wal", "-shm", "-journal" }) File.Delete(Path + suffix);
        scratch.Delete();
    }
}
