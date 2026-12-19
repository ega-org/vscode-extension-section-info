import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

import { runTests } from '@vscode/test-electron';

async function main() {
	try {
		// The folder containing the Extension Manifest package.json
		// Passed to `--extensionDevelopmentPath`
		const extensionDevelopmentPath = path.resolve(__dirname, '../../');

		// The path to test runner
		// Passed to --extensionTestsPath
		const extensionTestsPath = path.resolve(__dirname, './suite/index');
		const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'section-info-vscode-test-'));

		try {
			const userSettingsDir = path.join(userDataDir, 'User');
			fs.mkdirSync(userSettingsDir);
			const screenshotDir = process.env.SECTION_INFO_SCREENSHOT_DIR;
			const settings: [string, string | boolean][] = [['chat.disableAIFeatures', true]];
			if (screenshotDir) {
				settings.push(
					['workbench.startupEditor', 'none'],
					['workbench.activityBar.location', 'hidden'],
					['workbench.colorTheme', 'Dark Modern'],
					['editor.minimap.enabled', false],
					['editor.wordWrap', 'on'],
					['security.workspace.trust.enabled', false]
				);
			}
			fs.writeFileSync(path.join(userSettingsDir, 'settings.json'), JSON.stringify(Object.fromEntries(settings)));

			// Download VS Code, unzip it and run the integration test with isolated user settings.
			await runTests({
				version: process.env.VSCODE_TEST_VERSION || '1.146.0',
				extensionDevelopmentPath,
				extensionTestsPath,
				launchArgs: [
					'--disable-extensions',
					`--user-data-dir=${userDataDir}`,
					...(screenshotDir ? [path.join(screenshotDir, 'demo')] : [])
				]
			});
		} finally {
			fs.rmSync(userDataDir, { recursive: true, force: true });
		}
	} catch (err) {
		console.error('Failed to run tests', err);
		process.exit(1);
	}
}

main();
