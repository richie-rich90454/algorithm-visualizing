/**
 * catalog/compilers.ts - GENERATED. Do not edit by hand.
 *
 * Metadata and code loaders for the 16 algorithms in the
 * compilers category. Regenerate with: bun scripts/gen-manifest.ts
 */

import type { CatalogEntry } from "./index";

export const ENTRIES: CatalogEntry[] = [
    {
        id: "andersen-points-to",
        name: "Andersen Points-To Analysis",
        category: "compilers" as const,
        complexity: { time: "O(n^3)", space: "O(n^2)" },
        visualType: "grid" as const,
        load: () => import("../algo/compilers/andersen-points-to"),
    },
    {
        id: "brainfuck-interpreter",
        name: "Brainfuck Interpreter",
        category: "compilers" as const,
        complexity: { time: "O(steps + program)", space: "O(cells + program)" },
        visualType: "grid" as const,
        load: () => import("../algo/compilers/brainfuck-interpreter"),
    },
    {
        id: "dead-store-elimination",
        name: "Dead Store Elimination",
        category: "compilers" as const,
        complexity: { time: "O(B*S*V)", space: "O(B*V)" },
        visualType: "grid" as const,
        load: () => import("../algo/compilers/dead-store-elimination"),
    },
    {
        id: "escape-analysis",
        name: "Escape Analysis",
        category: "compilers" as const,
        complexity: { time: "O(V + E)", space: "O(V)" },
        visualType: "graph" as const,
        load: () => import("../algo/compilers/escape-analysis"),
    },
    {
        id: "global-value-numbering",
        name: "Global Value Numbering",
        category: "compilers" as const,
        complexity: { time: "O(E*V + I)", space: "O(V + I)" },
        visualType: "grid" as const,
        load: () => import("../algo/compilers/global-value-numbering"),
    },
    {
        id: "graph-coloring-register-allocation",
        name: "Graph-Coloring Register Allocation (Chaitin-Briggs)",
        category: "compilers" as const,
        complexity: { time: "O(V^2)", space: "O(V + E)" },
        visualType: "graph" as const,
        load: () => import("../algo/compilers/graph-coloring-register-allocation"),
    },
    {
        id: "linear-scan-register-allocation",
        name: "Linear Scan Register Allocation",
        category: "compilers" as const,
        complexity: { time: "O(n log n + n*k)", space: "O(n + k)" },
        visualType: "grid" as const,
        load: () => import("../algo/compilers/linear-scan-register-allocation"),
    },
    {
        id: "loop-fusion",
        name: "Loop Fusion",
        category: "compilers" as const,
        complexity: { time: "O(D + U)", space: "O(V)" },
        visualType: "grid" as const,
        load: () => import("../algo/compilers/loop-fusion"),
    },
    {
        id: "loop-interchange",
        name: "Loop Interchange",
        category: "compilers" as const,
        complexity: { time: "O(rows * cols)", space: "O(rows * cols + cache)" },
        visualType: "grid" as const,
        load: () => import("../algo/compilers/loop-interchange"),
    },
    {
        id: "loop-invariant-code-motion",
        name: "Loop-Invariant Code Motion",
        category: "compilers" as const,
        complexity: { time: "O(passes * S * U)", space: "O(S + V)" },
        visualType: "grid" as const,
        load: () => import("../algo/compilers/loop-invariant-code-motion"),
    },
    {
        id: "loop-unrolling",
        name: "Loop Unrolling",
        category: "compilers" as const,
        complexity: { time: "O(n)", space: "O(n)" },
        visualType: "grid" as const,
        load: () => import("../algo/compilers/loop-unrolling"),
    },
    {
        id: "operator-strength-reduction",
        name: "Operator Strength Reduction",
        category: "compilers" as const,
        complexity: { time: "O(n)", space: "O(n)" },
        visualType: "grid" as const,
        load: () => import("../algo/compilers/operator-strength-reduction"),
    },
    {
        id: "sparse-conditional-constant-propagation",
        name: "Sparse Conditional Constant Propagation",
        category: "compilers" as const,
        complexity: { time: "O(E*V)", space: "O(V + E)" },
        visualType: "grid" as const,
        load: () => import("../algo/compilers/sparse-conditional-constant-propagation"),
    },
    {
        id: "ssa-construction",
        name: "SSA Construction (Cytron)",
        category: "compilers" as const,
        complexity: { time: "O(E*V)", space: "O(V + D)" },
        visualType: "grid" as const,
        load: () => import("../algo/compilers/ssa-construction"),
    },
    {
        id: "steensgaard-points-to",
        name: "Steensgaard Points-To Analysis",
        category: "compilers" as const,
        complexity: { time: "O(c * alpha(n))", space: "O(v + h)" },
        visualType: "grid" as const,
        load: () => import("../algo/compilers/steensgaard-points-to"),
    },
    {
        id: "y-combinator",
        name: "Y Combinator",
        category: "compilers" as const,
        complexity: { time: "O(n)", space: "O(n)" },
        visualType: "array" as const,
        load: () => import("../algo/compilers/y-combinator"),
    },
];
