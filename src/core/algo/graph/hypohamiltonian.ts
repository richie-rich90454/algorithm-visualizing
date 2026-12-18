/**
 * hypohamiltonian.ts - Hypohamiltonian Graph Test
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A graph is hypohamiltonian when it has no Hamiltonian cycle, yet removing
 * any single vertex leaves a graph that does. The Petersen graph is the
 * smallest example and is the default input here. The module runs a
 * backtracking Hamiltonian-cycle search on the whole graph first, then on every
 * one-vertex deletion. A vertex deletion that fails rules the graph out, and
 * surviving all deletions certifies it.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O((V + 1) * V! ) in the worst case (Hamiltonian search per deletion)
 *   Space: O(V + E) for the graph and the current path
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The current path is YELLOW (path), and the current vertex is YELLOW (comparing).
 *   - The deleted vertex is dimmed (unvisited).
 *   - A found Hamiltonian cycle turns GREEN (sorted).
 *   - A failed deletion is described in RED (error) prose.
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

const DEFAULT_VERTICES = ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J"];
const DEFAULT_EDGES: Array<[string, string]> = [
    ["A", "B"],
    ["B", "C"],
    ["C", "D"],
    ["D", "E"],
    ["E", "A"],
    ["A", "F"],
    ["B", "G"],
    ["C", "H"],
    ["D", "I"],
    ["E", "J"],
    ["F", "H"],
    ["H", "J"],
    ["J", "G"],
    ["G", "I"],
    ["I", "F"],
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

    const active = new Array<boolean>(n).fill(true);
    const path: number[] = [];
    const onPath = new Set<number>();
    const cycle = new Set<string>();
    const cycleVertices = new Set<number>();
    let deleted = -1;
    let cursor = -1;
    let hamiltonian = false;
    let step = 0;
    let reason = "";
    let verdict: "pending" | "hypohamiltonian" | "not" = "pending";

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

    const activeCount = (): number => active.filter(Boolean).length;

    const MAX_VERTICES = 11;

    const snapshot = (
        description: string,
        codeLineNumber: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const pathEdges = new Set<string>();
        for (let i = 0; i + 1 < path.length; i += 1) {
            const a = path[i] as number;
            const b = path[i + 1] as number;
            pathEdges.add(a < b ? `${a}-${b}` : `${b}-${a}`);
        }
        const nodeState = (i: number): EntityState => {
            if (!active[i]) return "unvisited";
            if (cycleVertices.has(i)) return "sorted";
            if (i === cursor) return "comparing";
            if (onPath.has(i)) return "path";
            return "unvisited";
        };
        return {
            stepNumber: step++,
            entities: nodes.map((node, i) => ({
                ...node,
                label: active[i] ? node.label : `${node.label} (deleted)`,
                state: nodeState(i),
            })),
            edges: visualEdges.map((edge, i) => {
                const [u, v] = edges[i] as [string, string];
                const a = index.get(u) as number;
                const b = index.get(v) as number;
                const key = a < b ? `${a}-${b}` : `${b}-${a}`;
                return {
                    ...edge,
                    state: cycle.has(key) ? "sorted" : pathEdges.has(key) ? "path" : "idle",
                };
            }),
            description,
            codeLineNumber,
            layout: "graph",
            meta: {
                deleted: deleted < 0 ? "" : vertices[deleted],
                pathLength: path.length,
                hamiltonian,
                hypohamiltonian: verdict === "hypohamiltonian",
                ...extra,
            },
        };
    };

    function* search(
        activeCountValue: number,
        start: number,
    ): Generator<VisualFrame, boolean, unknown> {
        const last = path[path.length - 1] as number;
        if (path.length === activeCountValue) {
            const closes = (neighbors[last] ?? []).includes(start);
            if (closes) {
                hamiltonian = true;
                for (let i = 0; i < path.length; i += 1) {
                    const a = path[i] as number;
                    const b = path[(i + 1) % path.length] as number;
                    cycle.add(a < b ? `${a}-${b}` : `${b}-${a}`);
                    cycleVertices.add(a);
                }
                yield snapshot(
                    `Hamiltonian cycle found: ${path.map((i) => vertices[i]).join("-")}-${vertices[start]}.`,
                    5,
                );
                return true;
            }
            yield snapshot(
                `The path covers every remaining vertex but does not close to ${vertices[start]}.`,
                5,
            );
            return false;
        }
        for (const w of neighbors[last] ?? []) {
            if (!active[w] || onPath.has(w)) continue;
            path.push(w);
            onPath.add(w);
            cursor = w;
            yield snapshot(`Extend the path with ${vertices[w]} (${path.length} vertices).`, 4);
            if (yield* search(activeCountValue, start)) return true;
            onPath.delete(w);
            path.pop();
        }
        return false;
    }

    function* testCurrent(): Generator<VisualFrame, boolean, unknown> {
        const count = activeCount();
        path.length = 0;
        onPath.clear();
        cycle.clear();
        cycleVertices.clear();
        const start = active.findIndex(Boolean);
        if (start < 0 || count < 3) {
            yield snapshot("Fewer than three vertices remain, so no cycle can exist.", 5);
            return false;
        }
        path.push(start);
        onPath.add(start);
        cursor = start;
        yield snapshot(
            `Search from ${vertices[start]} over ${count} active vertices.`,
            deleted < 0 ? 1 : 3,
        );
        return yield* search(count, start);
    }

    yield snapshot(`Read the graph: ${n} vertices and ${edges.length} edges.`, 0, {
        vertices: n,
        edges: edges.length,
    });

    if (n > MAX_VERTICES) {
        yield snapshot(
            `Input has ${n} vertices; the exact Hamiltonian search is capped at ${MAX_VERTICES}, so hypohamiltonicity is undecided.`,
            0,
            { hypohamiltonian: "undecided", capped: true },
        );
        return;
    }

    const whole = yield* testCurrent();
    if (whole) {
        reason = "G itself has a Hamiltonian cycle";
        yield snapshot("G has a Hamiltonian cycle, so it cannot be hypohamiltonian.", 5);
    } else {
        yield snapshot("G has no Hamiltonian cycle, which is the first requirement.", 5);
        for (let v = 0; v < n; v += 1) {
            deleted = v;
            active[v] = false;
            path.length = 0;
            onPath.clear();
            cycle.clear();
            cycleVertices.clear();
            cursor = -1;
            yield snapshot(`Delete ${vertices[v]} and test G - ${vertices[v]}.`, 2);
            yield snapshot(`Start the search on the ${n - 1} remaining vertices.`, 3);
            const ok = yield* testCurrent();
            if (!ok) {
                reason = `G - ${vertices[v]} has no Hamiltonian cycle`;
                yield snapshot(
                    `G - ${vertices[v]} is not Hamiltonian, so G is not hypohamiltonian.`,
                    5,
                );
                active[v] = true;
                break;
            }
            active[v] = true;
        }
    }

    deleted = -1;
    path.length = 0;
    onPath.clear();
    cursor = -1;
    hamiltonian = false;
    if (reason === "") {
        verdict = "hypohamiltonian";
        yield snapshot("Done: G is hypohamiltonian; every vertex deletion is Hamiltonian.", 6, {
            hypohamiltonian: true,
        });
    } else {
        verdict = "not";
        yield snapshot(`Done: G is not hypohamiltonian because ${reason}.`, 6, {
            hypohamiltonian: false,
        });
    }
}

const module: AlgorithmModule = {
    id: "hypohamiltonian",
    name: "Hypohamiltonian Graph Test",
    category: "graph",
    complexity: { time: "O((V + 1) · V!)", space: "O(V + E)" },
    defaultInput: { vertices: DEFAULT_VERTICES, edges: DEFAULT_EDGES },
    visualType: "graph",
    run,
    pseudocode: [
        "read G and choose a start vertex",
        "search G for a Hamiltonian cycle; if one exists, G is not hypohamiltonian",
        "for each vertex v:",
        "  delete v and search G - v for a Hamiltonian cycle",
        "  extend the path with an unvisited neighbor",
        "  if the path closes, record the cycle; if it is exhausted, note that none exists",
        "done: report whether G is hypohamiltonian",
    ],
    education: {
        intuition:
            "A hypohamiltonian graph is stubborn: it refuses a tour through all vertices, but the moment any single vertex is removed a tour appears. That combination makes it a useful source of counterexamples, since it looks almost Hamiltonian from every angle. The test is direct: run a Hamiltonian search on G, then on each G - v, and require the first to fail while all the others succeed.",
        invariants: [
            "The path always consists of distinct active vertices.",
            "A deletion is undone before the next vertex is tested.",
            "A recorded cycle is a closed walk through every active vertex exactly once.",
        ],
        correctness:
            "The backtracking search returns true exactly when a Hamiltonian cycle exists, because it tries every simple path extension and closes only at the start with all active vertices used. The whole-graph search must fail for G to be hypohamiltonian, and each deletion search must succeed. If any deletion fails the module reports G as not hypohamiltonian. When all checks pass, the definition is satisfied exactly.",
        complexityRationale:
            "A Hamiltonian search enumerates simple paths, which is O(V!) in the worst case, and it is run once for G and once per deleted vertex, giving O((V + 1) · V!). Each extension scans at most Δ neighbors. The graph, the path, and the visited set are the only state, so space is O(V + E).",
        uses: [
            "Generating hard instances for traveling-salesman solvers",
            "Teaching the difference between Hamiltonian and hypohamiltonian graphs",
            "Providing counterexamples in matching and cycle-cover theory",
        ],
        references: [
            "V. Chvatal, Flip-Flops in Hypohamiltonian Graphs, Canadian Mathematical Bulletin, 1973",
            "J. A. Bondy and U. S. R. Murty, Graph Theory with Applications, Elsevier, 1976",
            "M. D. Plummer, On n-Extendable Graphs, Discrete Mathematics, 1980",
        ],
        workedExample:
            "The Petersen graph has 10 vertices and no Hamiltonian cycle, which a complete search confirms. Deleting any one vertex leaves a 9-vertex graph with a cycle through all of them, for example deleting A leaves B-C-D-E-J-H-F-I-G-B along the rim and spokes. Hence the Petersen graph is hypohamiltonian.",
    },
};

export default module;
