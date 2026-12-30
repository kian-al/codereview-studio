import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import type { DiffFile, DiffHunk, DiffLine, GitHost } from '../src/types/models';

const execFileAsync = promisify(execFile);

const SAFE_GIT_REF = /^[a-zA-Z0-9._/^~@{}\-]+$/;

export interface LocalRepoInspection {
  name: string;
  fullName: string;
  host: GitHost;
  repoUrl: string;
  localPath: string;
  currentBranch: string;
  availableBranches: string[];
  headCommit: string;
  language: string;
  framework: string;
  description: string;
}

export function assertValidRepoRoot(repoPath: string): string {
  if (!repoPath || typeof repoPath !== 'string') {
    throw new Error('Repository path is required.');
  }
  const resolved = path.resolve(repoPath.trim());
  if (!fs.existsSync(resolved) || !fs.statSync(resolved).isDirectory()) {
    throw new Error(`Directory does not exist: ${resolved}`);
  }
  if (fs.lstatSync(resolved).isSymbolicLink()) throw new Error('Linked repository root');
  const gitDir = resolveSafeRepoFile(resolved, '.git');
  if (!fs.existsSync(gitDir)) {
    throw new Error(`Not a Git repository (missing .git directory): ${resolved}`);
  }
  return resolved;
}

export function resolveSafeRepoFile(repoRoot: string, relPath: string): string {
  const root = path.resolve(repoRoot);
  const resolved = path.resolve(root, relPath);
  if (resolved !== root && !resolved.startsWith(root + path.sep)) {
    throw new Error(`Path escapes repository root: ${relPath}`);
  }
  if (path.isAbsolute(relPath) || relPath.includes(':') || relPath.split(/[\\/]/).includes('..')) {
    throw new Error('Invalid repository path');
  }
  let current = root;
  for (const component of ['', ...path.relative(root, resolved).split(path.sep)]) {
    current = path.join(current, component);
    const entry = fs.lstatSync(current, { throwIfNoEntry: false });
    if (!entry) break;
    if (entry.isSymbolicLink()) throw new Error('Linked repository path');
  }
  return resolved;
}

export function assertSafeGitRef(ref: string): string {
  const trimmed = ref.trim();
  if (!trimmed || trimmed.startsWith('-') || !SAFE_GIT_REF.test(trimmed)) {
    throw new Error(`Invalid Git ref: ${ref}`);
  }
  return trimmed;
}

export async function runGit(repoRoot: string, args: string[]): Promise<string> {
  const root = assertValidRepoRoot(repoRoot);
  const { stdout } = await execFileAsync('git', args, {
    cwd: root,
    maxBuffer: 20 * 1024 * 1024,
    windowsHide: true,
  });
  return stdout;
}

export async function inspectLocalRepository(repoPath: string): Promise<LocalRepoInspection> {
  const root = assertValidRepoRoot(repoPath);

  let currentBranch = 'main';
  try {
    currentBranch = (await runGit(root, ['rev-parse', '--abbrev-ref', 'HEAD'])).trim() || 'main';
  } catch {
    currentBranch = 'main';
  }

  let headCommit = 'unborn';
  try {
    headCommit = (await runGit(root, ['rev-parse', '--short', 'HEAD'])).trim() || 'unborn';
  } catch {
    headCommit = 'unborn';
  }

  let availableBranches: string[] = [currentBranch];
  try {
    const out = await runGit(root, ['branch', '--format=%(refname:short)']);
    const list = out
      .split('\n')
      .map((b) => b.trim())
      .filter(Boolean);
    if (list.length > 0) availableBranches = Array.from(new Set([currentBranch, ...list]));
  } catch {
    // Keep default
  }

  let remoteUrl = '';
  try {
    remoteUrl = (await runGit(root, ['remote', 'get-url', 'origin'])).trim();
  } catch {
    remoteUrl = '';
  }

  const name = path.basename(root);
  let host: GitHost = 'local';
  let fullName = `local/${name}`;
  if (remoteUrl.includes('github.com')) {
    host = 'github';
    const match = remoteUrl.match(/github\.com[:/](.+?)(?:\.git)?$/i);
    if (match?.[1]) fullName = match[1];
  } else if (remoteUrl.includes('gitlab.com')) {
    host = 'gitlab';
    const match = remoteUrl.match(/gitlab\.com[:/](.+?)(?:\.git)?$/i);
    if (match?.[1]) fullName = match[1];
  }

  const { language, framework, description } = detectStack(root);

  return {
    name,
    fullName,
    host,
    repoUrl: remoteUrl || root,
    localPath: root,
    currentBranch,
    availableBranches,
    headCommit,
    language,
    framework,
    description,
  };
}

