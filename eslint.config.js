import tseslint from 'typescript-eslint'
import hooks from 'eslint-plugin-react-hooks'

export default tseslint.config(
  { ignores: ['dist', 'playwright-report', 'test-results'] },
  ...tseslint.configs.recommended,
  hooks.configs.flat.recommended,
)
