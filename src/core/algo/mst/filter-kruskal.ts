/**
 * filter-kruskal.ts - Filter-Kruskal (Minimum Spanning Tree)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Filter-Kruskal is a practical refinement of Kruskal's algorithm. Instead of
 * sorting every edge up front, it quicksort-partitions the edge set around a
 * pivot weight, finishes the light half first, and then throws away heavy edges
 * whose endpoints already lie in one component. Only the surviving heavy edges
 * are partitioned again. The filter removes most cycle-forming edges before
 * they ever reach the sort, which is why the algorithm is fast on large sparse
 * graphs. Small partitions fall back to plain Kruskal.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(E log E) expected, with a much smaller constant than Kruskal
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The edge under consideration is YELLOW (comparing).
 *   - Accepted tree edges are GREEN (sorted).
 *   - Filtered-out heavy edges are RED (error).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The union-find is shared across the whole recursion.
 *   - Filtering is safe: an edge inside one component can never join the MST.
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";

/** A tiny disjoint-set structure keyed by vertex label. */
class UnionFind {
    private parent = new Map<string, string>();

    find(x: string): string {
        if (this.parent.get(x) === undefined) {
            this.parent.set(x, x);
        }
        const root = this.parent.get(x) as string;
        if (root !== x) {
            this.parent.set(x, this.find(root));
        }
        return this.parent.get(x) as string;
    }

    union(a: string, b: string): boolean {
        const ra = this.find(a);
        const rb = this.find(b);
        if (ra === rb) {
            return false;
        }
        this.parent.set(ra, rb);
        return true;
    }
}

