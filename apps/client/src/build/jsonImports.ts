const DYNAMIC_JSON_IMPORT =
  /(import\(\s*(['"])[^'"]*\.json(?:\?[^'"]*)?\2)\s*,\s*\{\s*with\s*:\s*\{\s*type\s*:\s*(['"])json\3\s*,?\s*\}\s*,?\s*\}\s*\)/g;

/**
 * Drops `with { type: "json" }` from dynamic imports of JSON files.
 *
 * Node needs the attribute (Playwright and the data scripts import the
 * exercise data directly), so the source keeps it. But the dev server
 * serves JSON as a JavaScript module, and a browser refuses a JS module
 * where the attribute promised JSON: the exercise steps never loaded in
 * dev. A build bundles the JSON into a plain chunk, so only dev needs this.
 */
export function stripJsonImportAttributes(code: string): string {
  return code.replace(DYNAMIC_JSON_IMPORT, "$1)");
}
