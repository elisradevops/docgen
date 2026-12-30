# HtmlToOpenXml.Custom (source copy)

A modified copy of [onizet/html2openxml](https://github.com/onizet/html2openxml) 3.3.2 (MIT, see `LICENSE`), taken from the fork `edenKorentec/html2openxml`, branch `my-changes`, commit `bc6251d`.

**Nothing builds from this folder.** `services/json-to-word` uses the committed `lib/HtmlToOpenXml.Custom.dll`, which is byte-identical to a local Debug build of this library. It drives every HTML-to-Word conversion (lists, numbering, tables).

To change it: build `src/Html2OpenXml/HtmlToOpenXml.Custom.csproj` (netstandard2.0), compare the documents produced by the old and new DLL, then replace the DLL. The strong-name key is not copied here; take `build/` from the fork.
