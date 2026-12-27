import tseslint from 'typescript-eslint'

// Import boundary (design section 3). The same rules are checked by test/import-boundary.test.ts,
// which also covers "a tool must not import another tool" and "ui must not import the non-ui part of a tool".
const NODE_AND_ELECTRON = ['electron', 'fs', 'net', 'child_process', 'ssh2', 'node:*']
const CROSS_TOOL = { group: ['**/tools/*/**'], message: 'Tools must not import other tools.' }

export default tseslint.config(
  { ignores: ['scripts/capture/**', 'out/**', 'node_modules/**', 'coverage/**', 'test/fixtures/**', 'dist/**', 'docs/qa/**'] },
  ...tseslint.configs.recommended,
  {
    files: ['src/tools/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          // tools register channels only through the scoped ipc handed to them, never through Electron
          paths: [{ name: 'electron', message: 'Tools must not import electron; use the ToolContext (ctx.ipc).' }],
          patterns: [CROSS_TOOL, { group: ['electron/*'], message: 'Tools must not import electron.' }]
        }
      ]
    }
  },
  {
    // src/shared/ui is renderer-only code (React components); the main process and the preload script never use it
    files: ['src/main/**/*.ts', 'src/preload/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [{ group: ['**/shared/ui/**'], message: 'src/shared/ui is renderer-only code.' }] }]
    }
  },
  {
    // shared UI and tool pages are used by the renderer, never the other way round
    files: ['src/shared/ui/**/*.{ts,tsx}', 'src/tools/*/ui/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { group: NODE_AND_ELECTRON, message: 'The renderer must not import Node or Electron modules.' },
            { group: ['**/main/**'], message: 'The renderer must not import from src/main.' },
            { group: ['**/preload/**'], message: 'Import types from src/shared instead.' },
            { group: ['**/renderer/**'], message: 'Shared UI and tool pages must not import from src/renderer.' },
            CROSS_TOOL
          ]
        }
      ]
    }
  },
  {
    files: ['src/renderer/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { group: NODE_AND_ELECTRON, message: 'The renderer must not import Node or Electron modules.' },
            { group: ['**/main/**'], message: 'The renderer must not import from src/main.' },
            { group: ['**/preload/**'], message: 'Import types from src/shared instead.' },
            CROSS_TOOL
          ]
        }
      ]
    }
  }
)
