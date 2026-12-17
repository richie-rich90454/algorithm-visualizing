/**
 * maxscore-retrieval.ts - MaxScore Top-k Retrieval
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Given one sorted posting list per query term, MaxScore returns the k
 * documents with the highest summed score without fully evaluating every
 * document. Terms are ordered by their maximum possible contribution. The
 * lists whose upper bounds can still push a document past the current k-th
 * score form the "essential" prefix; the rest are non-essential. A document
 * found by the essential lists gets a partial score. If that partial score
 * plus every non-essential upper bound cannot beat the threshold, the document
 * is skipped and the non-essential lists are never read for it.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(sum of posting lengths) worst case, far less in practice because
 *          non-essential lists are skipped for pruned documents
 *   Space: O(terms + k) pointers, threshold, and the top-k heap
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The candidate document is YELLOW (comparing).
 *   - Documents currently in the top-k are GREEN (sorted).
 *   - A candidate skipped by the upper-bound test is PINK (highlight).
 *   - Untouched documents stay GRAY (idle).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Exact: pruning only discards documents whose upper bound cannot beat the
 *     current threshold, so the final top-k is identical to a full scan.
 *   - The threshold rises as better documents are found, which makes later
 *     pruning more aggressive - the algorithm gets faster as it runs.
 *   - Assumes non-negative term scores, which is the usual retrieval setting.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Posting {
    doc: number;
    score: number;
}

interface RetrievalTask {
    documents?: number;
    terms?: string[];
    postings?: number[][][];
    k?: number;
}

const DEFAULT_TASK: RetrievalTask = {
    documents: 8,
    terms: ["a", "b", "c", "d"],
    postings: [
        [
            [0, 3],
            [1, 2],
            [3, 5],
            [5, 1],
            [7, 4],
        ],
        [
            [1, 4],
            [2, 1],
            [3, 2],
            [6, 3],
        ],
        [
            [0, 2],
            [3, 4],
            [4, 2],
            [7, 1],
        ],
        [
            [1, 5],
            [3, 1],
            [5, 3],
        ],
    ],
    k: 2,
};

/**
 * Build one bar per document, labeled by document id.
 *
 * @param documents Number of documents in the collection.
 * @param scores Best score known so far for each document.
 * @param states Optional document -> state overrides.
 */
function makeBars(
    documents: number,
    scores: number[],
    states: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    return Array.from({ length: documents }, (_, doc) => ({
        id: `bar-${doc}`,
        type: "bar" as const,
        label: `d${doc}`,
        value: Math.max(1, scores[doc] ?? 0),
        state: states.get(doc) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { doc, score: scores[doc] ?? 0 },
    }));
}

