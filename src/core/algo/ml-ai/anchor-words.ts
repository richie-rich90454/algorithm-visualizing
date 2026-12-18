/**
 * anchor-words.ts - Anchor Words Topic Recovery
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Anchor words recover topics from word co-occurrence statistics with linear
 * algebra instead of iterative sampling. After rows of the co-occurrence
 * matrix are normalized, the rows of a topic model lie in a simplex whose
 * vertices are the anchor words. Greedy Gram-Schmidt finds those vertices by
 * repeatedly taking the word with the largest residual outside the span of
 * the anchors chosen so far. The topic-word distributions then solve a small
 * linear system built from the anchor rows.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(corpus * window + k * vocab^2 + k^3)
 *   Space: O(vocab^2) for the co-occurrence matrix
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - Matrix cells show co-occurrence counts, normalized rows, residuals, and
 *     the recovered topic distributions.
 *   - Anchor rows and columns are highlighted once selected.
 *   - Metadata carries the anchor list and the number of topics.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface AnchorInput {
    vocabulary: string[];
    corpus: number[][];
    window: number;
    topics: number;
}

/** Raw symmetric co-occurrence counts inside a sliding window. */
export function cooccurrence(vocabulary: number, corpus: number[][], window: number): number[][] {
    const counts: number[][] = Array.from({ length: vocabulary }, () =>
        new Array<number>(vocabulary).fill(0),
    );
    for (const sentence of corpus) {
        for (let i = 0; i < sentence.length; i += 1) {
            for (let offset = 1; offset <= window; offset += 1) {
                for (const j of [i - offset, i + offset]) {
                    if (j < 0 || j >= sentence.length) {
                        continue;
                    }
                    const a = sentence[i] ?? 0;
                    const b = sentence[j] ?? 0;
                    if (a < 0 || a >= vocabulary || b < 0 || b >= vocabulary) {
                        continue;
                    }
                    counts[a]![b] = (counts[a]?.[b] ?? 0) + 1;
                }
            }
        }
    }
    return counts;
}

/** Normalize each row into a probability distribution. */
export function normalizeRows(matrix: number[][]): number[][] {
    return matrix.map((row) => {
        const total = row.reduce((sum, value) => sum + value, 0);
        return row.map((value) => (total === 0 ? 0 : value / total));
    });
}

/** Residual norm of every row after projecting onto the span of the anchors. */
export function residuals(rows: number[][], anchors: number[]): number[] {
    const basis: number[][] = [];
    for (const anchor of anchors) {
        let vector = (rows[anchor] ?? []).slice();
        for (const direction of basis) {
            const projection = vector.reduce(
                (sum, value, index) => sum + value * (direction[index] ?? 0),
                0,
            );
            vector = vector.map((value, index) => value - projection * (direction[index] ?? 0));
        }
        const norm = Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0));
        if (norm > 1e-12) {
            basis.push(vector.map((value) => value / norm));
        }
    }
    return rows.map((row) => {
        let vector = row.slice();
        for (const direction of basis) {
            const projection = vector.reduce(
                (sum, value, index) => sum + value * (direction[index] ?? 0),
                0,
            );
            vector = vector.map((value, index) => value - projection * (direction[index] ?? 0));
        }
        return Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0));
    });
}

/** Invert a small dense matrix with Gauss-Jordan elimination. */
function invert(matrix: number[][]): number[][] {
    const n = matrix.length;
    const a = matrix.map((row, i) => [
        ...row,
        ...Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)),
    ]);
    for (let col = 0; col < n; col += 1) {
        let pivot = col;
        for (let row = col + 1; row < n; row += 1) {
            if (Math.abs(a[row]?.[col] ?? 0) > Math.abs(a[pivot]?.[col] ?? 0)) {
                pivot = row;
            }
        }
        if (Math.abs(a[pivot]?.[col] ?? 0) < 1e-12) {
            continue;
        }
        [a[col], a[pivot]] = [a[pivot] ?? [], a[col] ?? []];
        const diagonal = a[col]?.[col] ?? 1;
        for (let j = 0; j < 2 * n; j += 1) {
            a[col]![j] = (a[col]?.[j] ?? 0) / diagonal;
        }
        for (let row = 0; row < n; row += 1) {
            if (row === col) {
                continue;
            }
            const factor = a[row]?.[col] ?? 0;
            for (let j = 0; j < 2 * n; j += 1) {
                a[row]![j] = (a[row]?.[j] ?? 0) - factor * (a[col]?.[j] ?? 0);
            }
        }
    }
    return a.map((row) => row.slice(n));
}

