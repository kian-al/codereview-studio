import type { DiffFile, PullRequest } from '../src/types/models';
import { inferDiffLanguage, parseUnifiedDiff } from './gitService';

const ALLOWED_GITHUB_HOSTS = new Set(['api.github.com']);
const ALLOWED_GITLAB_HOSTS = new Set(['gitlab.com']);

function parseGitHubRepo(repoUrl: string): { owner: string; repo: string } | null {
  const m = repoUrl.match(/github\.com[:/]([^/]+)\/([^/.]+)(?:\.git)?/i);
  if (!m) return null;
  return { owner: m[1], repo: m[2] };
}

function parseGitLabProject(repoUrl: string): string | null {
  const m = repoUrl.match(/gitlab\.com[:/](.+?)(?:\.git)?$/i);
  return m?.[1] ?? null;
}

function buildDiffFromPatch(filePath: string, status: string, patch: string, additions: number, deletions: number): DiffFile {
  const synthetic = `diff --git a/${filePath} b/${filePath}\n--- a/${filePath}\n+++ b/${filePath}\n${patch}\n`;
  const parsed = parseUnifiedDiff(synthetic);
  if (parsed[0]) {
    parsed[0].status = status === 'added' ? 'added' : status === 'removed' ? 'deleted' : 'modified';
    return parsed[0];
  }
  return {
    id: `remote-${filePath}`,
    path: filePath,
    status: status === 'added' ? 'added' : status === 'removed' ? 'deleted' : 'modified',
    language: inferDiffLanguage(filePath),
    additions,
    deletions,
    hunks: [],
  };
}

export async function fetchGitHubPullRequests(params: {
  projectId: string;
  repoUrl: string;
  token?: string | null;
  limit?: number;
}): Promise<PullRequest[]> {
  const parsed = parseGitHubRepo(params.repoUrl);
  if (!parsed) {
    throw new Error(`Invalid GitHub repository URL: ${params.repoUrl}`);
  }

  const baseUrl = new URL(`https://api.github.com/repos/${parsed.owner}/${parsed.repo}/pulls?state=open&per_page=${params.limit ?? 5}`);
  if (!ALLOWED_GITHUB_HOSTS.has(baseUrl.hostname)) {
    throw new Error('Disallowed GitHub API host.');
  }

  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'CodeReviewStudio/0.1',
  };
  if (params.token) {
    headers.Authorization = `Bearer ${params.token}`;
  }

  const res = await fetch(baseUrl, { headers });
  if (!res.ok) {
    throw new Error(`GitHub API error (${res.status}): ${await res.text()}`);
  }

  const rawPrs = (await res.json()) as Array<{
    number: number;
    title: string;
    body?: string;
    user?: { login?: string };
    head?: { ref?: string; sha?: string };
    base?: { ref?: string };
    updated_at?: string;
  }>;

  const prs: PullRequest[] = [];
  for (const pr of rawPrs) {
    const filesRes = await fetch(
      `https://api.github.com/repos/${parsed.owner}/${parsed.repo}/pulls/${pr.number}/files?per_page=30`,
      { headers }
    );
    const rawFiles = filesRes.ok
      ? ((await filesRes.json()) as Array<{
          filename: string;
          status: string;
          additions: number;
          deletions: number;
          patch?: string;
        }>)
      : [];

    const files = rawFiles.map((f) =>
      buildDiffFromPatch(f.filename, f.status, f.patch ?? '', f.additions, f.deletions)
    );
    const additions = rawFiles.reduce((acc, f) => acc + f.additions, 0);
    const deletions = rawFiles.reduce((acc, f) => acc + f.deletions, 0);

    prs.push({
      id: `gh-${params.projectId}-${pr.number}`,
      number: pr.number,
      projectId: params.projectId,
      host: 'github',
      title: pr.title,
      description: pr.body || 'Imported from GitHub Pull Request.',
      author: pr.user?.login || 'github-user',
      authorHandle: `@${pr.user?.login || 'github-user'}`,
      sourceBranch: pr.head?.ref || 'feature',
      targetBranch: pr.base?.ref || 'main',
      status: 'pending',
      updatedAt: pr.updated_at || new Date().toISOString(),
      commitSha: (pr.head?.sha || 'unknown').slice(0, 7),
      changedFilesCount: files.length,
      additions,
      deletions,
      aiSummary: 'Ready for AI and static security analysis.',
      riskAssessment: additions + deletions > 300 ? 'elevated' : 'moderate',
      files,
      inlineComments: [],
      reviewHistory: [],
    });
  }

  return prs;
}

