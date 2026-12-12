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
        count: 206,
        load: () => import("./sorting"),
    },
    {
        id: "searching" as const,
        count: 158,
        load: () => import("./searching"),
    },
    {
        id: "graph" as const,
        count: 283,
        load: () => import("./graph"),
    },
    {
        id: "shortest-path" as const,
        count: 103,
        load: () => import("./shortest-path"),
    },
    {
        id: "mst" as const,
        count: 69,
        load: () => import("./mst"),
    },
    {
        id: "flow" as const,
        count: 101,
        load: () => import("./flow"),
    },
    {
        id: "tree" as const,
        count: 127,
        load: () => import("./tree"),
    },
    {
        id: "string" as const,
        count: 219,
        load: () => import("./string"),
    },
    {
        id: "math" as const,
        count: 308,
        load: () => import("./math"),
    },
    {
        id: "dynamic-programming" as const,
        count: 215,
        load: () => import("./dynamic-programming"),
    },
    {
        id: "game" as const,
        count: 126,
        load: () => import("./game"),
    },
    {
        id: "geometry" as const,
        count: 237,
        load: () => import("./geometry"),
    },
    {
        id: "data-structures" as const,
        count: 307,
        load: () => import("./data-structures"),
    },
    {
        id: "ml-ai" as const,
        count: 451,
        load: () => import("./ml-ai"),
    },
    {
        id: "cryptography-security" as const,
        count: 268,
        load: () => import("./cryptography-security"),
    },
    {
        id: "parallel-distributed" as const,
        count: 199,
        load: () => import("./parallel-distributed"),
    },
    {
        id: "numerical-optimization" as const,
        count: 189,
        load: () => import("./numerical-optimization"),
    },
    {
        id: "quantum" as const,
        count: 161,
        load: () => import("./quantum"),
    },
    {
        id: "statistics-probability" as const,
        count: 329,
        load: () => import("./statistics-probability"),
    },
    {
        id: "production-systems" as const,
        count: 219,
        load: () => import("./production-systems"),
    },
    {
        id: "compilers" as const,
        count: 9,
        load: () => import("./compilers"),
    },
    {
        id: "computational-biology" as const,
        count: 8,
        load: () => import("./computational-biology"),
    },
    {
        id: "computer-graphics" as const,
        count: 9,
        load: () => import("./computer-graphics"),
    },
    {
        id: "information-theory" as const,
        count: 9,
        load: () => import("./information-theory"),
    },
    {
        id: "operating-systems" as const,
        count: 8,
        load: () => import("./operating-systems"),
    },
    {
        id: "databases" as const,
        count: 9,
        load: () => import("./databases"),
    },
    {
        id: "robotics" as const,
        count: 9,
        load: () => import("./robotics"),
    },
    {
        id: "computational-finance" as const,
        count: 9,
        load: () => import("./computational-finance"),
    },
    {
        id: "natural-language-processing" as const,
        count: 9,
        load: () => import("./natural-language-processing"),
    },
    {
        id: "computer-vision" as const,
        count: 9,
        load: () => import("./computer-vision"),
    },
];