function multiply(left: number[][], right: number[][]): number[][] {
    const inner = right.length;
    const cols = right[0]?.length ?? 0;
    return left.map((row) => {
        const result = new Array<number>(cols).fill(0);
        for (let k = 0; k < inner; k += 1) {
            const factor = row[k] ?? 0;
            for (let j = 0; j < cols; j += 1) {
                result[j] = (result[j] ?? 0) + factor * (right[k]?.[j] ?? 0);
            }
        }
        return result;
    });
}

function matrixEntities(
    matrix: number[][],
    anchors: Set<number>,
    labelRows: string[] | null,
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    matrix.forEach((row, r) => {
        row.forEach((value, c) => {
            const anchor = anchors.has(r) || anchors.has(c);
            const state: EntityState = anchor
                ? "pivot"
                : Math.abs(value) > 1e-9
                  ? "visited"
                  : "idle";
            const label = labelRows && c === 0 ? (labelRows[r] ?? "") : value.toFixed(3);
            entities.push({
                id: `cell-${r}-${c}`,
                type: "cell",
                label,
                value,
                state,
                x: c,
                y: r,
                width: 1,
                height: 1,
                metadata: { row: r, col: c, anchor },
            });
        });
    });
    return entities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Partial<AnchorInput> | null) ?? {};
    const vocabulary =
        Array.isArray(task.vocabulary) && task.vocabulary.length >= 4
            ? task.vocabulary
            : ["cat", "dog", "fish", "run", "swim", "fly"];
    const corpus =
        Array.isArray(task.corpus) && task.corpus.length > 0
            ? task.corpus
            : [
                  [0, 3, 0, 3],
                  [1, 3, 1, 3],
                  [2, 4, 2, 4],
                  [0, 1, 3],
                  [1, 2, 4],
                  [0, 2, 4],
              ];
    const window =
        typeof task.window === "number" ? Math.min(128, Math.max(1, Math.floor(task.window))) : 2;
    const topics = Math.max(
        1,
        Math.min(vocabulary.length, typeof task.topics === "number" ? Math.floor(task.topics) : 2),
    );
    const vocabSize = vocabulary.length;

    const counts = cooccurrence(vocabSize, corpus, window);
    const normalized = normalizeRows(counts);
    const frequencies = new Array<number>(vocabSize).fill(0);
    for (const sentence of corpus) {
        for (const token of sentence) {
            frequencies[token] = (frequencies[token] ?? 0) + 1;
        }
    }

    let step = 0;
    const anchors: number[] = [];
    const emit = (
        description: string,
        codeLineNumber: number,
        matrix: number[][],
        anchorSet: Set<number>,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: matrixEntities(
            matrix,
            anchorSet,
            matrix.length === vocabSize && matrix[0]?.length === 1 ? vocabulary : null,
        ),
        edges: [],
        description,
        codeLineNumber,
        layout: "matrix",
        meta: {
            vocabulary: vocabSize,
            window,
            topics,
            anchors: anchors.map((index) => vocabulary[index] ?? "").join(","),
            rows: matrix.length,
            cols: matrix[0]?.length ?? 0,
            ...extra,
        },
    });

    yield emit(
        "Given the corpus, vocabulary, window, and number of topics.",
        0,
        frequencies.map((value) => [value]),
        new Set(),
    );
    step += 1;
    yield emit("Counted co-occurrences inside the sliding window.", 1, counts, new Set());
    step += 1;
    yield emit("Normalized every row into a distribution Qbar.", 2, normalized, new Set());
    step += 1;

    let residual = residuals(normalized, []);
    let first = 0;
    residual.forEach((value, index) => {
        if (value > (residual[first] ?? 0)) {
            first = index;
        }
    });
    anchors.push(first);
    yield emit(`Chose ${vocabulary[first]} as the first anchor.`, 3, [residual], new Set(anchors));
    step += 1;

    while (anchors.length < topics) {
        residual = residuals(normalized, anchors);
        yield emit(
            "Projected every row onto the orthogonal complement of the anchors.",
            4,
            [residual],
            new Set(anchors),
        );
        step += 1;
        let next = 0;
        residual.forEach((value, index) => {
            if (value > (residual[next] ?? 0)) {
                next = index;
            }
        });
        anchors.push(next);
        yield emit(
            `Added ${vocabulary[next]} with residual ${(residual[next] ?? 0).toFixed(4)}.`,
            5,
            [residual],
            new Set(anchors),
        );
        step += 1;
    }

    yield emit(
        `${topics} anchors chosen: ${anchors.map((index) => vocabulary[index]).join(", ")}.`,
        6,
        normalized,
        new Set(anchors),
    );
    step += 1;

    const anchorBlock = anchors.map((row) => anchors.map((col) => normalized[row]?.[col] ?? 0));
    const inverse = invert(anchorBlock);
    yield emit(
        "Inverted the anchor-by-anchor block.",
        7,
        inverse,
        new Set(anchors.map((_, index) => index)),
    );
    step += 1;

    const anchorRows = anchors.map((row) => normalized[row] ?? []);
    const topicWords = multiply(inverse, anchorRows).map((row) => {
        const total = row.reduce((sum, value) => sum + Math.max(0, value), 0);
        return row.map((value) => (total === 0 ? 0 : Math.max(0, value) / total));
    });
    yield emit(
        "Recovered and normalized the topic-word distributions.",
        8,
        topicWords,
        new Set(anchors),
    );
}

