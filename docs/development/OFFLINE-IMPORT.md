# Offline migration of local project metadata

This is an explicit maintenance command for a trusted, locally built backend. It does not run on desktop startup. Use a disposable copy for rehearsal and keep the original protected. Never stage a profile in a Git checkout or an externally synced folder.

## Eligibility

- Close the legacy application and all writers for the entire operation. Use a local SQLite file with no journal, WAL or SHM companions. If any remain, stop. Do not remove them. Use the legacy application's supported shutdown or backup process.
- The source must match the checked Node or C# initial schema exactly. The file size limit is 512 MiB. All 1–100 projects must be local, have distinct existing Git directories, have valid local target branches, and pass the same metadata screening as native project registration.
- Choose a trusted, existing private parent outside repositories. The destination directory must be new. Allow room for staging, a backup and the new profile. Use canonical absolute paths with no symlink or junction components.
- Confirm that each repository path belongs to you and is intended for import. The command reads local Git metadata from those paths. It does not fetch objects, activate provider connections or start indexing.

## Run once with a new destination

Use the release host for your platform, substituting the absolute paths below. In PowerShell use the call operator if the executable path is quoted.

    codereview-backend --import-legacy "<closed source file>" --data-dir "<new profile directory>"

Exit 1 means refusal. Do not treat a refusal as permission to edit the source or clear a journal. Exit 0 means the new directory was activated. Inspect its permissions before use. A crash can leave a private staging directory containing sensitive data. Keep that directory protected for recovery.

## Verify and retain

The new profile contains verification.sqlite at application schema 3 and a protected legacy.sqlite.bak. The backup retains the legacy data, including any encrypted credential records. Never attach it to issues, logs or CI. Keep the original and backup under owner control.

Open the new profile with the backend using the same --data-dir argument. The regular Tauri build uses its own platform app data location. It does not switch to an arbitrary CLI destination. Do not overwrite an existing desktop profile. Desktop profile selection and the canonical codereview-v2.sqlite cutover remain pending.

Expect fresh project IDs, directory-derived names, the current committed checkout SHA, and preserved description, instructions and local review target. Index state, credentials, review history, provider configuration, jobs and other legacy tables do not transfer to the active profile. Verify the project count, settings and current target tip. If anything differs, keep the legacy profile and investigate before using the new one. No automatic rollback or destructive cleanup is performed.
