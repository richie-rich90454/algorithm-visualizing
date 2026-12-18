/**
 * tree-distance-k-pairs.ts - Counting Vertex Pairs at Distance Exactly K
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Count the unordered pairs of vertices whose unique path has exactly k edges.
 * Root the tree and keep, for each vertex v, an array down[v][d] with the
 * number of vertices in T_v at distance d from v (only d <= k matters).
 *
 * When a child c is merged into v, a pair with one endpoint in the already
 * merged part at distance a from v and the other in c at distance b from c has
 * path length a + 1 + b. Requiring a + 1 + b = k gives a = k - 1 - b, so the
 * crossing pairs are down[v][k - 1 - b] * down[c][b], summed over b. Then the
 * child's distances shift by one and are added to down[v].
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n*k) - each edge loops over k distance buckets
 *   Space: O(n*k) for the distance arrays
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The vertex being merged is YELLOW (comparing).
 *   - The attached child is BLUE (active).
 *   - Finished vertices are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - A path on n vertices has exactly n - k pairs at distance k.
 *   - A star with L leaves has L pairs at distance 1 and C(L, 2) at distance 2.
 *   - Summing over all k recovers n(n - 1) / 2 pairs.
 */

import type { AlgorithmModule, MetaValue, VisualFrame } from "@/types";
import { makeTreeEdges, makeTreeNodes } from "./tree-util";

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            parentMap?: Record<string, string | null>;
            ids?: string[];
            k?: number;
        } | null) ?? {};
    const parentMap = new Map<string, string | null>(
        Object.entries(
            task.parentMap ?? {
                B: "A",
                C: "A",
                D: "B",
                E: "B",
                F: "C",
                G: "E",
                H: "G",
            },
        ),
    );
    const ids = task.ids ?? ["A", "B", "C", "D", "E", "F", "G", "H"];
    const k = Math.max(0, Math.floor(task.k ?? 3));

    const nodes = makeTreeNodes(parentMap, ids);
    const edges = makeTreeEdges(parentMap, ids);
    const nodeById = new Map(nodes.map((node) => [node.id, node]));

    const children = new Map<string, string[]>(ids.map((id) => [id, []]));
    let root = ids[0] ?? "";
    for (const id of ids) {
        const parent = parentMap.get(id) ?? null;
        if (parent === null) {
            root = id;
        } else {
            children.get(parent)?.push(id);
        }
    }
    const order: string[] = [];
    const stack: string[] = [root];
    const seen = new Set<string>();
    while (stack.length > 0) {
        const current = stack.pop() as string;
        if (seen.has(current)) continue;
        seen.add(current);
        order.push(current);
        for (const child of children.get(current) ?? []) {
            stack.push(child);
        }
    }
    order.reverse();

    let step = 0;
    const snap = (
        description: string,
        line: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: nodes.map((node) => ({ ...node })),
        edges: edges.map((edge) => ({ ...edge })),
        description,
        codeLineNumber: line,
        layout: "tree",
        meta,
    });

    yield snap(`Root the tree at ${root} and look for pairs at distance ${k}.`, 0, {
        root,
        k,
    });

    const down = new Map<string, number[]>();
    let pairs = 0;

    for (const vertex of order) {
        const node = nodeById.get(`node-${vertex}`);
        if (node) {
            node.state = "comparing";
        }
        const arr = new Array<number>(k + 1).fill(0);
        arr[0] = 1;
        down.set(vertex, arr);
        yield snap(`Initialize down[${vertex}][0] = 1.`, 1, { vertex });
    }

    for (const vertex of order) {
        const arr = down.get(vertex) as number[];
        for (const child of children.get(vertex) ?? []) {
            const childNode = nodeById.get(`node-${child}`);
            if (childNode) {
                childNode.state = "active";
            }
            const childArr = down.get(child) as number[];
            yield snap(`Merge child ${child} into ${vertex}.`, 2, { vertex, child });

            let added = 0;
            for (let b = 0; b <= k - 1; b += 1) {
                const left = arr[k - 1 - b] ?? 0;
                const right = childArr[b] ?? 0;
                added += left * right;
            }
            pairs += added;
            yield snap(`Crossing pairs: ${added} more, total ${pairs}.`, 3, {
                vertex,
                child,
                pairs,
            });

            for (let d = 1; d <= k; d += 1) {
                arr[d] = (arr[d] ?? 0) + (childArr[d - 1] ?? 0);
            }
            yield snap(
                `Shift ${child}'s distances up by one: down[${vertex}] = [${arr.join(", ")}].`,
                4,
                {
                    vertex,
                    child,
                    down: [...arr],
                },
            );
        }
        const node = nodeById.get(`node-${vertex}`);
        if (node) {
            node.state = "sorted";
        }
    }

    for (const node of nodes) {
        node.state = "sorted";
    }
    yield snap(`Done: ${pairs} pair(s) are at distance ${k}.`, 5, { pairs, k });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Every pair meets at its lowest common ancestor. If the two endpoints sit at distances a and b below that ancestor, the path length is a + b. So while merging a child branch, count the combinations of distances from the two sides that add up to k.",
        invariants: [
            "down[v][d] counts vertices of T_v at distance d from v, for d <= k.",
            "Pairs counted while merging a child have endpoints in different branches, so each pair is counted once.",
            "Buckets beyond k are dropped because they can never shorten again.",
        ],
        correctness:
            "A pair is counted at the moment the second of its two branches is merged into their lowest common ancestor. At that point the partial array holds the first endpoint's distance and the child array holds the second, and the loop includes exactly the combinations summing to k. No pair is counted earlier or twice, so the total is exact.",
        complexityRationale:
            "Each child merge loops over k buckets twice, once to count pairs and once to shift distances, so the total is O(n*k). Each vertex stores k + 1 counters.",
        uses: [
            "Counting nodes within a fixed hop count in a network",
            "Distance histograms for tree metrics",
            "Cross-checking diameter and Wiener-index computations",
            "Teaching the small-array tree DP pattern",
        ],
        references: [
            "T. H. Cormen et al., Introduction to Algorithms, 4th ed., dynamic programming on trees",
            "S. Halim and F. Halim, Competitive Programming 3, subtree merges",
            "D. E. Knuth, The Art of Computer Programming, Vol. 1, on tree distances",
        ],
        workedExample:
            "On the path A-B-C-D with k = 2, the pairs at distance 2 are A-C and B-D, so the answer is 2, matching n - k = 2.",
    },
    id: "tree-distance-k-pairs",
    name: "Tree Distance-K Pairs",
    category: "tree",
    complexity: { time: "O(n*k)", space: "O(n*k)" },
    defaultInput: {
        parentMap: { B: "A", C: "A", D: "B", E: "B", F: "C", G: "E", H: "G" },
        ids: ["A", "B", "C", "D", "E", "F", "G", "H"],
        k: 3,
    },
    visualType: "tree",
    run,
    pseudocode: [
        "root the tree and read the target distance k",
        "for v in post-order: down[v][0] <- 1",
        "for each child c of v:",
        "for b <- 0 to k - 1: pairs <- pairs + down[v][k - 1 - b] * down[c][b]",
        "for d <- 1 to k: down[v][d] <- down[v][d] + down[c][d - 1]",
        "return pairs",
    ],
};

export default module;
