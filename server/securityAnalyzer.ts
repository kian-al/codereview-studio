import crypto from 'node:crypto';
import type { DiffFile, ProjectRule, ReviewFinding } from '../src/types/models';

interface StaticPatternRule {
  id: string;
  title: string;
  severity: ReviewFinding['severity'];
  category: ReviewFinding['category'];
  cwe?: string;
  owasp?: string;
  confidence: number;
  pattern: RegExp;
  explanation: string;
  impact: string;
  suggestedFix: string;
  ruleHint: string;
}

const STATIC_SECURITY_RULES: StaticPatternRule[] = [
  {
    id: 'static-sqli-template',
    title: 'Potential SQL injection via interpolated query string',
    severity: 'critical',
    category: 'security',
    cwe: 'CWE-89',
    owasp: 'A03:2021 Injection',
    confidence: 95,
    pattern: /(`[^`]*(?:SELECT|INSERT|UPDATE|DELETE)\b[^`]*\$\{[^}]+\}[^`]*`|(?:SELECT|INSERT|UPDATE|DELETE)\b[^\n]*['"]\s*\+\s*[a-zA-Z_])/i,
    explanation:
      'An SQL query interpolates or concatenates a runtime expression directly into SQL text instead of binding parameterized placeholders.',
    impact:
      'Untrusted input reaching this query can alter SQL semantics, disclose unauthorized records, or corrupt database state.',
    suggestedFix:
      "Use parameterized placeholders (e.g. `db.query('SELECT ... WHERE id = $1', [id])` or `db.prepare('... WHERE id = ?').all(id)`).",
    ruleHint: 'parameterized SQL',
  },
  {
    id: 'static-cmdi-shell',
    title: 'Command injection risk via shell-invoked subprocess execution',
    severity: 'critical',
    category: 'security',
    cwe: 'CWE-78',
    owasp: 'A03:2021 Injection',
    confidence: 92,
    pattern: /\b(?:execSync|exec)\s*\([^)]*(?:\$\{|\+)|\bshell\s*:\s*true\b|\bsubprocess\.[A-Za-z_]+\([^)]*shell\s*=\s*True/i,
    explanation:
      'Process execution uses a shell interpreter or interpolated command string, allowing metacharacter injection if external data reaches the command.',
    impact: 'Arbitrary OS command execution under the application process privileges.',
    suggestedFix:
      'Use `execFile` / `spawn` with an explicit argument array and `shell: false`.',
    ruleHint: 'command injection',
  },
  {
    id: 'static-timing-hmac',
    title: 'Timing-unsafe equality comparison on cryptographic signature or secret',
    severity: 'high',
    category: 'security',
    cwe: 'CWE-208',
    owasp: 'A02:2021 Cryptographic Failures',
    confidence: 91,
    pattern: /\b(?:signature|hmac|digest|expectedSig|actualSig|webhookSecret|secretToken)\b\s*(?:===|==|!==|!=)\s*[a-zA-Z0-9_.]+/i,
    explanation:
      'Comparing cryptographic signatures or secrets with standard equality operators short-circuits on the first mismatched byte, leaking timing side channels.',
    impact: 'Enables progressive signature forgery via statistical timing analysis.',
    suggestedFix:
      'Use `crypto.timingSafeEqual(Buffer.from(expected, "utf8"), Buffer.from(actual, "utf8"))` after verifying equal buffer lengths.',
    ruleHint: 'constant-time',
  },
  {
    id: 'static-hardcoded-secret',
    title: 'Hardcoded secret or API credential literal detected in source',
    severity: 'critical',
    category: 'security',
    cwe: 'CWE-798',
    owasp: 'A07:2021 Identification and Authentication Failures',
    confidence: 96,
    pattern: /(?:sk-(?:live|proj|ant)-[A-Za-z0-9_\-]{12,}|ghp_[A-Za-z0-9]{20,}|AIza[0-9A-Za-z\-_]{20,}|(?:api[_-]?key|secret|password)\s*[:=]\s*['"][A-Za-z0-9_\-]{16,}['"])/,
    explanation:
      'A secret-like token or credential literal appears directly inside tracked source code rather than environment or OS keychain storage.',
    impact: 'Credential leakage into Git history and unauthorized access to third-party or production services.',
    suggestedFix:
      'Remove the hardcoded literal, rotate the credential if real, and load it from `process.env` or OS-backed secure storage.',
    ruleHint: 'secret',
  },
  {
    id: 'static-xss-sink',
    title: 'Unsafe raw HTML injection sink detected',
    severity: 'high',
    category: 'security',
    cwe: 'CWE-79',
    owasp: 'A03:2021 Injection',
    confidence: 90,
    pattern: /\b(?:dangerouslySetInnerHTML|innerHTML\s*=|outerHTML\s*=|document\.write\s*\()/,
    explanation:
      'Writing dynamic strings directly into raw HTML DOM sinks bypasses framework auto-escaping.',
    impact: 'Cross-site scripting (XSS) allowing arbitrary script execution in user sessions.',
    suggestedFix: 'Render content using safe framework text nodes or sanitize with a strict allowlist sanitizer.',
    ruleHint: 'XSS',
  },
  {
    id: 'static-float-currency',
    title: 'Floating-point arithmetic used for monetary calculation',
    severity: 'medium',
    category: 'business-logic',
    confidence: 86,
    pattern: /\b(?:amount|price|payout|total|fee|currency|netAmount|grossAmount)[A-Za-z0-9_]*\b[^\n]*(?:\*|\+|\-)\s*[^\n]*\.toFixed\s*\(\s*2\s*\)/i,
    explanation:
      'IEEE-754 floating-point arithmetic with `.toFixed(2)` introduces rounding drift across financial settlements and ledger totals.',
    impact: 'Accumulated cent-level discrepancies in billing or double-entry accounting.',
    suggestedFix: 'Compute monetary values in integer minor units (cents/basis points) or a fixed-point decimal library.',
    ruleHint: 'currency',
  },
];

export function runStaticSecurityAndRuleAnalysis(params: {
  prId: string;
  projectId: string;
  files: DiffFile[];
  rules: ProjectRule[];
}): ReviewFinding[] {
  const findings: ReviewFinding[] = [];
  const enabledRules = params.rules.filter((r) => r.enabled);
  const now = new Date().toISOString();

  for (const file of params.files) {
    for (const hunk of file.hunks) {
      for (const line of hunk.lines) {
        // Analyze added lines (new code introduced in the diff)
        if (line.type !== 'add' || !line.newLineNumber) continue;
        const content = line.content;
        if (!content.trim() || content.trim().startsWith('//') || content.trim().startsWith('#')) {
          continue;
        }

        for (const check of STATIC_SECURITY_RULES) {
          if (!check.pattern.test(content)) continue;

          // Match against enabled repository rules if applicable
          const matchedRule = enabledRules.find((r) =>
            `${r.name} ${r.description}`.toLowerCase().includes(check.ruleHint.toLowerCase())
          );

          const hash = crypto
            .createHash('sha1')
            .update(`${params.prId}:${file.path}:${line.newLineNumber}:${check.id}`)
            .digest('hex')
            .slice(0, 10);

          findings.push({
            id: `find-static-${hash}`,
            prId: params.prId,
            projectId: params.projectId,
            title: check.title,
            severity: check.severity,
            category: check.category,
            status: 'open',
            filePath: file.path,
            lineNumber: line.newLineNumber,
            explanation: check.explanation,
            impact: check.impact,
            sourceEvidence: content.trim(),
            violatedRuleId: matchedRule?.id,
            violatedRuleName: matchedRule?.name,
            suggestedFix: check.suggestedFix,
            confidence: check.confidence,
            cwe: check.cwe,
            owasp: check.owasp,
            createdAt: now,
          });
        }
      }
    }
  }

  return findings;
}

export function redactSecretsInPrompt(text: string): string {
  return text
    .replace(/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g, '[REDACTED_PRIVATE_KEY]')
    .replace(/Bearer\s+[A-Za-z0-9._\-]{12,}/gi, 'Bearer [REDACTED_TOKEN]')
    .replace(/sk-(?:live-|proj-|ant-)?[A-Za-z0-9_\-]{16,}/g, '[REDACTED_API_KEY]')
    .replace(/ghp_[A-Za-z0-9]{20,}/g, '[REDACTED_GITHUB_TOKEN]')
    .replace(/AIza[0-9A-Za-z\-_]{20,}/g, '[REDACTED_GOOGLE_KEY]')
    .replace(/((?:password|secret|api_key|apiKey|token)\s*[:=]\s*['"])[^'"]{8,}(['"])/gi, '$1[REDACTED]$2');
}
