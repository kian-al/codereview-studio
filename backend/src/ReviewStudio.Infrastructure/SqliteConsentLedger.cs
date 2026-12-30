using System.Globalization;
using Microsoft.Data.Sqlite;
using ReviewStudio.Application;
using ReviewStudio.Domain;

namespace ReviewStudio.Infrastructure;

// One open connection per unit of work. The project catalog must already exist.
public sealed class SqliteConsentLedger(SqliteConnection db) : IConsentLedger
{
    public void Record(Guid? project, Endpoint endpoint, Permissions flags, DateTimeOffset now)
    {
        RequireForeignKeys();
        using var tx = db.BeginTransaction();
        using var cmd = db.CreateCommand();
        cmd.Transaction = tx;
        var conflict = project.HasValue
            ? "(project_id, provider_id, endpoint_id) WHERE scope = 'project'"
            : "(provider_id, endpoint_id) WHERE scope = 'global'";
        cmd.CommandText = $"""
            INSERT INTO transmission_consents
              (id, scope, project_id, provider_id, endpoint_id, allow_diff_egress,
               allow_memory_egress, granted_at, revoked_at)
            VALUES ($id, $scope, $project, $provider, $endpoint, $diff, $memory, $grant, $revoke)
            ON CONFLICT {conflict} DO UPDATE SET
              allow_diff_egress = excluded.allow_diff_egress,
              allow_memory_egress = excluded.allow_memory_egress,
              granted_at = COALESCE(excluded.granted_at, transmission_consents.granted_at),
              revoked_at = excluded.revoked_at
            """;
        Bind(cmd, project, endpoint);
        cmd.Parameters.AddWithValue("$id", Guid.CreateVersion7().ToString("D"));
        cmd.Parameters.AddWithValue("$scope", project.HasValue ? "project" : "global");
        cmd.Parameters.AddWithValue("$diff", flags.Diff);
        cmd.Parameters.AddWithValue("$memory", flags.Memory);
        var timestamp = now.ToUniversalTime().ToString("O", CultureInfo.InvariantCulture);
        var granted = flags.Diff || flags.Memory;
        cmd.Parameters.AddWithValue("$grant", granted ? timestamp : DBNull.Value);
        cmd.Parameters.AddWithValue("$revoke", granted ? DBNull.Value : timestamp);
        cmd.ExecuteNonQuery();
        tx.Commit();
    }

    private void RequireForeignKeys()
    {
        using var cmd = db.CreateCommand();
        cmd.CommandText = "PRAGMA foreign_keys";
        if (cmd.ExecuteScalar() is not 1L)
            throw new InvalidOperationException("Consent storage requires foreign key enforcement.");
    }

    public Permissions Read(Guid project, Endpoint endpoint, DateTimeOffset now, TimeSpan lifetime)
    {
        RequireForeignKeys();
        using var cmd = db.CreateCommand();
        cmd.CommandText = """
            SELECT scope, allow_diff_egress, allow_memory_egress, granted_at, revoked_at
            FROM transmission_consents
            WHERE provider_id = $provider AND endpoint_id = $endpoint
              AND (project_id = $project OR scope = 'global')
              AND EXISTS (SELECT 1 FROM projects WHERE id = $project)
            ORDER BY scope = 'project' DESC LIMIT 2
            """;
        Bind(cmd, project, endpoint);
        using var row = cmd.ExecuteReader();
        if (!row.Read() || !row.IsDBNull(4) || row.IsDBNull(3)) return default;
        if (!DateTimeOffset.TryParseExact(row.GetString(3), "O", CultureInfo.InvariantCulture,
            DateTimeStyles.None, out var granted) || granted > now || now - granted >= lifetime) return default;
        var scope = row.GetString(0);
        var flags = new Permissions(row.GetInt64(1) == 1, row.GetInt64(2) == 1);
        return row.Read() && row.GetString(0) == scope ? default : flags;
    }

    private static void Bind(SqliteCommand cmd, Guid? project, Endpoint endpoint)
    {
        cmd.Parameters.AddWithValue("$project", (object?)project?.ToString("D") ?? DBNull.Value);
        cmd.Parameters.AddWithValue("$provider", endpoint.Provider);
        cmd.Parameters.AddWithValue("$endpoint", endpoint.Identity);
    }
}
