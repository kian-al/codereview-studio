namespace ReviewStudio.Infrastructure;

public static class ConsentSchema
{
    public const string Migration = """
CREATE TABLE transmission_consents (
      id TEXT PRIMARY KEY NOT NULL CHECK(length(trim(id)) > 0),
      scope TEXT NOT NULL,           -- 'global' | 'project'
      project_id TEXT REFERENCES projects(id) ON DELETE CASCADE,
      provider_id TEXT NOT NULL CHECK(length(trim(provider_id)) > 0),
      allow_diff_egress INTEGER NOT NULL DEFAULT 0 CHECK(allow_diff_egress IN (0, 1)),
      allow_memory_egress INTEGER NOT NULL DEFAULT 0 CHECK(allow_memory_egress IN (0, 1)),
      granted_at TEXT,
      revoked_at TEXT,
      endpoint_id TEXT NOT NULL CHECK(length(trim(endpoint_id)) > 0),
      CHECK (project_id IS NULL OR length(trim(project_id)) > 0),
      CHECK ((revoked_at IS NULL AND granted_at IS NOT NULL AND
              (allow_diff_egress = 1 OR allow_memory_egress = 1)) OR
             (revoked_at IS NOT NULL AND allow_diff_egress = 0 AND allow_memory_egress = 0)),
      CHECK ((scope = 'global' AND project_id IS NULL) OR
             (scope = 'project' AND project_id IS NOT NULL))
  );
  CREATE UNIQUE INDEX consent_global ON transmission_consents(provider_id, endpoint_id)
      WHERE scope = 'global';
  CREATE UNIQUE INDEX consent_project ON transmission_consents(project_id, provider_id, endpoint_id)
      WHERE scope = 'project';
""";
}
