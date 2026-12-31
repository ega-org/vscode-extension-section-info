# Features
This extension support to copy selected section information to clipboard.  
  
![demo.gif](./doc/image/demo.gif)

## Requirements

Visual Studio Code 1.146.0 or later.

The extension tests use VS Code 1.146.0 by default. Set
`VSCODE_TEST_VERSION=stable` to test the latest stable release instead.

## Setting
### Detail info
You can set the below item in settings.json

```json
// settings.json
"section-info.output.formats": [
        {
            "label": "github",
            "format": "file: ${fileRelativePath}\nline:${line}\ngit branch: ${gitBranchName}\ngit commit SHA: ${gitHeadCommitSHA}\ngit commit date: ${gitHeadCommitDate}\ncode:\n```${lang}\n${selectionText}\n```\n"
        },
        {
            "label": "JIRA",
            "format": "{code:title=file: ${fileRelativePath}, line:${line}}\n${selectionText}\n{code}\n"
        }
],
```

- Variable for format styling
	- `${fileRelativePath}`: relative path of the selected file
	- `${line}`: selected line
	- `${func}`: function has the selected area
	- `${lang}`: programing language of the selected file
	- `${selectionText}`: text of selected area
	- `${vscodeCmd}`: command to access the selected area with vscode
	- `${gitBranchName}`: git current branch name
	- `${gitHeadCommitSHA}`: git HEAD commit SHA
	- `${gitHeadCommitDate}`: git HEAD commit date

### Sample
- Sample1: for outputting git markdown style  
	- source code  
	```c
	main(i){
		for(;i<101;i++){
			if(i%3==0)printf("Fizz");
			if(i%5==0)printf("Buzz");
			if(i%3*i%5>0)printf("%d",i);
			puts("");
		}
	}
	```
	- settings.json  
	```json
	// settings.json
	"section-info.output.formats": [
		{
			"label": "github",
			"format": "file: ${fileRelativePath}\nline:${line}code:\n```${lang}\n${selectionText}\n```\n"
		}
	]
	```
	- copied text
```
	file: c:/work/clang/FizzBuzz/main.c
	line: 1 - 8
	func: main(i)
	cmd:  start vscode://file/work/clang/FizzBuzz/main.c:1:0
	code:
	```c
	main(i){
		for(;i<101;i++){
			if(i%3==0)printf("Fizz");
			if(i%5==0)printf("Buzz");
			if(i%3*i%5>0)printf("%d",i);
			puts("");
		}
	}
	```
```
  
### Default setting
If There is no setting like above, this extension set the below setting automatically.

```json
{
	"label": "github",
	"format": "file: ${fileRelativePath}\nline:${line}\ncode:\n```${lang}\n${selectionText}\n```\n"
}
```

## Automation

`npm run compile-tests` and `npm run watch-tests` invoke native TypeScript 7 directly. ESLint and webpack's `ts-loader` use the TypeScript 6 compatibility package because TypeScript 7.0 does not expose the JavaScript compiler API they need.

- **CI** builds a VSIX and runs tests on Ubuntu and Windows using both VS Code 1.146.0 (the minimum supported version) and latest stable. Extension tests use an isolated profile. Keep `@types/vscode` pinned to the minimum version in `engines.vscode` so packaging succeeds without raising the engine floor.
- **Section Info screenshot** captures a real VS Code window showing selected TypeScript and the Markdown copied from it. The capture runs only for same-repository PRs by owners, members, and collaborators. Once the publisher is on the default branch, it verifies the source run and current PR head and posts the image to the PR's **Artifacts** tab (GitHub public preview). The publisher never runs PR code.
- **Publish VSIX** packages `extension.vsix` as the `extension-vsix` Actions artifact after CI passes. A manual run stops there. Publishing a non-prerelease GitHub Release whose tag matches `package.json` (for example `v0.55.0` or `0.55.0`) attaches that VSIX to the release and publishes the same binary to the Marketplace. Prereleases are skipped.
- Before publishing, create a [Marketplace Trusted Publishing policy](https://code.visualstudio.com/api/working-with-extensions/publishing-extension#publish-with-github-actions-and-trusted-publishing) for publisher `akiega`: repository owner `ega-org`, repository `vscode-extension-section-info`, workflow `publish.yml`, environment **blank**. The workflow does not use a Marketplace PAT.