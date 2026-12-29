import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Columns2,
  MessageSquarePlus,
  Rows3,
  Send,
} from 'lucide-react';
import { tokenizeCodeLine } from '../../core/syntaxHighlighter';
import type { DiffFile, DiffLine, DiffViewMode, InlineComment, ReviewFinding } from '../../types/models';
import { Button, FindingStatusText, SeverityLabel } from '../../components/ui/Primitives';

interface DiffViewerProps {
  files: DiffFile[];
  activeFile: DiffFile | undefined;
  diffMode: DiffViewMode;
  onDiffModeChange: (mode: DiffViewMode) => void;
  findings: ReviewFinding[];
  inlineComments: InlineComment[];
  highlightedLine: number | null;
  selectedFindingId: string | null;
  onSelectFinding: (finding: ReviewFinding) => void;
  onSelectFile: (path: string) => void;
  onAddComment: (filePath: string, lineNumber: number, body: string) => void;
}

const TOKEN_CLASS: Record<string, string> = {
  plain: 'text-[var(--crs-text-primary)]',
  keyword: 'text-[var(--syn-keyword)] font-medium',
  string: 'text-[var(--syn-string)]',
  type: 'text-[var(--syn-type)]',
  function: 'text-[var(--syn-function)]',
  number: 'text-[var(--syn-number)]',
  comment: 'text-[var(--syn-comment)] italic',
  operator: 'text-[var(--syn-operator)]',
};

const SyntaxLine: React.FC<{ content: string; language: string }> = ({ content, language }) => {
  const tokens = useMemo(() => tokenizeCodeLine(content, language), [content, language]);
  return (
    <span className="whitespace-pre">
      {tokens.map((tok, i) => (
        <span key={i} className={TOKEN_CLASS[tok.type] ?? TOKEN_CLASS.plain}>
          {tok.value}
        </span>
      ))}
    </span>
  );
};

interface SplitRow {
  left: DiffLine | null;
  right: DiffLine | null;
}

function pairLinesForSplit(lines: DiffLine[]): SplitRow[] {
  const rows: SplitRow[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (line.type === 'context') {
      rows.push({ left: line, right: line });
      i++;
    } else if (line.type === 'del') {
      const dels: DiffLine[] = [];
      const adds: DiffLine[] = [];
      while (i < lines.length && lines[i].type === 'del') {
        dels.push(lines[i]);
        i++;
      }
      while (i < lines.length && lines[i].type === 'add') {
        adds.push(lines[i]);
        i++;
      }
      const maxLen = Math.max(dels.length, adds.length);
      for (let k = 0; k < maxLen; k++) {
        rows.push({ left: dels[k] ?? null, right: adds[k] ?? null });
      }
    } else {
      rows.push({ left: null, right: line });
      i++;
    }
  }
  return rows;
}

