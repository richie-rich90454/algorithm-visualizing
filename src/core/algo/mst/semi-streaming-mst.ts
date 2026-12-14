/**
 * semi-streaming-mst.ts - Semi-Streaming Minimum Spanning Tree
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A streaming graph may be far too large to store. The semi-streaming model
 * allows a few passes over the edge stream and memory proportional to the
 * number of vertices times a small factor. This algorithm (Ahn, Guha, and
 * McGregor) keeps a growing forest F and, on each pass, sparsifies the stream:
 * every component of F keeps only its k lightest outgoing edges. The MST of F
 * plus those kept edges becomes the new F. Each pass can only lower the weight,
 * and after O(log V) passes with k = 1 the forest is the MST.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(passes × E × log k) for a constant k
 *   Space: O(V × k) beyond the output forest
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The streamed edge is YELLOW (comparing).
 *   - Edges kept in component buffers are CYAN (path).
 *   - Edges of the current forest are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - The lightest outgoing edge of a component is always safe to keep.
 *   - k controls the memory and the number of passes: larger k, fewer passes.
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Edge = [string, string, number];

/** A disjoint-set structure keyed by vertex label. */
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
 * The semi-streaming MST generator.
 *
 * @param input `{ edges, vertices, k }` - the stream in its arrival order and
 *        the per-component buffer size.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { edges?: Edge[]; vertices?: string[]; k?: number } | null) ?? {};
    const vertices = task.vertices ?? ["A", "B", "C", "D", "E", "F"];
    const edgeList: Edge[] = task.edges ?? [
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
    const k = Math.max(1, task.k ?? 2);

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

    let step = 0;
    let forest = new Set<number>();
    let kept = new Set<number>();
    let active: number | null = null;
    let pass = 0;

    const weightOf = (indices: Iterable<number>): number => {
        let sum = 0;
        for (const index of indices) {
            sum += edgeList[index]?.[2] ?? 0;
        }
        return sum;
    };

    const frame = (line: number, description: string, components?: Map<string, number>): VisualFrame => {
        const nodeCopies = nodes.map((node) => {
            const label = String(node.value);
            const component = components?.get(label);
            return {
                ...node,
                label: component === undefined ? label : `${label}#${component}`,
                state: component === undefined ? ("unvisited" as const) : ("visited" as const),
            };
        });
        const edgeCopies = edges.map((edge, index) => ({
            ...edge,
            state: forest.has(index)
                ? ("sorted" as const)
                : index === active
                  ? ("comparing" as const)
                  : kept.has(index)
                    ? ("path" as const)
                    : ("idle" as const),
        }));
        return {
            stepNumber: step,
            entities: nodeCopies,
            edges: edgeCopies,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                pass,
                k,
                kept: kept.size,
                forestWeight: weightOf(forest),
            },
        };
    };

    // Frame 0: nothing has been streamed yet.
    yield frame(0, `Semi-streaming MST over ${edgeList.length} streamed edges with buffer size k = ${k}.`);
    step += 1;

    const maxPasses = Math.max(1, vertices.length);
    while (pass < maxPasses) {
        pass += 1;
        kept = new Set<number>();
        active = null;

        yield frame(1, `Pass ${pass}: scanning the stream once more.`);
        step += 1;

        const uf = new UnionFind();
        for (const index of forest) {
            const [a, b] = edgeList[index] ?? [];
            if (a && b) {
                uf.union(a, b);
            }
        }

        const componentIndex = new Map<string, number>();
        const components = new Map<string, number>();
        for (const vertex of vertices) {
            const root = uf.find(vertex);
            if (!componentIndex.has(root)) {
                componentIndex.set(root, componentIndex.size);
            }
            components.set(vertex, componentIndex.get(root) ?? 0);
        }

        yield frame(2, `Pass ${pass}: ${componentIndex.size} component(s) in the current forest.`, components);
        step += 1;

        const buffers = new Map<string, Array<{ index: number; weight: number }>>();
        const offer = (root: string, index: number, weight: number): void => {
            const list = buffers.get(root) ?? [];
            list.push({ index, weight });
            buffers.set(root, list);
        };

        for (let index = 0; index < edgeList.length; index += 1) {
            const [a, b, weight] = edgeList[index] ?? [];
            if (!a || !b) {
                continue;
            }
            active = index;
            yield frame(3, `Pass ${pass}: stream edge ${a}-${b} (weight ${weight}).`, components);
            step += 1;

            const ra = uf.find(a);
            const rb = uf.find(b);
            if (ra !== rb) {
                offer(ra, index, weight);
                offer(rb, index, weight);
                yield frame(
                    4,
                    `Edge ${a}-${b} crosses components ${components.get(a)} and ${components.get(b)} - offered to both buffers.`,
                    components,
                );
                step += 1;
            }
        }
        active = null;

        for (const list of buffers.values()) {
            list.sort((p, q) => p.weight - q.weight || p.index - q.index);
            for (const entry of list.slice(0, k)) {
                kept.add(entry.index);
            }
        }
        yield frame(
            5,
            `Pass ${pass}: kept ${kept.size} edge(s), at most ${k} per component.`,
            components,
        );
        step += 1;

        // Recompute the MST of the current forest plus the kept edges.
        const candidates = [...new Set([...forest, ...kept])];
        const uf2 = new UnionFind();
        const next = new Set<number>();
        for (const index of [...candidates].sort(
            (a, b) => (edgeList[a]?.[2] ?? 0) - (edgeList[b]?.[2] ?? 0) || a - b,
        )) {
            const [a, b] = edgeList[index] ?? [];
            if (a && b && uf2.union(a, b)) {
                next.add(index);
            }
        }

        const unchanged =
            next.size === forest.size && [...next].every((index) => forest.has(index));
        forest = next;
        yield frame(
            6,
            `Pass ${pass}: new forest has weight ${weightOf(forest)}${unchanged ? " - no change, stopping" : " - continuing"}.`,
        );
        step += 1;

        if (unchanged) {
            break;
        }
    }

    yield frame(
        7,
        `Minimum spanning tree complete after ${pass} pass(es) - ${forest.size} edge(s), total weight ${weightOf(forest)}.`,
    );
}

