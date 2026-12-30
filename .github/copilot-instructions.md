# DocGen monorepo

Generates Word and Excel documents from Azure DevOps data.

| Folder | What it is | Stack |
|---|---|---|
| `services/frontend` | Azure DevOps extension and web UI | React, Vite |
| `services/api-gate` | HTTP gateway, storage, SharePoint; three helper images inside | Node, TypeScript |
| `services/content-control` | Builds the document content | Node 22, TypeScript |
| `services/json-to-word` | Turns JSON into Word and Excel | .NET 6 |
| `libs/data-provider`, `libs/skins` | Used only by content-control, built from source | TypeScript |
| `libs/html2openxml` | Reference source of the custom DLL; nothing builds from it | C# |

## Commands

- Node project: `cd <folder> && npm ci && npm run lint && npm run build && npm test`
- content-control needs both libraries built first: `cd libs/data-provider && npm ci && npm run build` (same for `skins`); after a library change run `npm run sync:libs` from the root.
- json-to-word: `dotnet test services/json-to-word/JsonToWord.Tests/JsonToWord.Tests.csproj` (.NET 6)
- content-control image: build from the root, `docker build -f services/content-control/dockerfile .`
- Release: `npm run bump -- <service> [patch|minor|major]`, merge by pull request, then run `pipelines/release.yml`.

## Rules

- There is no npm workspace. Each folder keeps its own `package-lock.json`.
- content-control's lock file must point at `file:../../libs/...`. `npm run check:libs` verifies it.
- Do not rebuild or replace `lib/HtmlToOpenXml.Custom.dll`, or upgrade `DocumentFormat.OpenXml` or AngleSharp, without comparing generated documents before and after.
- The same applies to `html-minifier-terser` and `cheerio` in content-control: they shape the HTML that reaches Word.
- MongoDB: never move the major version on existing data.
- Ask before committing or pushing. Do not add AI attribution to commits. Never commit secrets or production host names.

## VSIX

Use `npm run vsix` in `services/frontend` or `pipelines/vsix.yml`; see the frontend README, "Create the VSIX".

## Kubernetes and Helm: check before the first upgrade

This repository holds no Helm chart; the real deployment files are in production. Read them and report concerns before upgrading:

- Services must reach each other by Kubernetes service name, not by fixed address.
- Old and new pods run side by side during an upgrade. A change to what one service sends another must stay compatible, or both are released together.
- Each service needs a readiness probe, and enough shutdown time to finish a document that is being generated.
- An upgrade should restart only the services whose image or settings changed.
- The Node images no longer contain `npm` or `npx`. A deployment that overrides a container command with `npm run …` must call `node` instead.
- `ADO_ALLOWED_ORG_URLS` must be set for api-gate, content-control and the download manager, or requests are refused. api-gate and the frontend (with its VSIX) are released together. A company CA must be mounted (`NODE_EXTRA_CA_CERTS`, `REQUESTS_CA_BUNDLE`).

## Storage already installed: remove anonymous write once

Releases before this change let anyone upload to and delete from the `templates`, `document-forms`, `attachments` and `content-controls` buckets. Fix an existing installation directly, for each bucket:

```bash
mc anonymous set download <alias>/templates   # older mc: mc policy set download <alias>/templates
```

Do not rerun the storage setup job to do this: it deletes `document-forms` and `templates/shared` and reloads them from the image.

## Moving CI/CD from GitHub Actions to Azure Pipelines

The YAML files below are drafts translated from `.github/workflows/`. None has run on a TFS server. Where a draft and a workflow disagree, the workflow is what ran until now.


| GitHub workflow | Azure pipeline |
|---|---|
| `ci.yml` | `pipelines/ci.yml` |
| each old repo's `release.yml` | `pipelines/release.yml` |
| (VSIX on demand) | `pipelines/vsix.yml` |

Placeholders are in `pipelines/vars.yml`. A DocGen release is per service: raise its version with `node tools/release/bump.mjs <service>` in a pull request, then run `release.yml` for it. The two libraries are built from `libs/` and are not published to npm.

Do it in this order, and ask before each pipeline or policy change:

1. Read the existing production pipelines and templates. Reuse their agent pool, JFrog service connection and templates.
2. Check what the agents have (engine, Node, registry access). Fill the placeholders in the `vars.yml` file, in TFS only.
3. Point base images, npm and other package downloads at JFrog. The Dockerfiles use public names.
4. Create the CI pipeline, run it on a branch, then add it as a required Build Validation policy on `main`.
5. Run the release pipeline with `dryRun` on. Check the version it chose and the image names.
6. Give the build service Contribute and Create tag, and permission to push the `[skip ci]` version commit past the branch policy.
7. Release for real once, and check the tag, the version commit and the image in JFrog. Only then add an automatic trigger.

Rules: Helm uses exact version tags, never `latest`; never push over an existing tag; build `linux/amd64` only; keep the image paths `elisradevops/<name>`. Keep the GitHub workflow files until the owner says to delete them.
