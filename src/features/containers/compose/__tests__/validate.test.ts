// i18n-allow-cjk-file -- only comments; assertions use plain YAML fixtures.
import { validateComposeYaml } from '../validate';

const VALID = `services:\n  web:\n    image: nginx:alpine\n    ports:\n      - "8080:80"\n`;

describe('validateComposeYaml', () => {
  it('accepts a valid compose file', () => {
    expect(validateComposeYaml(VALID)).toEqual({ errors: [], warnings: [] });
  });

  it('rejects empty input', () => {
    expect(validateComposeYaml('   \n\n')).toEqual({
      errors: [{ kind: 'empty', line: 1 }],
      warnings: [],
    });
  });

  it('rejects broken syntax and points at the line', () => {
    const result = validateComposeYaml('services:\n  web:\n    image: [nginx\n');

    expect(result.errors[0]?.kind).toBe('syntax');
    expect(result.errors[0]?.line).toBeGreaterThan(0);
  });

  it('rejects a document without a top-level services map', () => {
    expect(validateComposeYaml('version: "3"\n')).toEqual({
      errors: [{ kind: 'services', line: 1 }],
      warnings: [],
    });

    expect(validateComposeYaml('services: []\n').errors[0]).toEqual({
      kind: 'services',
      line: 1,
    });
  });

  it('flags tab indentation as a warning and also reports the parser error', () => {
    const result = validateComposeYaml('services:\n\tweb:\n\t\timage: nginx\n');

    expect(result.warnings).toContainEqual({ kind: 'tab', line: 2 });
    expect(result.errors[0]?.kind).toBe('syntax');
  });

  it('does not report services when the YAML already failed to parse', () => {
    const result = validateComposeYaml('services: "unterminated\n');

    expect(result.errors.some((issue) => issue.kind === 'services')).toBe(false);
  });
});
