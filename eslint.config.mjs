import js from '@eslint/js';
import globals from 'globals';

export default [
	{
		ignores: ['node_modules/'],
	},
	js.configs.recommended,
	{
		rules: {
			// catch (err) { /* ignored on purpose */ } is fine.
			'no-unused-vars': ['error', { caughtErrors: 'none' }],
		},
	},
	{
		// The server side, loaded by NodeBB.
		files: ['library.js'],
		languageOptions: {
			sourceType: 'commonjs',
			globals: { ...globals.node },
		},
	},
	{
		// Bundled into the NodeBB client.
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
