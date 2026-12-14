/**
 * catalog/operating-systems.ts - GENERATED. Do not edit by hand.
 *
 * Metadata and code loaders for the 16 algorithms in the
 * operating-systems category. Regenerate with: bun scripts/gen-manifest.ts
 */

import type { CatalogEntry } from "./index";

export const ENTRIES: CatalogEntry[] = [
    {
        id: "counting-semaphore",
        name: "Counting Semaphore",
        category: "operating-systems" as const,
        complexity: { time: "O(k)", space: "O(b)" },
        visualType: "grid" as const,
        load: () => import("../algo/operating-systems/counting-semaphore"),
    },
    {
        id: "elevator-look-disk-scheduling",
        name: "Elevator (LOOK) Disk Scheduling",
        category: "operating-systems" as const,
        complexity: { time: "O(r log r)", space: "O(r)" },
        visualType: "grid" as const,
        load: () => import("../algo/operating-systems/elevator-look-disk-scheduling"),
    },
    {
        id: "elf-dynamic-linker",
        name: "ELF Dynamic Symbol Resolution",
        category: "operating-systems" as const,
        complexity: { time: "O(R·(L + S))", space: "O(R + L + S)" },
        visualType: "grid" as const,
        load: () => import("../algo/operating-systems/elf-dynamic-linker"),
    },
    {
        id: "extent-allocation",
        name: "Extent-Based File Allocation",
        category: "operating-systems" as const,
        complexity: { time: "O(P·N)", space: "O(N)" },
        visualType: "grid" as const,
        load: () => import("../algo/operating-systems/extent-allocation"),
    },
    {
        id: "fat-file-allocation",
        name: "File Allocation Table",
        category: "operating-systems" as const,
        complexity: { time: "O(P·N)", space: "O(N)" },
        visualType: "grid" as const,
        load: () => import("../algo/operating-systems/fat-file-allocation"),
    },
    {
        id: "file-descriptor-table",
        name: "File Descriptor Table",
        category: "operating-systems" as const,
        complexity: { time: "O(k * s)", space: "O(s)" },
        visualType: "grid" as const,
        load: () => import("../algo/operating-systems/file-descriptor-table"),
    },
    {
        id: "inode-allocation",
        name: "Inode Allocation",
        category: "operating-systems" as const,
        complexity: { time: "O(k * n)", space: "O(n)" },
        visualType: "grid" as const,
        load: () => import("../algo/operating-systems/inode-allocation"),
    },
    {
        id: "inverted-page-table",
        name: "Inverted Page Table",
        category: "operating-systems" as const,
        complexity: { time: "O(1) expected", space: "O(F)" },
        visualType: "grid" as const,
        load: () => import("../algo/operating-systems/inverted-page-table"),
    },
    {
        id: "memory-compaction",
        name: "Memory Compaction",
        category: "operating-systems" as const,
        complexity: { time: "O(n)", space: "O(n)" },
        visualType: "grid" as const,
        load: () => import("../algo/operating-systems/memory-compaction"),
    },
    {
        id: "o1-scheduler",
        name: "O(1) Scheduler",
        category: "operating-systems" as const,
        complexity: { time: "O(d)", space: "O(p + L)" },
        visualType: "grid" as const,
        load: () => import("../algo/operating-systems/o1-scheduler"),
    },
    {
        id: "page-table-walk",
        name: "Two-Level Page Table Walk",
        category: "operating-systems" as const,
        complexity: { time: "O(1)", space: "O(2^l1 + 2^l2)" },
        visualType: "grid" as const,
        load: () => import("../algo/operating-systems/page-table-walk"),
    },
    {
        id: "signal-delivery",
        name: "Signal Delivery",
        category: "operating-systems" as const,
        complexity: { time: "O(E · S)", space: "O(S + E)" },
        visualType: "grid" as const,
        load: () => import("../algo/operating-systems/signal-delivery"),
    },
    {
        id: "sleeping-barber",
        name: "Sleeping Barber",
        category: "operating-systems" as const,
        complexity: { time: "O(a)", space: "O(c)" },
        visualType: "grid" as const,
        load: () => import("../algo/operating-systems/sleeping-barber"),
    },
    {
        id: "sstf-disk-scheduling",
        name: "SSTF Disk Scheduling",
        category: "operating-systems" as const,
        complexity: { time: "O(R^2)", space: "O(R)" },
        visualType: "array" as const,
        load: () => import("../algo/operating-systems/sstf-disk-scheduling"),
    },
    {
        id: "tlb-shootdown",
        name: "TLB Shootdown",
        category: "operating-systems" as const,
        complexity: { time: "O(operations · (CPUs + TLB size))", space: "O(CPUs · TLB size + pages)" },
        visualType: "grid" as const,
        load: () => import("../algo/operating-systems/tlb-shootdown"),
    },
    {
        id: "working-set-model",
        name: "Working-Set Model",
        category: "operating-systems" as const,
        complexity: { time: "O(m * w)", space: "O(w)" },
        visualType: "grid" as const,
        load: () => import("../algo/operating-systems/working-set-model"),
    },
];
