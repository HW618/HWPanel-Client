const { RuleTester } = require('eslint');

const noHexColor = require('../no-hex-color');

const ruleTester = new RuleTester({
  languageOptions: { ecmaVersion: 2022, sourceType: 'module' },
});

ruleTester.run('no-hex-color', noHexColor, {
  valid: [
    { code: "const color = theme.color['bg.canvas'];" },
    { code: "const overlay = 'rgba(23, 27, 38, 0.05)';" },
    { code: '// legacy value was #FFFFFF\nconst x = 1;' },
    { code: "const fragment = '#12345';" },
    { code: "const label = '#header';" },
  ],
  invalid: [
    {
      code: "const white = '#FFFFFF';",
      errors: [{ messageId: 'noHexColor' }],
    },
    {
      code: "const white = '#fff';",
      errors: [{ messageId: 'noHexColor' }],
    },
    {
      code: "const translucent = '#12345678';",
      errors: [{ messageId: 'noHexColor' }],
    },
    {
      code: 'const style = { color: `#123456` };',
      errors: [{ messageId: 'noHexColor' }],
    },
  ],
});
