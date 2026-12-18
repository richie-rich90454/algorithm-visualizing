/**
 * optimal-leaf-ordering.ts - Optimal Leaf Ordering
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A dendrogram fixes which leaves belong together but not the left-to-right
 * order inside each cluster. Optimal leaf ordering chooses an order that keeps
 * every cluster contiguous while maximizing the summed similarity of adjacent
 * leaves. For a node with children X and Y the dynamic program stores
 *
 *   score[a][b] = best adjacency score of this subtree's leaves when the
 *                 ordering starts at leaf a and ends at leaf b.
 *
 * Merging concatenates the child orderings in either direction and adds the
 * similarity across the new boundary:
 *
 *   score[a][d] <- max(scoreX[a][b] + sim[b][c] + scoreY[c][d])   (X then Y)
 *   score[c][b] <- max(scoreY[c][d] + sim[d][a] + scoreX[a][b])   (Y then X)
 *
 * The best pair at the root, followed backward, is the optimal order.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^4) for n leaves in the worst case
 *   Space: O(n^3)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Rows and columns are leaves; a cell is score[start][end].
 *   - The pair being combined is YELLOW (comparing).
 *   - Newly improved entries are PINK (highlight).
 *   - The winning root entry is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The order respects the tree: every subtree stays a contiguous block.
 *   - With all similarities equal the answer is any compatible order.
 *   - The recurrence is the standard two-boundary tree DP.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Input {
    parent?: number[];
    similarity?: number[][];
}

interface Entry {
    score: number;
    order: number[];
}

/** Build child lists from a parent array; -1 marks the root. */
function childrenOf(parent: number[]): number[][] {
    const children: number[][] = parent.map(() => []);
    for (let node = 0; node < parent.length; node += 1) {
        const p = parent[node];
        if (p !== undefined && p >= 0 && children[p]) {
            children[p].push(node);
        }
    }
    return children;
}

/** Postorder node list starting from the root. */
function postorder(children: number[][], root: number): number[] {
    const out: number[] = [];
    const walked = new Set<number>();
    const visit = (node: number): void => {
        if (walked.has(node) || node < 0 || node >= children.length) return;
        walked.add(node);
        for (const child of children[node] ?? []) {
            visit(child);
        }
        out.push(node);
    };
    visit(root);
    return out;
}

/** Build the header plus the score grid for the current subtree. */
function makeEntities(
    leaves: number,
    scores: Map<string, number>,
    states: Map<string, EntityState>,
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    const cell = (
        id: string,
        row: number,
        col: number,
        label: string,
        value: number | string,
        state: EntityState,
        kind: string,
    ): VisualEntity => ({
        id,
        type: "cell",
        label,
        value,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row, col, kind },
    });

    entities.push(cell("head-corner", 0, 0, "a\\b", "a\\b", "idle", "header"));
    for (let b = 0; b < leaves; b += 1) {
        entities.push(cell(`head-col-${b}`, 0, b + 1, `L${b}`, `L${b}`, "idle", "header"));
    }
    for (let a = 0; a < leaves; a += 1) {
        entities.push(cell(`head-row-${a}`, a + 1, 0, `L${a}`, `L${a}`, "idle", "header"));
        for (let b = 0; b < leaves; b += 1) {
            const key = `${a},${b}`;
            const score = scores.get(key);
            entities.push(
                cell(
                    `m-${a}-${b}`,
                    a + 1,
                    b + 1,
                    score === undefined ? "-" : String(score),
                    score ?? "-",
                    states.get(key) ?? (score === undefined ? "unvisited" : "visited"),
                    "score",
                ),
            );
        }
    }
    return entities;
}

