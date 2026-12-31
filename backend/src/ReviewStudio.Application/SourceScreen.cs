using System.Text.RegularExpressions;

namespace ReviewStudio.Application;

// The offline policy withholds an entire suspect payload. Never echo a match.
internal static class SourceScreen
{
    internal const int DiffLimit = 128 * 1024;
    internal const int MemoryLimit = 32 * 1024;

    private static readonly Regex Indicators = new(
        @"(?:authorization|cookie|password|passwd|secret|api[\s_-]*key|access[\s_-]*token|private[\s_-]*key|client[\s_-]*secret|token)[""'\s]*[:=]|" +
        @"(?:bearer|basic)\s+\S+|-----BEGIN [^-\r\n]*PRIVATE KEY-----|[a-z][a-z0-9+.-]*://[^\s/]*@|" +
        @"(?:gh[pousr]_|github_pat_|glpat-|sk-|AKIA|ASIA)[a-z0-9_-]{12,}|[\x00-\x08\x0b\x0c\x0e-\x1f]",
        RegexOptions.CultureInvariant | RegexOptions.IgnoreCase | RegexOptions.NonBacktracking,
        TimeSpan.FromMilliseconds(250));

    static SourceScreen()
    {
        // Pay first-match initialization on one fixed, non-user sample. This
        // result grants no access. Each real payload still gets one timed scan.
        _ = Allows("Review the local project changes and summary.");
    }

    internal static bool Allows(ReadOnlySpan<char> source) => Scan(source, false);

    // Keep whole-path indicator checks. Only the entropy pass treats directory
    // separators as boundaries, as it already does for Windows backslashes.
    internal static bool AllowsLocalPath(ReadOnlySpan<char> path) => Scan(path, true);

    private static bool Scan(ReadOnlySpan<char> source, bool localPath)
    {
        try
        {
            if (Indicators.IsMatch(source)) return false;
            while (!source.IsEmpty)
            {
                var length = 0;
                while (length < source.Length && IsToken(source[length]) &&
                       (!localPath || source[length] != '/')) length++;
                if (length >= 32 && Entropy(source[..length]) >= 4.0) return false;
                source = source[Math.Min(source.Length, length + 1)..];
            }
            return true;
        }
        catch (RegexMatchTimeoutException) { return false; }
    }

    private static bool IsToken(char c) => char.IsAsciiLetterOrDigit(c) || c is '+' or '/' or '_' or '-' or '=';

    private static double Entropy(ReadOnlySpan<char> token)
    {
        Span<int> counts = stackalloc int[128];
        counts.Clear();
        foreach (var c in token) counts[c]++;
        double entropy = 0;
        foreach (int count in counts)
        {
            if (count == 0) continue;
            var probability = (double)count / token.Length;
            entropy -= probability * Math.Log2(probability);
        }
        return entropy;
    }
}
