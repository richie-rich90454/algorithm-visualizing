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
        count: 239,
        load: () => import("./sorting"),
    },
    {
        id: "searching" as const,
        count: 190,
        load: () => import("./searching"),
    },
    {
        id: "graph" as const,
        count: 332,
        load: () => import("./graph"),
    },
    {
        id: "shortest-path" as const,
        count: 118,
        load: () => import("./shortest-path"),
    },
    {
        id: "mst" as const,
        count: 82,
        load: () => import("./mst"),
    },
    {
        id: "flow" as const,
        count: 116,
        load: () => import("./flow"),
    },
    {
        id: "tree" as const,
        count: 154,
        load: () => import("./tree"),
    },
    {
        id: "string" as const,
        count: 251,
        load: () => import("./string"),
    },
    {
        id: "math" as const,
        count: 342,
        load: () => import("./math"),
    },
    {
        id: "dynamic-programming" as const,
        count: 251,
        load: () => import("./dynamic-programming"),
    },
    {
        id: "game" as const,
        count: 132,
        load: () => import("./game"),
    },
    {
        id: "geometry" as const,
        count: 273,
        load: () => import("./geometry"),
    },
    {
        id: "data-structures" as const,
        count: 323,
        load: () => import("./data-structures"),
    },
    {
        id: "ml-ai" as const,
        count: 479,
        load: () => import("./ml-ai"),
    },
    {
        id: "cryptography-security" as const,
        count: 278,
        load: () => import("./cryptography-security"),
    },
    {
        id: "parallel-distributed" as const,
        count: 203,
        load: () => import("./parallel-distributed"),
    },
    {
        id: "numerical-optimization" as const,
        count: 193,
        load: () => import("./numerical-optimization"),
    },
    {
        id: "quantum" as const,
        count: 166,
        load: () => import("./quantum"),
    },
    {
        id: "statistics-probability" as const,
        count: 359,
        load: () => import("./statistics-probability"),
    },
    {
        id: "production-systems" as const,
        count: 229,
        load: () => import("./production-systems"),
    },
    {
        id: "compilers" as const,
        count: 13,
        load: () => import("./compilers"),
    },
    {
        id: "computational-biology" as const,
        count: 10,
        load: () => import("./computational-biology"),
    },
    {
        id: "computer-graphics" as const,
        count: 11,
        load: () => import("./computer-graphics"),
    },
    {
        id: "information-theory" as const,
        count: 9,
        load: () => import("./information-theory"),
    },
    {
        id: "operating-systems" as const,
        count: 10,
        load: () => import("./operating-systems"),
    },
    {
        id: "databases" as const,
        count: 9,
        load: () => import("./databases"),
    },
    {
        id: "robotics" as const,
        count: 11,
        load: () => import("./robotics"),
    },
    {
        id: "computational-finance" as const,
        count: 11,
        load: () => import("./computational-finance"),
    },
    {
        id: "natural-language-processing" as const,
        count: 10,
        load: () => import("./natural-language-processing"),
    },
    {
        id: "computer-vision" as const,
        count: 11,
        load: () => import("./computer-vision"),
    },
];
