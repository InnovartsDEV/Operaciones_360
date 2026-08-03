import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      globals: globals.browser,
    },
  },
  {
    // shadcn/ui generated components export cva variant maps and hooks
    // alongside their component, which is the standard shape for this
    // library and not something we hand-author or want to restructure.
    files: ['src/components/ui/**/*.{ts,tsx}', 'src/hooks/use-mobile.ts'],
    rules: {
      'react-refresh/only-export-components': 'off',
      'react-hooks/set-state-in-effect': 'off',
    },
  },
  {
    // TanStack Router's file-based routing requires exporting `Route`
    // alongside the page component from the same file.
    files: ['src/routes/**/*.tsx'],
    rules: {
      'react-refresh/only-export-components': 'off',
    },
  },
  {
    // Form components co-export their query key / label maps so the parent
    // route can share them (list query + invalidation, matrix labels) without
    // a third file per form — intentional, small-scale coupling.
    files: ['src/components/forms/**/*.tsx'],
    rules: {
      'react-refresh/only-export-components': 'off',
    },
  },
])
