# Security Policy

## Supported Versions

Use this section to tell people about which versions of your project are
currently being supported with security updates.

| Version | Supported          |
| ------- | ------------------ |
| 5.1.x   | :white_check_mark: |
| 5.0.x   | :x:                |
| 4.0.x   | :white_check_mark: |
| < 4.0   | :x:                |

## Reporting a Vulnerability

Use this section to tell people how to report a vulnerability.

Tell them where to go, how often they can expect to get an update on a
reported vulnerability, what to expect if the vulnerability is accepted or
declined, etc.

## Dependency updates

Dependabot monitors npm dependencies and opens version update pull requests.
Enable Dependabot security updates in repository settings to also receive
security update pull requests for alerts. The [CI workflow](.github/workflows/ci.yml)
installs dependencies, packages the VSIX, and tests pull requests on Linux and
Windows with both the minimum supported and latest stable VS Code.

The extension-host test exercises copying editor selections to the clipboard.
It does not cover every GUI interaction or guarantee extension functionality.
Reviewers should inspect the changes and remaining Dependabot alerts.
