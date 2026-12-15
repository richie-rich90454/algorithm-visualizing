/**
 * catalog/databases.ts - GENERATED. Do not edit by hand.
 *
 * Metadata and code loaders for the 16 algorithms in the
 * databases category. Regenerate with: bun scripts/gen-manifest.ts
 */

import type { CatalogEntry } from "./index";

export const ENTRIES: CatalogEntry[] = [
    {
        id: "btree-bulk-loading",
        name: "B+ Tree Bulk Loading",
        category: "databases" as const,
        complexity: { time: "O(n log n)", space: "O(n)" },
        visualType: "tree" as const,
        load: () => import("../algo/databases/btree-bulk-loading"),
    },
    {
        id: "cascades-optimizer",
        name: "Cascades Optimizer",
        category: "databases" as const,
        complexity: { time: "O(3^n) splits", space: "O(2^n) groups" },
        visualType: "grid" as const,
        load: () => import("../algo/databases/cascades-optimizer"),
    },
    {
        id: "database-cracking",
        name: "Database Cracking",
        category: "databases" as const,
        complexity: { time: "O(n) per new boundary", space: "O(n + C)" },
        visualType: "array" as const,
        load: () => import("../algo/databases/database-cracking"),
    },
    {
        id: "datalog-semi-naive",
        name: "Semi-Naive Datalog",
        category: "databases" as const,
        complexity: { time: "O(rounds * |delta| * |edge|)", space: "O(|reach|)" },
        visualType: "grid" as const,
        load: () => import("../algo/databases/datalog-semi-naive"),
    },
    {
        id: "fsst-string-compression",
        name: "FSST String Compression",
        category: "databases" as const,
        complexity: { time: "O(R·n) train, O(n) encode", space: "O(n + S)" },
        visualType: "grid" as const,
        load: () => import("../algo/databases/fsst-string-compression"),
    },
    {
        id: "hash-aggregation",
        name: "Hash Aggregation",
        category: "databases" as const,
        complexity: { time: "O(n) expected", space: "O(groups)" },
        visualType: "grid" as const,
        load: () => import("../algo/databases/hash-aggregation"),
    },
    {
        id: "histogram-cardinality-estimation",
        name: "Histogram Cardinality Estimation",
        category: "databases" as const,
        complexity: { time: "O(B·V)", space: "O(B)" },
        visualType: "array" as const,
        load: () => import("../algo/databases/histogram-cardinality-estimation"),
    },
    {
        id: "magic-sets",
        name: "Magic Sets",
        category: "databases" as const,
        complexity: { time: "O(|magic| * |edge| + |answer|)", space: "O(|magic| + |answer|)" },
        visualType: "grid" as const,
        load: () => import("../algo/databases/magic-sets"),
    },
    {
        id: "morsel-driven-parallelism",
        name: "Morsel-Driven Parallelism",
        category: "databases" as const,
        complexity: { time: "O(P · W + P · T)", space: "O(P + W + T · W)" },
        visualType: "grid" as const,
        load: () => import("../algo/databases/morsel-driven-parallelism"),
    },
    {
        id: "multi-granularity-locking",
        name: "Multi-Granularity Locking",
        category: "databases" as const,
        complexity: { time: "O(O·H·L)", space: "O(N + K + Q)" },
        visualType: "grid" as const,
        load: () => import("../algo/databases/multi-granularity-locking"),
    },
    {
        id: "slotted-page",
        name: "Slotted Page",
        category: "databases" as const,
        complexity: { time: "O(1) insert, O(page) compact", space: "O(page)" },
        visualType: "grid" as const,
        load: () => import("../algo/databases/slotted-page"),
    },
    {
        id: "sort-aggregation",
        name: "Sort Aggregation",
        category: "databases" as const,
        complexity: { time: "O(n log n)", space: "O(n)" },
        visualType: "array" as const,
        load: () => import("../algo/databases/sort-aggregation"),
    },
    {
        id: "spatial-join",
        name: "Spatial Join",
        category: "databases" as const,
        complexity: { time: "O(n log n + k)", space: "O(n)" },
        visualType: "grid" as const,
        load: () => import("../algo/databases/spatial-join"),
    },
    {
        id: "threshold-algorithm",
        name: "Threshold Algorithm (Top-k)",
        category: "databases" as const,
        complexity: { time: "O(S * m)", space: "O(m * L + S)" },
        visualType: "grid" as const,
        load: () => import("../algo/databases/threshold-algorithm"),
    },
    {
        id: "window-function",
        name: "Window Function",
        category: "databases" as const,
        complexity: { time: "O(n log n)", space: "O(n)" },
        visualType: "grid" as const,
        load: () => import("../algo/databases/window-function"),
    },
    {
        id: "wisckey",
        name: "WiscKey Key-Value Separation",
        category: "databases" as const,
        complexity: { time: "O(log n) + O(1) value read", space: "O(keys + values)" },
        visualType: "grid" as const,
        load: () => import("../algo/databases/wisckey"),
    },
];
