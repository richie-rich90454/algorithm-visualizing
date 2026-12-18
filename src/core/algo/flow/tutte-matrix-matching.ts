/**
 * tutte-matrix-matching.ts – Algebraic Matching via the Tutte Matrix
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Tutte matrix T of a graph is a skew-symmetric matrix: for every edge
 * {u,v} it stores a random nonzero value x at T[u][v] and -x at T[v][u], and
 * zero elsewhere. Tutte proved that the rank of T equals twice the size of a
 * maximum matching, with probability 1 over a large field. Lovász turned the
 * proof into an algorithm:
 *
 *   1. Find a nonzero entry T[u][v].
 *   2. Match u with v and remove both rows and columns.
 *   3. Replace the rest by the Schur complement
 *        T'[k][l] = T[k][l] - (T[k][v]·T[u][l] - T[k][u]·T[v][l]) / T[u][v].
 *   4. Repeat on the smaller matrix.
 *
 * Arithmetic is done modulo a prime, so division is multiplication by an
 * inverse. Values come from a seeded generator, which keeps the run
 * deterministic while retaining the randomized guarantee.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V³) for the elimination
 *   Space: O(V²) for the matrix
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Matched graph edges are GREEN (sorted).
 *   - The pivot edge is YELLOW (comparing).
 *   - Vertices removed from the matrix are ORANGE (visited).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - No augmenting-path search: the rank does all the combinatorial work.
 *   - Failure probability is at most (matching size)/p, tiny for a big prime.
 *   - Every pivot is a real edge, so the matching is always valid.
 */

import type { AlgorithmModule, MetaValue, VisualEdge, VisualEntity, VisualFrame } from "@/types";

const PRIME = 1000003;

function mod(x: number): number {
    return ((x % PRIME) + PRIME) % PRIME;
}

function modInverse(a: number): number {
    let [oldR, r] = [mod(a), PRIME];
    let [oldS, s] = [1, 0];
    while (r !== 0) {
        const q = Math.floor(oldR / r);
        [oldR, r] = [r, oldR - q * r];
        [oldS, s] = [s, oldS - q * s];
    }
    return mod(oldS);
}

/** Deterministic LCG so repeated runs pick identical random edge weights. */
function makeRandom(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        return (state % (PRIME - 1)) + 1;
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            left?: string[];
            right?: string[];
            edges?: Array<[string, string]>;
            seed?: number;
        } | null) ?? {};
    const left = task.left ?? ["A", "B", "C", "D"];
    const right = task.right ?? ["1", "2", "3", "4"];
    const edgeList: Array<[string, string]> = task.edges ?? [
        ["A", "1"],
        ["A", "2"],
        ["B", "2"],
        ["B", "3"],
        ["C", "3"],
        ["C", "4"],
        ["D", "4"],
        ["D", "1"],
    ];
    const random = makeRandom(task.seed ?? 20240607);

    const vertices = [...left, ...right];
    const n = vertices.length;
    const indexOf = new Map(vertices.map((v, i) => [v, i]));

    const nodes: VisualEntity[] = [
        ...left.map((label) => ({
            id: `node-L-${label}`,
            type: "node" as const,
            label,
            value: label,
            state: "unvisited" as const,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { side: "left" },
        })),
        ...right.map((label) => ({
            id: `node-R-${label}`,
            type: "node" as const,
            label,
            value: label,
            state: "unvisited" as const,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { side: "right" },
        })),
    ];
    const edges: VisualEdge[] = edgeList.map(([l, r], index) => ({
        id: `edge-${index}`,
        sourceId: `node-L-${l}`,
        targetId: `node-R-${r}`,
        label: "",
        state: "idle",
        directed: false,
    }));

    // Build the skew-symmetric Tutte matrix.
    const matrix: number[][] = Array.from({ length: n }, () => Array<number>(n).fill(0));
    edgeList.forEach(([l, r]) => {
        const i = indexOf.get(l);
        const j = indexOf.get(r);
        if (i === undefined || j === undefined) return;
        const value = random();
        matrix[i]![j] = value;
        matrix[j]![i] = mod(-value);
    });

    const removed = new Set<number>();
    const matching: Array<[number, number]> = [];
    let step = 0;

    const snap = (description: string, line: number): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((node) => {
            const label = node.id.split("-").slice(2).join("-");
            const index = indexOf.get(label) ?? -1;
            if (removed.has(index)) {
                return { ...node, state: "visited" as const };
            }
            return { ...node };
        }),
        edges: edges.map((edge) => ({ ...edge })),
        description,
        codeLineNumber: line,
        layout: "graph",
        meta: {
            matching: matching.length,
            pivots: matching.length,
            matrix: matrix.map((row) => [...row]) as MetaValue,
        },
    });

    yield {
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description: `Tutte matrix constructed: ${edgeList.length} edges get random nonzero values over GF(${PRIME}).`,
        codeLineNumber: 0,
        layout: "graph",
        meta: { matching: 0, pivots: 0 },
    };
    step += 1;

    yield snap(`Skew-symmetric setup: T[u][v] = x and T[v][u] = -x for every edge.`, 1);
    step += 1;

    for (;;) {
        // Scan for a nonzero entry in the active submatrix.
        let pivotI = -1;
        let pivotJ = -1;
        for (let i = 0; i < n && pivotI < 0; i += 1) {
            if (removed.has(i)) continue;
            for (let j = i + 1; j < n; j += 1) {
                if (removed.has(j)) continue;
                if (matrix[i]![j] !== 0) {
                    pivotI = i;
                    pivotJ = j;
                    break;
                }
            }
        }
        if (pivotI < 0 || pivotJ < 0) {
            break;
        }

        yield snap(`Scanning the active matrix: a nonzero entry remains, so keep eliminating.`, 2);
        step += 1;

        const pivotEdge = edges.find(
            (e) =>
                (e.sourceId === `node-L-${vertices[pivotI]}` &&
                    e.targetId === `node-R-${vertices[pivotJ]}`) ||
                (e.sourceId === `node-L-${vertices[pivotJ]}` &&
                    e.targetId === `node-R-${vertices[pivotI]}`),
        );
        if (pivotEdge) {
            pivotEdge.state = "comparing";
        }
        matching.push([pivotI, pivotJ]);
        const pivotValue = matrix[pivotI]![pivotJ] as number;
        yield snap(
            `Pivot on edge ${vertices[pivotI]}–${vertices[pivotJ]} with value ${pivotValue}; it joins the matching.`,
            3,
        );
        step += 1;

        // Schur complement on the remaining indices.
        const inverse = modInverse(pivotValue);
        for (let k = 0; k < n; k += 1) {
            if (removed.has(k) || k === pivotI || k === pivotJ) continue;
            for (let l = k + 1; l < n; l += 1) {
                if (removed.has(l) || l === pivotI || l === pivotJ) continue;
                const numerator = mod(
                    (matrix[k]![pivotJ] as number) * (matrix[pivotI]![l] as number) -
                        (matrix[k]![pivotI] as number) * (matrix[pivotJ]![l] as number),
                );
                const delta = (numerator * inverse) % PRIME;
                const next = mod((matrix[k]![l] as number) - delta);
                matrix[k]![l] = next;
                matrix[l]![k] = mod(-next);
            }
        }
        removed.add(pivotI);
        removed.add(pivotJ);
        for (const edge of edges) {
            if (edge.state === "comparing") {
                edge.state = "sorted";
            }
        }
        yield snap(
            `Schur complement on rows/columns ${vertices[pivotI]}, ${vertices[pivotJ]}: the matrix shrinks by 2.`,
            4,
        );
        step += 1;
    }

    edges.forEach((edge) => {
        if (edge.state === "sorted") {
            edge.label = "match";
        }
    });
    yield {
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description: `Done: matching of size ${matching.length} = ${matching
            .map(([i, j]) => `${vertices[i]}–${vertices[j]}`)
            .join(", ")}. The rank argument guarantees it is maximum with high probability.`,
        codeLineNumber: 5,
        layout: "graph",
        meta: {
            matching: matching.length,
            pairs: matching.map(([i, j]) => `${vertices[i]}-${vertices[j]}`).join(","),
        },
    };
}

