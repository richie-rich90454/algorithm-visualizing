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
        count: 245,
        load: () => import("./sorting"),
    },
    {
        id: "searching" as const,
        count: 206,
        load: () => import("./searching"),
    },
    {
        id: "graph" as const,
        count: 356,
        load: () => import("./graph"),
    },
    {
        id: "shortest-path" as const,
        count: 125,
        load: () => import("./shortest-path"),
    },
    {
        id: "mst" as const,
        count: 89,
        load: () => import("./mst"),
    },
    {
        id: "flow" as const,
        count: 124,
        load: () => import("./flow"),
    },
    {
        id: "tree" as const,
        count: 168,
        load: () => import("./tree"),
    },
    {
        id: "string" as const,
        count: 267,
        load: () => import("./string"),
    },
    {
        id: "math" as const,
        count: 357,
        load: () => import("./math"),
    },
    {
        id: "dynamic-programming" as const,
        count: 266,
        load: () => import("./dynamic-programming"),
    },
    {
        id: "game" as const,
        count: 136,
        load: () => import("./game"),
    },
    {
        id: "geometry" as const,
        count: 292,
        load: () => import("./geometry"),
    },
    {
        id: "data-structures" as const,
        count: 330,
        load: () => import("./data-structures"),
    },
    {
        id: "ml-ai" as const,
        count: 494,
        load: () => import("./ml-ai"),
    },
    {
        id: "cryptography-security" as const,
        count: 286,
        load: () => import("./cryptography-security"),
    },
    {
        id: "parallel-distributed" as const,
        count: 207,
        load: () => import("./parallel-distributed"),
    },
    {
        id: "numerical-optimization" as const,
        count: 197,
        load: () => import("./numerical-optimization"),
    },
    {
        id: "quantum" as const,
        count: 170,
        load: () => import("./quantum"),
    },
    {
        id: "statistics-probability" as const,
        count: 375,
        load: () => import("./statistics-probability"),
    },
    {
        id: "production-systems" as const,
        count: 237,
        load: () => import("./production-systems"),
    },
    {
        id: "compilers" as const,
        count: 17,
        load: () => import("./compilers"),
    },
    {
        id: "computational-biology" as const,
        count: 13,
        load: () => import("./computational-biology"),
    },
    {
        id: "computer-graphics" as const,
        count: 15,
        load: () => import("./computer-graphics"),
    },
    {
        id: "information-theory" as const,
        count: 13,
        load: () => import("./information-theory"),
    },
    {
        id: "operating-systems" as const,
        count: 12,
        load: () => import("./operating-systems"),
    },
    {
        id: "databases" as const,
        count: 12,
        load: () => import("./databases"),
    },
    {
        id: "robotics" as const,
        count: 14,
        load: () => import("./robotics"),
    },
    {
        id: "computational-finance" as const,
        count: 14,
        load: () => import("./computational-finance"),
    },
    {
        id: "natural-language-processing" as const,
        count: 12,
        load: () => import("./natural-language-processing"),
    },
    {
        id: "computer-vision" as const,
        count: 14,
        load: () => import("./computer-vision"),
    },
];
