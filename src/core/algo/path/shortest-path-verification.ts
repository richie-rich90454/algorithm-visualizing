/**
 * shortest-path-verification.ts – Shortest-Path Certificate Verification
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Given a graph, a source s, and claimed distances d, decide whether d is
 * really the shortest-path distance array. Three conditions are necessary and,
 * together with reachability, sufficient for nonnegative weights:
 *
 *   1. d[s] = 0.
 *   2. Feasibility: for every edge u→v of weight w, d[v] ≤ d[u] + w.
 *   3. Tightness: every v ≠ s with finite d has an incoming edge with
 *      d[v] = d[u] + w.
 *   4. The tight edges reach every finite-distance vertex from s.
 *
 * Condition 2 says no edge can improve a label. Condition 3 says every label is
 * justified by one predecessor. Condition 4 rules out a tight component that is
 * disconnected from the source. Together they certify optimality without
 * rerunning Dijkstra.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V + E)
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The edge or vertex under check is YELLOW (comparing).
 *   - Tight edges are GREEN (sorted); violated edges are RED (error).
 *   - Vertices reached through tight edges are CYAN (visited).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Any true Dijkstra distance array passes.
 *   - Lowering one label breaks a check.
 *   - A tight cycle unreachable from s is rejected.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";
import { makeGraphNodes, makeWeightedEdges } from "../graph/graph-util";

interface VerifyTask {
    graph?: Record<string, Array<[string, number]>>;
    source?: string;
    dist?: Record<string, number>;
}

/**
 * The certificate-verification generator.
 *
 * @param input `{ graph, source, dist }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as VerifyTask | null) ?? {};
    const graph: Record<string, Array<[string, number]>> = task.graph ?? {
        A: [
            ["B", 4],
            ["C", 2],
        ],
        B: [
            ["C", 1],
            ["D", 7],
        ],
        C: [["D", 2]],
        D: [],
    };
    const source = task.source ?? "A";
    const claimed: Record<string, number> = task.dist ?? { A: 0, B: 4, C: 2, D: 4 };

    const vertices = [
        ...new Set([
            ...Object.keys(graph),
            ...Object.values(graph).flatMap((neighbors) => neighbors.map(([v]) => v)),
            ...Object.keys(claimed),
        ]),
    ];
    const nodes = makeGraphNodes(vertices);
    const edges = makeWeightedEdges(graph);
    const dist = new Map<string, number>(
        vertices.map((vertex) => [vertex, claimed[vertex] ?? Infinity]),
    );

    const tightEdges = new Set<string>();
    const errorEdges = new Set<string>();
    const reached = new Set<string>();
    const violations: string[] = [];
    let currentEdge: string | null = null;
    let currentVertex: string | null = null;
    let step = 0;

    const snap = (message: string, line: number): VisualFrame => {
        const entities: VisualEntity[] = nodes.map((node) => {
            const label = node.id.replace("node-", "");
            const d = dist.get(label) ?? Infinity;
            const state: EntityState =
                label === currentVertex
                    ? "comparing"
                    : reached.has(label)
                      ? "visited"
                      : label === source
                        ? "sorted"
                        : "unvisited";
            return {
                ...node,
                label: `${label} d=${d === Infinity ? "∞" : d}`,
                state,
            };
        });
        const frameEdges: VisualEdge[] = edges.map((edge) => ({
            ...edge,
            state: errorEdges.has(edge.id)
                ? "error"
                : tightEdges.has(edge.id)
                  ? "sorted"
                  : edge.id === currentEdge
                    ? "comparing"
                    : "idle",
        }));
        const frame: VisualFrame = {
            stepNumber: step,
            entities,
            edges: frameEdges,
            description: message,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                violations: violations.length,
                tight: tightEdges.size,
                reached: reached.size,
                valid:
                    violations.length === 0 &&
                    reached.size ===
                        vertices.filter((v) => (dist.get(v) ?? Infinity) < Infinity).length,
            },
        };
        step += 1;
        return frame;
    };

    yield snap(`Verify claimed distances on ${vertices.length} vertices from source ${source}.`, 0);

    if ((dist.get(source) ?? Infinity) !== 0) {
        violations.push("source distance is not zero");
    }
    currentVertex = source;
    yield snap(
        (dist.get(source) ?? Infinity) === 0
            ? `Source check passes: d[${source}] = 0.`
            : `Source check fails: d[${source}] = ${dist.get(source)}.`,
        1,
    );

    // Feasibility: no edge can improve a label.
    for (const [u, neighbors] of Object.entries(graph)) {
        for (const [v, w] of neighbors) {
            const edgeId = `edge-${u}-${v}`;
            currentEdge = edgeId;
            currentVertex = v;
            const du = dist.get(u) ?? Infinity;
            const dv = dist.get(v) ?? Infinity;
            const ok = du === Infinity || dv <= du + w;
            if (!ok) {
                violations.push(`${u}→${v} improves ${v}`);
                errorEdges.add(edgeId);
            }
            yield snap(
                `${u}→${v} (w=${w}): d[${v}] = ${dv} ${ok ? "≤" : ">"} d[${u}] + w = ${du === Infinity ? "∞" : du + w}.`,
                2,
            );
        }
    }
    currentEdge = null;

    // Tightness: every finite label has a justifying incoming edge.
    for (const vertex of vertices) {
        if (vertex === source) {
            continue;
        }
        const dv = dist.get(vertex) ?? Infinity;
        if (dv === Infinity) {
            continue;
        }
        currentVertex = vertex;
        let tightId: string | null = null;
        for (const [u, neighbors] of Object.entries(graph)) {
            for (const [v, w] of neighbors) {
                if (v === vertex && (dist.get(u) ?? Infinity) + w === dv) {
                    tightId = `edge-${u}-${v}`;
                    break;
                }
            }
            if (tightId) break;
        }
        if (tightId) {
            tightEdges.add(tightId);
            yield snap(`${vertex} is justified by tight edge ${tightId.replace("edge-", "")}.`, 3);
        } else {
            violations.push(`${vertex} has no tight incoming edge`);
            yield snap(`${vertex} has no incoming tight edge – label is not justified.`, 3);
        }
    }
    currentVertex = null;

    // Reachability over tight edges from the source.
    reached.clear();
    reached.add(source);
    const queue: string[] = [source];
    for (let head = 0; head < queue.length; head += 1) {
        const u = queue[head] ?? source;
        for (const [v, w] of graph[u] ?? []) {
            if (reached.has(v)) {
                continue;
            }
            if ((dist.get(u) ?? Infinity) + w === (dist.get(v) ?? Infinity)) {
                reached.add(v);
                currentVertex = v;
                yield snap(`Tight edge ${u}→${v} carries reachability forward.`, 4);
                queue.push(v);
            }
        }
    }
    for (const vertex of vertices) {
        if ((dist.get(vertex) ?? Infinity) < Infinity && !reached.has(vertex)) {
            violations.push(`${vertex} is not reachable through tight edges`);
        }
    }

    currentVertex = null;
    const valid = violations.length === 0;
    yield snap(
        valid
            ? "All conditions hold: feasibility, tightness, and tight reachability."
            : `Certificate rejected: ${violations.join("; ")}.`,
        5,
    );
    yield snap(
        valid
            ? `Done: the claimed distances are a valid shortest-path certificate.`
            : `Done: the claimed distances are not shortest-path distances.`,
        6,
    );
}

/** The certificate-verification module, registered with the engine. */
const module: AlgorithmModule = {
    id: "shortest-path-verification",
    name: "Shortest-Path Verification",
    category: "shortest-path",
    complexity: { time: "O(V + E)", space: "O(V + E)" },
    defaultInput: {
        graph: {
            A: [
                ["B", 4],
                ["C", 2],
            ],
            B: [
                ["C", 1],
                ["D", 7],
            ],
            C: [["D", 2]],
            D: [],
        },
        source: "A",
        dist: { A: 0, B: 4, C: 2, D: 4 },
    },
    visualType: "graph",
    run,
    pseudocode: [
        "given a graph, a source s, and claimed distances d",
        "require d[s] = 0",
        "for every edge u→v of weight w: require d[v] ≤ d[u] + w",
        "for every v ≠ s: require a tight incoming edge d[v] = d[u] + w",
        "walk tight edges from s; every finite-distance vertex must be reached",
        "if all checks pass, d is a valid shortest-path certificate",
        "done: report valid or the first violated condition",
    ],
    education: {
        intuition:
            "A distance array is correct exactly when no edge can improve it and every value is backed by a predecessor. Those local conditions plus reachability from the source leave no room for a shorter path to hide.",
        invariants: [
            "Every checked edge satisfies d[v] ≤ d[u] + w unless it is recorded as a violation.",
            "Every tight edge satisfies d[v] = d[u] + w exactly.",
            "Reached vertices are connected to the source by a chain of tight edges.",
        ],
        correctness:
            "If d is the true distance array, all four conditions hold by definition. Conversely, feasibility implies by telescoping along any s-to-v path that its length is at least d[v] - d[s] = d[v], so d[v] is a lower bound on every s-to-v path. Tight reachability exhibits an actual path of length exactly d[v] for every finite label, so the lower bound is attained and d is exact. A tight component disconnected from s would satisfy the local checks without being attained, which is why reachability is required.",
        complexityRationale:
            "Each edge is examined once for feasibility and once while building tight reachability, and each vertex once for tightness, all linear. The graph, distance map, and three sets use O(V + E) space.",
        uses: [
            "Checking a distributed or cached shortest-path result",
            "Debugging distance labels in routing protocols",
            "Teaching optimality conditions and certificates",
        ],
        references: [
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, Chapter 24",
            "Sedgewick and Wayne, Algorithms, shortest paths chapter",
        ],
        workedExample:
            "With distances A=0, B=4, C=2, D=4, every edge satisfies d[v] ≤ d[u]+w: A→B gives 4 ≤ 4, B→D gives 4 ≤ 11, C→D gives 4 ≤ 4. B, C, D each have a tight incoming edge, and tight edges A→B, A→C, C→D reach all of them. Raising D to 5 keeps feasibility but leaves D without a tight incoming edge, so the certificate fails.",
    },
};

export default module;
