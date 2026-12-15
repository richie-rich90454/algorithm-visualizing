/**
 * catalog/natural-language-processing.ts - GENERATED. Do not edit by hand.
 *
 * Metadata and code loaders for the 16 algorithms in the
 * natural-language-processing category. Regenerate with: bun scripts/gen-manifest.ts
 */

import type { CatalogEntry } from "./index";

export const ENTRIES: CatalogEntry[] = [
    {
        id: "arc-standard-dependency-parser",
        name: "Arc-Standard Dependency Parser",
        category: "natural-language-processing" as const,
        complexity: { time: "O(n)", space: "O(n)" },
        visualType: "graph" as const,
        load: () => import("../algo/natural-language-processing/arc-standard-dependency-parser"),
    },
    {
        id: "brill-tagger",
        name: "Brill Tagger (Transformation-Based Learning)",
        category: "natural-language-processing" as const,
        complexity: { time: "O(R * n)", space: "O(n)" },
        visualType: "grid" as const,
        load: () => import("../algo/natural-language-processing/brill-tagger"),
    },
    {
        id: "brown-clustering",
        name: "Brown Clustering (Bigram MI)",
        category: "natural-language-processing" as const,
        complexity: { time: "O(V^2·N + V^3)", space: "O(V^2)" },
        visualType: "tree" as const,
        load: () => import("../algo/natural-language-processing/brown-clustering"),
    },
    {
        id: "gale-church-sentence-alignment",
        name: "Gale-Church Sentence Alignment",
        category: "natural-language-processing" as const,
        complexity: { time: "O(n · m)", space: "O(n · m)" },
        visualType: "grid" as const,
        load: () => import("../algo/natural-language-processing/gale-church-sentence-alignment"),
    },
    {
        id: "hobbs-algorithm",
        name: "Hobbs Pronoun Resolution",
        category: "natural-language-processing" as const,
        complexity: { time: "O(n^2) worst case", space: "O(n)" },
        visualType: "tree" as const,
        load: () => import("../algo/natural-language-processing/hobbs-algorithm"),
    },
    {
        id: "ibm-model-1-alignment",
        name: "IBM Model 1 Word Alignment",
        category: "natural-language-processing" as const,
        complexity: { time: "O(iterations * pairs * sentenceLength^2)", space: "O(sourceVocabulary * targetVocabulary)" },
        visualType: "grid" as const,
        load: () => import("../algo/natural-language-processing/ibm-model-1-alignment"),
    },
    {
        id: "itg-alignment",
        name: "ITG Word Alignment",
        category: "natural-language-processing" as const,
        complexity: { time: "O(n^2 m^2 (n + m))", space: "O(n^2 m^2)" },
        visualType: "graph" as const,
        load: () => import("../algo/natural-language-processing/itg-alignment"),
    },
    {
        id: "katz-backoff",
        name: "Katz Backoff Smoothing",
        category: "natural-language-processing" as const,
        complexity: { time: "O(T + V)", space: "O(V)" },
        visualType: "array" as const,
        load: () => import("../algo/natural-language-processing/katz-backoff"),
    },
    {
        id: "lesk-word-sense-disambiguation",
        name: "Lesk Word Sense Disambiguation",
        category: "natural-language-processing" as const,
        complexity: { time: "O(W + S*G)", space: "O(W + S*G)" },
        visualType: "grid" as const,
        load: () => import("../algo/natural-language-processing/lesk-word-sense-disambiguation"),
    },
    {
        id: "punkt-sentence-tokenizer",
        name: "Punkt Sentence Tokenizer",
        category: "natural-language-processing" as const,
        complexity: { time: "O(n)", space: "O(n)" },
        visualType: "text" as const,
        load: () => import("../algo/natural-language-processing/punkt-sentence-tokenizer"),
    },
    {
        id: "rake-keyword-extraction",
        name: "RAKE Keyword Extraction",
        category: "natural-language-processing" as const,
        complexity: { time: "O(n + k log k)", space: "O(n)" },
        visualType: "array" as const,
        load: () => import("../algo/natural-language-processing/rake-keyword-extraction"),
    },
    {
        id: "rocchio-relevance-feedback",
        name: "Rocchio Relevance Feedback",
        category: "natural-language-processing" as const,
        complexity: { time: "O(T + D * V)", space: "O(D * V)" },
        visualType: "grid" as const,
        load: () => import("../algo/natural-language-processing/rocchio-relevance-feedback"),
    },
    {
        id: "rouge-n-summarization",
        name: "ROUGE-N Summarization Metric",
        category: "natural-language-processing" as const,
        complexity: { time: "O(C * R)", space: "O(C + R)" },
        visualType: "grid" as const,
        load: () => import("../algo/natural-language-processing/rouge-n-summarization"),
    },
    {
        id: "text-tiling",
        name: "TextTiling Segmentation",
        category: "natural-language-processing" as const,
        complexity: { time: "O(S·k + S·V)", space: "O(S + V)" },
        visualType: "array" as const,
        load: () => import("../algo/natural-language-processing/text-tiling"),
    },
    {
        id: "textrank",
        name: "TextRank Keyword Extraction",
        category: "natural-language-processing" as const,
        complexity: { time: "O(I*E)", space: "O(V+E)" },
        visualType: "graph" as const,
        load: () => import("../algo/natural-language-processing/textrank"),
    },
    {
        id: "tf-idf-weighting",
        name: "TF-IDF Weighting",
        category: "natural-language-processing" as const,
        complexity: { time: "O(T + D * V)", space: "O(D * V)" },
        visualType: "grid" as const,
        load: () => import("../algo/natural-language-processing/tf-idf-weighting"),
    },
];
