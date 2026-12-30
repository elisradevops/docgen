# DocGen: handoff

For whoever continues the work, including GitHub Copilot. As of 2026-12-30.

## What it is

DocGen generates engineering documents (STD, STP, STR, SVD, traceability, test and release documents) from Azure DevOps and SharePoint data through Word and Excel templates.

Flow: web UI or extension, then `api-gate`, then `content-control` (which uses the two libraries), then `json-to-word`, then the file is stored and downloaded.

## Layout

See the table in `.github/copilot-instructions.md`: `services/`, `libs/`, `pipelines/`, `tools/`, `docs/runbooks/`.

## State

- One repository that replaces six, with their history. Versions: frontend 1.50.0, api-gate 2.58.0, content-control 1.148.0, data-provider 1.149.1, skins 0.34.0.
- All work is on `main`. Releases are per service (`docs/runbooks/release.md`); the libraries are built from `libs/`, not published to npm.
- The HTML cleaner and the Word renderer gave identical results for sample inputs before and after the last dependency and image updates. Reading real Azure DevOps data was not compared: after deploying, generate one real document of each type and compare it with the current version.
- Deprioritised, do not start unless asked: retention of wiki attachments in storage; performance and UX of the historical query comparison.

## Rules for working on this code

- The owner decides scope, product rules and releases. Build a stated rule exactly as stated; ask one clear question only when blocked.
- Before editing: read the code, name the smallest change that does the job, say how you will verify it, and wait for approval.
- Stay in scope: no unrelated cleanup, renames or refactors. Report other problems with a severity and an effort; don't fix them.
- Fix root causes. Write tests first for behaviour changes, and run every package's tests before asking to commit.
- After a bulk or scripted edit, compare the test names before and after.
- Every Git change (commit, push, branch, merge, tag) needs the owner's approval. Commit messages: `#<Workitem ID> - <Title>`; never invent an ID. No AI attribution.
- Branch names and commit words set the version bump: `feature/...` or "feat" is minor, "major" or "BREAKING CHANGE" is major, anything else is patch.
- Check layout changes in a browser at 1280 and 1440 px.
- Never put secrets or internal host names in code, logs or documents.
- Report only what you verified.

## First steps after the import

1. Merge the work branch named under State into `main`, if there is one.
2. Follow the pipeline section of `.github/copilot-instructions.md`. The pipeline files are drafts that have never run on a TFS server.
3. Release with a dry run before any real release. Deployment changes are planned and approved separately.

## Prompt for Copilot

Open this repository, then paste into Copilot Chat in Agent mode:

> Read `docs/COPILOT-HANDOFF.md`, `.github/copilot-instructions.md`, `README.md` and any `CLAUDE.md`. Do not edit anything yet.
> 1. Summarise what this repository does and how its parts fit together.
> 2. Run the build and every test suite and report the results.
> 3. Read our existing pipelines and deployment files, and list what is missing before the draft pipelines here can run.
> 4. Review the code against our deployment for security concerns before the first upgrade.
> Then propose the next step and wait for my approval.