/**
 * The MaxScore generator.
 *
 * @param input The retrieval task: document count, terms, posting lists, and k.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as RetrievalTask | null) ?? DEFAULT_TASK;
    const postings =
        Array.isArray(task.postings) && task.postings.length > 0
            ? task.postings
            : (DEFAULT_TASK.postings as number[][][]);
    const terms =
        Array.isArray(task.terms) && task.terms.length === postings.length
            ? task.terms
            : postings.map((_, index) => String.fromCharCode(97 + index));
    const k = typeof task.k === "number" && task.k >= 1 ? Math.floor(task.k) : 2;
    const documents =
        typeof task.documents === "number" && task.documents >= 1
            ? Math.floor(task.documents)
            : Math.max(1, ...postings.flat().map(([doc]) => doc + 1));

    // Normalize every posting list to doc order and drop malformed entries.
    const lists: Posting[][] = postings.map((list) =>
        list
            .filter((entry) => Array.isArray(entry) && entry.length >= 2)
            .map(([doc, score]) => ({ doc, score }))
            .filter((posting) => posting.doc >= 0 && posting.doc < documents)
            .sort((a, b) => a.doc - b.doc || b.score - a.score),
    );
    const termCount = lists.length;
    const upperBound = lists.map((list) =>
        list.reduce((best, posting) => Math.max(best, posting.score), 0),
    );
    const order = Array.from({ length: termCount }, (_, index) => index).sort(
        (a, b) => upperBound[b] - upperBound[a] || a - b,
    );
    const pointer = new Array<number>(termCount).fill(0);
    const bestScore = new Array<number>(documents).fill(0);
    const top: Posting[] = [];

    let threshold = 0;
    let step = 0;
    let operations = 0;
    let pruned = 0;

    const frame = (
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean | string[]> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(documents, bestScore, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: {
            threshold,
            operations,
            pruned,
            topK: top
                .slice()
                .sort((a, b) => b.score - a.score || a.doc - b.doc)
                .map((entry) => `${entry.doc}:${entry.score}`),
            ...extra,
        },
    });

    const topStates = (extra: Map<number, EntityState> = new Map()): Map<number, EntityState> => {
        const states = new Map<number, EntityState>();
        for (const entry of top) {
            states.set(entry.doc, "sorted");
        }
        for (const [doc, state] of extra) {
            states.set(doc, state);
        }
        return states;
    };

    yield frame(new Map(), `MaxScore over ${documents} documents, ${termCount} terms, k=${k}.`, 0, {
        terms: terms.join(","),
    });
    step += 1;

    yield frame(
        new Map(),
        `Upper bounds: ${order.map((t) => `${terms[t]}=${upperBound[t]}`).join(", ")}.`,
        1,
    );
    step += 1;

    // Each round consumes exactly one candidate document.
    for (;;) {
        const active = order.filter((t) => pointer[t] < lists[t].length);
        if (active.length === 0) {
            break;
        }

        // The essential prefix is the shortest set of lists whose upper bounds
        // together can still exceed the threshold.
        let prefixSum = 0;
        let essential = 0;
        for (const t of active) {
            prefixSum += upperBound[t];
            essential += 1;
            if (prefixSum > threshold) {
                break;
            }
        }
        const essentialTerms = active.slice(0, Math.max(1, essential));
        let nonEssentialBound = 0;
        for (let index = essentialTerms.length; index < active.length; index += 1) {
            nonEssentialBound += upperBound[active[index] as number];
        }

        yield frame(
            topStates(),
            `Threshold ${threshold}: ${essentialTerms.length} essential list(s), non-essential bound ${nonEssentialBound}.`,
            2,
            {
                essential: essentialTerms.map((t) => terms[t]).join(","),
            },
        );
        step += 1;

        // The candidate is the smallest current document id among all active
        // lists; essential lists only decide how much scoring is needed.
        let pivot = Number.POSITIVE_INFINITY;
        for (const t of active) {
            const posting = lists[t]?.[pointer[t] as number];
            if (posting && posting.doc < pivot) {
                pivot = posting.doc;
            }
        }
        if (!Number.isFinite(pivot)) {
            break;
        }

        operations += essentialTerms.length;
        yield frame(
            topStates(new Map([[pivot, "comparing"]])),
            `Candidate document d${pivot}.`,
            3,
            { pivot },
        );
        step += 1;

        // Partial score from essential lists only.
        let partial = 0;
        for (const t of essentialTerms) {
            const posting = lists[t]?.[pointer[t] as number];
            if (posting && posting.doc === pivot) {
                partial += posting.score;
            }
        }

        yield frame(
            topStates(new Map([[pivot, "comparing"]])),
            `Partial score of d${pivot} is ${partial}.`,
            4,
            {
                pivot,
                partial,
            },
        );
        step += 1;

        const canImprove = partial + nonEssentialBound > threshold || top.length < k;

        if (!canImprove) {
            // Upper bound cannot beat the threshold: skip this document.
            for (const t of active) {
                while (
                    pointer[t] < lists[t].length &&
                    (lists[t]?.[pointer[t] as number]?.doc ?? Infinity) === pivot
                ) {
                    pointer[t] += 1;
                }
            }
            pruned += 1;
            yield frame(
                topStates(new Map([[pivot, "highlight"]])),
                `d${pivot} cannot beat ${threshold} - pruned without reading the tail lists.`,
                5,
                {
                    pivot,
                    partial,
                },
            );
            step += 1;
            continue;
        }

        // Fully score the candidate by advancing the non-essential lists.
        for (let index = essentialTerms.length; index < active.length; index += 1) {
            const t = active[index] as number;
            while (
                pointer[t] < lists[t].length &&
                (lists[t]?.[pointer[t] as number]?.doc ?? Infinity) < pivot
            ) {
                pointer[t] += 1;
                operations += 1;
            }
            const posting = lists[t]?.[pointer[t] as number];
            if (posting && posting.doc === pivot) {
                partial += posting.score;
                operations += 1;
            }
        }

        yield frame(
            topStates(new Map([[pivot, "comparing"]])),
            `Full score of d${pivot} is ${partial}.`,
            6,
            {
                pivot,
                partial,
            },
        );
        step += 1;

        bestScore[pivot] = Math.max(bestScore[pivot] ?? 0, partial);

        // Keep the top-k sorted ascending by score so the minimum is at [0].
        if (top.length < k || partial > threshold) {
            top.push({ doc: pivot, score: partial });
            top.sort((a, b) => a.score - b.score || b.doc - a.doc);
            if (top.length > k) {
                top.shift();
            }
            threshold = top.length >= k ? (top[0] as Posting).score : 0;
            yield frame(topStates(), `Inserted d${pivot}; the threshold is now ${threshold}.`, 7, {
                pivot,
                partial,
            });
            step += 1;
        }

        // Every list sitting on this document moves on.
        for (const t of order) {
            while (
                pointer[t] < lists[t].length &&
                (lists[t]?.[pointer[t] as number]?.doc ?? Infinity) === pivot
            ) {
                pointer[t] += 1;
            }
        }
        yield frame(topStates(), `Advanced every list past d${pivot}.`, 8, { pivot });
        step += 1;
    }

    const finalTop = top
        .slice()
        .sort((a, b) => b.score - a.score || a.doc - b.doc)
        .map((entry) => `${entry.doc}:${entry.score}`);

    yield frame(
        topStates(),
        `Finished: top-${k} is ${finalTop.join(", ")} after ${operations} list operations.`,
        9,
        {
            topK: finalTop,
        },
    );
}

/** The MaxScore module, registered with the engine. */
const module: AlgorithmModule = {
    id: "maxscore-retrieval",
    name: "MaxScore Top-k Retrieval",
    category: "searching",
    complexity: { time: "O(total postings) worst, pruned in practice", space: "O(terms + k)" },
    defaultInput: DEFAULT_TASK,
    visualType: "array",
    run,
    pseudocode: [
        "build posting lists; ub[t] ← max score in list t; sort terms by ub descending",
        "θ ← 0 (k-th best score); ptr[t] ← 0; top-k ← empty",
        "prefix[j] ← sum of the j largest ub values; essential ← smallest prefix with prefix > θ",
        "d ← smallest current doc among essential lists (stop if none)",
        "partial ← sum of scores at d over essential lists",
        "if partial + sum(ub of non-essential) ≤ θ: advance essential lists past d and continue",
        "advance non-essential lists to d and add their scores to partial",
        "insert (d, partial) into top-k; update θ",
        "advance every list at d; repeat until all lists are exhausted",
        "done: return the top-k documents by total score",
    ],
    education: {
        intuition:
            "A document can only reach a high total if enough lists can still add to it. Order the lists by their biggest possible contribution, watch the current k-th best score, and only read the lists that could still change the answer. Once a candidate's best possible total cannot beat that score, skip it.",
        invariants: [
            "θ equals the k-th best complete score found so far, or 0 while fewer than k documents have been scored.",
            "The upper bounds of the essential prefix plus the best partial score dominate any score the candidate could reach.",
            "Every document below the current pointer in a list has already been fully considered.",
        ],
        correctness:
            "For the candidate d the algorithm computes the exact contribution of the essential lists and adds the maximum possible contribution of every other list. That sum is an upper bound on d's true total. If the bound does not exceed θ, d cannot enter the top-k because k documents already score at least θ. Otherwise d is scored exactly and inserted. Since candidates are processed in increasing document order and every list advances past each processed document, no document is missed or counted twice.",
        complexityRationale:
            "Every posting is read at most once, so the worst case is linear in the total number of postings. Pruning avoids reading the non-essential lists for skipped documents, and the threshold rises as good documents are found, so the practical cost is much lower. Pointers, the threshold, and a k-element heap need O(terms + k) space.",
        uses: [
            "Search engines that rank documents by summed term weights",
            "Sparse vector inner products in recommendation and IR pipelines",
            "Any top-k query over sorted posting lists where scores are non-negative",
        ],
        references: [
            "H. Turtle and J. Flood, Query Evaluation: Strategies and Optimizations, Information Processing & Management, 1995",
            "D. Lemire, Stream Processing for Large-Scale Retrieval (MaxScore discussion)",
        ],
        workedExample:
            "With lists a=[d0:3, d1:2, d3:5], b=[d1:4, d3:2] and k=1, the first candidate d0 scores 3 and sets θ=3. For d1 the partial score from a is 2; even with b's maximum 4 the bound is 6 > 3, so b is read and d1 scores 6. Threshold rises to 6, and later candidates that cannot reach 6 are skipped.",
    },
};

export default module;
