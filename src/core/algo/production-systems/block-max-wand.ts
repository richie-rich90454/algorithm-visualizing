/**
 * block-max-wand.ts - Block-Max WAND Top-k Retrieval
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * WAND answers a disjunctive multi-term query without scoring every document
 * that contains at least one term. Terms are kept in cursor order and each has
 * an upper bound on the score it can still contribute. If the sum of bounds
 * cannot reach the current k-th best score, the documents up to the crossing
 * point are skipped. Block-Max WAND refines the bound per block of postings, so
 * whole blocks are skipped once their local maximum is too small. The result is
 * exactly the same top-k as exhaustive scoring.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(sum of postings) worst case; far less when blocks are skipped
 *   Space: O(sum of postings) for postings and block maxima, O(k) for the heap
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each row is one term's posting list; each cell is a document and score.
 *   - The cursor cell is highlighted and the last row holds the top-k heap.
 *   - Frames report the pivot, the threshold, and the number of skipped blocks.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Posting {
    doc: number;
    score: number;
}

interface Term {
    name: string;
    postings: Posting[];
    blockMax: number[];
    max: number;
    cursor: number;
}

interface TermInput {
    name?: string;
    postings?: number[][];
}

interface WandInput {
    terms?: TermInput[];
    k?: number;
    blockSize?: number;
}

const DEFAULT_TERMS: TermInput[] = [
    {
        name: "alpha",
        postings: [
            [1, 3],
            [4, 2],
            [7, 5],
            [10, 1],
            [13, 4],
        ],
    },
    {
        name: "beta",
        postings: [
            [2, 4],
            [4, 3],
            [8, 6],
            [10, 2],
            [14, 1],
        ],
    },
    {
        name: "gamma",
        postings: [
            [3, 2],
            [4, 5],
            [9, 3],
            [10, 4],
            [15, 2],
        ],
    },
];

function buildTerm(input: TermInput, index: number, blockSize: number): Term {
    const scores = new Map<number, number>();
    if (Array.isArray(input.postings)) {
        for (const entry of input.postings) {
            const doc = Math.max(0, Math.floor(Number(entry?.[0]) || 0));
            const score = Math.max(0, Number(entry?.[1]) || 0);
            scores.set(doc, (scores.get(doc) ?? 0) + score);
        }
    }
    const postings = [...scores.entries()]
        .map(([doc, score]) => ({ doc, score }))
        .sort((a, b) => a.doc - b.doc);
    const blockMax: number[] = [];
    for (let start = 0; start < postings.length; start += blockSize) {
        let best = 0;
        for (let i = start; i < Math.min(postings.length, start + blockSize); i += 1) {
            best = Math.max(best, postings[i]?.score ?? 0);
        }
        blockMax.push(best);
    }
    return {
        name: typeof input.name === "string" ? input.name : `term-${index}`,
        postings,
        blockMax,
        max: postings.reduce((best, entry) => Math.max(best, entry.score), 0),
        cursor: 0,
    };
}

function currentDoc(term: Term): number {
    return term.postings[term.cursor]?.doc ?? Number.POSITIVE_INFINITY;
}

function currentScore(term: Term): number {
    return term.postings[term.cursor]?.score ?? 0;
}

function makeCells(
    terms: Term[],
    topK: Array<{ doc: number; score: number }>,
    cols: number,
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    terms.forEach((term, row) => {
        for (let col = 0; col < cols; col += 1) {
            const posting = term.postings[col];
            let state: EntityState = "idle";
            if (posting) {
                state = col === term.cursor ? "comparing" : col < term.cursor ? "visited" : "idle";
            }
            entities.push({
                id: `cell-${row}-${col}`,
                type: "cell",
                label: posting ? `${posting.doc}:${posting.score}` : "-",
                value: posting ? posting.doc : -1,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: {
                    row,
                    col,
                    term: term.name,
                    doc: posting?.doc ?? -1,
                    score: posting?.score ?? 0,
                    isCursor: col === term.cursor,
                },
            });
        }
    });
    const heapRow = terms.length;
    for (let col = 0; col < cols; col += 1) {
        const entry = topK[col];
        entities.push({
            id: `cell-${heapRow}-${col}`,
            type: "cell",
            label: entry ? `${entry.doc}=${entry.score}` : "-",
            value: entry ? entry.score : -1,
            state: entry ? "sorted" : "idle",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: {
                row: heapRow,
                col,
                term: "top-k",
                doc: entry?.doc ?? -1,
                score: entry?.score ?? 0,
            },
        });
    }
    return entities;
}

/** The Block-Max WAND generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as WandInput | null) ?? {};
    const blockSize = Math.max(1, Math.min(8, Math.floor(Number(task.blockSize) || 2)));
    const k = Math.max(1, Math.min(10, Math.floor(Number(task.k) || 3)));
    const rawTerms =
        Array.isArray(task.terms) && task.terms.length > 0 ? task.terms : DEFAULT_TERMS;
    const terms = rawTerms.map((entry, index) => buildTerm(entry, index, blockSize));
    const maxPostings = Math.max(1, ...terms.map((term) => term.postings.length));
    const cols = Math.max(maxPostings, k);
    const topK: Array<{ doc: number; score: number }> = [];
    let skippedBlocks = 0;
    let evaluations = 0;
    let step = 0;

    const threshold = (): number => (topK.length >= k ? (topK[k - 1]?.score ?? 0) : 0);

    const offer = (doc: number, score: number): boolean => {
        if (topK.length >= k) {
            const worst = topK[k - 1];
            if (worst && (score < worst.score || (score === worst.score && doc > worst.doc))) {
                return false;
            }
        }
        topK.push({ doc, score });
        topK.sort((a, b) => b.score - a.score || a.doc - b.doc);
        if (topK.length > k) topK.pop();
        return true;
    };

    const metaFor = (
        phase: string,
        pivot: number,
        extra: Record<string, number | string | boolean | number[][]> = {},
    ) => ({
        rows: terms.length + 1,
        cols,
        phase,
        pivot: Number.isFinite(pivot) ? pivot : -1,
        threshold: threshold(),
        topK: topK.map((entry) => [entry.doc, entry.score]),
        cursors: terms.map((term) => currentDoc(term)),
        upperBounds: terms.map((term) => term.max),
        skippedBlocks,
        evaluations,
        k,
        blockSize,
        ...extra,
    });

    yield {
        stepNumber: step,
        entities: makeCells(terms, topK, cols),
        edges: [],
        description: `Sorted ${terms.length} posting list(s) by document and computed block maxima with block size ${blockSize}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: metaFor("setup", Number.POSITIVE_INFINITY),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(terms, topK, cols),
        edges: [],
        description: `Every cursor starts at its first posting and the threshold is ${threshold()} with an empty top-${k} heap.`,
        codeLineNumber: 1,
        layout: "grid",
        meta: metaFor("cursors", Number.POSITIVE_INFINITY),
    };
    step += 1;

    while (true) {
        const active = terms.filter((term) => term.cursor < term.postings.length);
        if (active.length === 0) break;

        yield {
            stepNumber: step,
            entities: makeCells(terms, topK, cols),
            edges: [],
            description: `${active.length} term(s) still have postings; threshold is ${threshold()}.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: metaFor("loop", Number.POSITIVE_INFINITY),
        };
        step += 1;

        const sorted = [...active].sort((a, b) => currentDoc(a) - currentDoc(b));
        yield {
            stepNumber: step,
            entities: makeCells(terms, topK, cols),
            edges: [],
            description: `Terms ordered by current document: ${sorted.map((term) => `${term.name}@${currentDoc(term)}`).join(", ")}.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: metaFor("sort", Number.POSITIVE_INFINITY),
        };
        step += 1;

        let accumulated = 0;
        let pivot = Number.POSITIVE_INFINITY;
        for (const term of sorted) {
            accumulated += term.max;
            if (accumulated >= threshold()) {
                pivot = currentDoc(term);
                break;
            }
        }
        if (!Number.isFinite(pivot)) break;

        yield {
            stepNumber: step,
            entities: makeCells(terms, topK, cols),
            edges: [],
            description: `Upper bounds accumulate to ${accumulated}, reaching the threshold, so the pivot is document ${pivot}.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: metaFor("pivot", pivot, { accumulated }),
        };
        step += 1;

        const first = currentDoc(sorted[0] as Term);
        if (pivot === first) {
            let score = 0;
            for (const term of active) {
                if (currentDoc(term) === pivot) {
                    score += currentScore(term);
                    term.cursor += 1;
                }
            }
            evaluations += 1;
            const entered = offer(pivot, score);
            yield {
                stepNumber: step,
                entities: makeCells(terms, topK, cols),
                edges: [],
                description: `Score document ${pivot} fully as ${score}; it ${entered ? "enters" : "misses"} the top-${k} heap.`,
                codeLineNumber: 3,
                layout: "grid",
                meta: metaFor("evaluate", pivot, { doc: pivot, score }),
            };
            step += 1;

            yield {
                stepNumber: step,
                entities: makeCells(terms, topK, cols),
                edges: [],
                description: `Heap now holds ${topK.map((entry) => `${entry.doc}=${entry.score}`).join(", ") || "nothing"}; threshold is ${threshold()}.`,
                codeLineNumber: 5,
                layout: "grid",
                meta: metaFor("threshold", pivot),
            };
            step += 1;
        } else {
            const term = sorted[0] as Term;
            const others = terms.reduce(
                (sum, entry) => (entry === term ? sum : sum + entry.max),
                0,
            );
            let jumped = 0;
            while (term.cursor < term.postings.length) {
                const blockIndex = Math.floor(term.cursor / blockSize);
                const blockStart = blockIndex * blockSize;
                const blockMax = term.blockMax[blockIndex] ?? 0;
                if (blockMax + others < threshold()) {
                    skippedBlocks += 1;
                    const next = blockStart + blockSize;
                    jumped += Math.max(0, Math.min(next, term.postings.length) - term.cursor);
                    term.cursor = next;
                    continue;
                }
                const blockEnd = Math.min(term.postings.length, blockStart + blockSize);
                let lo = term.cursor;
                let hi = blockEnd;
                while (lo < hi) {
                    const mid = Math.floor((lo + hi) / 2);
                    if ((term.postings[mid]?.doc ?? 0) < pivot) lo = mid + 1;
                    else hi = mid;
                }
                if (lo < blockEnd) {
                    jumped += lo - term.cursor;
                    term.cursor = lo;
                    break;
                }
                jumped += blockEnd - term.cursor;
                term.cursor = blockEnd;
            }
            yield {
                stepNumber: step,
                entities: makeCells(terms, topK, cols),
                edges: [],
                description: `Advanced ${term.name} past ${jumped} posting(s) toward the pivot, skipping blocks that cannot beat the threshold.`,
                codeLineNumber: 4,
                layout: "grid",
                meta: metaFor("advance", pivot, { jumped, term: term.name }),
            };
            step += 1;
        }
    }

    yield {
        stepNumber: step,
        entities: makeCells(terms, topK, cols),
        edges: [],
        description: `Top-${k} is ${topK.map((entry) => `${entry.doc}=${entry.score}`).join(", ") || "empty"} after ${evaluations} full evaluation(s) and ${skippedBlocks} skipped block(s).`,
        codeLineNumber: 6,
        layout: "grid",
        meta: metaFor("done", Number.POSITIVE_INFINITY),
    };
}

/** The Block-Max WAND module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Scoring every document that mentions any query term is wasteful when only the best few matter. Keep the terms in document order and ask how much the remaining postings could possibly add. If even the most optimistic total cannot reach the current k-th best score, jump ahead to the first document where it might. Per-block maxima make those jumps larger because a weak block can be discarded at once.",
        invariants: [
            "Each term cursor never moves backward, and the threshold is the k-th best score once k documents are found.",
            "A term's upper bound is at least the score of every posting at or after its cursor.",
            "A block is skipped only when its maximum plus all other bounds is below the threshold.",
        ],
        correctness:
            "For any document d, its true score is at most the sum of the upper bounds of terms whose cursor is at or before d, because every term contributes at most its remaining maximum. If that sum is below the threshold, d cannot enter the top-k, so advancing a cursor to the pivot discards only documents that cannot win. When the pivot equals the smallest cursor, every term that could match the pivot is scored exactly and the heap is updated. Each iteration advances at least one cursor, so the loop ends, and every document that could beat the final threshold was either scored or proven unable to, leaving exactly the exhaustive top-k.",
        complexityRationale:
            "In the worst case every posting is visited once, so time is linear in the total posting count, and block skipping only removes work. Storing postings and block maxima is linear in the postings, while the heap holds at most k entries.",
        uses: [
            "Ranked retrieval in search engines with disjunctive queries",
            "Sparse vector similarity search with per-term upper bounds",
            "Teaching upper-bound pruning in top-k query processing",
        ],
        references: [
            "Broder et al., Efficient Query Evaluation using a Two-Level Retrieval Process, 2003",
            "Ding and Suel, Faster and Better: A Machine Learning Approach to Scoring, 2011",
            "Manning, Raghavan, and Schutze, Introduction to Information Retrieval, Chapter 6",
        ],
        workedExample:
            "Three terms have remaining maxima 5, 4, and 3 with a threshold of 8. In cursor order the running bounds are 5 and then 9, so the pivot is the second term's document. Documents before that pivot can score at most 5, well below 8, so the first term's cursor jumps straight to the pivot instead of scoring the documents in between.",
    },
    id: "block-max-wand",
    name: "Block-Max WAND",
    category: "production-systems",
    complexity: { time: "O(total postings) worst case", space: "O(total postings)" },
    defaultInput: { terms: DEFAULT_TERMS, k: 3, blockSize: 2 },
    visualType: "grid",
    run,
    pseudocode: [
        "sort each posting list by document and record block maximum scores",
        "initialize every cursor at the first posting and the threshold to zero",
        "while some term is not exhausted",
        "sort the terms by their current document; accumulate term upper bounds until they reach the threshold; the crossing term names the pivot; if the pivot is the smallest current document, score it and push it into the top-k heap",
        "otherwise advance the smallest cursor toward the pivot, skipping blocks that cannot beat the threshold",
        "update the threshold to the k-th best score once k documents are found",
        "done: report the top-k documents",
    ],
};

export default module;
