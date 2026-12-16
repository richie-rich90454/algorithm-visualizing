/**
 * build-docs.mjs - Build the VitePress site with a larger V8 heap.
 *
 * At several thousand pages VitePress keeps every rendered page in memory and
 * exceeds Node's default old-space limit. The heap size is configurable so CI
 * runners with less RAM can lower it via DOCS_HEAP_MB.
 */

import { spawnSync } from "node:child_process";
import path from "node:path";

const bin = path.join(process.cwd(), "node_modules", "vitepress", "bin", "vitepress.js");
const heapMb = process.env.DOCS_HEAP_MB ?? "5120";

const result = spawnSync(
    process.execPath,
    [`--max-old-space-size=${heapMb}`, bin, "build", "docs"],
    { stdio: "inherit" },
);

if (result.error) {
    console.error(result.error.message);
    process.exit(1);
}
process.exit(result.status ?? 1);
