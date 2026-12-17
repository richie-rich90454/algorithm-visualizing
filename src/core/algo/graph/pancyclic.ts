/**
 * pancyclic.ts - Pancyclicity Check by Cycle-Length Search
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A graph is pancyclic when it contains a cycle of every length from 3 to n.
 * This module searches each length in turn with a depth-first walk that only
 * visits vertices larger than the start, so every cycle is discovered from its
 * smallest vertex and no rotation is repeated. The first cycle of each length
 * is recorded. If some length has no cycle, the graph is not pancyclic and the
 * missing length is reported.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n * 2^n * (V + E)) in the worst case (simple paths per length)
 *   Space: O(V + E) for the graph and the current path
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The start vertex is YELLOW (pivot).
 *   - Vertices on the current path are BLUE (path).
 *   - The closing edge of a found cycle turns GREEN (sorted).
 *   - A length with no cycle is reported in RED (error) prose.
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

interface GraphTask {
    vertices?: Array<string | number>;
    edges?: Array<[string | number, string | number]>;
}

const DEFAULT_VERTICES = ["A", "B", "C", "D", "E"];
const DEFAULT_EDGES: Array<[string, string]> = [
    ["A", "B"],
    ["B", "C"],
    ["C", "D"],
    ["D", "E"],
    ["E", "A"],
    ["A", "C"],
];

function normalize(input: unknown): { vertices: string[]; edges: Array<[string, string]> } {
    const task = (input as GraphTask | null) ?? {};
    const labels = new Set<string>();
    for (const value of task.vertices ?? DEFAULT_VERTICES) labels.add(String(value));
    for (const [a, b] of task.edges ?? DEFAULT_EDGES) {
        labels.add(String(a));
        labels.add(String(b));
    }
    const vertices = [...labels].sort();
    const present = new Set(vertices);
    const seen = new Set<string>();
    const edges: Array<[string, string]> = [];
    for (const [a, b] of task.edges ?? DEFAULT_EDGES) {
        const u = String(a);
        const v = String(b);
        if (u === v || !present.has(u) || !present.has(v)) continue;
        const key = u < v ? `${u}|${v}` : `${v}|${u}`;
        if (seen.has(key)) continue;
        seen.add(key);
        edges.push([u, v]);
    }
    return { vertices, edges };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { vertices, edges } = normalize(input);
    const n = vertices.length;
    const index = new Map(vertices.map((vertex, i) => [vertex, i]));
    const neighbors: number[][] = vertices.map(() => []);
    for (const [u, v] of edges) {
        const a = index.get(u) as number;
        const b = index.get(v) as number;
        neighbors[a]?.push(b);
        neighbors[b]?.push(a);
    }
    neighbors.forEach((list) => list.sort((a, b) => a - b));

    const path: number[] = [];
    const onPath = new Set<number>();
    const found = new Map<number, number[]>();
    let missing = -1;
    let length = 0;
    let start = -1;
    let step = 0;
    // shortcut: the path search is exponential, so cap the work; the default
    // input finishes far below the limit.
    const MAX_WORK = 20000;
    let work = 0;
    let exhausted = false;

    const nodes: VisualEntity[] = vertices.map((label) => ({
        id: `node-${label}`,
        type: "node",
        label,
        value: label,
        state: "unvisited",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { label },
    }));
    const visualEdges: VisualEdge[] = edges.map(([u, v]) => ({
        id: `edge-${u}-${v}`,
        sourceId: `node-${u}`,
        targetId: `node-${v}`,
        label: "",
        state: "idle",
        directed: false,
    }));

    const snapshot = (
        description: string,
        codeLineNumber: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const cycle = found.get(length) ?? null;
        const cycleEdges = new Set<string>();
        if (cycle) {
            for (let i = 0; i < cycle.length; i += 1) {
                const a = cycle[i] as number;
                const b = cycle[(i + 1) % cycle.length] as number;
                cycleEdges.add(a < b ? `${a}-${b}` : `${b}-${a}`);
            }
        }
        const pathEdges = new Set<string>();
        for (let i = 0; i + 1 < path.length; i += 1) {
            const a = path[i] as number;
            const b = path[i + 1] as number;
            pathEdges.add(a < b ? `${a}-${b}` : `${b}-${a}`);
        }
        const nodeState = (i: number): EntityState => {
            if (cycle?.includes(i)) return "sorted";
            if (i === start) return "pivot";
            if (onPath.has(i)) return "path";
            return "unvisited";
        };
        return {
            stepNumber: step++,
            entities: nodes.map((node, i) => ({ ...node, state: nodeState(i) })),
            edges: visualEdges.map((edge, i) => {
                const [u, v] = edges[i] as [string, string];
                const a = index.get(u) as number;
                const b = index.get(v) as number;
                const key = a < b ? `${a}-${b}` : `${b}-${a}`;
                return {
                    ...edge,
                    state: cycleEdges.has(key) ? "sorted" : pathEdges.has(key) ? "path" : "idle",
                };
            }),
            description,
            codeLineNumber,
            layout: "graph",
            meta: {
                length,
                cycle: cycle ? cycle.map((i) => vertices[i]).join("-") : "",
                found: [...found.keys()].join(","),
                missing,
                ...extra,
            },
        };
    };

    yield snapshot(`Read the graph: ${n} vertices and ${edges.length} edges.`, 0, {
        vertices: n,
        edges: edges.length,
    });

    for (let L = 3; L <= n; L += 1) {
        length = L;
        yield snapshot(`Look for a cycle of length ${L}.`, 1);
        let cycle: number[] | null = null;
        for (let s = 0; s < n && !cycle; s += 1) {
            if (n - s < L) break;
            start = s;
            path.length = 0;
            onPath.clear();
            path.push(s);
            onPath.add(s);
            yield snapshot(`Start from ${vertices[s]} and only use larger vertices.`, 2);

            function* extend(): Generator<VisualFrame, boolean, unknown> {
                if (work >= MAX_WORK) {
                    exhausted = true;
                    return false;
                }
                work += 1;
                const last = path[path.length - 1] as number;
                if (path.length === L) {
                    const closes = (neighbors[last] ?? []).includes(s);
                    yield snapshot(
                        closes
                            ? `Path ${path.map((i) => vertices[i]).join("-")} closes back to ${vertices[s]}.`
                            : `Path ${path.map((i) => vertices[i]).join("-")} cannot close to ${vertices[s]}.`,
                        4,
                    );
                    return closes;
                }
                for (const w of neighbors[last] ?? []) {
                    if (w <= s || onPath.has(w)) continue;
                    path.push(w);
                    onPath.add(w);
                    yield snapshot(`Extend the path with ${vertices[w]}.`, 3);
                    if (yield* extend()) return true;
                    onPath.delete(w);
                    path.pop();
                }
                return false;
            }

            if (yield* extend()) {
                cycle = path.slice();
                found.set(L, cycle);
                yield snapshot(
                    `Record the ${L}-cycle ${cycle.map((i) => vertices[i]).join("-")}.`,
                    5,
                );
            }
        }
        if (!cycle) {
            if (exhausted) {
                yield snapshot(
                    `Search budget exhausted while looking for a ${L}-cycle; pancyclicity is undecided.`,
                    5,
                );
                break;
            }
            missing = L;
            yield snapshot(`No cycle of length ${L} exists, so G is not pancyclic.`, 5);
            break;
        }
    }

    start = -1;
    path.length = 0;
    onPath.clear();
    if (exhausted) {
        yield snapshot(`Done: search budget exhausted before deciding pancyclicity.`, 6);
    } else if (missing < 0) {
        yield snapshot(
            `Done: G is pancyclic with cycles of lengths ${[...found.keys()].join(", ")}.`,
            6,
        );
    } else {
        yield snapshot(`Done: G is not pancyclic because no ${missing}-cycle exists.`, 6);
    }
}

const module: AlgorithmModule = {
    id: "pancyclic",
    name: "Pancyclicity Check",
    category: "graph",
    complexity: { time: "O(n · 2^n · (V + E))", space: "O(V + E)" },
    defaultInput: { vertices: DEFAULT_VERTICES, edges: DEFAULT_EDGES },
    visualType: "graph",
    run,
    pseudocode: [
        "read G and set n = |V|",
        "for L = 3 to n:",
        "  start a depth-first search from the smallest vertex",
        "  extend the path with an unvisited neighbor",
        "  when the path has L vertices, test whether it closes to the start",
        "  if it closes, record the cycle; if the search is exhausted, report L as missing",
        "done: report whether G is pancyclic with one cycle per length",
    ],
    education: {
        intuition:
            "A graph is pancyclic when one cycle exists at every possible length, so the natural algorithm is to look for each length separately. Fixing the smallest vertex of a cycle as the start removes rotational duplicates: any cycle has exactly one smallest vertex, and the walk only ever moves to larger ones. A depth-first path that reaches the target length and touches the start again is a witness.",
        invariants: [
            "Every vertex on the current path is distinct.",
            "Every vertex on the path is larger than the start vertex.",
            "A cycle is recorded at length L only when the path has L vertices and its last vertex is adjacent to the start.",
        ],
        correctness:
            "Suppose a cycle of length L exists and let s be its smallest vertex. Starting at s, the walk can follow the cycle in order because all other cycle vertices exceed s and none repeats, so the search finds a closing path. Conversely, any closing path of L distinct vertices plus the closing edge is a simple L-cycle. Hence each length is decided correctly, and the graph is pancyclic exactly when every length succeeds.",
        complexityRationale:
            "For a fixed length, the search enumerates simple paths, at most 2^n in a graph of n vertices, and each extension scans a neighbor list of size at most Δ. Summing over n lengths gives O(n · 2^n · (V + E)) in the worst case. The graph, the path, and the visited set are the only state, so space is O(V + E).",
        uses: [
            "Teaching the hierarchy between Hamiltonian, pancyclic, and general graphs",
            "Validating pancyclicity of small generated graphs",
            "A worked example of rotation-free cycle enumeration",
        ],
        references: [
            "J. A. Bondy, Pancyclic Graphs I, Journal of Combinatorial Theory Series B, 1971",
            "R. E. L. Aldred, B. Jackson, and M. D. Plummer, Pancyclic Graphs, Journal of Graph Theory, 2002",
            "D. B. West, Introduction to Graph Theory, Prentice Hall, 2001",
        ],
        workedExample:
            "On the 5-cycle A-B-C-D-E-A with the chord A-C, the triangle A-B-C appears at length 3, the 4-cycle A-C-D-E appears at length 4, and the rim A-B-C-D-E appears at length 5. Every length from 3 to 5 is present, so the graph is pancyclic.",
    },
};

export default module;
