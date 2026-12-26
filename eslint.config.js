import globals from 'globals'

export default [{
  files: ['src/**/*.{js,jsx}', 'tests/**/*.mjs', 'scripts/**/*.mjs', 'vite.config.js'],
  languageOptions: {
    globals: { ...globals.browser, ...globals.nodeBuiltin },
    parserOptions: { ecmaFeatures: { jsx: true } },
  },
  rules: {
    'no-undef': 'error',
    'no-unreachable': 'error',
    'no-dupe-keys': 'error',
    'no-duplicate-case': 'error',
    'no-const-assign': 'error',
    'no-func-assign': 'error',
    'no-self-assign': 'error',
    'no-fallthrough': 'error',
    'no-unexpected-multiline': 'error',
    'use-isnan': 'error',
  }
}, {
  files: ['src/**/*.js', 'tests/**/*.mjs', 'scripts/**/*.mjs', 'vite.config.js'],
  rules: { 'no-unused-vars': 'error' },
}]
