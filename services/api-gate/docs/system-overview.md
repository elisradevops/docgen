# DocGen system overview

DocGen produces engineering documents (SRS, STD, STP, STR, SVD, traceability, test and release documents) from Azure DevOps and SharePoint data, using Word and Excel templates.

## Parts

| Folder | Stack | Role | Ships as |
|---|---|---|---|
| `services/frontend` | React, Vite, MobX, nginx | UI and Azure DevOps extension | images `docgen-frontend`, `docgen-vsix-builder` |
| `services/api-gate` | Express, TypeScript | the HTTP gateway: orchestration, files, SharePoint, favorites, diagnostics | image `docgen-api-gate` and three helper images |
| `services/content-control` | Express, TypeScript | fetches data and builds the content of each document section | image `docgen-content-control` |
| `libs/data-provider` | TypeScript library | Azure DevOps API access | built into content-control |
| `libs/skins` | TypeScript library | data to Word-shaped JSON | built into content-control |
| `services/json-to-word` | ASP.NET Core 6, OpenXML | renders Word and Excel files | image `docgen-json-to-word` |

## How the parts connect

```mermaid
flowchart LR
  U[Browser or ADO extension] --> FE[docgen-frontend]
  FE --> GW[docgen-api-gate]
  GW --> CC[docgen-content-control]
  GW --> JW[docgen-json-to-word]
  CC -- library --> DP[data-provider]
  CC -- library --> SK[dg-skins]
  DP --> ADO[(Azure DevOps)]
  CC --> S3[(MinIO)]
  JW --> S3
  GW --> S3
  GW --> DB[(MongoDB)]
  GW --> SP[SharePoint]
  CC --> DL[download-manager]
```

## Generating a document

```mermaid
sequenceDiagram
  participant UI as Frontend
  participant GW as API gateway
  participant CC as Content control
  participant JW as JSON-to-Word
  participant S3 as MinIO
  UI->>GW: POST /jsonDocument/create
  GW->>CC: generate-doc-template
  loop each content control
    GW->>CC: generate-content-control
    CC->>S3: store the section JSON and attachments
  end
  GW->>JW: create (word or excel)
  JW->>S3: read the inputs, store the file
  GW-->>UI: document URL
```

## Contracts that cross folders

A change to any of these touches more than one folder:

| Contract | Producer → consumer |
|---|---|
| request body of `/jsonDocument/create` (content control types and options) | frontend → api-gate → content-control |
| data shapes returned from Azure DevOps | data-provider → content-control |
| skin JSON (paragraph, table, file blocks) | dg-skins → json-to-word |
| saved favorites and query keys (including legacy names) | frontend ↔ api-gate ↔ data-provider |

## Release order

Release only what changed (`npm run affected`). A library change means releasing `content-control`, which builds both libraries from source.

## Running it locally

Each service runs natively; Docker is not required for the Node and .NET services. MinIO and MongoDB must be reachable.

| Service | Port in the default setup | Command |
|---|---|---|
| frontend | 5173 (dev server) | `npm run dev` |
| api-gate | 30001 → 3000 | `npm run dev` |
| content-control | 3002 → 3000 | `npm run dev` |
| json-to-word | 5001 → 5000 | `dotnet run --project src/JsonToWord.csproj` |
| download-manager | 8000 | `python app.py` |
| MinIO, MongoDB | 9000, 27017 | native install or a server |

The gateway finds the others through `dgContentControlUrl`, `jsonToWordPostUrl`, `downloadManagerUrl` and the `MINIO*` settings.

## Release and deployment

Each service has its own version and tag (`<service>-v1.2.3`). Pipelines in `pipelines/` build images, push them to the registry and tag the commit; deployments use exact image tags. Steps: `docs/runbooks/release.md`.

The two libraries are not published: the `content-control` image builds them from `libs/`. The registry only needs to proxy third-party packages.

## Logging

All services stamp records with the run id, project, document type and step. `warn` and `error` are kept; `info` and `debug` only for a run started with the diagnostics button. Log an expected outcome at `info` or `debug`, report one failure once, name things by name rather than GUID, and never log credentials or request bodies that may hold them.
