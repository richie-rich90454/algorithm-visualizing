/**
 * catalog/computational-biology.ts - GENERATED. Do not edit by hand.
 *
 * Metadata and code loaders for the 15 algorithms in the
 * computational-biology category. Regenerate with: bun scripts/gen-manifest.ts
 */

import type { CatalogEntry } from "./index";

export const ENTRIES: CatalogEntry[] = [
    {
        id: "codon-usage-bias",
        name: "Codon Usage Bias (RSCU)",
        category: "computational-biology" as const,
        complexity: { time: "O(L)", space: "O(1)" },
        visualType: "array" as const,
        load: () => import("../algo/computational-biology/codon-usage-bias"),
    },
    {
        id: "cpg-island-detection",
        name: "CpG Island Detection",
        category: "computational-biology" as const,
        complexity: { time: "O(n·w)", space: "O(n)" },
        visualType: "array" as const,
        load: () => import("../algo/computational-biology/cpg-island-detection"),
    },
    {
        id: "haplotype-phasing",
        name: "Haplotype Phasing",
        category: "computational-biology" as const,
        complexity: { time: "O(R·K·α(S))", space: "O(S + edges)" },
        visualType: "graph" as const,
        load: () => import("../algo/computational-biology/haplotype-phasing"),
    },
    {
        id: "hardy-weinberg-equilibrium",
        name: "Hardy-Weinberg Equilibrium Test",
        category: "computational-biology" as const,
        complexity: { time: "O(1)", space: "O(1)" },
        visualType: "array" as const,
        load: () => import("../algo/computational-biology/hardy-weinberg-equilibrium"),
    },
    {
        id: "hp-lattice-protein-folding",
        name: "HP Lattice Protein Folding",
        category: "computational-biology" as const,
        complexity: { time: "O(c^n) walks", space: "O(n)" },
        visualType: "point" as const,
        load: () => import("../algo/computational-biology/hp-lattice-protein-folding"),
    },
    {
        id: "isoelectric-point",
        name: "Isoelectric Point (Bisection)",
        category: "computational-biology" as const,
        complexity: { time: "O(L + I·G)", space: "O(G)" },
        visualType: "array" as const,
        load: () => import("../algo/computational-biology/isoelectric-point"),
    },
    {
        id: "k-mer-spectrum",
        name: "k-mer Spectrum",
        category: "computational-biology" as const,
        complexity: { time: "O(n * k)", space: "O(d)" },
        visualType: "array" as const,
        load: () => import("../algo/computational-biology/k-mer-spectrum"),
    },
    {
        id: "lotka-volterra",
        name: "Lotka-Volterra Predator-Prey",
        category: "computational-biology" as const,
        complexity: { time: "O(steps)", space: "O(steps)" },
        visualType: "array" as const,
        load: () => import("../algo/computational-biology/lotka-volterra"),
    },
    {
        id: "michaelis-menten-kinetics",
        name: "Michaelis-Menten Kinetics",
        category: "computational-biology" as const,
        complexity: { time: "O(N)", space: "O(N)" },
        visualType: "grid" as const,
        load: () => import("../algo/computational-biology/michaelis-menten-kinetics"),
    },
    {
        id: "nearest-neighbor-melting-temperature",
        name: "Nearest-Neighbor Melting Temperature",
        category: "computational-biology" as const,
        complexity: { time: "O(n)", space: "O(n)" },
        visualType: "text" as const,
        load: () => import("../algo/computational-biology/nearest-neighbor-melting-temperature"),
    },
    {
        id: "overlap-layout-consensus",
        name: "Overlap-Layout-Consensus Assembly",
        category: "computational-biology" as const,
        complexity: { time: "O(R²·L²) per round", space: "O(R·L)" },
        visualType: "graph" as const,
        load: () => import("../algo/computational-biology/overlap-layout-consensus"),
    },
    {
        id: "restriction-site-mapping",
        name: "Restriction Site Mapping",
        category: "computational-biology" as const,
        complexity: { time: "O(exponential)", space: "O(L + s²)" },
        visualType: "array" as const,
        load: () => import("../algo/computational-biology/restriction-site-mapping"),
    },
    {
        id: "rna-partition-function",
        name: "RNA Partition Function (McCaskill)",
        category: "computational-biology" as const,
        complexity: { time: "O(n³)", space: "O(n²)" },
        visualType: "grid" as const,
        load: () => import("../algo/computational-biology/rna-partition-function"),
    },
    {
        id: "sequence-logo",
        name: "Sequence Logo",
        category: "computational-biology" as const,
        complexity: { time: "O(k·L)", space: "O(L)" },
        visualType: "array" as const,
        load: () => import("../algo/computational-biology/sequence-logo"),
    },
    {
        id: "shrake-rupley-sasa",
        name: "Shrake-Rupley SASA",
        category: "computational-biology" as const,
        complexity: { time: "O(A^2 · n)", space: "O(A)" },
        visualType: "grid" as const,
        load: () => import("../algo/computational-biology/shrake-rupley-sasa"),
    },
];
