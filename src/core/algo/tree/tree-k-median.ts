/**
 * tree-k-median.ts - k-Median on a tree by exact subset enumeration.
 *
 * The k-median objective is the sum of distances from every vertex to its
 * nearest center, not the largest distance that k-center minimizes. Trees are
 * small in the visualizer, so every k-vertex center set is scored exactly and
 * the cheapest one is kept.
 *
 *   Time:  O(C(n, k) * n^2)
 *   Space: O(n^2)
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeTreeEdges, makeTreeNodes } from "./tree-util";

type Task = { parentMap?: Record<string, string | null>; ids?: string[]; k?: number };

const DEFAULT_PARENTS: Record<string, string | null> = {
    A: null,
    B: "A",
    C: "A",
    D: "B",
    E: "B",
    F: "C",
    G: "E",
    H: "G",
};

function* combinations(items: string[], size: number): Generator<string[], void, unknown> {
    if (size < 0 || size > items.length) return;
    const picked: string[] = [];
    function* build(start: number): Generator<string[], void, unknown> {
        if (picked.length === size) {
            yield [...picked];
            return;
        }
        for (let index = start; index <= items.length - (size - picked.length); index += 1) {
            const item = items[index];
            if (item === undefined) continue;
            picked.push(item);
            yield* build(index + 1);
            picked.pop();
        }
    }
    yield* build(0);
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const rawParentMap = task.parentMap ?? DEFAULT_PARENTS;
    const ids = task.ids ?? Object.keys(rawParentMap);
    const known = new Set(ids);
    const parentMap = new Map<string, string | null>();
    for (const id of ids) {
        const parent = rawParentMap[id] ?? null;
        parentMap.set(id, parent !== null && known.has(parent) ? parent : null);
    }
    const k = Math.max(0, Math.floor(task.k ?? 3));
    const n = ids.length;

    const adjacency = new Map<string, string[]>(ids.map((id) => [id, []]));
    for (const [id, parent] of parentMap) {
        if (parent !== null) {
            adjacency.get(id)?.push(parent);
            adjacency.get(parent)?.push(id);
        }
    }

    const index = new Map<string, number>(ids.map((id, i) => [id, i]));
    const distance: number[][] = ids.map(() => new Array<number>(n).fill(Number.POSITIVE_INFINITY));
    for (let source = 0; source < n; source += 1) {
        const start = ids[source] ?? "";
        const row = distance[source] as number[];
        row[source] = 0;
        const queue: string[] = [start];
        while (queue.length > 0) {
            const current = queue.shift() as string;
            const currentIndex = index.get(current) ?? 0;
            for (const neighbor of adjacency.get(current) ?? []) {
                const neighborIndex = index.get(neighbor) ?? 0;
                if (row[neighborIndex] === Number.POSITIVE_INFINITY) {
                    row[neighborIndex] = (row[currentIndex] ?? 0) + 1;
                    queue.push(neighbor);
                }
            }
        }
    }

    const nodes = makeTreeNodes(parentMap, ids);
    const edges = makeTreeEdges(parentMap, ids);
    const nodeById = new Map(nodes.map((node) => [node.id, node]));

    let step = 0;
    const snapshot = (
        centers: string[],
        hot: string | null,
        assigned: Set<string>,
        description: string,
        line: number,
        extra: Record<string, number | string | boolean | string[]> = {},
    ): VisualFrame => {
        const centerSet = new Set(centers);
        const frame: VisualFrame = {
            stepNumber: step,
            entities: nodes.map((node) => {
                const id = node.id.replace("node-", "");
                const state: EntityState = centerSet.has(id)
                    ? "sorted"
                    : id === hot
                      ? "comparing"
                      : assigned.has(id)
                        ? "visited"
                        : "unvisited";
                return { ...node, state };
            }),
            edges: edges.map((edge) => ({ ...edge })),
            description,
            codeLineNumber: line,
            layout: "tree",
            meta: {
                vertexCount: n,
                k,
                centers,
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    const diameter = distance
        .flat()
        .filter((value) => Number.isFinite(value))
        .reduce((best, value) => Math.max(best, value), 0);
    yield snapshot([], null, new Set(), `k-median on ${n} vertices with k = ${k}; all-pairs distances are ready.`, 0, {
        distanceDiameter: diameter,
    });

    if (n === 0) {
        yield snapshot([], null, new Set(), "Done: an empty tree has cost 0.", 7, { cost: 0 });
        return;
    }
    if (k === 0) {
        yield snapshot([], null, new Set(), "Done: with no centers no vertex can be served.", 7, { cost: -1 });
        return;
    }

    let bestCost = Number.POSITIVE_INFINITY;
    let bestCenters: string[] = [];
    let subsets = 0;
    const subsetSize = Math.min(k, n);

    for (const centers of combinations(ids, subsetSize)) {
        subsets += 1;
        const centerSet = new Set(centers);
        yield snapshot(centers, null, new Set(), `Score center set {${centers.join(", ")}}.`, 1, {
            subset: subsets,
            bestCost: Number.isFinite(bestCost) ? bestCost : -1,
            bestCenters,
        });

        const assigned = new Set<string>();
        let cost = 0;
        for (const id of ids) {
            let nearest = Number.POSITIVE_INFINITY;
            for (const center of centers) {
                const value = distance[index.get(id) ?? 0]?.[index.get(center) ?? 0] ?? Number.POSITIVE_INFINITY;
                if (value < nearest) nearest = value;
            }
            cost += nearest;
            assigned.add(id);
            if (id === ids[0]) {
                const serving = centers.reduce(
                    (best, center) => {
                        const value = distance[index.get(id) ?? 0]?.[index.get(center) ?? 0] ?? Number.POSITIVE_INFINITY;
                        return value < best.value ? { center, value } : best;
                    },
                    { center: centers[0] ?? "", value: Number.POSITIVE_INFINITY },
                );
                yield snapshot(centers, id, assigned, `${id} is served by ${serving.center} at distance ${serving.value}.`, 2, {
                    subset: subsets,
                    vertex: id,
                    servingCenter: serving.center,
                    servingDistance: serving.value,
                });
            }
        }

        yield snapshot(centers, null, assigned, `Center set {${centers.join(", ")}} has total cost ${cost}.`, 3, {
            subset: subsets,
            cost,
            bestCost: Number.isFinite(bestCost) ? bestCost : -1,
            bestCenters,
        });

        if (cost < bestCost) {
            bestCost = cost;
            bestCenters = [...centers];
            yield snapshot(centers, null, assigned, `New best: cost ${cost} with {${centers.join(", ")}}.`, 4, {
                subset: subsets,
                cost,
                bestCost,
                bestCenters,
            });
        }

        yield snapshot(centers, null, assigned, "Advance to the next center set.", 5, {
            subset: subsets,
            bestCost: Number.isFinite(bestCost) ? bestCost : -1,
            bestCenters,
        });
    }

    yield snapshot(bestCenters, null, new Set(ids), `All ${subsets} center set(s) scored.`, 6, {
        subsets,
        bestCost,
        bestCenters,
    });

    for (const node of nodeById.values()) node.state = "sorted";
    yield snapshot(bestCenters, null, new Set(ids), `Done: centers {${bestCenters.join(", ")}} minimize the total distance ${bestCost}.`, 7, {
        subsets,
        cost: bestCost,
        bestCenters,
    });
}

const module: AlgorithmModule = {
    id: "tree-k-median",
    name: "Tree k-Median",
    category: "tree",
    complexity: { time: "O(C(n, k) * n^2)", space: "O(n^2)" },
    defaultInput: { parentMap: DEFAULT_PARENTS, ids: ["A", "B", "C", "D", "E", "F", "G", "H"], k: 3 },
    visualType: "tree",
    run,
    pseudocode: [
        "compute all-pairs distances on the tree",
        "enumerate the first k-vertex subset as centers",
        "for each vertex, find the distance to its nearest center",
        "sum those distances to score the subset",
        "keep the subset when its score beats the best so far",
        "advance to the next k-vertex subset",
        "repeat until every subset has been scored",
        "done: report the best centers and their total cost",
    ],
    education: {
        intuition:
            "k-center asks how far the worst-served vertex is; k-median asks for the smallest total travel distance. On a tree the distances are easy to precompute, so an exact search can score every choice of k centers and keep the cheapest.",
        invariants: [
            "The distance matrix holds exact tree distances between every pair of vertices.",
            "A subset's cost is the sum over vertices of the distance to the nearest center in that subset.",
            "bestCost is the minimum cost seen among all subsets processed so far.",
        ],
        correctness:
            "Every feasible solution is exactly a k-element subset of vertices, and the enumeration visits each subset once. The cost function is evaluated exactly from the distance matrix, so comparing all costs and keeping the minimum returns the optimal k-median value. The recorded bestCenters is the subset that achieved it.",
        complexityRationale:
            "There are C(n, k) subsets. Scoring one subset checks k centers for each of n vertices, so the total is O(C(n, k) * n * k) time, reported as O(C(n, k) * n^2) for clarity. The distance matrix and per-subset bookkeeping use O(n^2) space.",
        uses: [
            "Placing warehouses or service points to minimize total travel",
            "Clustering points whose metric is a tree distance",
            "Comparing the sum objective of k-median with the bottleneck objective of k-center",
        ],
        references: [
            "Hakimi, Optimum locations of switching centers and the absolute centers and medians of a graph, Operations Research, 1964",
            "Kariv and Hakimi, An algorithmic approach to network location problems, SIAM Journal on Applied Mathematics, 1979",
            "Tamir, An O(pn^2) algorithm for the p-median and related problems on tree graphs, Operations Research Letters, 1996",
        ],
        workedExample:
            "On a path of five vertices, k = 1 is best served by the middle vertex: distances 2, 1, 0, 1, 2 sum to 6. Choosing an end vertex instead sums to 10, so the middle wins.",
    },
};

export default module;
