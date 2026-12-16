import { Glob } from "bun";
import { rm } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";

import { CATEGORY_LABELS } from "../src/composables/categories.ts";

const root = path.resolve(import.meta.dir, "..");
const coreDir = path.join(root, "src", "core");
const algoDir = path.join(coreDir, "algo");
const outFile = path.join(coreDir, "manifest.ts");
const catalogDir = path.join(coreDir, "catalog");

type Meta = {
    id: string;
    name: string;
    category: string;
    complexity: { time: string; space: string };
    visualType: string;
};

const files = [...new Glob("**/*.ts").scanSync({ cwd: algoDir })]
    .filter((f) => !f.endsWith(".test.ts") && !f.endsWith("-util.ts"))
    .map((f) => path.join(algoDir, f))
    .sort();

// Modules are independent metadata files, so import them with bounded
// concurrency instead of one at a time: a few dozen in flight keeps the
// event loop and the file system busy without exhausting handles.
async function mapLimit<T, R>(
    items: T[],
    limit: number,
    fn: (item: T) => Promise<R>,
): Promise<R[]> {
    const results = new Array<R>(items.length);
    let cursor = 0;
    const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
        while (cursor < items.length) {
            const index = cursor++;
            results[index] = await fn(items[index] as T);
        }
    });
    await Promise.all(workers);
    return results;
}

const entries: Array<{ meta: Meta; specifier: string }> = await mapLimit(
    files,
    64,
    async (file) => {
        const meta = (await import(pathToFileURL(file).href)).default as Meta;
        const relative = path.relative(coreDir, file).split(path.sep).join("/");
        return { meta, specifier: `./${relative.slice(0, -3)}` };
    },
);
entries.sort((a, b) => (a.meta.id < b.meta.id ? -1 : a.meta.id > b.meta.id ? 1 : 0));

// Ids are the registry key and the deep-link handle, so a collision would
// silently drop one algorithm. Fail the generation instead.
const seenIds = new Map<string, string>();
for (const { meta, specifier } of entries) {
    const previous = seenIds.get(meta.id);
    if (previous) {
        throw new Error(`Duplicate algorithm id "${meta.id}": ${previous} and ${specifier}`);
    }
    seenIds.set(meta.id, specifier);
}

function key(name: string): string {
    return /^[A-Za-z_$][\w$]*$/.test(name) ? name : JSON.stringify(name);
}

function serialize(value: unknown, indentation: number): string {
    if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";

    const pad = " ".repeat(indentation);
    const innerPad = " ".repeat(indentation + 4);

    if (Array.isArray(value)) {
        const parts = value.map((item) => serialize(item, indentation + 4));
        const inline = `[${parts.join(", ")}]`;
        if (inline.length + indentation <= 110) return inline;
        return `[\n${parts.map((part) => innerPad + part).join(",\n")},\n${pad}]`;
    }

    const entries = Object.entries(value as Record<string, unknown>);
    const parts = entries.map(
        ([name, item]) => `${key(name)}: ${serialize(item, indentation + 4)}`,
    );
    const inline = `{ ${parts.join(", ")} }`;
    if (inline.length + indentation <= 110) return inline;
    return `{\n${parts.map((part) => innerPad + part).join(",\n")},\n${pad}}`;
}

function block(value: unknown, indentation: number): string {
    return serialize(value, indentation);
}

const lines: string[] = [
    "/**",
    " * manifest.ts - GENERATED. Do not edit by hand.",
    " *",
    " * Lightweight metadata for every algorithm plus a lazy loader per",
    " * module, so the production bundle ships the gallery shell first and",
    " * fetches each algorithm's code only when it is opened. Regenerate",
    " * with: bun scripts/gen-manifest.ts",
    " */",
    "",
    'import type { AlgorithmCategory, AlgorithmComplexity, AlgorithmModule, LayoutType } from "@/types";',
    "",
    "/** Everything the sidebar, search, and info panel need - no run code. */",
    "export interface AlgorithmMeta {",
    "    id: string;",
    "    name: string;",
    "    category: AlgorithmCategory;",
    "    complexity: AlgorithmComplexity;",
    "    visualType: LayoutType;",
    "}",
    "",
    "export const MANIFEST: AlgorithmMeta[] = [",
];

for (const { meta } of entries) {
    lines.push(
        "    {",
        `        id: ${JSON.stringify(meta.id)},`,
        `        name: ${JSON.stringify(meta.name)},`,
        `        category: ${JSON.stringify(meta.category)} as AlgorithmCategory,`,
        `        complexity: ${block(meta.complexity, 8)},`,
        `        visualType: ${JSON.stringify(meta.visualType)} as LayoutType,`,
        "    },",
    );
}

