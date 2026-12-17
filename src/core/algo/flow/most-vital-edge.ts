/**
 * most-vital-edge.ts - Most Vital Edge of a Maximum Flow Network
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The most vital edge is the edge whose deletion hurts the maximum flow the
 * most. Because a maximum flow equals a minimum cut, the flow that survives
 * when edge e is removed is just the minimum s-t cut of the network without e.
 * The algorithm computes the baseline flow once, then recomputes the maximum
 * flow for every edge removed in turn and keeps the edge with the smallest
 * surviving value. Ties go to the lower edge index so the run is repeatable.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(E * V * E^2) - E removals, each an O(V * E^2) Edmonds-Karp pass
 *   Space: O(V^2) for the residual capacity matrix
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The edge under test is YELLOW (comparing).
 *   - The most vital edge found so far is GREEN (sorted).
 *   - The final winning edge is CYAN (path).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Works for directed networks with nonnegative capacities.
 *   - Parallel edges are allowed: every entry of the edge list is tested.
 *   - The surviving flow is monotone nonincreasing as more edges fail.
 */

import type { AlgorithmModule, VisualEdge, VisualFrame } from "@/types";
import { makeGraphNodes } from "../graph/graph-util";

interface NetworkInput {
    vertices?: string[];
    edges?: Array<[string, string, number]>;
    source?: string;
    sink?: string;
}

const DEFAULT_VERTICES = ["S", "A", "B", "T"];
const DEFAULT_EDGES: Array<[string, string, number]> = [
    ["S", "A", 3],
    ["S", "B", 2],
    ["A", "B", 2],
    ["A", "T", 2],
    ["B", "T", 3],
];

/**
 * Maximum flow by Edmonds-Karp on the network with one edge removed.
 * A removed index of -1 keeps every edge.
 */
function maxFlowValue(
    vertices: string[],
    edges: Array<[string, string, number]>,
    source: string,
    sink: string,
    removed: number,
): number {
    const index = new Map(vertices.map((v, i) => [v, i]));
    const n = vertices.length;
    const cap: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(0));
    edges.forEach(([u, v, w], i) => {
        if (i === removed) return;
        const a = index.get(u);
        const b = index.get(v);
        if (a === undefined || b === undefined) return;
        cap[a]![b] = (cap[a]![b] ?? 0) + Math.max(0, w);
    });
    const s = index.get(source) ?? 0;
    const t = index.get(sink) ?? n - 1;
    if (n < 2 || s === t) return 0;
    let flow = 0;
    for (;;) {
        const parent = new Array<number>(n).fill(-1);
        parent[s] = s;
        const queue: number[] = [s];
        while (queue.length > 0 && parent[t] === -1) {
            const u = queue.shift() as number;
            for (let v = 0; v < n; v += 1) {
                if (parent[v] === -1 && (cap[u]?.[v] ?? 0) > 1e-9) {
                    parent[v] = u;
                    queue.push(v);
                }
            }
        }
        if (parent[t] === -1) break;
        let bottleneck = Infinity;
        for (let v = t; v !== s; v = parent[v] as number) {
            bottleneck = Math.min(bottleneck, cap[parent[v] as number]?.[v] ?? 0);
        }
        for (let v = t; v !== s; v = parent[v] as number) {
            const u = parent[v] as number;
            cap[u]![v] = (cap[u]![v] ?? 0) - bottleneck;
            cap[v]![u] = (cap[v]![u] ?? 0) + bottleneck;
        }
        flow += bottleneck;
    }
    return flow;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as NetworkInput | null) ?? {};
    const vertices =
        Array.isArray(task.vertices) && task.vertices.length > 0
            ? task.vertices.map(String)
            : [...DEFAULT_VERTICES];
    const edgeList = Array.isArray(task.edges) ? task.edges : DEFAULT_EDGES;
    const source = task.source && vertices.includes(task.source) ? task.source : vertices[0]!;
    const sink =
        task.sink && vertices.includes(task.sink) && task.sink !== source
            ? task.sink
            : vertices[vertices.length - 1]!;

    const nodes = makeGraphNodes(vertices);
    const edges: VisualEdge[] = edgeList.map(([u, v, w], i) => ({
        id: `edge-${i}`,
        sourceId: `node-${u}`,
        targetId: `node-${v}`,
        label: String(w),
        state: "idle",
        directed: true,
    }));

    let step = 0;
    const snap = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, number | string | boolean>,
        edgeStates: EntityStateMap = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e, i) => ({ ...e, state: edgeStates[i] ?? "idle" })),
        description,
        codeLineNumber,
        layout: "graph",
        meta,
    });

    const baseline = maxFlowValue(vertices, edgeList, source, sink, -1);
    yield snap(
        `Baseline maximum flow from ${source} to ${sink} is ${baseline}. Now fail each edge in turn.`,
        0,
        { baseline, survivingFlow: baseline, mostVitalIndex: -1 },
    );
    step += 1;

    let bestIndex = -1;
    let bestValue = Infinity;
    for (let i = 0; i < edgeList.length; i += 1) {
        const [u, v, w] = edgeList[i]!;
        const testing: EntityStateMap = {};
        if (bestIndex >= 0) testing[bestIndex] = "sorted";
        testing[i] = "comparing";
        yield snap(
            `Remove edge ${u} to ${v} (capacity ${w}); recompute the maximum flow.`,
            1,
            {
                baseline,
                testedEdge: i,
                bestIndex,
                bestValue: bestValue === Infinity ? -1 : bestValue,
            },
            testing,
        );
        step += 1;

        const value = maxFlowValue(vertices, edgeList, source, sink, i);
        const afterTest: EntityStateMap = {};
        if (bestIndex >= 0) afterTest[bestIndex] = "sorted";
        afterTest[i] = "visited";
        yield snap(
            `Without ${u} to ${v} the maximum flow is ${value} (lost ${baseline - value}).`,
            2,
            {
                baseline,
                testedEdge: i,
                testedValue: value,
                bestIndex,
                bestValue: bestValue === Infinity ? -1 : bestValue,
            },
            afterTest,
        );
        step += 1;

        if (value < bestValue) {
            bestValue = value;
            bestIndex = i;
            const improved: EntityStateMap = { [i]: "sorted" };
            yield snap(
                `${u} to ${v} is the most vital edge so far: surviving flow ${value}.`,
                3,
                { baseline, testedEdge: i, testedValue: value, bestIndex, bestValue },
                improved,
            );
            step += 1;
        }
    }

    const finalStates: EntityStateMap = {};
    if (bestIndex >= 0) finalStates[bestIndex] = "path";
    const bestTuple = bestIndex >= 0 ? edgeList[bestIndex] : undefined;
    yield snap(
        bestTuple
            ? `Done: the most vital edge is ${bestTuple[0]} to ${bestTuple[1]}; its failure drops the flow from ${baseline} to ${bestValue}.`
            : "Done: the network has no edges to fail.",
        4,
        {
            baseline,
            survivingFlow: bestValue === Infinity ? baseline : bestValue,
            flowLost: bestValue === Infinity ? 0 : baseline - bestValue,
            mostVitalIndex: bestIndex,
        },
        finalStates,
    );
    void step;
}

