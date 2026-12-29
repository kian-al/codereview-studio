using ReviewStudio.Domain;

namespace ReviewStudio.Application;

public interface IConsentLedger
{
    void Record(Guid? project, Endpoint endpoint, Permissions flags, DateTimeOffset now);
    Permissions Read(Guid project, Endpoint endpoint, DateTimeOffset now, TimeSpan lifetime);
}

public sealed class TransmissionPolicy(IConsentLedger ledger, TimeProvider clock, TimeSpan grantLifetime)
{
    // All decision changes and the synchronous start of a send share one
    // process-wide gate. Never wait for a network response inside this gate.
    private static readonly object DispatchGate = new();

    public void RecordDecision(Guid? project, Endpoint endpoint, string displayedIdentity,
        Permissions flags)
    {
        if (project == Guid.Empty || displayedIdentity != endpoint.Identity)
            throw new ArgumentException("Invalid consent scope or endpoint.");
        lock (DispatchGate) ledger.Record(project, endpoint, flags, clock.GetUtcNow());
    }

    // This is a per-attempt decision, never a reusable authorization token.
    // The worker still owns context selection and provider-specific redaction.
    public bool TryDispatch(Guid project, Endpoint endpoint, bool localOnlyMemory,
        ReadOnlyMemory<char> diff, ReadOnlyMemory<char> memory,
        Action<Endpoint, ReadOnlyMemory<char>, ReadOnlyMemory<char>> send)
    {
        if (project == Guid.Empty || diff.IsEmpty) return false;
        lock (DispatchGate)
        {
            if (grantLifetime <= TimeSpan.Zero) return false;
            var flags = ledger.Read(project, endpoint, clock.GetUtcNow(), grantLifetime);
            if (!flags.Diff) return false;
            if (diff.Length > SourceScreen.DiffLimit) return false;
            var allowedMemory = flags.Memory && !localOnlyMemory ? memory : default;
            if (allowedMemory.Length > SourceScreen.MemoryLimit) return false;
            var safeDiff = new string(diff.Span);
            var safeMemory = new string(allowedMemory.Span);
            if (!SourceScreen.Allows(safeDiff) || !SourceScreen.Allows(safeMemory)) return false;
            var latest = ledger.Read(project, endpoint, clock.GetUtcNow(), grantLifetime);
            if (!latest.Diff || (!latest.Memory && safeMemory.Length > 0)) return false;
            send(endpoint, safeDiff.AsMemory(), safeMemory.AsMemory());
            return true;
        }
    }
}
