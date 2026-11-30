import { parseDocument } from 'yaml';

export type YamlIssueKind = 'empty' | 'tab' | 'syntax' | 'services';

export interface YamlIssue {
  kind: YamlIssueKind;
  /** 1-based line number; 1 when the problem is document-wide. */
  line: number;
}

export interface YamlValidation {
  errors: YamlIssue[];
  warnings: YamlIssue[];
}

const TAB_INDENT = /^[ ]*\t/;

/**
 * Client-side Compose YAML gate (contracts/api/compose.md §3). Tab indentation is
 * reported as a warning; the YAML parser normally rejects it as a syntax error,
 * which is what actually blocks submission. `services` is only checked once the
 * document parses, otherwise the syntax error is the actionable one.
 */
export function validateComposeYaml(source: string): YamlValidation {
  if (source.trim().length === 0) {
    return { errors: [{ kind: 'empty', line: 1 }], warnings: [] };
  }

  const warnings: YamlIssue[] = [];
  const lines = source.split('\n');
  lines.forEach((line, index) => {
    if (TAB_INDENT.test(line)) {
      warnings.push({ kind: 'tab', line: index + 1 });
    }
  });

  const document = parseDocument(source, { prettyErrors: true });
  if (document.errors.length > 0) {
    return {
      errors: document.errors.map((error) => ({
        kind: 'syntax',
        line: error.linePos?.[0]?.line ?? 1,
      })),
      warnings,
    };
  }

  const parsed: unknown = document.toJS();
  const services =
    typeof parsed === 'object' && parsed !== null
      ? (parsed as Record<string, unknown>).services
      : undefined;
  if (typeof services !== 'object' || services === null || Array.isArray(services)) {
    return { errors: [{ kind: 'services', line: 1 }], warnings };
  }

  return { errors: [], warnings };
}
