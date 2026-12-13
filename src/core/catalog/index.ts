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
        count: 214,
        load: () => import("./searching"),
    },
    {
        id: "graph" as const,
        count: 366,
        load: () => import("./graph"),
    },
    {
        id: "shortest-path" as const,
        count: 127,
        load: () => import("./shortest-path"),
    },
    {
        id: "mst" as const,
        count: 91,
        load: () => import("./mst"),
    },
    {
        id: "flow" as const,
        count: 126,
        load: () => import("./flow"),
    },
    {
        id: "tree" as const,
        count: 172,
        load: () => import("./tree"),
    },
    {
        id: "string" as const,
        count: 275,
        load: () => import("./string"),
    },
    {
        id: "math" as const,
        count: 364,
        load: () => import("./math"),
    },
    {
        id: "dynamic-programming" as const,
        count: 272,
        load: () => import("./dynamic-programming"),
    },
    {
        id: "game" as const,
        count: 138,
        load: () => import("./game"),
    },
    {
        id: "geometry" as const,
        count: 300,
        load: () => import("./geometry"),
    },
    {
        id: "data-structures" as const,
        count: 331,
        load: () => import("./data-structures"),
    },
    {
        id: "ml-ai" as const,
        count: 502,
        load: () => import("./ml-ai"),
    },
    {
        id: "cryptography-security" as const,
        count: 290,
        load: () => import("./cryptography-security"),
    },
    {
        id: "parallel-distributed" as const,
        count: 209,
        load: () => import("./parallel-distributed"),
    },
    {
        id: "numerical-optimization" as const,
        count: 198,
        load: () => import("./numerical-optimization"),
    },
    {
        id: "quantum" as const,
        count: 171,
        load: () => import("./quantum"),
    },
    {
        id: "statistics-probability" as const,
        count: 383,
        load: () => import("./statistics-probability"),
    },
    {
        id: "production-systems" as const,
        count: 241,
        load: () => import("./production-systems"),
    },
    {
        id: "compilers" as const,
        count: 18,
        load: () => import("./compilers"),
    },
    {
        id: "computational-biology" as const,
        count: 14,
        load: () => import("./computational-biology"),
    },
    {
        id: "computer-graphics" as const,
        count: 15,
        load: () => import("./computer-graphics"),
    },
    {
        id: "information-theory" as const,
        count: 14,
        load: () => import("./information-theory"),
    },
    {
        id: "operating-systems" as const,
        count: 13,
        load: () => import("./operating-systems"),
    },
    {
        id: "databases" as const,
        count: 12,
        load: () => import("./databases"),
    },
    {
        id: "robotics" as const,
        count: 15,
        load: () => import("./robotics"),
    },
    {
        id: "computational-finance" as const,
        count: 15,
        load: () => import("./computational-finance"),
    },
    {
        id: "natural-language-processing" as const,
        count: 13,
        load: () => import("./natural-language-processing"),
    },
    {
        id: "computer-vision" as const,
        count: 15,
        load: () => import("./computer-vision"),
    },
];