lines.push(
    "];",
    "",
    "/** Lazy loader per algorithm id - one code-split chunk per module. */",
    "export const LOADERS: Record<string, () => Promise<{ default: AlgorithmModule }>> = {",
);

for (const { meta, specifier } of entries) {
    const key = /^[A-Za-z_$][\w$]*$/.test(meta.id) ? meta.id : JSON.stringify(meta.id);
    lines.push(`    ${key}: () => import(${JSON.stringify(specifier)}),`);
}

lines.push("};", "");

await Bun.write(outFile, lines.join("\n"));
console.log(`Generated manifest.ts with ${entries.length} entries.`);

/* ------------------------------------------------------------------ */
/* Sharded catalog for the app                                         */
/* ------------------------------------------------------------------ */

// The app must not download all metadata before first paint. Each category
// becomes its own chunk, loaded when the category is expanded or search needs
// it. Order follows the sidebar's category order.
const categoryOrder = Object.keys(CATEGORY_LABELS);
const byCategory = new Map<string, typeof entries>();
for (const entry of entries) {
    const list = byCategory.get(entry.meta.category) ?? [];
    list.push(entry);
    byCategory.set(entry.meta.category, list);
}
for (const category of byCategory.keys()) {
    if (!categoryOrder.includes(category)) {
        throw new Error(
            `Unknown category "${category}" - add it to CATEGORY_LABELS in src/composables/categories.ts`,
        );
    }
}
const categories = [...byCategory.keys()].sort(
    (a, b) => categoryOrder.indexOf(a) - categoryOrder.indexOf(b),
);

for (const category of categories) {
    const list = byCategory.get(category) ?? [];
    const shard: string[] = [
        "/**",
        ` * catalog/${category}.ts - GENERATED. Do not edit by hand.`,
        " *",
        ` * Metadata and code loaders for the ${list.length} algorithms in the`,
        ` * ${category} category. Regenerate with: bun scripts/gen-manifest.ts`,
        " */",
        "",
        'import type { CatalogEntry } from "./index";',
        "",
        "export const ENTRIES: CatalogEntry[] = [",
    ];
    for (const { meta, specifier } of list) {
        shard.push(
            "    {",
            `        id: ${JSON.stringify(meta.id)},`,
            `        name: ${JSON.stringify(meta.name)},`,
            `        category: ${JSON.stringify(meta.category)} as const,`,
            `        complexity: ${block(meta.complexity, 8)},`,
            `        visualType: ${JSON.stringify(meta.visualType)} as const,`,
            `        load: () => import(${JSON.stringify(specifier.replace(/^\.\//, "../"))}),`,
            "    },",
        );
    }
    shard.push("];", "");
    await Bun.write(path.join(catalogDir, `${category}.ts`), shard.join("\n"));
}

// Shards for removed categories would linger and keep being importable.
for (const file of new Glob("*.ts").scanSync({ cwd: catalogDir })) {
    const category = file.slice(0, -3);
    if (category !== "index" && !categories.includes(category)) {
        await rm(path.join(catalogDir, file), { force: true });
    }
}

const index: string[] = [
    "/**",
    " * catalog/index.ts - GENERATED. Do not edit by hand.",
    " *",
    " * The app-facing view of the catalog, split by category. Importing this",
    " * file costs one entry per category, not one per algorithm: a category's",
    " * metadata and code loaders arrive only when that category is opened.",
    " * Regenerate with: bun scripts/gen-manifest.ts",
    " */",
    "",
    'import type { AlgorithmCategory, AlgorithmModule } from "@/types";',
    'import type { AlgorithmMeta } from "../manifest";',
    "",
    "/** One algorithm as the app sees it: metadata plus a lazy code loader. */",
    "export interface CatalogEntry extends AlgorithmMeta {",
    "    load: () => Promise<{ default: AlgorithmModule }>;",
    "}",
    "",
    "/** A lazily loaded slice of the catalog. */",
    "export interface CategoryShard {",
    "    id: AlgorithmCategory;",
    "    count: number;",
    "    load: () => Promise<{ ENTRIES: CatalogEntry[] }>;",
    "}",
    "",
    "/** Every category, in sidebar order, with its size and loader. */",
    "export const CATEGORY_INDEX: CategoryShard[] = [",
];
for (const category of categories) {
    index.push(
        "    {",
        `        id: ${JSON.stringify(category)} as const,`,
        `        count: ${byCategory.get(category)?.length ?? 0},`,
        `        load: () => import(${JSON.stringify(`./${category}`)}),`,
        "    },",
    );
}
index.push("];", "");
await Bun.write(path.join(catalogDir, "index.ts"), index.join("\n"));
console.log(`Generated catalog shards for ${categories.length} categories.`);
