/**
 * maximum-edge-disjoint-spanning-trees.ts – Tree Packing via the Tutte–Nash-Williams Bound
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * How many spanning trees can a graph hold at once if no edge is reused? The
 * Tutte–Nash-Williams theorem answers exactly:
 *
 *   τ = min over vertex partitions P (with p ≥ 2 parts) of
 *         floor( crossingEdges(P) / (p − 1) ),
 *
 * where crossingEdges counts edges whose endpoints lie in different parts.
 * This module enumerates every partition of the vertex set, evaluates the
 * ratio, and reports the minimizing partition as a certificate. The value is
 * both an upper bound (the certificate) and a lower bound (the theorem says a
 * packing of that size exists).
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(B_V · (V + E)) – one scan per set partition (Bell number B_V)
 *   Space: O(V + E) for the graph and the current partition
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The partition under evaluation is shown by vertex colors.
 *   - Crossing edges are YELLOW (comparing).
 *   - Internal edges are GREY (unvisited).
 *   - The binding partition at the end is PURPLE (pivot).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - With one vertex per part the bound is floor(E / (V − 1)).
 *   - A 2-edge cut forces the packing number down to 1.
 *   - The theorem is the matroid-union theorem for the graphic matroid.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeGraphNodes } from "../graph/graph-util";

type Pair = [string, string];

/** Enumerate all set partitions of 0..n-1 as canonical block labels. */
function allPartitions(n: number): number[][] {
    const result: number[][] = [];
    const current = new Array<number>(n).fill(0);
    const grow = (i: number, maxBlock: number): void => {
        if (i === n) {
            result.push([...current]);
            return;
        }
        for (let block = 0; block <= maxBlock + 1; block += 1) {
            current[i] = block;
            grow(i + 1, Math.max(maxBlock, block));
        }
    };
    if (n > 0) grow(0, -1);
    return result;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { vertices?: string[]; edges?: Pair[] } | null) ?? {};
    const edgeList: Pair[] = task.edges ?? [
        ["A", "B"],
        ["A", "C"],
        ["A", "D"],
        ["A", "E"],
        ["B", "C"],
        ["B", "D"],
        ["B", "E"],
        ["C", "D"],
        ["C", "E"],
        ["D", "E"],
    ];
    const vertexSet = new Set<string>(task.vertices ?? []);
    for (const [u, v] of edgeList) {
        vertexSet.add(u);
        vertexSet.add(v);
    }
    const vertices = [...vertexSet].sort();
    const n = vertices.length;
    const index = new Map(vertices.map((v, i) => [v, i] as const));
    const nodes = makeGraphNodes(vertices.length > 0 ? vertices : ["A"]);
    const edges = edgeList.map(([u, v], e) => ({
        id: `edge-${e}`,
        sourceId: `node-${u}`,
        targetId: `node-${v}`,
        label: "",
        state: "idle" as EntityState,
        directed: false,
    }));

    let step = 0;
    const snap = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((node) => ({ ...node })),
        edges: edges.map((edge) => ({ ...edge })),
        description,
        codeLineNumber,
        layout: "graph" as const,
        meta,
    });

    if (n === 0) {
        yield snap("Empty graph – nothing to pack.", 0);
        return;
    }

    const showPartition = (blocks: number[], crossingOnly: boolean): number => {
        for (const node of nodes) node.state = "unvisited";
        for (const edge of edges) edge.state = "idle";
        blocks.forEach((block, i) => {
            const node = nodes[i];
            if (!node) return;
            node.state = "highlight";
            node.metadata = { ...node.metadata, block };
        });
        let crossing = 0;
        edgeList.forEach(([u, v], e) => {
            const a = blocks[index.get(u) ?? 0] ?? 0;
            const b = blocks[index.get(v) ?? 0] ?? 0;
            if (a !== b) {
                crossing += 1;
                edges[e]!.state = crossingOnly ? "comparing" : "sorted";
            }
        });
        return crossing;
    };

    yield snap(
        `Tree packing on ${n} vertices and ${edgeList.length} edges: minimize crossing/(p − 1).`,
        0,
        { best: -1, parts: 0, crossing: 0 },
    );
    step += 1;

    const partitions = allPartitions(n);
    yield snap(`Enumerating ${partitions.length} vertex partition(s).`, 1, {
        best: -1,
        parts: 0,
        crossing: 0,
    });
    step += 1;

    let best = Infinity;
    let bestBlocks: number[] = [];
    let bestParts = 0;
    let bestCrossing = 0;
    let firstValid = true;

    for (const blocks of partitions) {
        const parts = Math.max(...blocks) + 1;
        if (parts < 2) continue;

        if (firstValid) {
            const crossing = showPartition(blocks, false);
            yield snap(
                `First partition with ${parts} parts: ${blocks.map((b) => `v${b}`).join(" ")}.`,
                2,
                { best: -1, parts, crossing },
            );
            step += 1;
            yield snap(`${crossing} edge(s) cross between parts.`, 3, {
                best: -1,
                parts,
                crossing,
            });
            step += 1;
            const candidate = Math.floor(crossing / (parts - 1));
            yield snap(`Candidate floor(${crossing} / ${parts - 1}) = ${candidate}.`, 4, {
                best: -1,
                parts,
                crossing,
                candidate,
            });
            step += 1;
            firstValid = false;
        }

        const crossing = showPartition(blocks, false);
        const candidate = Math.floor(crossing / (parts - 1));
        if (candidate < best) {
            best = candidate;
            bestBlocks = [...blocks];
            bestParts = parts;
            bestCrossing = crossing;
            yield snap(
                `New bound ${candidate} from a ${parts}-part partition with ${crossing} crossing edges.`,
                5,
                { best, parts, crossing, candidate },
            );
            step += 1;
        }
    }

    if (best < Infinity) {
        showPartition(bestBlocks, true);
        for (const node of nodes) node.state = "pivot";
    }
    yield snap(
        best < Infinity
            ? `Done: ${best} edge-disjoint spanning tree(s); binding partition has ${bestParts} parts and ${bestCrossing} crossing edges.`
            : `No partition with at least two parts – the graph packs infinitely in the degenerate case.`,
        6,
        { best: best < Infinity ? best : -1, parts: bestParts, crossing: bestCrossing },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Cut the graph into p parts. Every spanning tree must cross between the parts enough times to connect them, so at most floor(crossing / (p − 1)) trees can be edge-disjoint. The theorem says the worst such partition is also achievable, so the minimum ratio is the packing number.",
        invariants: [
            "Each evaluated partition has at least two parts.",
            "The crossing count includes every edge with endpoints in different parts.",
            "best is the smallest ratio seen so far, so it never increases.",
        ],
        correctness:
            "For any partition with p parts, a spanning tree must contain at least p − 1 crossing edges to connect the parts, so τ ≤ floor(crossing / (p − 1)). Nash-Williams and Tutte proved conversely that if every partition has at least k(p − 1) crossing edges, then k edge-disjoint spanning trees exist. Taking the minimum over partitions therefore equals τ exactly.",
        complexityRationale:
            "There are B_V set partitions. Counting crossing edges for one costs O(E), so the total is O(B_V · (V + E)); the graph and a single partition use O(V + E) space.",
        uses: [
            "Measuring the redundancy of a communication network",
            "Proving a network can survive k − 1 edge failures",
            "A worked example of matroid union",
        ],
        references: [
            "Tutte, On the Problem of Decomposing a Graph into n Connected Factors (1961)",
            "Nash-Williams, Edge-Disjoint Spanning Trees of Finite Graphs (1961)",
            "Edmonds, Matroid Partition (1968)",
        ],
        workedExample:
            "For K5 with 10 edges, the one-vertex-per-part partition has 10 crossing edges and 5 parts, giving floor(10 / 4) = 2. No partition does better, so K5 contains 2 edge-disjoint spanning trees, using 8 of its 10 edges.",
    },
    id: "maximum-edge-disjoint-spanning-trees",
    name: "Maximum Edge-Disjoint Spanning Trees",
    category: "mst",
    complexity: { time: "O(B_V·(V + E))", space: "O(V + E)" },
    defaultInput: {
        vertices: ["A", "B", "C", "D", "E"],
        edges: [
            ["A", "B"],
            ["A", "C"],
            ["A", "D"],
            ["A", "E"],
            ["B", "C"],
            ["B", "D"],
            ["B", "E"],
            ["C", "D"],
            ["C", "E"],
            ["D", "E"],
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "best ← infinity over all vertex partitions",
        "enumerate every partition of the vertex set",
        "for a partition with p ≥ 2 parts",
        "count edges whose endpoints lie in different parts",
        "candidate ← floor(crossing edges / (p − 1))",
        "if candidate < best: best ← candidate, remember partition",
        "done: best is the maximum number of edge-disjoint spanning trees",
    ],
};

export default module;