/**
 * The Filter-Kruskal generator.
 *
 * @param input `{ edges, vertices }` - an undirected weighted edge list.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { edges?: Array<[string, string, number]>; vertices?: string[] } | null) ?? {};
    const vertices = task.vertices ?? ["A", "B", "C", "D", "E", "F"];
    const edgeList: Array<[string, string, number]> = task.edges ?? [
        ["A", "B", 4],
        ["A", "C", 2],
        ["B", "C", 1],
        ["B", "D", 5],
        ["C", "D", 8],
        ["C", "E", 10],
        ["D", "E", 2],
        ["D", "F", 6],
        ["E", "F", 3],
    ];

    const nodes: VisualEntity[] = vertices.map((label) => ({
        id: `node-${label}`,
        type: "node" as const,
        label,
        value: label,
        state: "unvisited",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { label },
    }));
    const edges: VisualEdge[] = edgeList.map(([a, b, weight], index) => ({
        id: `edge-${index}`,
        sourceId: `node-${a}`,
        targetId: `node-${b}`,
        label: String(weight),
        state: "idle",
        directed: false,
    }));

    const uf = new UnionFind();
    const accepted = new Set<number>();
    const dropped = new Set<number>();
    let active: number | null = null;
    let step = 0;

    const totalWeight = (): number =>
        [...accepted].reduce((sum, index) => sum + (edgeList[index]?.[2] ?? 0), 0);

    const frame = (line: number, description: string): VisualFrame => {
        const edgeCopies = edges.map((edge, index) => ({
            ...edge,
            state: accepted.has(index)
                ? ("sorted" as const)
                : dropped.has(index)
                  ? ("error" as const)
                  : index === active
                    ? ("comparing" as const)
                    : ("idle" as const),
        }));
        return {
            stepNumber: step,
            entities: nodes.map((node) => ({ ...node })),
            edges: edgeCopies,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: { accepted: accepted.size, totalWeight: totalWeight() },
        };
    };

    // Frame 0: the untouched graph.
    yield frame(
        0,
        `Filter-Kruskal on ${vertices.length} vertices and ${edgeList.length} edges - every vertex starts in its own set.`,
    );
    step += 1;

    const threshold = 3;

    function* filter(indices: number[]): Generator<VisualFrame, void, unknown> {
        if (indices.length === 0) {
            return;
        }

        if (indices.length <= threshold) {
            yield frame(1, `Partition of ${indices.length} edge(s) is small - running plain Kruskal.`);
            step += 1;
            const sorted = [...indices].sort(
                (a, b) => (edgeList[a]?.[2] ?? 0) - (edgeList[b]?.[2] ?? 0) || a - b,
            );
            for (const index of sorted) {
                const [a, b, weight] = edgeList[index] ?? [];
                if (!a || !b) {
                    continue;
                }
                active = index;
                yield frame(1, `Kruskal examines ${a}-${b} (weight ${weight}).`);
                step += 1;
                if (uf.union(a, b)) {
                    accepted.add(index);
                    yield frame(1, `Accepted ${a}-${b} - it joins two components.`);
                } else {
                    dropped.add(index);
                    yield frame(1, `Rejected ${a}-${b} - both endpoints are already connected.`);
                }
                step += 1;
            }
            active = null;
            return;
        }

        const pivot = edgeList[indices[0] ?? 0]?.[2] ?? 0;
        const light = indices.filter((index) => (edgeList[index]?.[2] ?? 0) <= pivot);
        const heavy = indices.filter((index) => (edgeList[index]?.[2] ?? 0) > pivot);

        // All remaining weights equal the pivot: filtering cannot split further.
        if (heavy.length === 0) {
            yield frame(1, `Every remaining edge weighs ${pivot} - running plain Kruskal.`);
            step += 1;
            const sorted = [...indices].sort(
                (a, b) => (edgeList[a]?.[2] ?? 0) - (edgeList[b]?.[2] ?? 0) || a - b,
            );
            for (const index of sorted) {
                const [a, b, weight] = edgeList[index] ?? [];
                if (!a || !b) {
                    continue;
                }
                active = index;
                yield frame(1, `Kruskal examines ${a}-${b} (weight ${weight}).`);
                step += 1;
                if (uf.union(a, b)) {
                    accepted.add(index);
                    yield frame(1, `Accepted ${a}-${b} - it joins two components.`);
                } else {
                    dropped.add(index);
                    yield frame(1, `Rejected ${a}-${b} - both endpoints are already connected.`);
                }
                step += 1;
            }
            active = null;
            return;
        }

        yield frame(
            2,
            `Partition around pivot weight ${pivot}: ${light.length} light edge(s), ${heavy.length} heavy edge(s).`,
        );
        step += 1;

        yield* filter(light);
        yield frame(
            3,
            `Light partition complete - ${accepted.size} edge(s) accepted so far.`,
        );
        step += 1;

        const surviving: number[] = [];
        let removed = 0;
        for (const index of heavy) {
            const [a, b] = edgeList[index] ?? [];
            if (!a || !b) {
                continue;
            }
            if (uf.find(a) === uf.find(b)) {
                dropped.add(index);
                removed += 1;
            } else {
                surviving.push(index);
            }
        }
        yield frame(
            4,
            `Filtered the heavy partition - dropped ${removed} edge(s) whose endpoints already share a component.`,
        );
        step += 1;

        yield* filter(surviving);
        yield frame(
            5,
            `Heavy partition complete - ${accepted.size} edge(s) accepted in total.`,
        );
        step += 1;
    }

    yield* filter(edgeList.map((_, index) => index));

    active = null;
    yield frame(
        6,
        `Minimum spanning tree complete - ${accepted.size} edge(s), total weight ${totalWeight()}.`,
    );
}

/** The Filter-Kruskal module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Filter-Kruskal keeps Kruskal's greedy rule but changes how edges are enumerated. It partitions the edges around a pivot weight, processes the lighter half first, and then discards heavy edges that already connect vertices in one component. The discarded edges could never enter the spanning tree, so the filter shrinks the input before the expensive recursive sort.",
        invariants: [
            "Accepted edges always form a forest because union-find rejects cycles.",
            "A filtered edge has both endpoints in one component, so it is safe to discard.",
            "Every edge not yet examined lies in exactly one recursive partition.",
        ],
        correctness:
            "The cut property guarantees that an edge accepted by union-find is safe. Filtering only removes edges whose endpoints are already connected, which can never be part of a spanning tree of the remaining graph. The recursion therefore explores exactly the edges that matter, and the accepted set is the same set Kruskal would produce.",
        complexityRationale:
            "Expected time is O(E log E) from the quicksort-style partitions, but filtering removes many edges before they are sorted, lowering the constant. Union-find operations are near constant with path compression. The edge and vertex arrays take O(V + E) space.",
        uses: [
            "Large sparse graph MST where sorting dominates",
            "Preprocessing for clustering and network design",
            "A teaching contrast between edge sorting and edge filtering",
        ],
        references: [
            "Osipov, Sanders, and Singler, \"The Filter-Kruskal Minimum Spanning Tree Algorithm\", ALENEX 2009",
            "Kruskal, \"On the Shortest Spanning Subtree of a Graph and the Traveling Salesman Problem\", 1956",
        ],
        workedExample:
            "With edges of weights 4, 2, 1, 5, 8, 10, 2, 6, 3 and pivot 4, the light half is {4, 2, 1, 2, 3}. Kruskal accepts 1, 2, 2, 3 and rejects nothing. Filtering the heavy half {5, 8, 10, 6} against the resulting components drops the edges whose endpoints already connect, leaving a smaller set to sort recursively.",
    },
    id: "filter-kruskal",
    name: "Filter-Kruskal MST",
    category: "mst",
    complexity: { time: "O(E log E) expected", space: "O(V + E)" },
    defaultInput: {
        edges: [
            ["A", "B", 4],
            ["A", "C", 2],
            ["B", "C", 1],
            ["B", "D", 5],
            ["C", "D", 8],
            ["C", "E", 10],
            ["D", "E", 2],
            ["D", "F", 6],
            ["E", "F", 3],
        ],
        vertices: ["A", "B", "C", "D", "E", "F"],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "initialize union-find with every vertex in its own set",
        "if the edge set is small, run plain Kruskal on it and return",
        "choose a pivot weight and partition edges into light and heavy",
        "recurse on the light partition to accept its safe edges",
        "filter the heavy partition, dropping edges inside one component",
        "recurse on the remaining heavy edges",
        "done: accepted edges form a minimum spanning tree",
    ],
};

export default module;
