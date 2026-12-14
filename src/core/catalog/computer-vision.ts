/**
 * catalog/computer-vision.ts - GENERATED. Do not edit by hand.
 *
 * Metadata and code loaders for the 16 algorithms in the
 * computer-vision category. Regenerate with: bun scripts/gen-manifest.ts
 */

import type { CatalogEntry } from "./index";

export const ENTRIES: CatalogEntry[] = [
    {
        id: "clahe",
        name: "Contrast-Limited Adaptive Histogram Equalization",
        category: "computer-vision" as const,
        complexity: { time: "O(W·H + tiles·L)", space: "O(tiles·L)" },
        visualType: "grid" as const,
        load: () => import("../algo/computer-vision/clahe"),
    },
    {
        id: "difference-of-gaussians",
        name: "Difference of Gaussians (Blob Detection)",
        category: "computer-vision" as const,
        complexity: { time: "O(W·H·k²)", space: "O(W·H)" },
        visualType: "grid" as const,
        load: () => import("../algo/computer-vision/difference-of-gaussians"),
    },
    {
        id: "euclidean-distance-transform",
        name: "Euclidean Distance Transform",
        category: "computer-vision" as const,
        complexity: { time: "O(W * H)", space: "O(W * H)" },
        visualType: "grid" as const,
        load: () => import("../algo/computer-vision/euclidean-distance-transform"),
    },
    {
        id: "fast-corner-detection",
        name: "FAST Corner Detection",
        category: "computer-vision" as const,
        complexity: { time: "O(W·H)", space: "O(W·H)" },
        visualType: "grid" as const,
        load: () => import("../algo/computer-vision/fast-corner-detection"),
    },
    {
        id: "guided-filter",
        name: "Guided Filter",
        category: "computer-vision" as const,
        complexity: { time: "O(W·H·r²)", space: "O(W·H)" },
        visualType: "grid" as const,
        load: () => import("../algo/computer-vision/guided-filter"),
    },
    {
        id: "histogram-equalization",
        name: "Histogram Equalization",
        category: "computer-vision" as const,
        complexity: { time: "O(W·H + L)", space: "O(L)" },
        visualType: "grid" as const,
        load: () => import("../algo/computer-vision/histogram-equalization"),
    },
    {
        id: "hog-descriptor",
        name: "HOG Descriptor",
        category: "computer-vision" as const,
        complexity: { time: "O(W*H + cells*bins)", space: "O(cells*bins)" },
        visualType: "grid" as const,
        load: () => import("../algo/computer-vision/hog-descriptor"),
    },
    {
        id: "integral-image",
        name: "Integral Image (Summed-Area Table)",
        category: "computer-vision" as const,
        complexity: { time: "O(W·H) build, O(1) query", space: "O(W·H)" },
        visualType: "grid" as const,
        load: () => import("../algo/computer-vision/integral-image"),
    },
    {
        id: "local-binary-patterns",
        name: "Local Binary Patterns",
        category: "computer-vision" as const,
        complexity: { time: "O(W·H)", space: "O(W·H)" },
        visualType: "grid" as const,
        load: () => import("../algo/computer-vision/local-binary-patterns"),
    },
    {
        id: "median-filter",
        name: "Median Filter",
        category: "computer-vision" as const,
        complexity: { time: "O(W·H·k² log k)", space: "O(W·H)" },
        visualType: "grid" as const,
        load: () => import("../algo/computer-vision/median-filter"),
    },
    {
        id: "mser-region-detection",
        name: "MSER Region Detection",
        category: "computer-vision" as const,
        complexity: { time: "O(P · α(P) + L · C)", space: "O(P)" },
        visualType: "grid" as const,
        load: () => import("../algo/computer-vision/mser-region-detection"),
    },
    {
        id: "normalized-cross-correlation",
        name: "Normalized Cross-Correlation",
        category: "computer-vision" as const,
        complexity: { time: "O(W·H·w·h)", space: "O(W·H)" },
        visualType: "grid" as const,
        load: () => import("../algo/computer-vision/normalized-cross-correlation"),
    },
    {
        id: "photometric-stereo",
        name: "Photometric Stereo",
        category: "computer-vision" as const,
        complexity: { time: "O(W·H·k)", space: "O(W·H)" },
        visualType: "grid" as const,
        load: () => import("../algo/computer-vision/photometric-stereo"),
    },
    {
        id: "semi-global-matching",
        name: "Semi-Global Matching",
        category: "computer-vision" as const,
        complexity: { time: "O(R·W·H·D)", space: "O(W·H·D)" },
        visualType: "grid" as const,
        load: () => import("../algo/computer-vision/semi-global-matching"),
    },
    {
        id: "ssim",
        name: "Structural Similarity Index",
        category: "computer-vision" as const,
        complexity: { time: "O(W·H·w²)", space: "O(W·H)" },
        visualType: "grid" as const,
        load: () => import("../algo/computer-vision/ssim"),
    },
    {
        id: "viola-jones-face-detection",
        name: "Viola-Jones Face Detection",
        category: "computer-vision" as const,
        complexity: { time: "O(W H + windows * features)", space: "O(W H)" },
        visualType: "grid" as const,
        load: () => import("../algo/computer-vision/viola-jones-face-detection"),
    },
];