export const DiffViewer: React.FC<DiffViewerProps> = ({
  files,
  activeFile,
  diffMode,
  onDiffModeChange,
  findings,
  inlineComments,
  highlightedLine,
  selectedFindingId,
  onSelectFinding,
  onSelectFile,
  onAddComment,
}) => {
  const [commentingLine, setCommentingLine] = useState<number | null>(null);
  const [commentDraft, setCommentDraft] = useState('');

  const fileFindings = useMemo(
    () => (activeFile ? findings.filter((f) => f.filePath === activeFile.path) : []),
    [findings, activeFile]
  );

  const fileComments = useMemo(
    () => (activeFile ? inlineComments.filter((c) => c.filePath === activeFile.path) : []),
    [inlineComments, activeFile]
  );

  useEffect(() => {
    if (!activeFile || highlightedLine == null) return;
    const el = document.getElementById(`diff-line-${activeFile.id}-${highlightedLine}`);
    if (el) {
      const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      el.scrollIntoView({ behavior: reducedMotion ? 'instant' : 'smooth', block: 'center' });
    }
  }, [activeFile, highlightedLine]);

  if (!activeFile) {
    return (
      <div className="h-full flex items-center justify-center bg-[var(--crs-code-bg)] text-[13px] text-[var(--crs-text-secondary)]">
        Select a changed file to inspect its diff.
      </div>
    );
  }

  const currentIndex = files.findIndex((f) => f.path === activeFile.path);
  const prevFile = currentIndex > 0 ? files[currentIndex - 1] : null;
  const nextFile = currentIndex >= 0 && currentIndex < files.length - 1 ? files[currentIndex + 1] : null;

  const submitComment = (lineNo: number) => {
    if (!commentDraft.trim()) return;
    onAddComment(activeFile.path, lineNo, commentDraft);
    setCommentDraft('');
    setCommentingLine(null);
  };

  const renderInlineAnnotations = (lineNo: number | null) => {
    if (lineNo == null) return null;
    const lineFindings = fileFindings.filter((f) => f.lineNumber === lineNo);
    const lineComments = fileComments.filter((c) => c.lineNumber === lineNo);
    const isCommenting = commentingLine === lineNo;

    if (lineFindings.length === 0 && lineComments.length === 0 && !isCommenting) return null;

    return (
      <div className="sticky left-0 w-full max-w-[820px] font-[family-name:var(--crs-font-sans)] bg-[var(--crs-nav-bg)] border-y border-[var(--crs-border)] px-4 py-3 flex flex-col gap-2.5">
        {lineFindings.map((finding) => {
          const isSelected = finding.id === selectedFindingId;
          return (
            <button
              key={finding.id}
              type="button"
              onClick={() => onSelectFinding(finding)}
              className={`w-full text-left p-3 rounded-[4px] border transition-colors cursor-pointer ${
                isSelected
                  ? 'bg-[var(--crs-active-row)] border-[var(--crs-accent-border)]'
                  : 'bg-[var(--crs-surface)] border-[var(--crs-border)] hover:border-[var(--crs-border-strong)]'
              }`}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 min-w-0 max-w-full">
                  <SeverityLabel severity={finding.severity} compact />
                  <span className="text-[12.5px] font-semibold text-[var(--crs-text-primary)] truncate">
                    {finding.title}
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0 text-[11.5px] text-[var(--crs-text-muted)]">
                  <span className="tabular-nums">{finding.confidence}% confidence</span>
                  <span aria-hidden="true">·</span>
                  <FindingStatusText status={finding.status} />
                </div>
              </div>
              <p className="text-[12.5px] text-[var(--crs-text-secondary)] mt-1 line-clamp-2 leading-relaxed">
                {finding.explanation}
              </p>
            </button>
          );
        })}

        {lineComments.map((comment) => (
          <div
            key={comment.id}
            className="p-3 rounded-[4px] bg-[var(--crs-surface)] border border-[var(--crs-border)]"
          >
            <div className="flex items-center justify-between gap-2 text-[11.5px] text-[var(--crs-text-muted)]">
              <span className="font-semibold text-[var(--crs-text-primary)]">
                {comment.author}
                {comment.role === 'ai' ? ' · AI Review Note' : ''}
              </span>
              <span>{comment.createdAt}</span>
            </div>
            <p className="text-[12.5px] text-[var(--crs-text-secondary)] mt-1 leading-relaxed">
              {comment.body}
            </p>
          </div>
        ))}

        {isCommenting && (
          <div className="p-3 rounded-[4px] bg-[var(--crs-surface)] border border-[var(--crs-border-strong)]">
            <label
              htmlFor={`comment-input-${lineNo}`}
              className="block text-[11.5px] font-medium text-[var(--crs-text-secondary)] mb-1.5"
            >
              Add inline review comment on line {lineNo}
            </label>
            <textarea
              id={`comment-input-${lineNo}`}
              rows={2}
              value={commentDraft}
              onChange={(e) => setCommentDraft(e.target.value)}
              placeholder="Write a comment or reply…"
              className="w-full p-2.5 rounded-[4px] bg-[var(--crs-bg)] border border-[var(--crs-border-strong)] text-[12.5px] text-[var(--crs-text-primary)] placeholder:text-[var(--crs-text-muted)] resize-none"
            />
            <div className="mt-2 flex items-center justify-end gap-2">
              <Button variant="ghost" size="xs" onClick={() => setCommentingLine(null)}>
                Cancel
              </Button>
              <Button
                variant="primary"
                size="xs"
                onClick={() => submitComment(lineNo)}
                disabled={!commentDraft.trim()}
              >
                <Send className="w-3 h-3" />
                Comment
              </Button>
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="h-full flex flex-col bg-[var(--crs-code-bg)] min-w-0">
      {/* Pajamas File Diff Header Toolbar */}
      <div className="min-h-10 px-3.5 py-1 border-b border-[var(--crs-border)] bg-[var(--crs-nav-bg)] flex items-center justify-between flex-wrap gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0 max-w-full">
          <span className="text-[12.5px] font-mono-code font-medium text-[var(--crs-text-primary)] truncate">
            {activeFile.path}
          </span>
          <span className="text-[11.5px] font-mono-code tabular-nums text-[var(--crs-success)] shrink-0">
            +{activeFile.additions}
          </span>
          <span className="text-[11.5px] font-mono-code tabular-nums text-[var(--crs-error)] shrink-0">
            -{activeFile.deletions}
          </span>
          {fileFindings.length > 0 && (
            <>
              <span className="text-[var(--crs-border-strong)]" aria-hidden="true">
                ·
              </span>
              <span className="text-[11.5px] text-[var(--crs-text-secondary)] whitespace-nowrap shrink-0">
                {fileFindings.length} finding{fileFindings.length === 1 ? '' : 's'}
              </span>
            </>
          )}
        </div>

        {/* Pajamas Segmented Control: Inline (Unified) vs Side-by-side (Split) */}
        <div
          className="inline-flex items-center rounded-[4px] bg-[var(--crs-surface)] border border-[var(--crs-border-strong)] overflow-hidden shrink-0"
          role="group"
          aria-label="Diff view mode"
        >
          <button
            type="button"
            onClick={() => onDiffModeChange('unified')}
            aria-pressed={diffMode === 'unified'}
            className={`h-7 px-2.5 inline-flex items-center gap-1.5 text-[11.5px] cursor-pointer whitespace-nowrap transition-colors ${
              diffMode === 'unified'
                ? 'bg-[var(--crs-active-row)] text-[var(--crs-accent)] font-semibold'
                : 'text-[var(--crs-text-secondary)] hover:text-[var(--crs-text-primary)] hover:bg-[var(--crs-hover)]'
            }`}
          >
            <Rows3 className="w-3.5 h-3.5" />
            <span>Inline</span>
          </button>
          <button
            type="button"
            onClick={() => onDiffModeChange('split')}
            aria-pressed={diffMode === 'split'}
            className={`h-7 px-2.5 inline-flex items-center gap-1.5 text-[11.5px] border-l border-[var(--crs-border)] cursor-pointer whitespace-nowrap transition-colors ${
              diffMode === 'split'
                ? 'bg-[var(--crs-active-row)] text-[var(--crs-accent)] font-semibold'
                : 'text-[var(--crs-text-secondary)] hover:text-[var(--crs-text-primary)] hover:bg-[var(--crs-hover)]'
            }`}
          >
            <Columns2 className="w-3.5 h-3.5" />
            <span>Side-by-side</span>
          </button>
        </div>
      </div>

      {/* Scrollable Code Area */}
      <div className="flex-1 overflow-auto font-mono-code text-[12px] leading-[1.65]">
        {activeFile.hunks.map((hunk) => (
          <div key={hunk.id}>
            <div className="px-3.5 py-1.5 bg-[var(--crs-diff-hunk-bg)] border-y border-[var(--crs-border)] text-[11.5px] text-[var(--crs-text-muted)] select-none">
              {hunk.header}
            </div>

            {diffMode === 'unified' ? (
              <div>
                {hunk.lines.map((line) => {
                  const lineNo = line.newLineNumber ?? line.oldLineNumber;
                  const isHighlighted = line.newLineNumber != null && line.newLineNumber === highlightedLine;
                  const hasFinding =
                    line.newLineNumber != null &&
                    fileFindings.some((f) => f.lineNumber === line.newLineNumber);

                  const rowBg = isHighlighted
                    ? 'bg-[var(--crs-diff-highlight-bg)]'
                    : line.type === 'add'
                    ? 'bg-[var(--crs-diff-add-bg)]'
                    : line.type === 'del'
                    ? 'bg-[var(--crs-diff-del-bg)]'
                    : '';

                  const gutterBg =
                    line.type === 'add'
                      ? 'bg-[var(--crs-diff-add-gutter)]'
                      : line.type === 'del'
                      ? 'bg-[var(--crs-diff-del-gutter)]'
                      : '';

                  return (
                    <React.Fragment key={line.id}>
                      <div
                        id={
                          line.newLineNumber != null
                            ? `diff-line-${activeFile.id}-${line.newLineNumber}`
                            : undefined
                        }
                        className={`group flex items-stretch min-w-max ${rowBg}`}
                      >
                        <span
                          className={`w-11 px-2 text-right text-[11px] tabular-nums text-[var(--crs-text-primary)] select-none shrink-0 border-r border-[var(--crs-border-subtle)] ${gutterBg}`}
                        >
                          {line.oldLineNumber ?? ''}
                        </span>
                        <span
                          className={`w-11 px-2 text-right text-[11px] tabular-nums text-[var(--crs-text-primary)] select-none shrink-0 border-r border-[var(--crs-border)] ${gutterBg}`}
                        >
                          {line.newLineNumber ?? ''}
                        </span>

                        <span className="w-[24px] flex items-center justify-center shrink-0 select-none">
                          {hasFinding ? (
                            <AlertCircle
                              className="w-3.5 h-3.5 text-[var(--crs-error)]"
                              aria-label={`Finding on line ${line.newLineNumber}`}
                            />
                          ) : line.newLineNumber != null ? (
                            <button
                              type="button"
                              onClick={() => setCommentingLine(line.newLineNumber)}
                              aria-label={`Add comment on line ${line.newLineNumber}`}
                              className="inline-flex h-[24px] w-[24px] items-center justify-center opacity-100 sm:opacity-0 group-hover:opacity-100 focus:opacity-100 text-[var(--crs-text-muted)] hover:text-[var(--crs-accent)] cursor-pointer"
                            >
                              <MessageSquarePlus className="w-3.5 h-3.5" />
                            </button>
                          ) : null}
                        </span>

                        <span className="w-4 text-center select-none shrink-0 text-[var(--crs-text-muted)]">
                          {line.type === 'add' ? '+' : line.type === 'del' ? '-' : ' '}
                        </span>

                        <div className="pr-4 flex-1">
                          <SyntaxLine content={line.content} language={activeFile.language} />
                        </div>
                      </div>

                      {line.type !== 'del' && renderInlineAnnotations(lineNo)}
                    </React.Fragment>
                  );
                })}
              </div>
            ) : (
              <div>
                {pairLinesForSplit(hunk.lines).map((row, rIdx) => {
                  const rightNo = row.right?.newLineNumber ?? null;
                  const isHighlighted = rightNo != null && rightNo === highlightedLine;
                  const hasFinding =
                    rightNo != null && fileFindings.some((f) => f.lineNumber === rightNo);

                  return (
                    <React.Fragment key={`${hunk.id}-split-${rIdx}`}>
                      <div
                        id={rightNo != null ? `diff-line-${activeFile.id}-${rightNo}` : undefined}
                        className="grid grid-cols-2 border-b border-[var(--crs-border-subtle)] min-w-[780px]"
                      >
                        <div
                          className={`flex items-stretch border-r border-[var(--crs-border)] overflow-x-hidden ${
                            row.left?.type === 'del' ? 'bg-[var(--crs-diff-del-bg)]' : ''
                          }`}
                        >
                          <span className="w-11 px-2 text-right text-[11px] tabular-nums text-[var(--crs-text-primary)] select-none shrink-0 border-r border-[var(--crs-border-subtle)]">
                            {row.left?.oldLineNumber ?? ''}
                          </span>
                          <span className="w-4 text-center select-none shrink-0 text-[var(--crs-text-muted)]">
                            {row.left?.type === 'del' ? '-' : ' '}
                          </span>
                          <div className="pr-2 min-w-0 [&>span]:whitespace-pre-wrap [overflow-wrap:anywhere]">
                            {row.left ? (
                              <SyntaxLine content={row.left.content} language={activeFile.language} />
                            ) : (
                              ''
                            )}
                          </div>
                        </div>

                        <div
                          className={`group flex items-stretch overflow-x-hidden ${
                            isHighlighted
                              ? 'bg-[var(--crs-diff-highlight-bg)]'
                              : row.right?.type === 'add'
                              ? 'bg-[var(--crs-diff-add-bg)]'
                              : ''
                          }`}
                        >
                          <span className="w-11 px-2 text-right text-[11px] tabular-nums text-[var(--crs-text-primary)] select-none shrink-0 border-r border-[var(--crs-border-subtle)]">
                            {row.right?.newLineNumber ?? ''}
                          </span>
                          <span className="w-[24px] flex items-center justify-center shrink-0">
                            {hasFinding ? (
                              <AlertCircle className="w-3.5 h-3.5 text-[var(--crs-error)]" aria-label={`Finding on line ${rightNo}`} />
                            ) : rightNo != null ? (
                              <button
                                type="button"
                                onClick={() => setCommentingLine(rightNo)}
                                aria-label={`Add comment on line ${rightNo}`}
                                className="inline-flex h-[24px] w-[24px] items-center justify-center opacity-100 sm:opacity-0 group-hover:opacity-100 focus:opacity-100 text-[var(--crs-text-muted)] hover:text-[var(--crs-accent)] cursor-pointer"
                              >
                                <MessageSquarePlus className="w-3.5 h-3.5" />
                              </button>
                            ) : null}
                          </span>
                          <span className="w-4 text-center select-none shrink-0 text-[var(--crs-text-muted)]">
                            {row.right?.type === 'add' ? '+' : ' '}
                          </span>
                          <div className="pr-2 min-w-0 [&>span]:whitespace-pre-wrap [overflow-wrap:anywhere]">
                            {row.right ? (
                              <SyntaxLine content={row.right.content} language={activeFile.language} />
                            ) : (
                              ''
                            )}
                          </div>
                        </div>
                      </div>

                      {renderInlineAnnotations(rightNo)}
                    </React.Fragment>
                  );
                })}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* File Navigation Footer */}
      <div className="h-9 px-1 border-t border-[var(--crs-border)] bg-[var(--crs-nav-bg)] flex items-center justify-between text-[12px] shrink-0">
        <Button
          variant="ghost"
          size="xs"
          disabled={!prevFile}
          onClick={() => prevFile && onSelectFile(prevFile.path)}
        >
          <ChevronLeft className="w-3.5 h-3.5" />
          <span className="truncate max-w-[min(180px,23cqw)]">
            {prevFile ? prevFile.path.split('/').pop() : 'Start of changes'}
          </span>
        </Button>

        <span className="text-[11.5px] font-mono-code tabular-nums text-[var(--crs-text-muted)] whitespace-nowrap">
          File {currentIndex + 1} of {files.length}
        </span>

        <Button
          variant="ghost"
          size="xs"
          disabled={!nextFile}
          onClick={() => nextFile && onSelectFile(nextFile.path)}
        >
          <span className="truncate max-w-[min(180px,23cqw)]">
            {nextFile ? nextFile.path.split('/').pop() : 'End of changes'}
          </span>
          <ChevronRight className="w-3.5 h-3.5" />
        </Button>
      </div>
    </div>
  );
};
