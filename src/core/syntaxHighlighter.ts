export type TokenType =
  | 'plain'
  | 'keyword'
  | 'string'
  | 'type'
  | 'function'
  | 'number'
  | 'comment'
  | 'operator';

export interface SyntaxToken {
  type: TokenType;
  value: string;
}

const KEYWORDS_BY_LANG: Record<string, Set<string>> = {
  typescript: new Set([
    'import',
    'export',
    'from',
    'const',
    'let',
    'var',
    'function',
    'async',
    'await',
    'return',
    'if',
    'else',
    'try',
    'catch',
    'finally',
    'throw',
    'new',
    'class',
    'interface',
    'type',
    'implements',
    'extends',
    'private',
    'public',
    'readonly',
    'true',
    'false',
    'null',
    'undefined',
    'for',
    'of',
    'in',
    'switch',
    'case',
    'break',
    'default',
    'as',
  ]),
  go: new Set([
    'package',
    'import',
    'func',
    'return',
    'if',
    'else',
    'for',
    'range',
    'struct',
    'interface',
    'type',
    'var',
    'const',
    'defer',
    'go',
    'select',
    'case',
    'default',
    'nil',
    'true',
    'false',
    'err',
  ]),
  python: new Set([
    'import',
    'from',
    'def',
    'async',
    'await',
    'return',
    'if',
    'elif',
    'else',
    'for',
    'in',
    'with',
    'as',
    'try',
    'except',
    'raise',
    'class',
    'None',
    'True',
    'False',
    'and',
    'or',
    'not',
  ]),
  sql: new Set([
    'SELECT',
    'FROM',
    'WHERE',
    'INSERT',
    'INTO',
    'VALUES',
    'UPDATE',
    'SET',
    'DELETE',
    'CREATE',
    'TABLE',
    'INDEX',
    'ON',
    'AND',
    'OR',
    'NOT',
    'NULL',
    'PRIMARY',
    'KEY',
    'UNIQUE',
    'BEGIN',
    'COMMIT',
    'ISOLATION',
    'LEVEL',
    'SERIALIZABLE',
    'FOR',
    'LIMIT',
  ]),
  yaml: new Set(['true', 'false', 'null', 'rules', 'severity', 'enabled', 'include', 'exclude']),
};

const BUILTIN_TYPES = new Set([
  'Promise',
  'string',
  'number',
  'boolean',
  'void',
  'Record',
  'Map',
  'Set',
  'Error',
  'Date',
  'Buffer',
  'Request',
  'Response',
  'NextFunction',
  'Transaction',
  'LedgerEntry',
  'PaymentIntent',
  'IdempotencyRecord',
  'AuthContext',
  'SessionToken',
  'TelemetryBatch',
  'UUID',
  'Decimal',
  'context',
  'error',
]);

/**
 * Pure deterministic tokenizer for code diff rendering.
 * Keeps rendering fast and avoids external highlighter runtime bloat.
 */
export function tokenizeCodeLine(line: string, language: string): SyntaxToken[] {
  if (!line) return [{ type: 'plain', value: '' }];

  const keywords = KEYWORDS_BY_LANG[language] ?? KEYWORDS_BY_LANG.typescript;
  const tokens: SyntaxToken[] = [];
  let i = 0;

  const push = (type: TokenType, value: string) => {
    if (!value) return;
    const prev = tokens[tokens.length - 1];
    if (prev && prev.type === type) {
      prev.value += value;
    } else {
      tokens.push({ type, value });
    }
  };

  while (i < line.length) {
    const ch = line[i];
    const next = line[i + 1];

    // Comments
    if (
      (ch === '/' && next === '/') ||
      (ch === '-' && next === '-' && language === 'sql') ||
      (ch === '#' && (language === 'python' || language === 'yaml'))
    ) {
      push('comment', line.slice(i));
      break;
    }

    // Strings
    if (ch === "'" || ch === '"' || ch === '`') {
      const quote = ch;
      let j = i + 1;
      while (j < line.length) {
        if (line[j] === '\\') {
          j += 2;
          continue;
        }
        if (line[j] === quote) {
          j++;
          break;
        }
        j++;
      }
      push('string', line.slice(i, j));
      i = j;
      continue;
    }

    // Numbers
    if (/[0-9]/.test(ch) && (i === 0 || !/[a-zA-Z0-9_$]/.test(line[i - 1]))) {
      let j = i;
      while (j < line.length && /[0-9._xXa-fA-F]/.test(line[j])) j++;
      push('number', line.slice(i, j));
      i = j;
      continue;
    }

    // Identifiers
    if (/[a-zA-Z_$]/.test(ch)) {
      let j = i;
      while (j < line.length && /[a-zA-Z0-9_$]/.test(line[j])) j++;
      const word = line.slice(i, j);
      const afterWord = line[j];

      if (keywords.has(word) || (language === 'sql' && keywords.has(word.toUpperCase()))) {
        push('keyword', word);
      } else if (BUILTIN_TYPES.has(word) || (/^[A-Z][a-zA-Z0-9]+$/.test(word) && afterWord !== '(')) {
        push('type', word);
      } else if (afterWord === '(') {
        push('function', word);
      } else {
        push('plain', word);
      }
      i = j;
      continue;
    }

    // Operators / punctuation
    if (/[=<>!+\-*/%&|^?:{}()[\].,;]/.test(ch)) {
      push('operator', ch);
      i++;
      continue;
    }

    push('plain', ch);
    i++;
  }

  return tokens;
}
