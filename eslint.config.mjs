import stylistic from '@stylistic/eslint-plugin';
import typescript from '@typescript-eslint/eslint-plugin';
import parser from '@typescript-eslint/parser';

export default [
	{ ignores: ['out/**', 'dist/**', '**/*.d.ts'] },
	{
		files: ['src/**/*.ts'],
		languageOptions: {
			parser,
			ecmaVersion: 2015,
			sourceType: 'module'
		},
		plugins: {
			'@stylistic': stylistic,
			'@typescript-eslint': typescript
		},
		rules: {
			'@typescript-eslint/naming-convention': 'warn',
			'@stylistic/semi': 'warn',
			curly: 'warn',
			eqeqeq: 'warn',
			'no-throw-literal': 'warn'
		}
	}
];
