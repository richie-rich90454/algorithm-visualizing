/**
 * catalog/information-theory.ts - GENERATED. Do not edit by hand.
 *
 * Metadata and code loaders for the 15 algorithms in the
 * information-theory category. Regenerate with: bun scripts/gen-manifest.ts
 */

import type { CatalogEntry } from "./index";

export const ENTRIES: CatalogEntry[] = [
    {
        id: "berlekamp-welch-decoding",
        name: "Berlekamp-Welch Decoding",
        category: "information-theory" as const,
        complexity: { time: "O(n^3)", space: "O(n^2)" },
        visualType: "grid" as const,
        load: () => import("../algo/information-theory/berlekamp-welch-decoding"),
    },
    {
        id: "bit-flip-ldpc-decoding",
        name: "Bit-Flipping LDPC Decoding",
        category: "information-theory" as const,
        complexity: { time: "O(t m n)", space: "O(m n)" },
        visualType: "grid" as const,
        load: () => import("../algo/information-theory/bit-flip-ldpc-decoding"),
    },
    {
        id: "blahut-arimoto-channel-capacity",
        name: "Blahut-Arimoto Channel Capacity",
        category: "information-theory" as const,
        complexity: { time: "O(t |X| |Y|)", space: "O(|X| |Y|)" },
        visualType: "grid" as const,
        load: () => import("../algo/information-theory/blahut-arimoto-channel-capacity"),
    },
    {
        id: "dpcm",
        name: "Differential Pulse Code Modulation",
        category: "information-theory" as const,
        complexity: { time: "O(n)", space: "O(n)" },
        visualType: "array" as const,
        load: () => import("../algo/information-theory/dpcm"),
    },
    {
        id: "dynamic-markov-coding",
        name: "Dynamic Markov Coding",
        category: "information-theory" as const,
        complexity: { time: "O(n)", space: "O(n)" },
        visualType: "grid" as const,
        load: () => import("../algo/information-theory/dynamic-markov-coding"),
    },
    {
        id: "gilbert-varshamov-bound",
        name: "Gilbert-Varshamov Bound",
        category: "information-theory" as const,
        complexity: { time: "O(d n)", space: "O(d)" },
        visualType: "grid" as const,
        load: () => import("../algo/information-theory/gilbert-varshamov-bound"),
    },
    {
        id: "index-coding",
        name: "Index Coding (Clique Cover)",
        category: "information-theory" as const,
        complexity: { time: "O(V + E + V^3)", space: "O(V + E)" },
        visualType: "graph" as const,
        load: () => import("../algo/information-theory/index-coding"),
    },
    {
        id: "information-bottleneck",
        name: "Information Bottleneck",
        category: "information-theory" as const,
        complexity: { time: "O(I·|X|·|T|·|Y|)", space: "O(|X|·|T| + |T|·|Y|)" },
        visualType: "grid" as const,
        load: () => import("../algo/information-theory/information-bottleneck"),
    },
    {
        id: "kraft-mcmillan-inequality",
        name: "Kraft-McMillan Inequality",
        category: "information-theory" as const,
        complexity: { time: "O(n)", space: "O(n)" },
        visualType: "grid" as const,
        load: () => import("../algo/information-theory/kraft-mcmillan-inequality"),
    },
    {
        id: "krichevsky-trofimov-estimator",
        name: "Krichevsky-Trofimov Estimator",
        category: "information-theory" as const,
        complexity: { time: "O(n)", space: "O(1)" },
        visualType: "grid" as const,
        load: () => import("../algo/information-theory/krichevsky-trofimov-estimator"),
    },
    {
        id: "lempel-ziv-complexity",
        name: "Lempel-Ziv Complexity (LZ76)",
        category: "information-theory" as const,
        complexity: { time: "O(n^2)", space: "O(n)" },
        visualType: "text" as const,
        load: () => import("../algo/information-theory/lempel-ziv-complexity"),
    },
    {
        id: "network-coding-multicast",
        name: "Network Coding (XOR Bottleneck)",
        category: "information-theory" as const,
        complexity: { time: "O(V + E)", space: "O(V + E)" },
        visualType: "graph" as const,
        load: () => import("../algo/information-theory/network-coding-multicast"),
    },
    {
        id: "slepian-wolf-coding",
        name: "Slepian-Wolf Coset Coding",
        category: "information-theory" as const,
        complexity: { time: "O(2^n m n)", space: "O(2^n)" },
        visualType: "grid" as const,
        load: () => import("../algo/information-theory/slepian-wolf-coding"),
    },
    {
        id: "turbo-code-decoding",
        name: "Turbo Code Decoding",
        category: "information-theory" as const,
        complexity: { time: "O(I·K·S)", space: "O(K·S)" },
        visualType: "array" as const,
        load: () => import("../algo/information-theory/turbo-code-decoding"),
    },
    {
        id: "water-filling-power-allocation",
        name: "Water-Filling Power Allocation",
        category: "information-theory" as const,
        complexity: { time: "O(k log k)", space: "O(k)" },
        visualType: "array" as const,
        load: () => import("../algo/information-theory/water-filling-power-allocation"),
    },
];
