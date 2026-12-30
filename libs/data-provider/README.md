# @elisra-devops/docgen-data-provider

[![npm](https://img.shields.io/npm/v/@elisra-devops/docgen-data-provider)](https://www.npmjs.com/package/@elisra-devops/docgen-data-provider)
[![license: MIT](https://img.shields.io/badge/license-MIT-yellow.svg)](./LICENSE)

TypeScript library that reads (and, for a few actions, writes) Azure DevOps data for DocGen through the REST APIs: work items and queries, Git, pipelines and releases, tests, and JFrog build links.

```text
Azure DevOps  ->  docgen-data-provider  ->  docgen-content-control  ->  docgen-skins  ->  docgen-json-to-word
```

The DocGen system overview is in `docgen-api-gate` under `docs/system-overview.md`.

## Usage

```ts
import DgDataProviderAzureDevOps from '@elisra-devops/docgen-data-provider';

const provider = new DgDataProviderAzureDevOps(orgUrl, token, apiVersion, jfrogToken); // last two optional
const tickets = await provider.getTicketsDataProvider();
const workItem = await tickets.GetWorkItem('<project>', '123');
```

- `orgUrl`: the collection or organization URL, **with a trailing slash**.
- `token`: a PAT as it is, or `bearer:<access-token>`.

## Modules

| Factory | Covers | Main calls |
|---|---|---|
| `getMangementDataProvider()` | projects, profile, identity, access checks | `GetProjects`, `GetProjectByName`, `CheckOrgUrlValidity`, `ProbeProjectAccess` |
| `getTicketsDataProvider()` | work items, WIQL and shared queries, historical queries, attachments | `GetWorkItem`, `GetSharedQueries`, `GetQueryResultsFromWiql`, `CompareHistoricalQueryResults`, `CreateNewWorkItem`, `UpdateWorkItem` |
| `getGitDataProvider()` | repositories, branches, tags, commits, pull requests and their linked items | `GetCommitsInCommitRange`, `GetItemsInCommitRange`, `GetFileFromGitRepo` |
| `getPipelinesDataProvider()` | builds, releases, previous successful run, artifacts | `GetPipelineRunHistory`, `findPreviousSuccessfulBuild`, `GetReleaseByReleaseId`, `TriggerBuildById` |
| `getTestDataProvider()` | test plans, suites, cases, points, runs, steps | `GetTestPlans`, `GetTestSuitesByPlan`, `GetTestCasesBySuites`, `CreateTestRun` |
| `getResultDataProvider()` | test result summaries, test reporter, MEWP coverage and validation reports | `getCombinedResultsSummary`, `getTestReporterResults` |
| `getJfrogDataProvider()` | JFrog build URLs (needs `jfrogToken`) | `getCiDataFromJfrog` |

`GetSharedQueries` expects a query folder layout per document type and falls back to the given root folder when the dedicated folder is missing.

## Settings (environment variables, all optional)

| Variable | Purpose |
|---|---|
| `DOCGEN_FETCH_CONCURRENCY` | parallel Azure DevOps reads in one prefetch (default 4) |
| `LOG_LEVEL`, `LOG_FORMAT`, `DIAGNOSTICS_CAPTURE_ENABLED` | logging |
| `MINIOSERVER`, `MEWP_EXTERNAL_INGESTION_BUCKET`, `MEWP_EXTERNAL_MAX_FILE_SIZE_BYTES` | external files used by the MEWP reports |

## Layout

`src/modules/` (one data provider per area), `src/helpers/tfs.ts` (HTTP client with retries), `src/utils/`, `src/models/`, `src/tests/`.

## Develop

Node 20 (the version CI uses).

```bash
npm ci
npm run lint
npm test
npm run build      # tsc -> bin/
```

## Release

Not published on its own. `services/content-control` builds this library from source, so a change here ships when `content-control` is released. Run `npm run sync:libs` from the root to try it locally.

## Rules and cautions

- The HTTP client in `src/helpers/tfs.ts` sets `rejectUnauthorized: false`, so server certificates are **not verified**. Changing that needs the server's CA to be trusted where this runs.
- Saved legacy keys (for example `linkedMomQueries`) stay accepted by `GetSharedQueries`.
- New reads against large projects must stay bounded (batch and limit concurrency).

## License

MIT, see [LICENSE](LICENSE).
