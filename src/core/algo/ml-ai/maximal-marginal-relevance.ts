/**
 * maximal-marginal-relevance.ts - Maximal Marginal Relevance Selection
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Maximal Marginal Relevance (MMR) picks a short list from a large candidate
 * pool while balancing two goals: items should be relevant to a query and
 * should not repeat each other. At every round each remaining candidate is
 * scored as a weighted blend of its query similarity and its largest
 * similarity to something already picked, and the best blend wins.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(k * n * d) for k picks from n candidates of dimension d
 *   Space: O(n * d) for the candidate vectors
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Every candidate is a node at its projected position; the query is a
 *     separate pivot node.
 *   - Selected items turn green, the candidate being scored is comparing,
 *     and the current best turns active.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Point = [number, number];

interface MmrInput {
    items?: Point[];
    query?: Point;
    k?: number;
    lambda?: number;
}

/** Cosine similarity, with zero vectors treated as unrelated. */
function cosine(a: Point, b: Point): number {
    const dot = a[0] * b[0] + a[1] * b[1];
    const normA = Math.hypot(a[0], a[1]);
    const normB = Math.hypot(b[0], b[1]);
    if (normA === 0 || normB === 0) {
        return 0;
    }
    return dot / (normA * normB);
}

function position(point: Point): { x: number; y: number } {
    return { x: 140 + point[0] * 55, y: 140 + point[1] * 55 };
}

function makeEntities(
    items: Point[],
    query: Point,
    selected: number[],
    comparing: number | null,
    best: number | null,
): VisualEntity[] {
    const entities: VisualEntity[] = items.map((point, index) => {
        let state: EntityState = "unvisited";
        if (selected.includes(index)) {
            state = "sorted";
        } else if (index === best) {
            state = "active";
        } else if (index === comparing) {
            state = "comparing";
        }
        const { x, y } = position(point);
        return {
            id: `item-${index}`,
            type: "node",
            label: `i${index}`,
            value: [point[0], point[1]],
            state,
            x,
            y,
            width: 0,
            height: 0,
            metadata: { index, selected: selected.includes(index) },
        };
    });
    const q = position(query);
    entities.push({
        id: "query",
        type: "node",
        label: "q",
        value: [query[0], query[1]],
        state: "pivot",
        x: q.x,
        y: q.y,
        width: 0,
        height: 0,
        metadata: { index: -1, selected: false },
    });
    return entities;
}