/**
 * The optimal leaf ordering generator.
 *
 * @param input `{ parent, similarity }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Input | null) ?? {};
    const parent = (Array.isArray(task.parent) ? task.parent : [5, 5, 6, 6, 7, 7, 8, 8, -1])
        .slice(0, 16)
        .map((p) => Math.trunc(Number(p)) || 0);
    const similarity = task.similarity ?? [
        [0, 8, 2, 1, 3],
        [8, 0, 4, 2, 1],
        [2, 4, 0, 7, 5],
        [1, 2, 7, 0, 6],
        [3, 1, 5, 6, 0],
    ];

    let step = 0;
    if (parent.length === 0) {
        yield {
            stepNumber: step,
            entities: makeEntities(1, new Map([["0,0", 0]]), new Map([["0,0", "sorted"]])),
            edges: [],
            description: "Empty tree - there is no leaf order to choose.",
            codeLineNumber: 0,
            layout: "grid",
            meta: { leaves: 0, bestScore: 0 },
        };
        return;
    }

    const nodeCount = parent.length;
    const children = childrenOf(parent);
    const root = parent.findIndex((p) => p < 0);
    const order = postorder(children, root < 0 ? 0 : root);
    const leaves = children.filter((c) => c.length === 0).length;
    const table: Map<string, Entry>[] = Array.from({ length: nodeCount }, () => new Map());

    const frame = (
        codeLine: number,
        description: string,
        scores: Map<string, number>,
        states: Map<string, EntityState> = new Map(),
        meta: Record<string, number | string | number[]> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeEntities(leaves, scores, states),
        edges: [],
        description,
        codeLineNumber: codeLine,
        layout: "grid",
        meta: { leaves, ...meta },
    });

    const flat = (entries: Map<string, Entry>): Map<string, number> => {
        const out = new Map<string, number>();
        for (const [key, entry] of entries) {
            out.set(key, entry.score);
        }
        return out;
    };

    yield frame(
        0,
        `Optimal leaf ordering: ${leaves} leaves. Start with score[a][a] = 0 and every other pair empty.`,
        new Map(),
    );
    yield frame(
        1,
        "score[a][b] will hold the best adjacency score of an ordering that starts at a and ends at b.",
        new Map(),
        new Map(),
        { root },
    );

    for (const node of order) {
        const kids = children[node] ?? [];
        if (kids.length === 0) {
            table[node]?.set(`${node},${node}`, { score: 0, order: [node] });
            yield frame(
                6,
                `Leaf L${node}: the only ordering is [${node}] with score 0.`,
                flat(table[node] ?? new Map()),
                new Map([[`${node},${node}`, "sorted"]]),
                { node },
            );
            continue;
        }

        const [x, y] = kids;
        if (x === undefined || y === undefined) {
            continue;
        }
        const left = table[x] ?? new Map<string, Entry>();
        const right = table[y] ?? new Map<string, Entry>();
        const next = new Map<string, Entry>();
        yield frame(
            2,
            `Postorder node ${node}: merge subtree ${x} (${left.size} boundary pairs) with subtree ${y} (${right.size}).`,
            flat(next),
            new Map(),
            { node, left: x, right: y },
        );

        for (const [keyX, ex] of left) {
            const [a, b] = keyX.split(",").map(Number) as [number, number];
            for (const [keyY, ey] of right) {
                const [c, d] = keyY.split(",").map(Number) as [number, number];
                const s1 = ex.score + (similarity[b]?.[c] ?? 0) + ey.score;
                const s2 = ey.score + (similarity[d]?.[a] ?? 0) + ex.score;

                const key1 = `${a},${d}`;
                const old1 = next.get(key1);
                if (!old1 || s1 > old1.score) {
                    next.set(key1, { score: s1, order: [...ex.order, ...ey.order] });
                }
                yield frame(
                    3,
                    `X then Y: ${ex.score} + sim[${b}][${c}] + ${ey.score} = ${s1} for start ${a}, end ${d}.`,
                    flat(next),
                    new Map([[key1, "comparing"]]),
                    { node, start: a, end: d, candidate: s1 },
                );

                const key2 = `${c},${b}`;
                const old2 = next.get(key2);
                if (!old2 || s2 > old2.score) {
                    next.set(key2, { score: s2, order: [...ey.order, ...ex.order] });
                }
                yield frame(
                    4,
                    `Y then X: ${ey.score} + sim[${d}][${a}] + ${ex.score} = ${s2} for start ${c}, end ${b}.`,
                    flat(next),
                    new Map([[key2, "comparing"]]),
                    { node, start: c, end: b, candidate: s2 },
                );
            }
        }

        table[node] = next;
        const best = [...next.entries()].reduce<[string, Entry] | null>((acc, item) => {
            if (!acc || item[1].score > acc[1].score) {
                return item;
            }
            return acc;
        }, null);
        yield frame(
            5,
            best
                ? `Node ${node} final: best boundary pair ${best[0]} with score ${best[1].score}, order [${best[1].order.join(", ")}].`
                : `Node ${node} final: no boundary pair is reachable.`,
            flat(next),
            best ? new Map([[best[0], "sorted"]]) : new Map(),
            { node, entries: next.size, bestScore: best?.[1].score ?? 0 },
        );
    }

    const rootEntries = table[root] ?? new Map<string, Entry>();
    const best = [...rootEntries.entries()].reduce<[string, Entry] | null>((acc, item) => {
        if (!acc || item[1].score > acc[1].score) {
            return item;
        }
        return acc;
    }, null);
    yield frame(
        7,
        best
            ? `Answer: best score ${best[1].score} with leaf order [${best[1].order.join(", ")}].`
            : "Answer: the tree has no complete leaf ordering.",
        flat(rootEntries),
        best ? new Map([[best[0], "sorted"]]) : new Map(),
        { bestScore: best?.[1].score ?? 0, bestOrder: best?.[1].order ?? [] },
    );
}

const module: AlgorithmModule = {
    id: "optimal-leaf-ordering",
    name: "Optimal Leaf Ordering",
    category: "dynamic-programming",
    complexity: { time: "O(n^4)", space: "O(n^3)" },
    defaultInput: {
        parent: [5, 5, 6, 6, 7, 7, 8, 8, -1],
        similarity: [
            [0, 8, 2, 1, 3],
            [8, 0, 4, 2, 1],
            [2, 4, 0, 7, 5],
            [1, 2, 7, 0, 6],
            [3, 1, 5, 6, 0],
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "set up score[a][b] <- empty for every leaf pair and score[a][a] <- 0",
        "score[a][b] is the best adjacency score of this subtree's leaves when the order starts at a and ends at b",
        "process nodes in postorder so both children of a node are already final",
        "merge X then Y: score[a][d] <- max(scoreX[a][b] + sim[b][c] + scoreY[c][d])",
        "merge Y then X: score[c][b] <- max(scoreY[c][d] + sim[d][a] + scoreX[a][b])",
        "record the winning predecessor pair for each start and end so the order can be rebuilt",
        "a leaf a has the single ordering [a] with score zero",
        "answer <- the best score at the root, then backtrack to obtain the full leaf order",
    ],
    education: {
        intuition:
            "Hierarchical clustering produces a tree of groups, but it never says which group should be drawn on the left. Any ordering that keeps each group together is compatible with the tree. Optimal leaf ordering scores an ordering by summing the similarity of neighboring leaves, so similar leaves end up side by side. The tree structure makes this a dynamic program: for each subtree only the first and last leaf matter, because everything inside is already scored and every outside connection touches an endpoint.",
        invariants: [
            "score[a][b] is the maximum summed adjacency similarity over all tree-compatible orderings of the subtree that start at a and end at b.",
            "Every stored ordering keeps each descendant subtree contiguous.",
            "A leaf has exactly one state, score[a][a] = 0.",
            "Merging two children never interleaves their leaves; it only chooses their relative direction.",
        ],
        correctness:
            "Take an optimal compatible ordering of a node's leaves. Its two child subtrees each occupy one contiguous block, so the ordering is either all of X followed by all of Y or the reverse. Inside each block the ordering is optimal for that child, otherwise swapping in a better child ordering would improve the total without breaking compatibility. The only cross term is the similarity of the two leaves at the junction. The recurrence tries both directions and every pair of endpoints, so it considers exactly the optimal candidate and no invalid one. Induction from the leaves proves every entry optimal, and the best root entry is the global optimum.",
        complexityRationale:
            "A subtree with s leaves has O(s^2) boundary states. Merging children of sizes p and q examines p^2 * q^2 endpoint pairs, and the total over a balanced tree is O(n^4) time. Storing one entry per boundary pair for every node sums to O(n^3) space, and the generator copies the current table once per frame.",
        uses: [
            "Seriation of heatmaps and clustered data matrices",
            "Readable dendrogram drawing in data visualization",
            "Genome or document ordering where adjacent items should be similar",
            "Comparative visualization of related trees",
        ],
        references: [
            "Bar-Joseph, Z., Gifford, D. K., and Jaakkola, T. S., 'Fast optimal leaf ordering for hierarchical clustering', Bioinformatics 17(S1), 2001",
            "Gusfield, D., Algorithms on Strings, Trees, and Sequences, Cambridge University Press, Chapter 12 (tree comparison)",
            "Jain, A. K. and Dubes, R. C., Algorithms for Clustering Data, Prentice Hall, 1988",
        ],
        workedExample:
            "For the default five-leaf tree, leaves 0 and 1 are siblings and similarity 8 pulls them together. Leaves 2 and 3 are siblings with similarity 7. The root then compares placing the {0,1} block next to {2,3} or next to leaf 4. Boundary similarities decide the direction of each block, and the final order keeps every cluster contiguous while maximizing the sum of adjacent similarities.",
    },
};

export default module;
