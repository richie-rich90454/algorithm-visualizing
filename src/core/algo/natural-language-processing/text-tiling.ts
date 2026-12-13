/**
 * text-tiling.ts - TextTiling Discourse Segmentation
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A long text changes topic in bursts, and the vocabulary shifts at those
 * points. TextTiling (Hearst, 1997) measures lexical cohesion at every gap
 * between sentences: it compares the words in a block of k sentences before
 * the gap with the words in a block after it using cosine similarity. A topic
 * boundary is a valley in that curve, so each gap gets a depth score equal to
 * how far it falls below the nearest peaks on both sides, and gaps whose depth
 * clears mean + threshold · standard deviation become boundaries.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(S·k + S·V) for S sentences, block size k, vocabulary V
 *   Space: O(S + V)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per gap between sentences, showing its score and then its depth.
 *   - The gap being scored is YELLOW (comparing).
 *   - Chosen boundary gaps are PURPLE (pivot) at the end.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_SENTENCES = [
    "The ocean waves rolled onto the sandy beach.",
    "Surfers waited for the next big swell.",
    "Seagulls circled above the crashing surf.",
    "The tide pulled back across the wet sand.",
    "Compilers translate source code into machine instructions.",
    "The register allocator assigns variables to hardware registers.",
    "Loop optimizations reorder and duplicate code blocks.",
    "The optimizer removed the redundant load instruction.",
];

function tokenize(sentence: string): string[] {
    return sentence.toLowerCase().match(/[a-z']+/g) ?? [];
}

function counts(tokens: string[]): Map<string, number> {
    const map = new Map<string, number>();
    for (const token of tokens) map.set(token, (map.get(token) ?? 0) + 1);
    return map;
}

function cosine(left: Map<string, number>, right: Map<string, number>): number {
    let dot = 0;
    let leftNorm = 0;
    let rightNorm = 0;
    for (const value of left.values()) leftNorm += value * value;
    for (const value of right.values()) rightNorm += value * value;
    for (const [term, value] of left) dot += value * (right.get(term) ?? 0);
    const denominator = Math.sqrt(leftNorm) * Math.sqrt(rightNorm);
    return denominator > 0 ? dot / denominator : 0;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { sentences?: string[]; blockSize?: number; threshold?: number } | null) ?? {};
    const sentences =
        Array.isArray(task.sentences) && task.sentences.length > 1
            ? task.sentences.filter((sentence): sentence is string => typeof sentence === "string")
            : [...DEFAULT_SENTENCES];
    const blockSize = Math.max(1, Math.min(4, Math.floor(task.blockSize ?? 2)));
    const threshold = Number.isFinite(task.threshold) ? Math.max(0, Number(task.threshold)) : 0.5;
    const gaps = Math.max(1, sentences.length - 1);
    const tokenized = sentences.map(tokenize);
    const scores = new Array<number>(gaps).fill(0);
    const smoothed = new Array<number>(gaps).fill(0);
    const depths = new Array<number>(gaps).fill(0);
    const display = new Array<number>(gaps).fill(0);
    let current = -1;
    let cutoff = 0;
    const boundaries: number[] = [];
    let step = 0;

    const snap = (
        description: string,
        line: number,
        extra: Record<string, number | string | boolean | number[]> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = Array.from({ length: gaps }, (_, gap) => {
            let state: EntityState = "idle";
            if (gap === current) state = "comparing";
            else if (boundaries.includes(gap)) state = "pivot";
            else if (gap < current) state = "sorted";
            const value = display[gap] ?? 0;
            return {
                id: `gap-${gap}`,
                type: "bar" as const,
                label: `${gap}|${gap + 1}`,
                value,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: Math.max(0, value),
                metadata: { gap, score: scores[gap] ?? 0, smoothed: smoothed[gap] ?? 0, depth: depths[gap] ?? 0 },
            };
        });
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "array",
            meta: {
                sentences: sentences.length,
                blockSize,
                threshold,
                scores: scores.map((value) => Number(value.toFixed(9))),
                smoothed: smoothed.map((value) => Number(value.toFixed(9))),
                depths: depths.map((value) => Number(value.toFixed(9))),
                cutoff: Number(cutoff.toFixed(9)),
                boundaries: [...boundaries],
                segments: boundaries
                    .reduce<number[]>((acc, boundary, index) => {
                        const previous = index === 0 ? -1 : (boundaries[index - 1] ?? -1);
                        return [...acc, boundary - previous];
                    }, [])
                    .concat([sentences.length - 1 - (boundaries.at(-1) ?? -1)]),
                ...extra,
            },
        };
    };

    yield snap(`Read ${sentences.length} sentence(s); block size ${blockSize}, threshold ${threshold}.`, 0);
    yield snap(
        `Tokenized into ${tokenized.reduce((sum, tokens) => sum + tokens.length, 0)} term(s) across ${new Set(tokenized.flat()).size} distinct term(s).`,
        1,
        { distinctTerms: new Set(tokenized.flat()).size },
    );

    for (let gap = 0; gap < gaps; gap += 1) {
        current = gap;
        const leftStart = Math.max(0, gap - blockSize + 1);
        const rightEnd = Math.min(sentences.length, gap + 1 + blockSize);
        yield snap(`Gap ${gap} between sentence ${gap} and ${gap + 1}.`, 2);
        yield snap(
            `Left block ${leftStart}..${gap}, right block ${gap + 1}..${rightEnd - 1}.`,
            3,
            { leftSentences: gap - leftStart + 1, rightSentences: rightEnd - gap - 1 },
        );
        const left = counts(tokenized.slice(leftStart, gap + 1).flat());
        const right = counts(tokenized.slice(gap + 1, rightEnd).flat());
        scores[gap] = cosine(left, right);
        display[gap] = scores[gap] ?? 0;
        yield snap(`Cosine similarity at gap ${gap}: ${(scores[gap] ?? 0).toFixed(6)}.`, 4);
    }

    for (let gap = 0; gap < gaps; gap += 1) {
        const window = [scores[gap - 1], scores[gap], scores[gap + 1]].filter(
            (value): value is number => value !== undefined,
        );
        smoothed[gap] = window.reduce((sum, value) => sum + value, 0) / window.length;
    }
    current = gaps;
    yield snap(`Smoothed scores: ${smoothed.map((value) => value.toFixed(3)).join(", ")}.`, 5);

    for (let gap = 0; gap < gaps; gap += 1) {
        const leftPeak = Math.max(...smoothed.slice(0, gap + 1));
        const rightPeak = Math.max(...smoothed.slice(gap));
        const value = smoothed[gap] ?? 0;
        depths[gap] = Math.max(0, leftPeak - value) + Math.max(0, rightPeak - value);
        display[gap] = depths[gap] ?? 0;
        yield snap(
            `Gap ${gap}: left peak ${leftPeak.toFixed(3)}, right peak ${rightPeak.toFixed(3)}, depth ${(depths[gap] ?? 0).toFixed(3)}.`,
            6,
        );
    }

    const mean = depths.reduce((sum, value) => sum + value, 0) / gaps;
    const variance = depths.reduce((sum, value) => sum + (value - mean) ** 2, 0) / gaps;
    cutoff = mean + threshold * Math.sqrt(variance);
    for (let gap = 0; gap < gaps; gap += 1) {
        if ((depths[gap] ?? 0) >= cutoff && (depths[gap] ?? 0) > 0) boundaries.push(gap);
    }
    yield snap(`Cutoff is ${cutoff.toFixed(3)}; boundaries at gaps [${boundaries.join(", ")}].`, 7, {
        meanDepth: Number(mean.toFixed(9)),
    });

    yield snap(
        `Done: ${boundaries.length + 1} segment(s) across ${sentences.length} sentence(s).`,
        8,
        { segmentCount: boundaries.length + 1 },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Sentences that belong together reuse the same words, so the vocabulary on either side of a gap looks similar. When the topic changes, the two sides suddenly share little. TextTiling turns that observation into a curve of similarity over gaps and cuts where the curve dips deepest relative to its neighbors.",
        invariants: [
            "Every cosine similarity lies in [0, 1] because term counts are nonnegative.",
            "A gap's depth is zero when it is a peak of the smoothed curve.",
            "Every chosen boundary has depth at least the cutoff.",
        ],
        correctness:
            "The cosine of two count vectors is their inner product divided by the product of their Euclidean norms, which is one for identical term distributions and zero for disjoint ones, so it measures lexical cohesion. Depth subtracts the valley value from the nearest peaks on both sides, so an isolated dip scores high while a uniformly low region scores low. Thresholding that depth at mean plus a multiple of the standard deviation selects only statistically unusual dips, which are the topic shifts.",
        complexityRationale:
            "Each gap builds two blocks of at most k sentences and intersects their vocabularies, so scoring is O(k·words + V) per gap and O(S·k + S·V) overall. Smoothing, depth, and thresholding are linear passes. The score arrays and the vocabulary need O(S + V) space.",
        uses: [
            "Segmenting transcripts, articles, and meeting notes into topics",
            "Preprocessing for summarization and information retrieval",
            "Detecting chapter or section shifts in long documents",
        ],
        references: [
            "M. A. Hearst, 'TextTiling: Segmenting Text into Multi-paragraph Subtopic Passages', Computational Linguistics 23(1), 1997",
            "Manning and Schütze, Foundations of Statistical Natural Language Processing, MIT Press",
        ],
        workedExample:
            "With four ocean sentences followed by four compiler sentences, the gaps inside each group have high cosine similarity while the gap between them shares almost no terms. Its smoothed score is the deepest valley, its depth clears the cutoff, and it becomes the single boundary that splits the text into two segments.",
    },
    id: "text-tiling",
    name: "TextTiling Segmentation",
    category: "natural-language-processing",
    complexity: { time: "O(S·k + S·V)", space: "O(S + V)" },
    defaultInput: { sentences: DEFAULT_SENTENCES, blockSize: 2, threshold: 0.5 },
    visualType: "array",
    run,
    pseudocode: [
        "read the sentences, the block size k, and the threshold",
        "tokenize every sentence into lowercase terms",
        "for each gap between consecutive sentences",
        "  build the left and right blocks of at most k sentences",
        "  score the gap with the cosine similarity of the two term vectors",
        "smooth the score sequence with a three-point average",
        "for each gap, compute the depth from the peaks on both sides",
        "mark a boundary where depth exceeds mean + threshold · standard deviation",
        "done: report the boundary gaps and the segment lengths",
    ],
};

export default module;
