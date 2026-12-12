/**
 * categories.ts – Human-readable labels for every algorithm category.
 *
 * Used by the sidebar tree, deep-link metadata, and the learning layer so a
 * category is named the same way everywhere in the application.
 */

import type { AlgorithmCategory } from "@/types";

export const CATEGORY_LABELS: Record<AlgorithmCategory, string> = {
    sorting: "Sorting",
    searching: "Searching",
    graph: "Graph Traversal",
    "shortest-path": "Shortest Path",
    mst: "Minimum Spanning Trees",
    flow: "Network Flow",
    tree: "Tree Algorithms",
    string: "String Algorithms",
    math: "Number Theory",
    "dynamic-programming": "Dynamic Programming",
    game: "Game Theory",
    geometry: "Computational Geometry",
    "data-structures": "Data Structures",
    "ml-ai": "Machine Learning & AI",
    "cryptography-security": "Cryptography & Security",
    "parallel-distributed": "Parallel & Distributed Systems",
    "numerical-optimization": "Numerical Methods & Optimization",
    quantum: "Quantum Algorithms",
    "statistics-probability": "Statistics & Probability",
    "production-systems": "Production Systems",
    compilers: "Compilers & Program Analysis",
    "computational-biology": "Computational Biology",
    "computer-graphics": "Computer Graphics",
    "information-theory": "Information Theory & Coding",
    "operating-systems": "Operating Systems",
    databases: "Databases & Storage Engines",
    robotics: "Robotics & Motion Planning",
    "computational-finance": "Computational Finance",
    "natural-language-processing": "Natural Language Processing",
    "computer-vision": "Computer Vision",
};

const CATEGORY_ICONS: Record<AlgorithmCategory, string> = {
    sorting: "M3 12h10M3 8h7M3 4h4",
    searching: "M10 10l4 4M11 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z",
    graph: "M4 4l8 3-6 6-2-9Zm0 0h.1M12 7h.1M6 13h.1",
    "shortest-path": "M2 12h4V5h7m-3-3 3 3-3 3",
    mst: "M3 4l5 4 5-4M8 8v5M3 4h.1M13 4h.1M8 13h.1",
    flow: "M2 5h11m-3-3 3 3-3 3M14 11H3m3-3-3 3 3 3",
    tree: "M8 3v4m-5 5V8h10v4M3 12h.1m4.9-9h.1m4.9 9h.1",
    string: "M3 11l2-6 2 6M4 9h2m3-4v6h2a1.5 1.5 0 0 0 0-3H9",
    math: "M12 3H4l5 5-5 5h8",
    "dynamic-programming": "M3 3h10v10H3zM3 8h10M8 3v10m1-4 2 2",
    game: "M3 13h10V8h-3v5M3 8h3v5M8 10V3m-2 2 2-2 2 2",
    geometry: "M8 2 2 13h12L8 2Zm-3 6h6",
    "data-structures": "M2 5 8 2l6 3-6 3-6-3Zm0 3 6 3 6-3M2 11l6 3 6-3",
    "ml-ai": "M3 4l10 4-10 4M3 4h.1M3 12h.1M13 8h.1M3 8h6",
    "cryptography-security": "M8 2 3 4v4c0 3 2 5 5 6 3-1 5-3 5-6V4L8 2Zm-2 6 1.5 1.5L10 7",
    "parallel-distributed": "M3 3v10M8 3v10M13 3v10M1 5h4M6 8h4m1 3h4",
    "numerical-optimization": "M2 3v10h12M4 6l4 4 5-6",
    quantum: "M2 8c1.7-5 3.3-5 6 0s4.3 5 6 0M2 8c1.7 5 3.3 5 6 0s4.3-5 6 0",
    "statistics-probability": "M2 13h12M4 13V8m4 5V3m4 10V6",
    "production-systems": "M3 3h10v4H3zm0 6h10v4H3zm2-4h1m-1 6h1",
    compilers: "M5 3 2 8l3 5m6-10 3 5-3 5M9 4l-2 8",
    "computational-biology": "M4 2c8 2 0 10 8 12M12 2c-8 2 0 10-8 12M5 5h6M5 9h6",
    "computer-graphics": "M2 3h12v9H2zm4 11h4M4 9l3-3 2 2 3-4",
    "information-theory": "M2 12V6m3 6V3m3 9V7m3 5V5m3 7V8",
    "operating-systems": "M8 5a3 3 0 1 0 0 6 3 3 0 0 0 0-6ZM8 2v2m0 8v2M2 8h2m8 0h2M4 4l1.5 1.5m5 5L12 12M12 4l-1.5 1.5m-5 5L4 12",
    databases: "M3 4c0-1 2.2-2 5-2s5 1 5 2-2.2 2-5 2-5-1-5-2Zm0 0v8c0 1 2.2 2 5 2s5-1 5-2V4M3 8c0 1 2.2 2 5 2s5-1 5-2",
    robotics: "M5 4h6v4H5zM8 8v4M4 13h8M3 4h2m6 0h2",
    "computational-finance": "M3 10V5m0 0h.1M6 12V7m0 0h.1M9 9V4m0 0h.1M12 13V8m0 0h.1M2 13h12",
    "natural-language-processing": "M4 4h8v6H8l-4 4v-4H4z",
    "computer-vision": "M1 8s2.5-4 7-4 7 4 7 4-2.5 4-7 4-7-4-7-4Zm7 2a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z",
};

export function categoryIcon(category: string): string {
    return Object.hasOwn(CATEGORY_ICONS, category)
        ? CATEGORY_ICONS[category as AlgorithmCategory]
        : "M4 4h8v8H4z";
}

/** @returns A display label for a category, falling back to its raw id. */
export function categoryLabel(category: AlgorithmCategory): string {
    return CATEGORY_LABELS[category] ?? category;
}