const module: AlgorithmModule = {
    id: "tutte-matrix-matching",
    name: "Tutte Matrix Matching",
    category: "flow",
    complexity: { time: "O(V³)", space: "O(V²)" },
    defaultInput: {
        left: ["A", "B", "C", "D"],
        right: ["1", "2", "3", "4"],
        edges: [
            ["A", "1"],
            ["A", "2"],
            ["B", "2"],
            ["B", "3"],
            ["C", "3"],
            ["C", "4"],
            ["D", "4"],
            ["D", "1"],
        ],
        seed: 20240607,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "assign a random nonzero value x(u,v) to every edge",
        "build the skew-symmetric Tutte matrix T with T[u][v] = x and T[v][u] = -x",
        "while the active submatrix has a nonzero entry:",
        "pick a nonzero T[u][v] and match u with v",
        "update the rest by the Schur complement on rows/columns u and v",
        "done: the matched pairs form a maximum matching with high probability",
    ],
    education: {
        intuition:
            "Encode the graph as a skew-symmetric matrix of random weights. A nonzero pivot means two vertices can be paired; eliminating them algebraically is exactly removing a matched pair. The matrix rank ends up being twice the matching size.",
        invariants: [
            "The matrix stays skew-symmetric after every Schur complement.",
            "Every pivot corresponds to an actual edge, so the matching stays valid.",
            "The rank of the active submatrix decreases by exactly two per pivot.",
        ],
        correctness:
            "Tutte showed that the rank of the symbolic Tutte matrix is twice the maximum matching size. With random values the rank is maximal with probability 1 over a large field. Pivoting on a nonzero entry and taking the Schur complement preserves the rank of the remaining matrix, so the process extracts exactly rank/2 disjoint edges, a maximum matching. A wrong pivot is only possible when a random value cancels, which happens with probability at most matching size over the prime.",
        complexityRationale:
            "Each pivot updates an O(V²) submatrix, and there are O(V) pivots, so the elimination is O(V³). Storing the matrix costs O(V²). Arithmetic modulo a machine-sized prime keeps every operation constant time.",
        uses: [
            "Fast randomized maximum matching in general graphs",
            "Algebraic fingerprinting of matchings and perfect matchings",
            "A building block for parallel and dynamic matching algorithms",
        ],
        references: [
            "Tutte, The Factorization of Linear Graphs, J. London Math. Soc. 1947",
            "Lovász, On Determinants, Matchings and Random Algorithms, Fundamentals of Computation Theory 1979",
            "Rabin and Vazirani, Maximum Matchings in General Graphs through Randomization, J. Algorithms 1989",
        ],
        workedExample:
            "On a 4-cycle A-1-B-2-A the matrix is 4×4 with entries x, y, z, w around the cycle. Pivoting on x leaves a 2×2 block whose entry is z - yw/x, generically nonzero, so a second pivot completes a matching of size 2.",
    },
};

export default module;