export async function fetchGitLabMergeRequests(params: {
  projectId: string;
  repoUrl: string;
  token?: string | null;
  limit?: number;
}): Promise<PullRequest[]> {
  const projectPath = parseGitLabProject(params.repoUrl);
  if (!projectPath) {
    throw new Error(`Invalid GitLab repository URL: ${params.repoUrl}`);
  }

  const encodedPath = encodeURIComponent(projectPath);
  const url = new URL(`https://gitlab.com/api/v4/projects/${encodedPath}/merge_requests?state=opened&per_page=${params.limit ?? 5}`);
  if (!ALLOWED_GITLAB_HOSTS.has(url.hostname)) {
    throw new Error('Disallowed GitLab API host.');
  }

  const headers: Record<string, string> = {
    'User-Agent': 'CodeReviewStudio/0.1',
  };
  if (params.token) {
    headers['PRIVATE-TOKEN'] = params.token;
  }

  const res = await fetch(url, { headers });
  if (!res.ok) {
    throw new Error(`GitLab API error (${res.status}): ${await res.text()}`);
  }

  const rawMrs = (await res.json()) as Array<{
    iid: number;
    title: string;
    description?: string;
    author?: { name?: string; username?: string };
    source_branch?: string;
    target_branch?: string;
    updated_at?: string;
    sha?: string;
  }>;

  const prs: PullRequest[] = [];
  for (const mr of rawMrs) {
    const changesRes = await fetch(
      `https://gitlab.com/api/v4/projects/${encodedPath}/merge_requests/${mr.iid}/changes`,
      { headers }
    );
    const changesPayload = changesRes.ok
      ? ((await changesRes.json()) as {
          changes?: Array<{
            new_path: string;
            new_file?: boolean;
            deleted_file?: boolean;
            diff?: string;
          }>;
        })
      : { changes: [] };

    const files = (changesPayload.changes ?? []).map((c) => {
      const status = c.new_file ? 'added' : c.deleted_file ? 'removed' : 'modified';
      return buildDiffFromPatch(c.new_path, status, c.diff ?? '', 0, 0);
    });
    const additions = files.reduce((a, f) => a + f.additions, 0);
    const deletions = files.reduce((a, f) => a + f.deletions, 0);

    prs.push({
      id: `gl-${params.projectId}-${mr.iid}`,
      number: mr.iid,
      projectId: params.projectId,
      host: 'gitlab',
      title: mr.title,
      description: mr.description || 'Imported from GitLab Merge Request.',
      author: mr.author?.name || mr.author?.username || 'gitlab-user',
      authorHandle: `@${mr.author?.username || 'gitlab-user'}`,
      sourceBranch: mr.source_branch || 'feature',
      targetBranch: mr.target_branch || 'main',
      status: 'pending',
      updatedAt: mr.updated_at || new Date().toISOString(),
      commitSha: (mr.sha || 'unknown').slice(0, 7),
      changedFilesCount: files.length,
      additions,
      deletions,
      aiSummary: 'Ready for AI and static security analysis.',
      riskAssessment: additions + deletions > 300 ? 'elevated' : 'moderate',
      files,
      inlineComments: [],
      reviewHistory: [],
    });
  }

  return prs;
}