/** The MMR generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as MmrInput | null) ?? {};
    const items: Point[] = task.items ?? [
        [2, 1],
        [1.8, 0.9],
        [0.2, 2],
        [-1, 1.5],
        [1, -1],
        [-1.5, -0.5],
    ];
    const query: Point = task.query ?? [1, 0.2];
    const k = Math.max(0, Math.min(typeof task.k === "number" ? Math.floor(task.k) : 3, items.length));
    const lambda = typeof task.lambda === "number" ? task.lambda : 0.5;

    const selected: number[] = [];
    const relevance = items.map((item) => cosine(item, query));
    const redundancy = new Array<number>(items.length).fill(0);
    const score = new Array<number>(items.length).fill(0);
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeEntities(items, query, selected, null, null),
        edges: [],
        description: `Start with no selected items; ${items.length} candidates, k = ${k}, lambda = ${lambda}.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { k, lambda, selected: [], relevance, redundancy, score },
    };
    step += 1;

    for (let round = 0; round < k; round += 1) {
        yield {
            stepNumber: step,
            entities: makeEntities(items, query, selected, null, null),
            edges: [],
            description: `Round ${round + 1}: score every candidate that is still unselected.`,
            codeLineNumber: 1,
            layout: "point",
            meta: { k, lambda, selected: [...selected], round },
        };
        step += 1;

        let best = -1;
        let bestScore = -Infinity;
        for (let index = 0; index < items.length; index += 1) {
            if (selected.includes(index)) {
                continue;
            }
            let maxSimilarity = selected.length === 0 ? 0 : -Infinity;
            for (const chosen of selected) {
                const item = items[index];
                const other = items[chosen];
                if (item && other) {
                    maxSimilarity = Math.max(maxSimilarity, cosine(item, other));
                }
            }
            redundancy[index] = maxSimilarity;
            score[index] = lambda * (relevance[index] ?? 0) - (1 - lambda) * maxSimilarity;
            if (score[index]! > bestScore) {
                bestScore = score[index]!;
                best = index;
            }
            yield {
                stepNumber: step,
                entities: makeEntities(items, query, selected, index, best),
                edges: [],
                description: `Candidate ${index}: query similarity ${(relevance[index] ?? 0).toFixed(3)}, redundancy ${maxSimilarity.toFixed(3)}.`,
                codeLineNumber: 2,
                layout: "point",
                meta: {
                    k, lambda, selected: [...selected], candidate: index,
                    relevance: relevance[index], redundancy: maxSimilarity,
                },
            };
            step += 1;
            yield {
                stepNumber: step,
                entities: makeEntities(items, query, selected, index, best),
                edges: [],
                description: `MMR score for candidate ${index} is ${score[index]!.toFixed(3)}; best so far is ${best}.`,
                codeLineNumber: 3,
                layout: "point",
                meta: {
                    k, lambda, selected: [...selected], candidate: index,
                    score: score[index], best,
                },
            };
            step += 1;
        }

        if (best < 0) {
            break;
        }
        selected.push(best);
        yield {
            stepNumber: step,
            entities: makeEntities(items, query, selected, null, best),
            edges: [],
            description: `Append candidate ${best} with score ${bestScore.toFixed(3)}; result is [${selected.join(", ")}].`,
            codeLineNumber: 4,
            layout: "point",
            meta: { k, lambda, selected: [...selected], chosen: best, score: bestScore },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeEntities(items, query, selected, null, null),
        edges: [],
        description: `Done: selected items in order [${selected.join(", ")}].`,
        codeLineNumber: 5,
        layout: "point",
        meta: { k, lambda, selected: [...selected] },
    };
}

/** The maximal marginal relevance module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A search result that repeats the same sentence ten times is useless even if every copy is relevant. MMR treats selection as a trade-off: at each round it asks how close a candidate is to the query and how close it is to what has already been chosen, then subtracts a penalty for the second. The weight lambda decides which side matters more, so lambda equal to one is pure relevance and lambda equal to zero is pure diversity.",
        invariants: [
            "An item is selected at most once.",
            "The redundancy of a candidate is its largest similarity to any selected item, or zero before the first pick.",
            "Every round appends exactly one candidate, the one with the highest blended score under the index tie-break.",
        ],
        correctness:
            "The score is a linear blend of two bounded similarities, so it is well defined for every candidate. Because the algorithm only ever removes candidates from the pool and never revises earlier picks, it terminates after at most k rounds. It is a greedy heuristic, not an exact optimizer of the total objective, but it is monotone in the sense that each pick maximizes the marginal blend among the remaining candidates.",
        complexityRationale:
            "Each of the k rounds visits at most n candidates and compares each with at most k selected items of dimension d, giving O(k * n * d) time in the worst case. Storing the vectors is O(n * d) and the bookkeeping arrays are O(n).",
        uses: [
            "Diversifying search and retrieval results",
            "Summarization, where sentences must not repeat each other",
            "Recommender lists that balance relevance with variety",
        ],
        references: [
            "Carbonell and Goldstein, The Use of MMR, Diversity-Based Reranking for Reordering Documents and Producing Summaries, SIGIR 1998",
            "Manning, Raghavan, and Schutze, Introduction to Information Retrieval, 2008",
        ],
        workedExample:
            "With candidates at (2,1), (1.8,0.9), (0.2,2), (-1,1.5), (1,-1), (-1.5,-0.5), query (1,0.2), k = 3, and lambda = 0.5, the first pick is the candidate most similar to the query. The nearly identical second candidate then loses to a different direction, because its redundancy penalty cancels its high relevance.",
    },
    id: "maximal-marginal-relevance",
    name: "Maximal Marginal Relevance",
    category: "ml-ai",
    complexity: { time: "O(k * n * d)", space: "O(n * d)" },
    defaultInput: {
        items: [
            [2, 1],
            [1.8, 0.9],
            [0.2, 2],
            [-1, 1.5],
            [1, -1],
            [-1.5, -0.5],
        ],
        query: [1, 0.2],
        k: 3,
        lambda: 0.5,
    },
    visualType: "point",
    run,
    pseudocode: [
        "start with an empty result set",
        "for each of the k selection rounds",
        "for each unselected candidate, compute query relevance and largest selected similarity",
        "score = lambda * relevance - (1 - lambda) * redundancy",
        "append the highest-scoring candidate to the result",
        "done: report the selected items in order",
    ],
};

export default module;
