/**
 * catalog/index.ts - GENERATED. Do not edit by hand.
 *
 * The app-facing view of the catalog, split by category. Importing this
 * file costs one entry per category, not one per algorithm: a category's
 * metadata and code loaders arrive only when that category is opened.
 * Regenerate with: bun scripts/gen-manifest.ts
 */

import type { AlgorithmCategory, AlgorithmModule } from "@/types";
import type { AlgorithmMeta } from "../manifest";

/** One algorithm as the app sees it: metadata plus a lazy code loader. */
export interface CatalogEntry extends AlgorithmMeta {
    load: () => Promise<{ default: AlgorithmModule }>;
}

/** A lazily loaded slice of the catalog. */
export interface CategoryShard {
    id: AlgorithmCategory;
    count: number;
    load: () => Promise<{ ENTRIES: CatalogEntry[] }>;
}

/** Every category, in sidebar order, with its size and loader. */
export const CATEGORY_INDEX: CategoryShard[] = [
    {
        id: "sorting" as const,
        count: 193,
        load: () => import("./sorting"),
    },
    {
        id: "searching" as const,
        count: 143,
        load: () => import("./searching"),
    },
    {
        id: "graph" as const,
        count: 260,
        load: () => import("./graph"),
    },
    {
        id: "shortest-path" as const,
        count: 95,
        load: () => import("./shortest-path"),
    },
    {
        id: "mst" as const,
        count: 61,
        load: () => import("./mst"),
    },
    {
        id: "flow" as const,
        count: 93,
        load: () => import("./flow"),
    },
    {
        id: "tree" as const,
        count: 119,
        load: () => import("./tree"),
    },
    {
        id: "string" as const,
        count: 207,
        load: () => import("./string"),
    },
    {
        id: "math" as const,
        count: 296,
        load: () => import("./math"),
    },
    {
        id: "dynamic-programming" as const,
        count: 199,
        load: () => import("./dynamic-programming"),
    },
    {
        id: "game" as const,
        count: 122,
        load: () => import("./game"),
    },
    {
        id: "geometry" as const,
        count: 222,
        load: () => import("./geometry"),
    },
    {
        id: "data-structures" as const,
        count: 301,
        load: () => import("./data-structures"),
    },
    {
        id: "ml-ai" as const,
        count: 435,
        load: () => import("./ml-ai"),
    },
    {
        id: "cryptography-security" as const,
        count: 260,
        load: () => import("./cryptography-security"),
    },
    {
        id: "parallel-distributed" as const,
        count: 195,
        load: () => import("./parallel-distributed"),
    },
    {
        id: "numerical-optimization" as const,
        count: 186,
        load: () => import("./numerical-optimization"),
    },
    {
        id: "quantum" as const,
        count: 157,
        load: () => import("./quantum"),
    },
    {
        id: "statistics-probability" as const,
        count: 313,
        load: () => import("./statistics-probability"),
    },
    {
        id: "production-systems" as const,
        count: 211,
        load: () => import("./production-systems"),
    },
];
