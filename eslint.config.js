import js from '@eslint/js';
import jsxA11y from 'eslint-plugin-jsx-a11y-x';
import astro from 'eslint-plugin-astro';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

/* -------------------------------------------------------------------------- */
/* Veraah local guardrails                                                     */
/* -------------------------------------------------------------------------- */

const HEX_OR_RGB_LITERAL = /#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?)\(/g;
// Matches Tailwind's `md:` prefix at the start of a class token or string.
// Matches Tailwind's `md:utility` prefix in class strings or template literals.
// The prefix must be preceded by a boundary and followed immediately by a utility token
// (so plain object keys such as `{ md: 20 }` are not flagged).
const MD_BREAKPOINT = /(?:^|[\s"'`{])md:[^\s"'`}]+/g;

/** @param {import('eslint').Rule.RuleContext} context */
function scanLines(context, regex, messageId, dataForMatch) {
  const lines = context.sourceCode.getText().split('\n');
  return {
    Program() {
      lines.forEach((line, index) => {
        regex.lastIndex = 0;
        let match;
        while ((match = regex.exec(line)) !== null) {
          const offset = match.index + (match[0].length - match[0].trimStart().length);
          context.report({
            loc: {
              start: { line: index + 1, column: offset },
              end: { line: index + 1, column: match.index + match[0].length },
            },
            messageId,
            data: dataForMatch ? dataForMatch(match) : {},
          });
        }
      });
    },
  };
}

const veraahPlugin = {
  meta: {
    name: 'veraah',
    version: '1.0.0',
  },
  rules: {
    /**
     * Colours must come from design tokens in src/styles/global.css.
     * Raw hex / rgb() / hsl() literals are not allowed in source code.
     */
    'no-color-literals': {
      meta: {
        type: 'problem',
        docs: {
          description:
            'Disallow raw colour literals in source files; use Tailwind tokens or CSS variables from src/styles/global.css.',
        },
        schema: [],
        messages: {
          literal:
            'Raw colour literal "{{match}}" found. Use a Veraah token (Tailwind utility or var(--color-*)) from src/styles/global.css instead.',
        },
      },
      create(context) {
        return scanLines(context, HEX_OR_RGB_LITERAL, 'literal', (match) => ({
          match: match[0],
        }));
      },
    },
    /**
     * DESIGN.md breakpoints are mobile base (<640), sm: tablet (>=640) and lg: desktop (>=1024).
     * Tailwind's 768px `md:` prefix is not a brand breakpoint.
     */
    'no-md-breakpoint': {
      meta: {
        type: 'problem',
        docs: {
          description:
            'Disallow the Tailwind medium (768px) breakpoint prefix; use sm: (640px) or lg: (1024px).',
        },
        schema: [],
        messages: {
          prefix:
            'Unexpected "{{match}}". Veraah breakpoints are base (mobile), sm: (640px tablet) and lg: (1024px desktop).',
        },
      },
      create(context) {
        return scanLines(context, MD_BREAKPOINT, 'prefix', (match) => ({
          match: match[0].trim().replace(/^[\s"'`{]+/, ''),
        }));
      },
    },
    /**
     * Mock data in src/data may only be imported by the API layer (src/lib/api, the one place a
     * backend replaces), the store config gateway (src/lib/config.ts) and tests. Other modules
     * get data from src/lib/api or as arguments; some still read settings via src/lib/config.
     */
    'no-direct-data-import': {
      meta: {
        type: 'problem',
        docs: {
          description:
            'Disallow importing src/data/* outside src/lib/api, src/lib/config.ts and tests.',
        },
        schema: [],
        messages: {
          data: 'Get data through src/lib/api (or pass it in as an argument) instead of importing "{{source}}" directly in {{file}}.',
        },
      },
      create(context) {
        const filename = context.filename.replaceAll('\\', '/');
        const allowed =
          filename.includes('/src/lib/api/') ||
          filename.endsWith('/src/lib/config.ts') ||
          filename.includes('/tests/');
        if (allowed) return {};

        /** @param {string} value @param {import('estree').Node} node */
        function check(value, node) {
          if (typeof value !== 'string') return;
          const isDataImport =
            value.startsWith('@/data/') ||
            /(^|\/)data\//.test(value) ||
            value === 'data' ||
            value.endsWith('/data');
          if (!isDataImport) return;
          context.report({
            node,
            messageId: 'data',
            data: {
              source: value,
              file: filename.split('/src/')[1] ? `src/${filename.split('/src/')[1]}` : filename,
            },
          });
        }

        return {
          ImportDeclaration(node) {
            check(node.source.value, node.source);
          },
          ExportNamedDeclaration(node) {
            if (node.source) check(node.source.value, node.source);
          },
          ExportAllDeclaration(node) {
            check(node.source.value, node.source);
          },
          ImportExpression(node) {
            if (node.source.type === 'Literal') check(node.source.value, node.source);
          },
        };
      },
    },
  },
};

/* -------------------------------------------------------------------------- */
/* Flat config                                                                 */
/* -------------------------------------------------------------------------- */

const reactHooksFlat =
  reactHooks.configs.flat['recommended-latest'] ?? reactHooks.configs.flat.recommended;
const jsxA11yRules = jsxA11y.configs.recommended.rules;

export default [
  {
    name: 'veraah/ignores',
    ignores: [
      'dist/**',
      'dist-e2e/**',
      'node_modules/**',
      '.astro/**',
      'coverage/**',
      'public/**',
      'src/assets/**',
      'veraah/**',
      '.agents/**',
      '.claude/**',
      'scripts/**',
    ],
  },

  // Base JavaScript / TypeScript recommended rules.
  js.configs.recommended,
  ...tseslint.configs.recommended,

  // Astro files (parser, processor, recommended astro rules).
  ...astro.configs['flat/recommended'],

  // Browser + Node globals for application source.
  {
    name: 'veraah/globals',
    files: ['**/*.{js,mjs,cjs,ts,tsx,astro}'],
    languageOptions: {
      globals: {
        ...globals.browser,
        ...globals.node,
      },
    },
  },

  // React islands: hooks + JSX accessibility rules.
  {
    name: 'veraah/react-islands',
    files: ['**/*.{jsx,tsx}'],
    plugins: {
      ...reactHooksFlat.plugins,
      'jsx-a11y-x': jsxA11y,
    },
    rules: {
      ...reactHooksFlat.rules,
      ...jsxA11yRules,
    },
  },

  // Veraah design-system and architecture guardrails on application source.
  {
    name: 'veraah/guardrails',
    files: ['src/**/*.{astro,js,jsx,mjs,ts,tsx}'],
    ignores: ['src/styles/**'],
    plugins: {
      veraah: veraahPlugin,
    },
    rules: {
      'veraah/no-color-literals': 'error',
      'veraah/no-md-breakpoint': 'error',
      'veraah/no-direct-data-import': 'error',
    },
  },

  // Tests can use Node globals and Vitest imports freely.
  {
    name: 'veraah/tests',
    files: ['tests/**/*.{js,ts,tsx}', 'e2e/**/*.ts', 'playwright.config.ts'],
    languageOptions: {
      globals: {
        ...globals.node,
      },
    },
  },
];