function detectStack(repoRoot: string): { language: string; framework: string; description: string } {
  const pkgPath = resolveSafeRepoFile(repoRoot, 'package.json');
  if (fs.existsSync(pkgPath)) {
    try {
      const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8')) as {
        description?: string;
        dependencies?: Record<string, string>;
        devDependencies?: Record<string, string>;
      };
      const deps = { ...pkg.dependencies, ...pkg.devDependencies };
      const isTs = Boolean(deps.typescript || fs.existsSync(path.join(repoRoot, 'tsconfig.json')));
      const framework = deps.react
        ? 'React / Vite'
        : deps.fastify
        ? 'Node.js / Fastify'
        : deps.express
        ? 'Node.js / Express'
        : deps.next
        ? 'Next.js'
        : 'Node.js';
      return {
        language: isTs ? 'TypeScript' : 'JavaScript',
        framework,
        description: pkg.description || `Local ${isTs ? 'TypeScript' : 'JavaScript'} repository.`,
      };
    } catch {
      // Fallback
    }
  }
  if (fs.existsSync(path.join(repoRoot, 'go.mod'))) {
    return { language: 'Go', framework: 'Go Module', description: 'Local Go repository.' };
  }
  if (
    fs.existsSync(path.join(repoRoot, 'pyproject.toml')) ||
    fs.existsSync(path.join(repoRoot, 'requirements.txt'))
  ) {
    return { language: 'Python', framework: 'Python', description: 'Local Python repository.' };
  }
  if (fs.existsSync(path.join(repoRoot, 'Cargo.toml'))) {
    return { language: 'Rust', framework: 'Cargo', description: 'Local Rust repository.' };
  }
  return { language: 'Multi-language', framework: 'Local Git', description: 'Connected local Git repository.' };
}

export async function listRepositorySourceFiles(repoRoot: string): Promise<string[]> {
  const root = assertValidRepoRoot(repoRoot);
  const trackedOut = await runGit(root, ['ls-files']);
  const untrackedOut = await runGit(root, ['ls-files', '--others', '--exclude-standard']);

  const all = new Set<string>();
  for (const raw of `${trackedOut}\n${untrackedOut}`.split('\n')) {
    const rel = raw.trim();
    if (!rel) continue;
    if (
      rel.startsWith('node_modules/') ||
      rel.startsWith('dist/') ||
      rel.startsWith('.git/') ||
      rel.endsWith('.lock') ||
      rel.endsWith('.png') ||
      rel.endsWith('.jpg') ||
      rel.endsWith('.ico') ||
      rel.endsWith('.sqlite')
    ) {
      continue;
    }
    const full = resolveSafeRepoFile(root, rel);
    if (fs.existsSync(full) && fs.statSync(full).isFile()) {
      all.add(rel);
    }
  }
  return Array.from(all).sort();
}

export async function getRepositoryDiffFiles(
  repoRoot: string,
  options?: { baseRef?: string; headRef?: string }
): Promise<{
  files: DiffFile[];
  commitSha: string;
  diffTitle: string;
  diffDescription: string;
  author: string;
  sourceBranch: string;
}> {
  const root = assertValidRepoRoot(repoRoot);
  const currentBranch = (await runGit(root, ['rev-parse', '--abbrev-ref', 'HEAD'])).trim() || 'main';
  const commitSha = (await runGit(root, ['rev-parse', '--short', 'HEAD'])).trim() || 'HEAD';
  let author = 'Local Developer';
  let lastSubject = 'Working tree changes';
  try {
    author = (await runGit(root, ['log', '-1', '--format=%an'])).trim() || 'Local Developer';
    lastSubject = (await runGit(root, ['log', '-1', '--format=%s'])).trim() || 'Latest commit';
  } catch {
    // Fallback
  }

  let rawDiff = '';
  let diffTitle = lastSubject;
  let diffDescription = '';

  if (options?.baseRef && options?.headRef) {
    const base = assertSafeGitRef(options.baseRef);
    const head = assertSafeGitRef(options.headRef);
    rawDiff = await runGit(root, ['diff', '--unified=3', `${base}...${head}`]);
    diffTitle = `Diff ${base}..${head}`;
    diffDescription = `Real Git diff between ${base} and ${head}.`;
  } else {
    // 1. Check working tree + staged changes against HEAD first
    const workingDiff = await runGit(root, ['diff', '--unified=3', 'HEAD']);
    if (workingDiff.trim().length > 0) {
      rawDiff = workingDiff;
      diffTitle = `Working changes on ${currentBranch}`;
      diffDescription = `Uncommitted working tree and staged changes against HEAD (${commitSha}).`;
    } else {
      // 2. Otherwise inspect HEAD~1..HEAD (latest commit)
      try {
        rawDiff = await runGit(root, ['diff', '--unified=3', 'HEAD~1', 'HEAD']);
        diffTitle = lastSubject;
        diffDescription = `Commit ${commitSha} on branch ${currentBranch}.`;
      } catch {
        // Initial single commit repo: show root commit diff
        rawDiff = await runGit(root, ['show', '--format=', '--unified=3', 'HEAD']);
        diffTitle = lastSubject;
        diffDescription = `Initial commit ${commitSha} on branch ${currentBranch}.`;
      }
    }
  }

  // Also include untracked text files if working tree has new files
  const untrackedOut = await runGit(root, ['ls-files', '--others', '--exclude-standard']);
  const untrackedFiles = untrackedOut
    .split('\n')
    .map((s) => s.trim())
    .filter((f) => f && !f.startsWith('node_modules/') && !f.startsWith('dist/'));

  const parsed = parseUnifiedDiff(rawDiff);

  for (const rel of untrackedFiles) {
    if (parsed.some((f) => f.path === rel)) continue;
    const full = resolveSafeRepoFile(root, rel);
    if (!fs.existsSync(full) || !fs.statSync(full).isFile()) continue;
    const content = fs.readFileSync(full, 'utf8');
    if (content.includes('\0')) continue;
    const lines = content.split('\n');
    const diffLines: DiffLine[] = lines.map((line, idx) => ({
      id: `untracked-${rel}-${idx + 1}`,
      type: 'add',
      oldLineNumber: null,
      newLineNumber: idx + 1,
      content: line,
    }));
    parsed.push({
      id: `file-${rel}`,
      path: rel,
      status: 'added',
      language: inferDiffLanguage(rel),
      additions: lines.length,
      deletions: 0,
      hunks: [
        {
          id: `hunk-${rel}-0`,
          header: `@@ -0,0 +1,${lines.length} @@ (new untracked file)`,
          oldStart: 0,
          newStart: 1,
          lines: diffLines,
        },
      ],
    });
  }

  return {
    files: parsed,
    commitSha,
    diffTitle,
    diffDescription,
    author,
    sourceBranch: currentBranch,
  };
}

