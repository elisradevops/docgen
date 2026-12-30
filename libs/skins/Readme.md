# @elisra-devops/docgen-skins

TypeScript library that turns adapted Azure DevOps data into the JSON "skin" objects (paragraphs, tables, files, HTML) that the DocGen renderer writes into a Word document.

It does not call Azure DevOps and does not create Word files. Position in DocGen:

```text
docgen-data-provider  ->  docgen-content-control  ->  docgen-skins  ->  docgen-json-to-word
      (fetch)                 (fetch + adapt)        (shape JSON)          (render .docx)
```

`docgen-content-control` is the consumer. The DocGen system overview is in `docgen-api-gate` under `docs/system-overview.md`.

## Usage

```ts
import Skins from '@elisra-devops/docgen-skins';

const skins = new Skins('json', templatePath);
const blocks = await skins.addNewContentToDocumentSkin(
  contentControlTitle, skinType, adaptedData,
  headerStyles, styles, headingLevel,
  includeAttachments, insertPageBreak, isFlattened
);
```

The call **returns** the generated blocks. An unknown `skinType` throws.

## Skin types

| `skinType` | Produces |
|---|---|
| `table` | table from query results |
| `trace-table` | traceability table |
| `str-table` (alias `test-str`) | test report table |
| `test-plan` (aliases `test-std`, `test-stp`) | test description; `test-stp` uses the STP layout |
| `paragraph` | paragraphs from query results |
| `cover-page` | cover page paragraphs |
| `system-overview` | system overview section |
| `installation` | installation section |
| `test-reporter` | test reporter data |
| `time-machine-report` | historical query compare: summary, compare table, per-item differences |

## Layout

| Path | Contents |
|---|---|
| `src/index.ts` | the `Skins` class: dispatch and every generator |
| `src/models/json/` | the output block models (paragraph, table, file, HTML) |
| `src/snippets/`, `src/services/` | text runs, logger, run context |
| `src/test/` | Jest tests, including `integration/` |
| `samples/` | example skin JSON |

## Develop

Node 20 (the version CI uses).

```bash
npm ci
npm run lint
npm test
npm run build      # tsc -> bin/
```

Environment variables read by the logger: `LOG_LEVEL`, `LOG_FORMAT`, `DIAGNOSTICS_CAPTURE_ENABLED`.

To try a change inside content-control before publishing, run `npm pack` here and install the resulting `.tgz` there. Don't commit that dependency change.

## Release

Not published on its own. `services/content-control` builds this library from source, so a change here ships when `content-control` is released. Run `npm run sync:libs` from the root to try it locally.

## Rules

- Content-control and the Word renderer depend on the output shape. Treat a change to it as a cross-repository change.
- Legacy saved data keys (for example `testCaseLinkedMom`, now "related items") stay accepted.
- Tests come with every behaviour change.

