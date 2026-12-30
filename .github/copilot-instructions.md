# DocGen monorepo

Generates Word and Excel documents from Azure DevOps data.

| Folder | What it is | Stack |
|---|---|---|
| `services/frontend` | Azure DevOps extension and web UI | React, Vite |
| `services/api-gate` | HTTP gateway, storage, SharePoint; three helper images inside | Node, TypeScript |
| `services/content-control` | Builds the document content | Node 18, TypeScript |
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
