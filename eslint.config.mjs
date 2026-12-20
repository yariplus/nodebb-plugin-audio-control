import js from '@eslint/js';
import globals from 'globals';

export default [
	{
		ignores: ['node_modules/'],
	},
	js.configs.recommended,
	{
		rules: {
			// Allow unused catch params, e.g. catch (err) { /* ignore */ }.
			'no-unused-vars': ['error', { caughtErrors: 'none' }],
		},
	},
	{
		// Server side.
		files: ['library.js'],
		languageOptions: {
			sourceType: 'commonjs',
			globals: { ...globals.node },
		},
	},
	{
		// Client side.
		files: ['public/js/**/*.js'],
		languageOptions: {
			sourceType: 'script',
			globals: {
				...globals.browser,
				$: 'readonly',
				config: 'readonly',
				socket: 'readonly',
				define: 'readonly',
				require: 'readonly',
			},
		},
	},
];