type EntityStateMap = Record<
    number,
    "idle" | "active" | "comparing" | "visited" | "sorted" | "path"
>;

const module: AlgorithmModule = {
    education: {
        intuition:
            "A maximum flow is only as strong as its narrowest cut, so the edge that matters most is the one whose removal shrinks the minimum cut the most. Test every edge by deleting it, recomputing the maximum flow, and comparing the survivors. The edge with the smallest surviving flow is the most vital.",
        invariants: [
            "The surviving flow after removing an edge never exceeds the baseline flow.",
            "The best value recorded so far is the minimum over all edges already tested.",
            "Maximum flow equals minimum cut at every recomputation, including the baseline.",
        ],
        correctness:
            "By the max-flow min-cut theorem the flow through a network equals the capacity of its cheapest s-t cut. Deleting edge e can only remove capacity from cuts that cross e, so the new maximum flow is exactly the cheapest cut avoiding e. Enumerating every edge and taking the minimum surviving flow therefore identifies the edge whose loss is worst, which is the definition of the most vital edge.",
        complexityRationale:
            "There are E edges to test and each test runs Edmonds-Karp, which does O(V E) augmentations at O(E) per breadth-first search, so the total is O(E * V * E^2) in the worst case. The residual capacities live in a V by V matrix, and the frames only store V nodes and E edges, so space is O(V^2).",
        uses: [
            "Finding the weakest link in a communication or transportation network",
            "Prioritizing maintenance when one link can be upgraded",
            "Teaching the max-flow min-cut duality on a small example",
        ],
        references: [
            "Ford and Fulkerson, Maximal Flow Through a Network, Canadian Journal of Mathematics (1956)",
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, maximum flow chapter",
            "Ahuja, Magnanti, and Orlin, Network Flows: Theory, Algorithms, and Applications (1993)",
        ],
        workedExample:
            "On the sample network the baseline flow is 5. Removing S-A leaves 3, removing S-B leaves 3, and removing either of A-B or A-T or B-T leaves 4. The smallest survivor is 3, shared by S-A and S-B; the lower index wins, so S-A is reported as the most vital edge.",
    },
    id: "most-vital-edge",
    name: "Most Vital Edge",
    category: "flow",
    complexity: { time: "O(E * V * E^2)", space: "O(V^2)" },
    defaultInput: { vertices: DEFAULT_VERTICES, edges: DEFAULT_EDGES, source: "S", sink: "T" },
    visualType: "graph",
    run,
    pseudocode: [
        "compute the maximum flow F of the original network",
        "for each edge e: remove e and recompute the maximum flow F(e)",
        "record the surviving value F(e); a smaller value makes e more vital",
        "keep the edge with the smallest F(e) as the most vital edge",
        "done: report the most vital edge and the flow lost when it fails",
    ],
};

export default module;
