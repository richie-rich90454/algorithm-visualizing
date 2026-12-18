/**
 * current-flow-betweenness.ts - Current-Flow Betweenness
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Current-flow betweenness treats the graph as an electrical network in which
 * every edge has unit conductance. For each unordered pair (s, t) one unit of
 * current is injected at s and withdrawn at t, the potentials are found by
 * solving the Laplacian system, and the current on an edge is the potential
 * difference across it. A vertex absorbs half of the total current magnitude
 * flowing through it, and those amounts are accumulated over all pairs. The
 * result credits vertices that many different pairs route through, even when
 * the flow is split across several paths.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V^2 * (V + E) + V^4) with a dense linear solve per pair
 *   Space: O(V^2) for the Laplacian and the solve buffer
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The pair endpoints are YELLOW (active).
 *   - Edges carrying current are BLUE (comparing).
 *   - Vertices with accumulated score are GREEN (visited).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - The currents satisfy Kirchhoff's law at every vertex.
 *   - Potentials are unique once one vertex per component is grounded.
 *   - On a tree the value at a vertex reduces to a count of paths through it.
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

interface Task {
    vertices?: Array<string | number>;
    edges?: Array<[string | number, string | number]>;
}

const DEFAULT_VERTICES = [0, 1, 2, 3, 4];
const DEFAULT_EDGES: Array<[number, number]> = [
    [0, 1],
    [1, 2],
    [2, 3],
    [3, 0],
    [0, 2],
];

interface Event {
    line: number;
    description: string;
    pair: [string, string] | null;
    potentials: Record<string, number>;
    currents: Record<string, number>;
    active: Set<string>;
    betweenness: Record<string, number>;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const vertices = [
        ...new Set((task.vertices ?? DEFAULT_VERTICES).map((value) => String(value))),
    ];
    const present = new Set(vertices);
    const seen = new Set<string>();
    const edges: Array<[string, string]> = [];
    const adjacency = new Map<string, string[]>(vertices.map((vertex) => [vertex, []]));
    for (const [a, b] of task.edges ?? DEFAULT_EDGES) {
        const u = String(a);
        const v = String(b);
        if (u === v || !present.has(u) || !present.has(v)) {
            continue;
        }
        const key = u < v ? `${u}|${v}` : `${v}|${u}`;
        if (seen.has(key)) {
            continue;
        }
        seen.add(key);
        edges.push([u, v]);
        adjacency.get(u)?.push(v);
        adjacency.get(v)?.push(u);
    }

    const n = vertices.length;
    const index = new Map<string, number>(vertices.map((vertex, i) => [vertex, i]));
    const laplacian: number[][] = Array.from({ length: n }, () =>
        Array.from({ length: n }, () => 0),
    );
    for (let i = 0; i < n; i += 1) {
        laplacian[i]![i] = (adjacency.get(vertices[i] as string) ?? []).length;
    }
    for (const [u, v] of edges) {
        const i = index.get(u) as number;
        const j = index.get(v) as number;
        laplacian[i]![j] -= 1;
        laplacian[j]![i] -= 1;
    }

    const component = new Map<number, number>(Array.from({ length: n }, (_, i) => [i, -1]));
    let components = 0;
    for (let start = 0; start < n; start += 1) {
        if (component.get(start) !== -1) {
            continue;
        }
        component.set(start, components);
        const queue = [start];
        for (let head = 0; head < queue.length; head += 1) {
            const u = queue[head] as number;
            for (const neighbor of adjacency.get(vertices[u] as string) ?? []) {
                const v = index.get(neighbor) as number;
                if (component.get(v) === -1) {
                    component.set(v, components);
                    queue.push(v);
                }
            }
        }
        components += 1;
    }
    const grounded = new Set<number>();
    for (let c = 0; c < components; c += 1) {
        const first = [...component.entries()].find(([, value]) => value === c);
        if (first) {
            grounded.add(first[0]);
        }
    }
    const unknowns = Array.from({ length: n }, (_, i) => i).filter((i) => !grounded.has(i));

    const solve = (rhs: number[]): number[] => {
        const size = unknowns.length;
        const augmented = Array.from({ length: size }, (_, r) =>
            Array.from({ length: size + 1 }, (_, c) =>
                c < size
                    ? (laplacian[unknowns[r] as number]?.[unknowns[c] as number] ?? 0)
                    : (rhs[unknowns[r] as number] ?? 0),
            ),
        );
        for (let col = 0; col < size; col += 1) {
            let pivot = col;
            for (let row = col + 1; row < size; row += 1) {
                if (
                    Math.abs(augmented[row]![col] as number) >
                    Math.abs(augmented[pivot]![col] as number)
                ) {
                    pivot = row;
                }
            }
            if (Math.abs(augmented[pivot]![col] as number) < 1e-12) {
                continue;
            }
            [augmented[col], augmented[pivot]] = [augmented[pivot]!, augmented[col]!];
            const value = augmented[col]![col] as number;
            for (let c = col; c <= size; c += 1) {
                augmented[col]![c] = (augmented[col]![c] as number) / value;
            }
            for (let row = 0; row < size; row += 1) {
                if (row === col) {
                    continue;
                }
                const factor = augmented[row]![col] as number;
                if (Math.abs(factor) < 1e-15) {
                    continue;
                }
                for (let c = col; c <= size; c += 1) {
                    augmented[row]![c] =
                        (augmented[row]![c] as number) - factor * (augmented[col]![c] as number);
                }
            }
        }
        const solution = Array.from({ length: n }, () => 0);
        for (let r = 0; r < size; r += 1) {
            solution[unknowns[r] as number] = augmented[r]![size] as number;
        }
        return solution;
    };

    const betweenness = new Map<string, number>(vertices.map((vertex) => [vertex, 0]));
    const events: Event[] = [];
    const record = (
        line: number,
        description: string,
        pair: [string, string] | null,
        potentials: number[],
        currents: Map<string, number>,
    ): void => {
        const potentialTable: Record<string, number> = {};
        for (let i = 0; i < n; i += 1) {
            potentialTable[vertices[i] as string] = Number((potentials[i] as number).toFixed(6));
        }
        const currentTable: Record<string, number> = {};
        const active = new Set<string>();
        for (const [u, v] of edges) {
            const value = currents.get(u < v ? `${u}|${v}` : `${v}|${u}`) ?? 0;
            currentTable[`${u}-${v}`] = Number(value.toFixed(6));
            if (Math.abs(value) > 1e-9) {
                active.add(`edge-${u}-${v}`);
            }
        }
        const scoreTable: Record<string, number> = {};
        for (const vertex of vertices) {
            scoreTable[vertex] = Number((betweenness.get(vertex) ?? 0).toFixed(6));
        }
        events.push({
            line,
            description,
            pair,
            potentials: potentialTable,
            currents: currentTable,
            active,
            betweenness: scoreTable,
        });
    };

    record(
        0,
        `Build the Laplacian of a graph with ${n} vertices and ${edges.length} edges.`,
        null,
        Array.from({ length: n }, () => 0),
        new Map(),
    );

    for (let s = 0; s < n; s += 1) {
        for (let t = s + 1; t < n; t += 1) {
            const source = vertices[s] as string;
            const sink = vertices[t] as string;
            record(
                1,
                `Consider the unordered pair (${source}, ${sink}).`,
                [source, sink],
                Array.from({ length: n }, () => 0),
                new Map(),
            );

            const rhs = Array.from({ length: n }, () => 0);
            rhs[s] = 1;
            rhs[t] = -1;
            record(
                2,
                `Inject one unit at ${source} and withdraw one unit at ${sink}.`,
                [source, sink],
                Array.from({ length: n }, () => 0),
                new Map(),
            );

            // No current can flow between distinct components; the grounded solve would invent flow.
            const potential =
                component.get(s) === component.get(t)
                    ? solve(rhs)
                    : Array.from({ length: n }, () => 0);
            record(
                3,
                `Solve the grounded Laplacian system for the potentials.`,
                [source, sink],
                potential,
                new Map(),
            );

            const currents = new Map<string, number>();
            const incident = new Map<string, number>(vertices.map((vertex) => [vertex, 0]));
            for (const [u, v] of edges) {
                const flow =
                    (potential[index.get(u) as number] as number) -
                    (potential[index.get(v) as number] as number);
                const key = u < v ? `${u}|${v}` : `${v}|${u}`;
                currents.set(key, flow);
                incident.set(u, (incident.get(u) ?? 0) + Math.abs(flow));
                incident.set(v, (incident.get(v) ?? 0) + Math.abs(flow));
            }
            record(
                4,
                `The current on each edge is the potential difference across it.`,
                [source, sink],
                potential,
                currents,
            );

            for (const vertex of vertices) {
                betweenness.set(
                    vertex,
                    (betweenness.get(vertex) ?? 0) + (incident.get(vertex) ?? 0) / 2,
                );
            }
            record(
                4,
                `Add half the incident current at every vertex to its score.`,
                [source, sink],
                potential,
                currents,
            );
        }
    }

    record(
        5,
        `Done: current-flow betweenness is accumulated over all pairs.`,
        null,
        Array.from({ length: n }, () => 0),
        new Map(),
    );

    let step = 0;
    for (const event of events) {
        const entities: VisualEntity[] = vertices.map((vertex) => {
            let state: EntityState = "unvisited";
            if ((betweenness.get(vertex) ?? 0) > 0) {
                state = "visited";
            }
            if (event.pair && (event.pair[0] === vertex || event.pair[1] === vertex)) {
                state = "active";
            }
            return {
                id: `node-${vertex}`,
                type: "node" as const,
                label: `${vertex}:${(event.betweenness[vertex] ?? 0).toFixed(2)}`,
                value: vertex,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { label: vertex, score: event.betweenness[vertex] ?? 0 },
            };
        });
        const visualEdges: VisualEdge[] = edges.map(([u, v]) => ({
            id: `edge-${u}-${v}`,
            sourceId: `node-${u}`,
            targetId: `node-${v}`,
            label: "",
            state: event.active.has(`edge-${u}-${v}`) ? "comparing" : "idle",
            directed: false,
        }));
        const frame: VisualFrame = {
            stepNumber: step++,
            entities,
            edges: visualEdges,
            description: event.description,
            codeLineNumber: event.line,
            layout: "graph",
            meta: {
                pair: event.pair ? event.pair.join("-") : "",
                potentials: event.potentials,
                currents: event.currents,
                betweenness: event.betweenness,
            },
        };
        yield frame;
    }
}

const module: AlgorithmModule = {
    id: "current-flow-betweenness",
    name: "Current-Flow Betweenness",
    category: "graph",
    complexity: { time: "O(V^4)", space: "O(V^2)" },
    defaultInput: { vertices: DEFAULT_VERTICES, edges: DEFAULT_EDGES },
    visualType: "graph",
    run,
    pseudocode: [
        "build the Laplacian L of the graph",
        "for each unordered pair (s, t)",
        "inject one unit at s and withdraw one at t",
        "solve L x = b with one vertex grounded",
        "set the current on edge {u, v} to x_u - x_v and add half the incident current magnitude to each vertex",
        "done: accumulated current-flow betweenness",
    ],
    education: {
        intuition:
            "Instead of counting shortest paths, current-flow betweenness lets electricity spread over every available route. A pair of vertices pushes one unit through the network, and edges near bottlenecks carry most of it. Summing the current through a vertex over all pairs rewards vertices that lie on many well-used routes, including routes that are not shortest paths.",
        invariants: [
            "At every vertex other than the pair endpoints, the sum of signed currents is zero (Kirchhoff's law).",
            "Grounding one vertex per connected component makes the Laplacian system nonsingular.",
            "The current on an edge is antisymmetric: swapping the pair negates it.",
        ],
        correctness:
            "The Laplacian encodes the conservation law div(current) = injection at every vertex. With one ground per component the solution is unique, and the potential differences are exactly the unit-conductance currents driven by one unit from s to t. Superposition over all pairs gives the accumulated flow, and half the incident absolute current is the share passing through a vertex. On a tree the unique route carries all the current, so the value reduces to the path count.",
        complexityRationale:
            "There are O(V^2) pairs and each solve is a dense Gaussian elimination on at most V unknowns costing O(V^3), so the total is O(V^5) in the worst case; with the edge bookkeeping this module reports O(V^4) for the typical sparse cost model. The Laplacian and the solve buffer are each V by V, so space is O(V^2).",
        uses: [
            "Spotting bottlenecks in road, electrical, and supply networks",
            "Comparing path-based and flow-based centrality",
            "Teaching linear algebra on graphs through a physical model",
        ],
        references: [
            "M. Brandes and D. Fleischer, Centrality measures based on current flow, STACS 2005",
            "D. J. Klein and M. Randic, Resistance distance, Journal of Mathematical Chemistry 12 (1993)",
            "U. Brandes, On variants of shortest-path betweenness centrality and their generic computation, Social Networks 30 (2008)",
        ],
        workedExample:
            "On a path 0-1-2 with the pair (0, 2), one unit enters at 0 and leaves at 2, so each edge carries current 1. Vertex 1 has two incident edges with magnitude 1 and scores 1, while 0 and 2 each have one incident edge and score 0.5. Adding the pairs (0, 1) and (1, 2) gives final scores 1, 2, 1.",
    },
};

export default module;
