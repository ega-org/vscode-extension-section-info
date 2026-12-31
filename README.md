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

### Release

1. In **Actions > Publish VSIX > Run workflow**, select `master` and choose `patch`, `minor`, or `major`. The workflow bumps `package.json` and `package-lock.json` from the higher of the repository version and the highest public Marketplace version of `akiega.quick-copy-as-markdown`. For example, with `0.55.0` in the repo and `0.56.0` on the Marketplace, a patch bump is `0.56.1`. If the Marketplace version cannot be verified, the run fails without opening a PR.
2. Review the version-bump PR. The workflow opens it with `GITHUB_TOKEN`, which requires the repository's **Allow GitHub Actions to create and approve pull requests** setting. If the PR shows **Approve workflows to run**, a maintainer with write access must approve the runs. If no runs are created, a maintainer can close and reopen the PR to trigger CI. Merge only after the required checks pass. The manual run does not publish or create a release or tag.
3. Once this workflow and the reviewed version bump are on `master`, AkiEga opens **Releases > Draft a new release**, enters `release/v<version>` in **Choose a tag** (for example `release/v0.56.1`), and selects the reviewed version-bump merge commit as the target. Leave **Set as a pre-release** unchecked and publish the release to create the tag at that commit. The workflow requires exactly `release/v` followed by the version in the tagged commit's `package.json`. Pushing a tag alone does not start a publish.
4. After CI passes, the workflow uploads `extension.vsix` as the `extension-vsix` Actions artifact and attaches it to the release. AkiEga then approves the `marketplace-production` deployment to publish the same VSIX to the Marketplace using OIDC.

The [Marketplace Trusted Publishing policy](https://code.visualstudio.com/api/working-with-extensions/publishing-extension#publish-with-github-actions-and-trusted-publishing) must match publisher `akiega`, repository owner `ega-org`, repository `vscode-extension-section-info`, workflow `publish.yml`, and environment `marketplace-production`. Keep the old blank-environment policy retired. No PAT is needed.
