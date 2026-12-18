/**
 * cover-time.ts - Expected Cover Time
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The cover time is the expected number of steps a simple random walk needs
 * before it has visited every vertex. Track the set S of visited vertices and
 * the current vertex v: from (S, v) one step moves to a uniformly random
 * neighbor w, and the visited set becomes S union {w}. The expected remaining
 * time h(S, v) satisfies a linear equation for every v in S, and the subsets
 * are solved from the full set down to singletons. The cover time from a start
 * s is then h({s}, s).
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^V * V^3) - one V-by-V solve for each of the 2^V subsets
 *   Space: O(2^V * V) for the stored expected times
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Vertices in the current subset are ORANGE and show their h value.
 *   - The vertex whose equation is highlighted is PINK.
 *   - The final frame labels every vertex with its cover time from there.
 */
import type { AlgorithmModule, EntityState, MetaValue, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

interface Input {
    edges?: Array<[string, string]>;
    start?: string;
}

const FALLBACK: Array<[string, string]> = [
    ["A", "B"],
    ["B", "C"],
    ["C", "D"],
    ["D", "E"],
    ["B", "D"],
];

/** Solve a dense linear system A x = b with partial pivoting. */
function solve(matrix: number[][], rhs: number[]): number[] {
    const n = matrix.length;
    const a = matrix.map((row, i) => [...row, rhs[i] ?? 0]);
    for (let col = 0; col < n; col += 1) {
        let pivot = col;
        for (let row = col + 1; row < n; row += 1) {
            if (Math.abs(a[row]?.[col] ?? 0) > Math.abs(a[pivot]?.[col] ?? 0)) pivot = row;
        }
        if (Math.abs(a[pivot]?.[col] ?? 0) < 1e-12) continue;
        if (pivot !== col) {
            const swap = a[pivot] as number[];
            a[pivot] = a[col] as number[];
            a[col] = swap;
        }
        const diagonal = a[col]?.[col] ?? 1;
        for (let row = col + 1; row < n; row += 1) {
            const factor = (a[row]?.[col] ?? 0) / diagonal;
            for (let j = col; j <= n; j += 1) {
                (a[row] as number[])[j] = (a[row]?.[j] ?? 0) - factor * (a[col]?.[j] ?? 0);
            }
        }
    }
    const x = new Array<number>(n).fill(0);
    for (let row = n - 1; row >= 0; row -= 1) {
        let value = a[row]?.[n] ?? 0;
        for (let col = row + 1; col < n; col += 1) {
            value -= (a[row]?.[col] ?? 0) * (x[col] ?? 0);
        }
        const diagonal = a[row]?.[row] ?? 1;
        x[row] = Math.abs(diagonal) < 1e-12 ? 0 : value / diagonal;
    }
    return x;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Input | null) ?? {};
    const rawEdges = Array.isArray(task.edges) && task.edges.length > 0 ? task.edges : FALLBACK;
    const pairs: Array<[string, string]> = [];
    const seen = new Set<string>();
    for (const entry of rawEdges) {
        if (!Array.isArray(entry) || typeof entry[0] !== "string" || typeof entry[1] !== "string")
            continue;
        const [a, b] = entry;
        if (a === b) continue;
        const key = [a, b].sort().join("|");
        if (seen.has(key)) continue;
        seen.add(key);
        pairs.push([a, b]);
    }
    const labels = [...new Set(pairs.flatMap(([a, b]) => [a, b]))].sort();
    if (labels.length === 0) labels.push("A");
    const index = new Map(labels.map((label, i) => [label, i]));
    const n = labels.length;
    const adjacency: number[][] = Array.from({ length: n }, () => []);
    const simpleAdjacency: Record<string, string[]> = {};
    for (const label of labels) simpleAdjacency[label] = [];
    for (const [a, b] of pairs) {
        const i = index.get(a) ?? 0;
        const j = index.get(b) ?? 0;
        adjacency[i]?.push(j);
        adjacency[j]?.push(i);
        simpleAdjacency[a]?.push(b);
        simpleAdjacency[b]?.push(a);
    }
    const degree = adjacency.map((neighbors) => Math.max(1, neighbors.length));
    const startLabel =
        typeof task.start === "string" && index.has(task.start)
            ? task.start
            : (labels[0] as string);
    const start = index.get(startLabel) ?? 0;

    const reachable = new Set<number>([start]);
    const queue = [start];
    while (queue.length > 0) {
        const v = queue.shift() as number;
        for (const w of adjacency[v] ?? []) {
            if (!reachable.has(w)) {
                reachable.add(w);
                queue.push(w);
            }
        }
    }
    let reachableMask = 0;
    for (const v of reachable) reachableMask |= 1 << v;

    const nodes = makeGraphNodes(labels);
    const edges = makeGraphEdges(simpleAdjacency);
    for (const edge of edges) edge.directed = false;
    const nodeById = new Map(nodes.map((node) => [node.id, node]));

    let step = 0;
    const snap = (
        description: string,
        line: number,
        values: Map<number, number>,
        active: number | null,
        meta: Record<string, MetaValue>,
        done = false,
    ): VisualFrame => {
        for (const node of nodes) {
            const vertex = index.get(node.id.replace("node-", "")) ?? -1;
            node.state = done ? "sorted" : values.has(vertex) ? "visited" : "unvisited";
            node.label = values.has(vertex)
                ? (values.get(vertex) as number).toFixed(3)
                : (labels[vertex] ?? "");
            if (active !== null && vertex === active) node.state = "highlight";
        }
        for (const edge of edges) edge.state = "idle";
        const frame: VisualFrame = {
            stepNumber: step,
            entities: nodes.map((node) => ({ ...node })),
            edges: edges.map((edge) => ({ ...edge })),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta,
        };
        step += 1;
        return frame;
    };

    yield snap(
        `Read ${pairs.length} edge(s); the walk starts at ${startLabel}.`,
        0,
        new Map(),
        null,
        {
            vertices: n,
            start: startLabel,
            reachable: reachable.size,
        },
    );
    yield snap(
        "Define h(S, v) as the expected steps to visit every reachable vertex when S is visited and the walk sits at v.",
        1,
        new Map(),
        null,
        { reachable: reachable.size },
    );

    const MAX_VERTICES = 13;
    if (n > MAX_VERTICES) {
        yield snap(
            `Input has ${n} vertices; the exact 2^V cover-time computation is capped at ${MAX_VERTICES}.`,
            5,
            new Map(),
            null,
            { capped: true, vertices: n },
            true,
        );
        return;
    }

    const h = new Map<string, number>();
    const valuesForMask = (mask: number): Map<number, number> => {
        const values = new Map<number, number>();
        for (let v = 0; v < n; v += 1) {
            if (mask & (1 << v)) values.set(v, h.get(`${mask}:${v}`) ?? 0);
        }
        return values;
    };

    let firstNonFull = true;
    for (let mask = reachableMask; mask > 0; mask -= 1) {
        if ((mask & ~reachableMask) !== 0) continue;
        const members: number[] = [];
        for (let v = 0; v < n; v += 1) if (mask & (1 << v)) members.push(v);
        if (mask === reachableMask) {
            for (const v of members) h.set(`${mask}:${v}`, 0);
            yield snap(
                `Base case: the whole reachable set {${members.map((v) => labels[v]).join(", ")}} is visited, so every h is zero.`,
                2,
                valuesForMask(mask),
                null,
                { mask, size: members.length },
            );
            continue;
        }
        if (firstNonFull) {
            yield snap(
                "For each remaining subset, write one equation per member v: h(S, v) minus the average of in-subset neighbors equals one plus the average of already-solved outside values.",
                3,
                new Map(),
                null,
                { mask, size: members.length },
            );
            firstNonFull = false;
        }
        const m = members.length;
        const matrix: number[][] = Array.from({ length: m }, () => new Array<number>(m).fill(0));
        const rhs = new Array<number>(m).fill(1);
        for (let i = 0; i < m; i += 1) {
            const v = members[i] as number;
            matrix[i]![i] = 1;
            for (const w of adjacency[v] ?? []) {
                if (mask & (1 << w)) {
                    const j = members.indexOf(w);
                    if (j >= 0) matrix[i]![j] = (matrix[i]![j] ?? 0) - 1 / (degree[v] ?? 1);
                } else {
                    rhs[i] =
                        (rhs[i] ?? 0) + (h.get(`${mask | (1 << w)}:${w}`) ?? 0) / (degree[v] ?? 1);
                }
            }
        }
        const solution = solve(matrix, rhs);
        for (let i = 0; i < m; i += 1) h.set(`${mask}:${members[i]}`, solution[i] ?? 0);
        yield snap(
            `Subset {${members.map((v) => labels[v]).join(", ")}}: solved h = [${solution.map((value) => value.toFixed(3)).join(", ")}].`,
            4,
            valuesForMask(mask),
            members[0] ?? null,
            { mask, size: members.length, h: solution.map((value) => Number(value.toFixed(6))) },
        );
    }

    const sortedReachable = [...reachable].sort((a, b) => a - b);
    const perStart = sortedReachable.map(
        (v) => [labels[v] ?? "", h.get(`${1 << v}:${v}`) ?? 0] as [string, number],
    );
    let worst: [string, number] = perStart[0] ?? ["", 0];
    for (const entry of perStart) if (entry[1] > worst[1]) worst = entry;
    const values = new Map<number, number>(
        sortedReachable.map((v, i) => [v, perStart[i]?.[1] ?? 0]),
    );
    yield snap(
        `Done: cover time from ${worst[0]} is the largest at ${worst[1].toFixed(3)} steps${reachable.size < n ? " (unreachable vertices excluded)" : ""}.`,
        5,
        values,
        null,
        {
            start: startLabel,
            worstStart: worst[0],
            worstCoverTime: Number(worst[1].toFixed(6)),
            perStart: perStart.map(([label, value]) => `${label}:${value.toFixed(4)}`),
            perStartValues: perStart.map(([, value]) => Number(value.toFixed(6))),
            unreachable: reachable.size < n,
        },
        true,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A random walk wanders without a plan, so covering every vertex takes longer than the shortest route. Conditioning on the set already seen turns the process into a family of small linear systems: from a visited set S the walk either stays inside S or discovers a new vertex, and each such move costs one step on average.",
        invariants: [
            "For every subset, h(S, v) is the same for all paths that produced the same visited set S and current vertex v.",
            "The full reachable set is absorbing with value zero.",
            "Each equation balances one step against the average of the successor states weighted by the walk's uniform choice of neighbor.",
        ],
        correctness:
            "First-step analysis gives h(S, v) = 1 + average of h over the neighbors, which is exactly the linear system solved for each subset. Since transitions only grow S, solving subsets in decreasing order of size makes every right-hand side known. The unique solution of each nonsingular system is the expected remaining time, so h({s}, s) is the expected cover time from s.",
        complexityRationale:
            "There are 2^V subsets, and each requires assembling and solving a system of order at most V, which costs O(V^3) with Gaussian elimination. Storing one value per subset and vertex is O(2^V V).",
        uses: [
            "Estimating how long a search or crawler needs to touch every node",
            "Benchmarking randomized exploration strategies on networks",
            "Bounding mixing and coverage in Markov chain analysis",
        ],
        references: [
            "Matthews, Covering Problems and Markov Chains, 1988",
            "Aldous and Fill, Reversible Markov Chains and Random Walks on Graphs, Chapter 11",
        ],
        workedExample:
            "On a path A-B-C, start at A. The subset {A} needs h = 1 + h(A,B) where B is outside, and the solved values give an expected cover time of four steps, matching the intuition that the walk must reach C and may bounce back toward A before it does.",
    },
    id: "cover-time",
    name: "Expected Cover Time",
    category: "graph",
    complexity: { time: "O(2^V V^3)", space: "O(2^V V)" },
    defaultInput: {
        edges: [
            ["A", "B"],
            ["B", "C"],
            ["C", "D"],
            ["D", "E"],
            ["B", "D"],
        ],
        start: "A",
    },
    visualType: "graph",
    run,
    pseudocode: [
        "read the graph and fix a starting vertex",
        "for each nonempty subset S and vertex v in S let h(S, v) be the expected steps to visit every vertex",
        "if S is the full reachable set then h(S, v) = 0",
        "otherwise h(S, v) = 1 + the average of h(S union {w}, w) over all neighbors w",
        "solve the linear system of each subset from the largest subset down to singletons",
        "done: the cover time from s is h({s}, s); report the worst start",
    ],
};

export default module;
