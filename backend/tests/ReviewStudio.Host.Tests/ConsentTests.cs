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
    private sealed class TestClock : TimeProvider
    {
        public DateTimeOffset Now { get; set; } = new(2026, 1, 1, 0, 0, 0, TimeSpan.Zero);
        public override DateTimeOffset GetUtcNow() => Now;
    }

    private sealed class ObservedLedger(SqliteConsentLedger inner) : IConsentLedger
    {
        public List<Permissions> Reads { get; } = [];
        public void Record(Guid? scope, Endpoint target, Permissions flags, DateTimeOffset now) =>
            inner.Record(scope, target, flags, now);
        public Permissions Read(Guid id, Endpoint target, DateTimeOffset now, TimeSpan lifetime)
        {
            var flags = inner.Read(id, target, now, lifetime);
            Reads.Add(flags);
            return flags;
        }
    }

    private readonly TestClock clock = new();
    private readonly ObservedLedger ledger;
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
        ledger = new(new SqliteConsentLedger(db));
        policy = new(ledger, clock, TimeSpan.FromMinutes(10));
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
        var dispatched = Attempt();
        var expected = new Permissions(true, true);
        Assert.NotEmpty(ledger.Reads);
        Assert.Equal(expected, ledger.Reads[0]);
        Assert.True(ledger.Reads.Count == 2, "Benign fixture rejected before the second consent read. Check source screening.");
        Assert.Equal(expected, ledger.Reads[1]);
        Assert.True(dispatched);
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

    [Fact]
    public void GrantExpiresAtExactLifetime()
    {
        Decide(project, true, true);
        clock.Now = clock.Now.AddMinutes(10).AddTicks(-1);
        Assert.True(Attempt());
        clock.Now = clock.Now.AddTicks(1);
        Assert.False(Attempt());
        Assert.Equal(new[] { "memory" }, sent);
    }

    [Fact]
    public void ExpiredProjectDecisionNeverFallsBackToGlobal()
    {
        Decide(null, true, true);
        Decide(project, true, true);
        using var cmd = db.CreateCommand();
        cmd.CommandText = "UPDATE transmission_consents SET granted_at = $old WHERE scope = 'project'";
        cmd.Parameters.AddWithValue("$old", clock.Now.AddHours(-1).ToString("O"));
        cmd.ExecuteNonQuery();
        Assert.False(Attempt());
        Assert.Empty(sent);
    }

    [Fact]
    public void MissingForeignKeyEnforcementBlocksBothReadsAndWrites()
    {
        Decide(null, true, true);
        using var cmd = db.CreateCommand();
        cmd.CommandText = "PRAGMA foreign_keys = OFF";
        cmd.ExecuteNonQuery();
        Assert.Throws<InvalidOperationException>(() => Attempt());
        Assert.Throws<InvalidOperationException>(() => Decide(project, true, false));
        Assert.Empty(sent);
    }

    [Fact]
    public async Task RevocationIsSerializedAgainstDispatchStartAcrossPolicyInstances()
    {
        Decide(project, true, true);
        var other = new TransmissionPolicy(new SqliteConsentLedger(db), clock, TimeSpan.FromMinutes(10));
        using var entered = new ManualResetEventSlim();
        using var release = new ManualResetEventSlim();
        using var started = new ManualResetEventSlim();
        var request = Task.Run(() => policy.TryDispatch(project, endpoint, true, "fixture".AsMemory(), default,
            (_, _, _) => { entered.Set(); Assert.True(release.Wait(TimeSpan.FromSeconds(10))); }));
        Assert.True(entered.Wait(TimeSpan.FromSeconds(5)));
        var revoke = Task.Run(() => {
            started.Set();
            other.RecordDecision(project, endpoint, endpoint.Identity, default);
        });
        try
        {
            Assert.True(started.Wait(TimeSpan.FromSeconds(5)));
            Assert.False(revoke.IsCompleted);
        }
        finally { release.Set(); }
        Assert.True(await request);
        await revoke;
        Assert.False(Attempt());
    }

    [Theory]
    [InlineData("Authorization: Bearer synthetic-value")]
    [InlineData("const api_key = 'fixture';")]
    [InlineData("password = fixture")]
    [InlineData("https://fixture:example@example.invalid/")]
    [InlineData("-----BEGIN PRIVATE KEY-----\nfixture\n-----END PRIVATE KEY-----")]
    [InlineData("fixture\u0000data")]
    [InlineData("ghp_fixture_only_")]
    [InlineData("ABCDEFGHIJKLMNOPQRSTUVWXYZ012345")]
    public void SensitivePayloadNeverReachesCallback(string unsafeText)
    {
        Decide(project, true, true);
        foreach (var inMemory in new[] { false, true })
        {
            var allowed = policy.TryDispatch(project, endpoint, false,
                (inMemory ? "fixture" : unsafeText).AsMemory(),
                (inMemory ? unsafeText : "memory").AsMemory(), (_, _, _) => sent.Add("unexpected"));
            Assert.False(allowed);
        }
        Assert.Empty(sent);
    }

    [Fact]
    public void MinimizeBeforeScreeningAndCopyApprovedSource()
    {
        Decide(project, true, false);
        var source = "fixture".ToCharArray();
        Assert.True(policy.TryDispatch(project, endpoint, false, source, "password = fixture".AsMemory(),
            (_, diff, memory) => {
                source[0] = 'x';
                Assert.Equal("fixture", diff.ToString());
                Assert.True(memory.IsEmpty);
            }));
        Assert.False(policy.TryDispatch(project, endpoint, false, new char[131073], default,
            (_, _, _) => sent.Add("unexpected")));
        Assert.Empty(sent);
    }

    public void Dispose() => db.Dispose();
}