const module: AlgorithmModule = {
    id: "anchor-words",
    name: "Anchor Words Topic Model",
    category: "ml-ai",
    complexity: { time: "O(corpus * window + k * vocab^2 + k^3)", space: "O(vocab^2)" },
    defaultInput: {
        vocabulary: ["cat", "dog", "fish", "run", "swim", "fly"],
        corpus: [
            [0, 3, 0, 3],
            [1, 3, 1, 3],
            [2, 4, 2, 4],
            [0, 1, 3],
            [1, 2, 4],
            [0, 2, 4],
        ],
        window: 2,
        topics: 2,
    },
    visualType: "matrix",
    run,
    pseudocode: [
        "given a corpus, vocabulary, window size, and number of topics k",
        "count word co-occurrences within the window",
        "normalize every row into a distribution Qbar",
        "choose the word with the largest norm as the first anchor",
        "project every row onto the orthogonal complement of the chosen anchors",
        "add the word with the largest residual as the next anchor",
        "repeat until k anchors are chosen",
        "solve the anchor system to recover the topic-word matrix",
        "report the anchors and the topic distributions",
    ],
    education: {
        intuition:
            "In a topic model, each word's co-occurrence profile is a mixture of the topic profiles. The pure topic profiles are the extreme points of that mixture, so the words whose profiles are most extreme, the anchors, reveal the topics directly. Once the anchors are known, every other profile is a linear combination of them.",
        invariants: [
            "Every normalized row of Qbar sums to one.",
            "Anchor residuals are nonnegative and shrink as the anchor span grows.",
            "Each recovered topic distribution is nonnegative and sums to one.",
        ],
        correctness:
            "If the topic-word matrix has full column rank and every topic has an anchor word that only occurs in that topic, the normalized co-occurrence rows lie in the simplex spanned by the anchor rows. Greedy Gram-Schmidt finds a set of vertices because each step removes the span of the anchors found so far. The anchor submatrix is then invertible, and solving it recovers the topic-word matrix exactly in the idealized model.",
        complexityRationale:
            "Counting co-occurrences scans the corpus once per window offset. Residual projection costs O(vocab * k) per candidate anchor, and the linear solve is O(k^3). The co-occurrence matrix dominates memory at O(vocab^2).",
        uses: [
            "Fast topic modeling without iterative sampling",
            "Interpretable topic seeds for downstream models",
            "Teaching spectral methods for latent variable models",
        ],
        references: [
            "Arora, Ge, Halpern, Mimno, Moitra, Sontag, Wu, and Zhu, A Practical Algorithm for Topic Modeling with Provable Guarantees, ICML 2013",
            "Arora, Ge, Moitra, and Sontag, Learning Topic Models - Going beyond SVD, FOCS 2012",
        ],
        workedExample:
            "A pet topic and an action topic produce two anchor clusters in the co-occurrence rows. The first anchor is the most extreme pet word, the second the most extreme action word, and the recovered distributions put cat and dog together while run and swim land in the other topic.",
    },
};

export default module;
