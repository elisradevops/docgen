# Production inventory

Answer what you can. Do not include host names, user names or tokens.

## 1. Run the script

Run `prod-inventory.ps1` once on a build agent and once on a machine where `kubectl` works. Paste the output.

## 2. From the web pages

| # | Question | Where to look | Answer |
|---|---|---|---|
| 1 | Azure DevOps Server version | Help → About | |
| 2 | Agent pools: names and operating systems | Collection settings → Agent pools | |
| 3 | Can your build identity push to `main` and create tags? | Project settings → Repositories → Security | |
| 4 | Is there a JFrog extension or service connection? | Project settings → Service connections | |
| 5 | Which JFrog repository types can you use: Docker, npm, PyPI, NuGet, Debian, Alpine? | JFrog → Repositories | |
| 6 | Does Xray block downloads or only report? From which severity? | Ask the JFrog administrator | |
| 7 | Who approves Xray exceptions? | Ask the JFrog administrator | |
| 8 | Installed version of each extension (DocGen, Hierarchy Viewer, VCRM Sync) | Collection settings → Extensions | |
| 9 | MongoDB and MinIO versions now running | Script output, or ask | |
| 10 | Which web containers do you deploy for Hierarchy Viewer and VCRM Sync, or only the VSIX? | Your deployment | |
