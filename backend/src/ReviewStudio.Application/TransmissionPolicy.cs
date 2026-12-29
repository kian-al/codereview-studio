using ReviewStudio.Domain;

namespace ReviewStudio.Application;

public interface IConsentLedger
{
    void Record(Guid? project, Endpoint endpoint, Permissions flags, DateTimeOffset now);
    Permissions Read(Guid project, Endpoint endpoint, DateTimeOffset now);
}

public sealed class TransmissionPolicy(IConsentLedger ledger, TimeProvider clock)
{
    public void RecordDecision(Guid? project, Endpoint endpoint, string displayedIdentity,
        Permissions flags)
    {
        if (project == Guid.Empty || displayedIdentity != endpoint.Identity)
            throw new ArgumentException("Invalid consent scope or endpoint.");
        ledger.Record(project, endpoint, flags, clock.GetUtcNow());
    }

    // This is a per-attempt decision, never a reusable authorization token.
    // The calling worker must submit only minimized and redacted material.
    public bool TryDispatch(Guid project, Endpoint endpoint, bool localOnlyMemory,
        ReadOnlyMemory<char> redactedDiff, ReadOnlyMemory<char> redactedMemory,
        Action<Endpoint, ReadOnlyMemory<char>, ReadOnlyMemory<char>> send)
    {
        if (project == Guid.Empty || redactedDiff.IsEmpty) return false;
        var flags = ledger.Read(project, endpoint, clock.GetUtcNow());
        if (!flags.Diff) return false;
        send(endpoint, redactedDiff, flags.Memory && !localOnlyMemory ? redactedMemory : default);
        return true;
    }
}
