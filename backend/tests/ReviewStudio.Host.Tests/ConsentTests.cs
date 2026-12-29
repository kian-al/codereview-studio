using Microsoft.Data.Sqlite;
using ReviewStudio.Application;
using ReviewStudio.Domain;
using ReviewStudio.Infrastructure;
using Xunit;

public sealed class ConsentTests : IDisposable
{
    private readonly SqliteConnection db = new("Data Source=:memory:;Foreign Keys=True");
    private readonly Guid project = Guid.CreateVersion7();
    private readonly Endpoint endpoint = Endpoint.Resolve("openai");
    private readonly TransmissionPolicy policy;
    private readonly List<string> sent = [];

    public ConsentTests()
    {
        db.Open();
        using var cmd = db.CreateCommand();
        cmd.CommandText = "CREATE TABLE projects(id TEXT PRIMARY KEY); INSERT INTO projects VALUES ($id);" +
            ConsentSchema.Migration;
        cmd.Parameters.AddWithValue("$id", project.ToString("D"));
        cmd.ExecuteNonQuery();
        policy = new(new SqliteConsentLedger(db), TimeProvider.System);
    }

    private bool Attempt(bool local = false) => policy.TryDispatch(project, endpoint, local,
        "fixture".AsMemory(), "memory".AsMemory(), (_, _, memory) => sent.Add(memory.ToString()));

    private void Decide(Guid? scope, bool diff, bool memory) =>
        policy.RecordDecision(scope, endpoint, endpoint.Identity, new(diff, memory));

    [Fact]
    public void MissingGrantAndEndpointMismatchNeverDispatch()
    {
        Assert.False(Attempt());
        Assert.Throws<ArgumentException>(() =>
            policy.RecordDecision(project, endpoint, "mismatch", new(true, true)));
        Assert.Throws<ArgumentException>(() => Endpoint.Resolve("gemini"));
        Assert.Throws<ArgumentException>(() => Endpoint.Resolve("openai-compatible"));
        Decide(null, true, true);
        Assert.False(policy.TryDispatch(project, Endpoint.Resolve("anthropic"), false,
            "fixture".AsMemory(), default, (_, _, _) => sent.Add("unexpected")));
        Assert.Empty(sent);
    }

    [Fact]
    public void OverrideRevokeAndRetryUseCurrentDatabaseState()
    {
        Decide(null, true, true);
        Assert.True(Attempt());
        Assert.True(Attempt(true));
        Decide(project, true, false);
        Assert.True(Attempt());
        Decide(project, false, false);
        Assert.False(Attempt());
        Decide(project, false, true);
        Assert.False(Attempt());
        Decide(project, true, true);
        Assert.True(Attempt());
        Assert.Equal(new[] { "memory", "", "", "memory" }, sent);
    }

    [Fact]
    public void FirstDenialSurvivesGlobalGrantAndDeletionCannotFallBack()
    {
        Decide(project, false, false);
        Decide(null, true, true);
        Assert.False(Attempt());
        using var cmd = db.CreateCommand();
        cmd.CommandText = "SELECT COUNT(*) FROM transmission_consents WHERE granted_at IS NULL AND revoked_at IS NOT NULL";
        Assert.Equal(1L, cmd.ExecuteScalar());
        cmd.CommandText = "DELETE FROM projects";
        cmd.ExecuteNonQuery();
        Assert.False(Attempt());
        Assert.Empty(sent);
    }

    [Fact]
    public void CorruptOrFutureGrantBlocksTransmission()
    {
        Decide(project, true, true);
        using var cmd = db.CreateCommand();
        foreach (var stamp in new[] { "bad", "9999-12-01T00:00:00.0000000+00:00" })
        {
            cmd.Parameters.Clear();
            cmd.CommandText = "UPDATE transmission_consents SET granted_at = $stamp";
            cmd.Parameters.AddWithValue("$stamp", stamp);
            cmd.ExecuteNonQuery();
            Assert.False(Attempt());
        }
        Assert.Empty(sent);
    }

    public void Dispose() => db.Dispose();
}
