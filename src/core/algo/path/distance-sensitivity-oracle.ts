/**
 * distance-sensitivity-oracle.ts - Single-Edge Failure Distances
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A distance sensitivity oracle answers "how far is the target if this edge
 * fails?" for every edge. The key observation is that only edges on one
 * shortest path can matter: if e is not on the chosen shortest path, that path
 * survives and the distance is unchanged. For edges on the path we rerun
 * Dijkstra with e deleted and record the new distance, which also identifies
 * the most sensitive edge, the one whose failure raises the distance most.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(E * (V + E) log V) worst case, one Dijkstra per failed path edge
 *   Space: O(V + E) for the graph, distances, and predecessors
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Edges of the base shortest path are CYAN (path).
 *   - The edge under test is YELLOW (comparing), or RED (error) if it is on
 *     the path and therefore actually fails it.
 *   - The node being settled is ORANGE (visited).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Off-path failures are answered in O(1) after the first search.
 *   - Distances never decrease when an edge is removed.
 *   - Ties keep the lowest edge index for determinism.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeGraphNodes } from "../graph/graph-util";

interface SensitivityInput {
    vertices?: string[];
    edges?: Array<[string, string, number]>;
    source?: string;
    target?: string;
}

const DEFAULT_VERTICES = ["A", "B", "C", "D", "E", "F"];
const DEFAULT_EDGES: Array<[string, string, number]> = [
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

interface Arc {
    to: string;
    weight: number;
    edge: number;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as SensitivityInput | null) ?? {};
    const vertices =
        Array.isArray(task.vertices) && task.vertices.length > 0
            ? task.vertices.map(String)
            : [...DEFAULT_VERTICES];
    const edgeList = Array.isArray(task.edges) ? task.edges : DEFAULT_EDGES;
    const source =
        task.source && vertices.includes(task.source) ? task.source : (vertices[0] as string);
    const target =
        task.target && vertices.includes(task.target) && task.target !== source
            ? task.target
            : (vertices[vertices.length - 1] as string);

    const nodes = makeGraphNodes(vertices);
    const visualEdges = edgeList.map(([u, v, w], i) => ({
        id: `edge-${i}`,
        sourceId: `node-${u}`,
        targetId: `node-${v}`,
        label: String(w),
        state: "idle" as EntityState,
        directed: false,
    }));
    const adjacency = (skip: number): Map<string, Arc[]> => {
        const map = new Map<string, Arc[]>(vertices.map((v) => [v, []]));
        edgeList.forEach(([u, v, w], i) => {
            if (i === skip) return;
            map.get(u)?.push({ to: v, weight: w, edge: i });
            map.get(v)?.push({ to: u, weight: w, edge: i });
        });
        return map;
    };

    const dijkstra = (
        skip: number,
    ): {
        dist: Map<string, number>;
        prevEdge: Map<string, number>;
        prevNode: Map<string, string>;
    } => {
        const adj = adjacency(skip);
        const dist = new Map<string, number>(vertices.map((v) => [v, Infinity]));
        const prevEdge = new Map<string, number>();
        const prevNode = new Map<string, string>();
        const done = new Set<string>();
        dist.set(source, 0);
        for (let round = 0; round < vertices.length; round += 1) {
            let u: string | null = null;
            for (const v of vertices) {
                if (done.has(v)) continue;
                if (u === null || (dist.get(v) ?? Infinity) < (dist.get(u) ?? Infinity)) u = v;
            }
            if (u === null || (dist.get(u) ?? Infinity) === Infinity) break;
            done.add(u);
            for (const arc of adj.get(u) ?? []) {
                const candidate = (dist.get(u) ?? 0) + arc.weight;
                if (candidate < (dist.get(arc.to) ?? Infinity) - 1e-12) {
                    dist.set(arc.to, candidate);
                    prevEdge.set(arc.to, arc.edge);
                    prevNode.set(arc.to, u);
                }
            }
        }
        return { dist, prevEdge, prevNode };
    };

    const base = dijkstra(-1);
    const baseDistance = base.dist.get(target) ?? Infinity;
    const pathEdges = new Set<number>();
    let cursor = target;
    for (let guard = 0; cursor !== source && guard <= vertices.length; guard += 1) {
        const edge = base.prevEdge.get(cursor);
        const parent = base.prevNode.get(cursor);
        if (edge === undefined || parent === undefined) break;
        pathEdges.add(edge);
        cursor = parent;
    }

    let step = 0;
    const snap = (
        description: string,
        line: number,
        current: number,
        failed: boolean,
        extra: Record<string, number | number[] | string> = {},
    ): VisualFrame => {
        const states = new Map<number, EntityState>();
        for (const i of pathEdges) states.set(i, "path");
        if (current >= 0) states.set(current, failed ? "error" : "comparing");
        const frame: VisualFrame = {
            stepNumber: step,
            entities: nodes.map((node) => ({ ...node })),
            edges: visualEdges.map((edge, i) => ({ ...edge, state: states.get(i) ?? "idle" })),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                baseDistance: baseDistance === Infinity ? -1 : baseDistance,
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    yield snap(
        `Shortest path tree from ${source} on ${vertices.length} vertices and ${edgeList.length} edges.`,
        0,
        -1,
        false,
    );
    yield snap(
        `Base distance ${source} to ${target} is ${baseDistance}; path edges are ${[...pathEdges].join(", ") || "none"}.`,
        1,
        -1,
        false,
        { pathEdges: [...pathEdges] },
    );

    const distances: number[] = [];
    let mostSensitive = -1;
    let maxIncrease = 0;

    for (let e = 0; e < edgeList.length; e += 1) {
        const [u, v, w] = edgeList[e] ?? [];
        yield snap(`Test edge ${e}: ${u} to ${v} (weight ${w ?? 0}).`, 2, e, false);
        const onPath = pathEdges.has(e);
        if (!onPath) {
            yield snap(
                `Edge ${e} is not on the base shortest path, so the distance stays ${baseDistance}.`,
                3,
                e,
                false,
            );
            distances.push(baseDistance);
        } else {
            yield snap(
                `Edge ${e} is on the shortest path; recompute the distance with it failed.`,
                4,
                e,
                true,
            );
            const rerun = dijkstra(e);
            const value = rerun.dist.get(target) ?? Infinity;
            distances.push(value === Infinity ? -1 : value);
            yield snap(
                value === Infinity
                    ? `Without edge ${e} the target is unreachable.`
                    : `Without edge ${e} the distance rises to ${value}.`,
                5,
                e,
                true,
                { testedValue: value === Infinity ? -1 : value },
            );
        }
        const recorded = distances[distances.length - 1] as number;
        const increase = recorded < 0 ? Infinity : recorded - baseDistance;
        if (increase > maxIncrease) {
            maxIncrease = increase;
            mostSensitive = e;
        }
        if (!onPath) {
            yield snap(
                `Recorded ${recorded} for edge ${e}; largest increase so far ${maxIncrease}.`,
                5,
                e,
                false,
            );
        }
    }

    yield snap(
        `Done: most sensitive edge is ${mostSensitive}${mostSensitive >= 0 ? ` (increase ${maxIncrease})` : ""}.`,
        6,
        mostSensitive,
        false,
        {
            distances,
            mostSensitiveEdge: mostSensitive,
            maxIncrease: maxIncrease === Infinity ? -1 : maxIncrease,
        },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Only edges on the chosen shortest path can change the shortest distance, because any other failed edge leaves that path intact. So compute one shortest path tree, mark its path to the target, and spend the expensive recomputations only on those few edges. The result is a full failure table plus the single edge whose loss hurts most.",
        invariants: [
            "For every off-path edge the reported distance equals the base distance.",
            "For every tested edge the reported distance is the shortest distance in the graph without it.",
            "Reported distances are never smaller than the base distance.",
        ],
        correctness:
            "If e is not on the base shortest path P, P remains a valid path after e is removed, so the distance cannot increase and it cannot decrease either (removing an edge only removes paths). If e is on P, the distance is exactly the result of Dijkstra on G - e, which the module computes. Taking the maximum over the recorded increases therefore identifies the edge whose failure is worst, and every entry of the table is exact.",
        complexityRationale:
            "One base Dijkstra costs O((V + E) log V) with a heap, and each path edge triggers another. At most V - 1 edges lie on a simple path, so the worst case is O(E * (V + E) log V); off-path edges are O(1) each. Distances, predecessors, and the graph itself take O(V + E) space.",
        uses: [
            "Resilience analysis of road, power, and data networks",
            "Deciding which link to reinforce or duplicate",
            "A preprocessing step for routing under single-link failures",
        ],
        references: [
            "Malik, Mittal, and Gupta, A Modification of the Shortest Path Algorithm for Edge Deletion, Information Processing Letters (1989)",
            "Hershberger and Suri, Vickrey Prices and Shortest Paths: What Is an Edge Worth?, FOCS (2001)",
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, shortest paths",
        ],
        workedExample:
            "On the sample graph the shortest A-F path is A-C-B-D-E-F with length 13. Failing A-B, C-D, C-E, or D-F leaves 13 because none of them is on that path. Failing B-D forces a detour and raises the distance, which the table shows, and the most sensitive edge is the one with the largest increase.",
    },
    id: "distance-sensitivity-oracle",
    name: "Distance Sensitivity Oracle",
    category: "shortest-path",
    complexity: { time: "O(E * (V + E) log V)", space: "O(V + E)" },
    defaultInput: {
        vertices: DEFAULT_VERTICES,
        edges: DEFAULT_EDGES,
        source: "A",
        target: "F",
    },
    visualType: "graph",
    run,
    pseudocode: [
        "compute the shortest path tree from the source",
        "mark the edges on the source-target shortest path",
        "for each edge e: test whether it lies on that path",
        "if e is off the path, the distance is unchanged",
        "otherwise recompute the shortest path with e failed",
        "record the distance for e and keep the largest increase",
        "done: report every failure distance and the most sensitive edge",
    ],
};

export default module;
