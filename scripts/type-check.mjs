/**
 * type-check.mjs - Run vue-tsc with a larger V8 heap.
 *
 * At several thousand modules the project-wide type check exceeds Node's
 * default old-space limit and is killed with an out-of-memory error. The heap
 * is configurable so smaller machines can lower it via TYPE_CHECK_HEAP_MB.
 */

import { spawnSync } from "node:child_process";
import path from "node:path";

const bin = path.join(process.cwd(), "node_modules", "vue-tsc", "bin", "vue-tsc.js");
const heapMb = process.env.TYPE_CHECK_HEAP_MB ?? "6144";

const result = spawnSync(process.execPath, [`--max-old-space-size=${heapMb}`, bin, "--build"], {
    stdio: "inherit",
});

if (result.error) {
    console.error(result.error.message);
    process.exit(1);
}
process.exit(result.status ?? 1);
