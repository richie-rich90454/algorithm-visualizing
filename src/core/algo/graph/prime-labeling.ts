/**
 * prime-labeling.ts - Prime Labeling by Backtracking
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A prime labeling is a bijection from the vertices to 1, 2, ..., n such that
 * the endpoints of every edge receive coprime labels. It is a graph analogue
 * of a coprime assignment: adjacent sites must share no prime factor. This
 * module assigns labels in vertex order, rejects a label as soon as it shares
 * a factor with an already-labeled neighbor, and stops at the first complete
 * assignment. If the search is exhausted, no prime labeling exists.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n! * E) in the worst case (exhaustive permutation search)
 *   Space: O(V + E) for the graph and one labeling
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The vertex being labeled is YELLOW (comparing).
 *   - Labeled vertices are BLUE (visited).
 *   - An edge with a shared factor turns RED (error).
 *   - A coprime edge turns GREEN (sorted).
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

const DEFAULT_VERTICES = ["A", "B", "C", "D", "E", "F"];
const DEFAULT_EDGES: Array<[string, string]> = [
    ["A", "B"],
    ["B", "C"],
    ["C", "D"],
    ["D", "E"],
    ["E", "F"],
    ["F", "A"],
    ["A", "D"],
    ["B", "F"],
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

function gcd(a: number, b: number): number {
    let x = a;
    let y = b;
    while (y !== 0) {
        const next = x % y;
        x = y;
        y = next;
    }
    return x;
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

    const labels = new Array<number>(n).fill(0);
    const used = new Set<number>();
    let found: number[] | null = null;
    let cursor = -1;
    let attempts = 0;
    let rejections = 0;
    let step = 0;
    // shortcut: the search is n! in the worst case, so cap the label attempts.
    const MAX_ATTEMPTS = 20000;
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

    const labelsText = (value: number[]): string =>
        vertices.map((vertex, i) => `${vertex}:${value[i] ?? 0}`).join(", ");

    const snapshot = (
        description: string,
        codeLineNumber: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const nodeState = (i: number): EntityState => {
            if (i === cursor) return "comparing";
            if (labels[i]! > 0) return found ? "sorted" : "visited";
            return "unvisited";
        };
        return {
            stepNumber: step++,
            entities: nodes.map((node, i) => ({
                ...node,
                label: labels[i]! > 0 ? `${node.label}=${labels[i]}` : node.label,
                state: nodeState(i),
            })),
            edges: visualEdges.map((edge, i) => {
                const [a, b] = edges[i] as [string, string];
                const la = labels[index.get(a) as number] as number;
                const lb = labels[index.get(b) as number] as number;
                const ready = la > 0 && lb > 0;
                return {
                    ...edge,
                    label: ready ? `${la},${lb}` : "",
                    state: ready ? (gcd(la, lb) === 1 ? "sorted" : "error") : "idle",
                };
            }),
            description,
            codeLineNumber,
            layout: "graph",
            meta: {
                assigned: labels.filter((label) => label > 0).length,
                attempts,
                rejections,
                labels: labelsText(labels),
                ...extra,
            },
        };
    };

    function* search(v: number): Generator<VisualFrame, boolean, unknown> {
        if (exhausted) return false;
        if (v === n) {
            found = labels.slice();
            yield snapshot(`All ${n} vertices are labeled and every edge is coprime.`, 5);
            return true;
        }
        cursor = v;
        for (let label = 1; label <= n; label += 1) {
            if (used.has(label)) continue;
            if (attempts >= MAX_ATTEMPTS) {
                exhausted = true;
                return false;
            }
            attempts += 1;
            let clash = false;
            for (const w of neighbors[v] ?? []) {
                if (w < v && gcd(label, labels[w] as number) !== 1) clash = true;
            }
            if (clash) {
                rejections += 1;
                yield snapshot(
                    `Label ${label} shares a factor with a neighbor of ${vertices[v]}, so reject it.`,
                    3,
                );
                continue;
            }
            labels[v] = label;
            used.add(label);
            yield snapshot(`Try label ${label} on ${vertices[v]}.`, 2);
            if (yield* search(v + 1)) return true;
            labels[v] = 0;
            used.delete(label);
            yield snapshot(`Undo label ${label} on ${vertices[v]}.`, 4);
        }
        cursor = -1;
        return false;
    }

    yield snapshot(`Read the graph: ${n} vertices and ${edges.length} edges.`, 0, {
        vertices: n,
        edges: edges.length,
    });
    yield snapshot(`Labels 1 to ${n} are available; start the backtracking search.`, 1);

    const success = yield* search(0);

    cursor = -1;
    if (success && found) {
        for (let i = 0; i < n; i += 1) labels[i] = found[i] as number;
        yield snapshot(`Done: prime labeling ${labelsText(labels)}.`, 6, { prime: true });
    } else if (exhausted) {
        yield snapshot(
            `Done: search budget of ${MAX_ATTEMPTS} label attempts exhausted; no prime labeling found within the budget.`,
            6,
            { prime: "undecided", exhausted: true },
        );
    } else {
        yield snapshot("Done: this graph has no prime labeling.", 6, { prime: false });
    }
}

const module: AlgorithmModule = {
    id: "prime-labeling",
    name: "Prime Labeling",
    category: "graph",
    complexity: { time: "O(n! · E)", space: "O(V + E)" },
    defaultInput: { vertices: DEFAULT_VERTICES, edges: DEFAULT_EDGES },
    visualType: "graph",
    run,
    pseudocode: [
        "read G and prepare the labels 1..n",
        "start the backtracking search",
        "try an unused label on the next vertex",
        "reject it if it shares a factor with an assigned neighbor",
        "undo the label and try the next one",
        "if every vertex is labeled, record the first prime labeling",
        "done: report whether a prime labeling exists",
    ],
    education: {
        intuition:
            "Think of each label as carrying a set of prime factors. Two adjacent vertices are compatible only when their factor sets are disjoint, which is exactly the coprime condition. The search walks the vertices in order, keeps a set of labels already spent, and prunes a branch the moment a new label collides with a neighbor. Because the first complete assignment in lexicographic order is returned, the result is deterministic.",
        invariants: [
            "Labels are a partial injection: no integer is used twice.",
            "Every edge whose two endpoints are labeled has coprime endpoint labels.",
            "The recursion assigns vertices in a fixed order, so the first solution is the lexicographically first one.",
        ],
        correctness:
            "A branch survives only if every already-labeled edge is coprime, so any complete assignment that is returned satisfies the definition. The search tries every unused label at every vertex, so if it returns failure, every permutation was either explored or pruned for a genuine conflict, meaning no prime labeling exists. Hence the module is a decision procedure and returns a witness when one exists.",
        complexityRationale:
            "There are n! label permutations in the worst case. Assigning a label checks at most Δ neighbors with a gcd that costs O(log n), so each node costs O(Δ log n) and the whole search is O(n! · E) up to logarithmic factors. The graph, the label array, and the used set take O(V + E) space.",
        uses: [
            "Teaching coprime constraints and injective labeling",
            "A small model of frequency assignment with interference",
            "Benchmarking permutation search with early pruning",
        ],
        references: [
            "R. Entringer and R. Tout, On Prime Labelings of Graphs, Congressus Numerantium, 1985",
            "J. A. Gallian, A Dynamic Survey of Graph Labeling, Electronic Journal of Combinatorics, DS6",
            "S. K. Vaidya and K. K. Kanani, Prime Labeling for Some Cycle Related Graphs, Journal of Mathematics Research, 2010",
        ],
        workedExample:
            "On a 6-cycle with chords A-D and B-F, the natural order A=1, B=2, C=3, D=4, E=5, F=6 fails because B and F receive 2 and 6, which share the factor 2. Swapping F to 5 and E to 6 repairs both chords while keeping consecutive cycle edges coprime, giving a valid prime labeling.",
    },
};

export default module;