/** The Semi-Streaming MST module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Store only a small forest and a few candidate edges at a time. On each pass, label the components of the forest and, while streaming, let every component keep just its k lightest outgoing edges. Replacing the forest by the MST of itself plus those candidates can only make it lighter, and the lightest outgoing edge of a component is always safe by the cut property.",
        invariants: [
            "The forest is always acyclic because it is an MST of a subset of edges.",
            "Each component keeps its k lightest outgoing edges seen in the pass.",
            "The forest weight never increases from one pass to the next.",
        ],
        correctness:
            "For any component, a lightest edge leaving it is a lightest edge across a cut, so the cut property says it belongs to some MST. Keeping k of them retains all such safe edges for k >= 1. After the pass, the MST of the union is the best tree consistent with the retained candidates, so the weight is non-increasing and converges to the global MST when no component can improve.",
        complexityRationale:
            "Each pass scans the stream once and maintains at most k entries per component, so the work is linear in edges per pass up to the small buffer cost. The forest and buffers use O(V k) memory, which is the point of the streaming model.",
        uses: [
            "MST over graphs too large to fit in memory",
            "Distributed and parallel spanning-tree sketches",
            "Teaching sparsification and multi-pass streaming trade-offs",
        ],
        references: [
            "Ahn, Guha, and McGregor, \"Graph Sketches: Sparsification, Spanners, and Subgraphs\", PODS 2012",
            "Kruskal, \"On the Shortest Spanning Subtree of a Graph and the Traveling Salesman Problem\", 1956",
        ],
        workedExample:
            "On the sample stream with k = 1, the first pass keeps the cheapest edge leaving every singleton component, which is B-C for B and D-E for D. The forest after the pass contains those edges. Later passes merge components and keep their cheapest outgoing edges until only one component remains; the final forest has weight 13.",
    },
    id: "semi-streaming-mst",
    name: "Semi-Streaming MST",
    category: "mst",
    complexity: { time: "O(passes × E log k)", space: "O(V × k)" },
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
        k: 2,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "initialize the forest F as empty",
        "repeat for several passes over the stream",
        "label each vertex by its component in F",
        "for each streamed edge (u, v, w) in arrival order",
        "if u and v lie in different components, offer w to both buffers",
        "keep only the k lightest edges per component",
        "replace F by the MST of F plus the kept edges",
        "stop when a pass adds nothing; done: F is the MST",
    ],
};

export default module;
