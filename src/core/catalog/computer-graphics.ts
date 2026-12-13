/**
 * catalog/computer-graphics.ts - GENERATED. Do not edit by hand.
 *
 * Metadata and code loaders for the 16 algorithms in the
 * computer-graphics category. Regenerate with: bun scripts/gen-manifest.ts
 */

import type { CatalogEntry } from "./index";

export const ENTRIES: CatalogEntry[] = [
    {
        id: "bilinear-texture-sampling",
        name: "Bilinear Texture Sampling",
        category: "computer-graphics" as const,
        complexity: { time: "O(S)", space: "O(S)" },
        visualType: "grid" as const,
        load: () => import("../algo/computer-graphics/bilinear-texture-sampling"),
    },
    {
        id: "cook-torrance-brdf",
        name: "Cook-Torrance BRDF",
        category: "computer-graphics" as const,
        complexity: { time: "O(S)", space: "O(S)" },
        visualType: "array" as const,
        load: () => import("../algo/computer-graphics/cook-torrance-brdf"),
    },
    {
        id: "fxaa-antialiasing",
        name: "FXAA Antialiasing",
        category: "computer-graphics" as const,
        complexity: { time: "O(W·H)", space: "O(W·H)" },
        visualType: "grid" as const,
        load: () => import("../algo/computer-graphics/fxaa-antialiasing"),
    },
    {
        id: "gamma-correction",
        name: "Gamma Correction (sRGB)",
        category: "computer-graphics" as const,
        complexity: { time: "O(n)", space: "O(n)" },
        visualType: "array" as const,
        load: () => import("../algo/computer-graphics/gamma-correction"),
    },
    {
        id: "gerstner-waves",
        name: "Gerstner Waves",
        category: "computer-graphics" as const,
        complexity: { time: "O(steps * samples * waves)", space: "O(samples)" },
        visualType: "point" as const,
        load: () => import("../algo/computer-graphics/gerstner-waves"),
    },
    {
        id: "gouraud-shading",
        name: "Gouraud Shading",
        category: "computer-graphics" as const,
        complexity: { time: "O(W·H)", space: "O(W·H)" },
        visualType: "grid" as const,
        load: () => import("../algo/computer-graphics/gouraud-shading"),
    },
    {
        id: "jpeg-compression",
        name: "JPEG Block Compression",
        category: "computer-graphics" as const,
        complexity: { time: "O(64^2) DCT, O(64) rest", space: "O(64)" },
        visualType: "grid" as const,
        load: () => import("../algo/computer-graphics/jpeg-compression"),
    },
    {
        id: "linear-blend-skinning",
        name: "Linear Blend Skinning",
        category: "computer-graphics" as const,
        complexity: { time: "O(V · B)", space: "O(V + B)" },
        visualType: "point" as const,
        load: () => import("../algo/computer-graphics/linear-blend-skinning"),
    },
    {
        id: "mipmap-generation",
        name: "Mipmap Generation",
        category: "computer-graphics" as const,
        complexity: { time: "O(N)", space: "O(N)" },
        visualType: "tree" as const,
        load: () => import("../algo/computer-graphics/mipmap-generation"),
    },
    {
        id: "painters-algorithm",
        name: "Painter's Algorithm",
        category: "computer-graphics" as const,
        complexity: { time: "O(n² + n·A)", space: "O(W·H)" },
        visualType: "grid" as const,
        load: () => import("../algo/computer-graphics/painters-algorithm"),
    },
    {
        id: "phong-shading",
        name: "Phong Shading",
        category: "computer-graphics" as const,
        complexity: { time: "O(W·H)", space: "O(W·H)" },
        visualType: "grid" as const,
        load: () => import("../algo/computer-graphics/phong-shading"),
    },
    {
        id: "porter-duff-compositing",
        name: "Porter-Duff Compositing",
        category: "computer-graphics" as const,
        complexity: { time: "O(O·P)", space: "O(P)" },
        visualType: "grid" as const,
        load: () => import("../algo/computer-graphics/porter-duff-compositing"),
    },
    {
        id: "reinhard-tone-mapping",
        name: "Reinhard Tone Mapping",
        category: "computer-graphics" as const,
        complexity: { time: "O(n)", space: "O(n)" },
        visualType: "array" as const,
        load: () => import("../algo/computer-graphics/reinhard-tone-mapping"),
    },
    {
        id: "shadow-mapping",
        name: "Shadow Mapping",
        category: "computer-graphics" as const,
        complexity: { time: "O(O + W·H)", space: "O(W·H)" },
        visualType: "grid" as const,
        load: () => import("../algo/computer-graphics/shadow-mapping"),
    },
    {
        id: "whitted-ray-tracing",
        name: "Whitted Ray Tracing",
        category: "computer-graphics" as const,
        complexity: { time: "O(P·D·S)", space: "O(P + D)" },
        visualType: "grid" as const,
        load: () => import("../algo/computer-graphics/whitted-ray-tracing"),
    },
    {
        id: "z-buffer-rasterization",
        name: "Z-Buffer Rasterization",
        category: "computer-graphics" as const,
        complexity: { time: "O(T · W · H)", space: "O(W · H)" },
        visualType: "grid" as const,
        load: () => import("../algo/computer-graphics/z-buffer-rasterization"),
    },
];