export function inferDiffLanguage(filePath: string): DiffFile['language'] {
  const lower = filePath.toLowerCase();
  if (lower.endsWith('.go')) return 'go';
  if (lower.endsWith('.py')) return 'python';
  if (lower.endsWith('.sql')) return 'sql';
  if (lower.endsWith('.yaml') || lower.endsWith('.yml')) return 'yaml';
  return 'typescript';
}

export function parseUnifiedDiff(rawDiff: string): DiffFile[] {
  if (!rawDiff.trim()) return [];
  const files: DiffFile[] = [];
  const chunks = rawDiff.split(/^diff --git /m).filter((c) => c.trim().length > 0);

  chunks.forEach((chunk, fileIdx) => {
    const lines = chunk.split('\n');
    const headerLine = lines[0] ?? '';
    const match = headerLine.match(/^a\/(.+?) b\/(.+)$/);
    const filePath = match?.[2] ?? match?.[1] ?? `unknown-${fileIdx}`;

    let status: DiffFile['status'] = 'modified';
    if (chunk.includes('\nnew file mode ')) status = 'added';
    else if (chunk.includes('\ndeleted file mode ')) status = 'deleted';

    const hunks: DiffHunk[] = [];
    let currentHunk: DiffHunk | null = null;
    let oldLine = 0;
    let newLine = 0;
    let additions = 0;
    let deletions = 0;
    let lineSeq = 0;

    for (let i = 1; i < lines.length; i++) {
      const line = lines[i];
      if (line.startsWith('@@ ')) {
        const hm = line.match(/^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/);
        oldLine = hm ? Number(hm[1]) : 1;
        newLine = hm ? Number(hm[2]) : 1;
        currentHunk = {
          id: `hunk-${fileIdx}-${hunks.length}`,
          header: line,
          oldStart: oldLine,
          newStart: newLine,
          lines: [],
        };
        hunks.push(currentHunk);
        continue;
      }

      if (!currentHunk) continue;
      if (line.startsWith('\\ No newline at end of file')) continue;

      lineSeq += 1;
      if (line.startsWith('+')) {
        additions += 1;
        currentHunk.lines.push({
          id: `dl-${fileIdx}-${lineSeq}`,
          type: 'add',
          oldLineNumber: null,
          newLineNumber: newLine,
          content: line.slice(1),
        });
        newLine += 1;
      } else if (line.startsWith('-')) {
        deletions += 1;
        currentHunk.lines.push({
          id: `dl-${fileIdx}-${lineSeq}`,
          type: 'del',
          oldLineNumber: oldLine,
          newLineNumber: null,
          content: line.slice(1),
        });
        oldLine += 1;
      } else if (line.startsWith(' ') || line === '') {
        // Ignore trailing empty line after final newline
        if (line === '' && i === lines.length - 1) continue;
        currentHunk.lines.push({
          id: `dl-${fileIdx}-${lineSeq}`,
          type: 'context',
          oldLineNumber: oldLine,
          newLineNumber: newLine,
          content: line.startsWith(' ') ? line.slice(1) : line,
        });
        oldLine += 1;
        newLine += 1;
      }
    }

    if (hunks.length > 0) {
      files.push({
        id: `diff-file-${fileIdx}-${filePath}`,
        path: filePath,
        status,
        language: inferDiffLanguage(filePath),
        additions,
        deletions,
        hunks,
      });
    }
  });

  return files;
}

export function readRepoFileLines(repoRoot: string, relPath: string): string[] | null {
  try {
    const full = resolveSafeRepoFile(repoRoot, relPath);
    if (!fs.existsSync(full) || !fs.statSync(full).isFile()) return null;
    return fs.readFileSync(full, 'utf8').split('\n');
  } catch {
    return null;
  }
}
