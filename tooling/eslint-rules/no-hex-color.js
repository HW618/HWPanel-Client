/**
 * Disallow hardcoded hex colors in application source.
 *
 * Every color must come from the generated design tokens
 * (`src/core/theme/tokens.generated.ts`, re-exported by `src/core/theme`).
 * `tokens.generated.ts` itself is exempted in `eslint.config.js`.
 */

const HEX_COLOR_PATTERN = /#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{4}|[0-9a-fA-F]{3})\b/;

/** @type {import('eslint').Rule.RuleModule} */
module.exports = {
  meta: {
    type: 'problem',
    docs: {
      description: 'Disallow hardcoded hex colors outside the generated theme tokens',
    },
    schema: [],
    messages: {
      noHexColor: 'Hardcoded hex colors are not allowed. Use a token from src/core/theme instead.',
    },
  },
  create(context) {
    function check(node, value) {
      if (typeof value === 'string' && HEX_COLOR_PATTERN.test(value)) {
        context.report({ node, messageId: 'noHexColor' });
      }
    }

    return {
      Literal(node) {
        check(node, node.value);
      },
      TemplateElement(node) {
        check(node, node.value.raw);
      },
    };
  },
};
