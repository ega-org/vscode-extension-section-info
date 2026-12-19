import * as assert from 'assert';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import * as vscode from 'vscode';

suite('Copy selection integration', function () {
	this.timeout(30000);

	let tempDir: string;
	let editor: vscode.TextEditor;
	let originalClipboard: string;

	suiteSetup(async () => {
		assert.strictEqual(vscode.workspace.getConfiguration('chat').get<boolean>('disableAIFeatures'), true);
		const formats = vscode.workspace.getConfiguration().get<unknown[]>('section-info.output.formats');
		assert.deepStrictEqual(formats, [], 'Integration test requires the default output format');

		originalClipboard = await vscode.env.clipboard.readText();
		tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'section-info-test-'));
		const filePath = path.join(tempDir, 'sample.ts');
		fs.writeFileSync(filePath, 'first line\n  const answer = 42;\n  return answer;\n');
		const extension = vscode.extensions.getExtension('akiega.quick-copy-as-markdown');
		assert.ok(extension, 'Extension must be installed in the test host');
		await extension.activate();
		const document = await vscode.workspace.openTextDocument(filePath);
		editor = await vscode.window.showTextDocument(document);
	});

	suiteTeardown(async () => {
		try {
			if (originalClipboard !== undefined) {
				await vscode.env.clipboard.writeText(originalClipboard);
			}
			await vscode.commands.executeCommand('workbench.action.closeAllEditors');
		} finally {
			if (tempDir !== undefined) {
				fs.rmSync(tempDir, { recursive: true, force: true });
			}
		}
	});

	test('copies a multiline selection and updates it for a new selection', async () => {
		const filePath = editor.document.uri.fsPath.replace(/\\/g, '/');
		const relativePath = vscode.workspace.asRelativePath(filePath);

		editor.selection = new vscode.Selection(1, 2, 2, 16);
		await vscode.env.clipboard.writeText('clipboard sentinel');
		await vscode.commands.executeCommand('extension.QuickCopyAsMd.copyToClipboard');
		assert.strictEqual(
			await vscode.env.clipboard.readText(),
			`file: ${relativePath}\nline:2-3\ncode:\n\`\`\`typescript\n  const answer = 42;\n  return answer;\n\`\`\`\n`
		);

		editor.selection = new vscode.Selection(0, 6, 0, 10);
		await vscode.commands.executeCommand('extension.QuickCopyAsMd.copyToClipboard');
		assert.strictEqual(
			await vscode.env.clipboard.readText(),
			`file: ${relativePath}\nline:1\ncode:\n\`\`\`typescript\n      line\n\`\`\`\n`
		);
	});

	const screenshotDir = process.env.SECTION_INFO_SCREENSHOT_DIR;
	if (screenshotDir) {
		test('displays a source selection and the Markdown copied by Section Info', async () => {
			const sample = path.join(screenshotDir, 'demo', 'estimate.ts');
			fs.writeFileSync(sample, [
				'// Select a section of code and copy it as Markdown.',
				'export function estimateTotal(price: number, quantity: number) {',
				'  const subtotal = price * quantity;',
				'  return subtotal * 1.08;',
				'}',
				''
			].join('\n'));
			const source = await vscode.window.showTextDocument(await vscode.workspace.openTextDocument(sample));
			source.selection = new vscode.Selection(2, 2, 3, 25);
			await vscode.commands.executeCommand('extension.QuickCopyAsMd.copyToClipboard');
			const expected = 'file: estimate.ts\nline:3-4\ncode:\n```typescript\n  const subtotal = price * quantity;\n  return subtotal * 1.08;\n```\n';
			assert.strictEqual(await vscode.env.clipboard.readText(), expected);

			const markdown = await vscode.workspace.openTextDocument({
				language: 'markdown',
				content: '# Copied with Section Info\n\n'
			});
			const output = await vscode.window.showTextDocument(markdown, vscode.ViewColumn.Beside);
			output.selection = new vscode.Selection(2, 0, 2, 0);
			await vscode.commands.executeCommand('editor.action.clipboardPasteAction');
			assert.strictEqual(markdown.getText(), `# Copied with Section Info\n\n${expected}`);
			await vscode.commands.executeCommand('workbench.action.closeSidebar');
			await vscode.commands.executeCommand('workbench.action.closeAuxiliaryBar');
			await vscode.commands.executeCommand('notifications.clearAll');
			await vscode.window.showTextDocument(source.document, source.viewColumn);

			fs.writeFileSync(path.join(screenshotDir, 'ready'), '');
			const done = path.join(screenshotDir, 'done');
			const deadline = Date.now() + 20000;
			while (!fs.existsSync(done) && Date.now() < deadline) {
				await new Promise(resolve => setTimeout(resolve, 250));
			}
			assert.ok(fs.existsSync(done), 'Screenshot capture did not complete');
			await vscode.window.showTextDocument(markdown, output.viewColumn);
			await vscode.commands.executeCommand('workbench.action.revertAndCloseActiveEditor');
		});
	}
});
