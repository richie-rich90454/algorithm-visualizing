/**
 * interlace-polynomial.ts – Interlace Polynomial of a Graph
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The vertex-nullity interlace polynomial of a graph G is
 *
 *     q(G; x) = Σ over S ⊆ V of (x − 1)^(nullity of A[S]),
 *
 * where A[S] is the adjacency matrix restricted to the vertex subset S, taken
 * over GF(2), and nullity = |S| − rank(A[S]). It is not a specialization of the
 * Tutte polynomial: it comes from the interlace matrix of the circuit partition
 * polynomial and is invariant under local complementation.
 *
 * This module enumerates every subset, computes the GF(2) rank of its induced
 * adjacency matrix by elimination, accumulates the nullity histogram, and
 * expands the histogram into ordinary powers of x.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^n · n^2) – every subset, elimination on an n × n matrix
 *   Space: O(n^2)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Vertices in the current subset S are BLUE (active).
 *   - Edges induced by S are drawn as the PATH; other edges are IDLE.
 *   - The final graph turns GREEN (sorted) when the polynomial is reported.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - q(G; 2) = 2^n for every graph, because every subset contributes one.
 *   - The coefficient of (x − 1)^0 counts subsets with nonsingular A[S].
 *   - Isolated vertices multiply q by x.
 */

import type { AlgorithmModule, MetaValue, VisualEdge, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

interface InterlaceInput {
    graph?: Record<string, string[]>;
}

const MAX_VERTICES = 14;

const DEFAULT_GRAPH: Record<string, string[]> = {
    A: ["B", "E"],
    B: ["A", "C"],
    C: ["B", "D"],
    D: ["C", "E"],
    E: ["D", "A"],
};

/** Rank of a set of GF(2) row vectors stored as bitmasks. */
function rankGF2(rows: number[]): number {
    const pivot: number[] = [];
    let rank = 0;
    for (const initial of rows) {
        let row = initial;
        while (row !== 0) {
            const high = 31 - Math.clz32(row);
            const basis = pivot[high];
            if (basis === undefined) {
                pivot[high] = row;
                rank += 1;
                break;
            }
            row ^= basis;
        }
    }
    return rank;
}

function binomial(n: number, k: number): number {
    if (k < 0 || k > n) {
        return 0;
    }
    let result = 1;
    for (let i = 0; i < k; i += 1) {
        result = (result * (n - i)) / (i + 1);
    }
    return Math.round(result);
}

function polynomialToString(coefficients: number[]): string {
    const terms: string[] = [];
    for (let degree = coefficients.length - 1; degree >= 0; degree -= 1) {
        const coefficient = coefficients[degree] ?? 0;
        if (coefficient === 0) {
            continue;
        }
        const sign =
            terms.length === 0 ? (coefficient < 0 ? "−" : "") : coefficient < 0 ? " − " : " + ";
        const magnitude = Math.abs(coefficient);
        const monomial = degree === 0 ? "" : degree === 1 ? "x" : `x^${degree}`;
        terms.push(`${sign}${magnitude === 1 && degree > 0 ? "" : magnitude}${monomial}`);
    }
    return terms.length > 0 ? terms.join("") : "0";
}

/**
 * The interlace polynomial generator.
 *
 * @param input `{ graph }` – an undirected adjacency list.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as InterlaceInput | null) ?? {};
    const adjacency = task.graph ?? DEFAULT_GRAPH;
    const labels = [
        ...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()]),
    ].sort();
    const n = labels.length;
    const index = new Map(labels.map((label, i) => [label, i]));

    const matrix: number[] = new Array(n).fill(0);
    for (const [u, raw] of Object.entries(adjacency)) {
        const i = index.get(u);
        if (i === undefined) {
            continue;
        }
        for (const v of raw) {
            const j = index.get(v);
            if (j === undefined || i === j) {
                continue;
            }
            matrix[i] = (matrix[i] ?? 0) | (1 << j);
            matrix[j] = (matrix[j] ?? 0) | (1 << i);
        }
    }

    const nodes = makeGraphNodes(labels.length > 0 ? labels : ["A"]);
    const edges: VisualEdge[] = [];
    for (let i = 0; i < n; i += 1) {
        for (let j = i + 1; j < n; j += 1) {
            if (((matrix[i] ?? 0) >> j) & 1) {
                edges.push({
                    id: `edge-${labels[i]}-${labels[j]}`,
                    sourceId: `node-${labels[i]}`,
                    targetId: `node-${labels[j]}`,
                    label: "",
                    state: "idle" as const,
                    directed: false,
                });
            }
        }
    }

    const counts: number[] = new Array(n + 1).fill(0);
    let step = 0;

    const snap = (
        description: string,
        line: number,
        subset: number,
        extra: Record<string, MetaValue> = {},
        final = false,
    ): VisualFrame => {
        const members = new Set(labels.filter((_, i) => ((subset >> i) & 1) === 1));
        return {
            stepNumber: step++,
            entities: nodes.map((node) => ({
                ...node,
                state: final ? "sorted" : members.has(node.label) ? "active" : "unvisited",
            })),
            edges: edges.map((edge) => {
                const u = edge.sourceId.replace(/^node-/, "");
                const v = edge.targetId.replace(/^node-/, "");
                return {
                    ...edge,
                    state: members.has(u) && members.has(v) ? ("path" as const) : ("idle" as const),
                };
            }),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                subset: [...members],
                counts: [...counts],
                ...extra,
            },
        };
    };

    yield snap("Start the nullity histogram at zero for every value.", 0, 0);

    if (labels.length > MAX_VERTICES) {
        yield snap(
            `Input has ${labels.length} vertices; the exact enumeration is capped at ${MAX_VERTICES}, so the polynomial is undecided.`,
            6,
            0,
            { polynomial: "undecided", capped: true },
        );
        return;
    }

    for (let subset = 0; subset < 1 << n; subset += 1) {
        const members = labels.filter((_, i) => ((subset >> i) & 1) === 1);
        yield snap(`Next subset S = {${members.join(", ")}}.`, 1, subset, {
            size: members.length,
        });

        const local = labels
            .map((label, i) => ({ label, i }))
            .filter(({ i }) => ((subset >> i) & 1) === 1);
        // The induced matrix in local coordinates, as bitmask rows.
        const inducedRows = local.map(({ i }) => {
            let bits = 0;
            local.forEach(({ i: j }, colIndex) => {
                if (((matrix[i] ?? 0) >> j) & 1) {
                    bits |= 1 << colIndex;
                }
            });
            return bits;
        });
        yield snap("Build the induced adjacency matrix A[S] over GF(2).", 2, subset, {
            size: members.length,
            matrix: inducedRows,
        });

        const rank = rankGF2(inducedRows);
        const nullity = members.length - rank;
        yield snap(`Elimination gives rank ${rank} and nullity ${nullity}.`, 3, subset, {
            size: members.length,
            rank,
            nullity,
        });

        counts[nullity] = (counts[nullity] ?? 0) + 1;
        yield snap(`Add one to the count for nullity ${nullity}.`, 4, subset, {
            size: members.length,
            rank,
            nullity,
        });
    }

    const coefficients: number[] = new Array(n + 1).fill(0);
    for (let k = 0; k < counts.length; k += 1) {
        const count = counts[k] ?? 0;
        for (let j = 0; j <= k; j += 1) {
            const sign = (k - j) % 2 === 0 ? 1 : -1;
            coefficients[j] = (coefficients[j] ?? 0) + count * binomial(k, j) * sign;
        }
    }
    let degree = coefficients.length - 1;
    while (degree > 0 && (coefficients[degree] ?? 0) === 0) {
        degree -= 1;
    }
    const trimmed = coefficients.slice(0, degree + 1);
    yield snap("Expand each (x − 1)^k with the binomial theorem.", 5, (1 << n) - 1, {
        coefficients: [...trimmed],
    });

    const polynomial = polynomialToString(trimmed);
    yield snap(
        `Done – q(G; x) = ${polynomial}.`,
        6,
        (1 << n) - 1,
        {
            polynomial,
            coefficients: [...trimmed],
        },
        true,
    );
}

/** The interlace polynomial module, registered with the engine. */
const module: AlgorithmModule = {
    id: "interlace-polynomial",
    name: "Interlace Polynomial",
    category: "graph",
    complexity: { time: "O(2^n · n^2)", space: "O(n^2)" },
    defaultInput: { graph: DEFAULT_GRAPH },
    visualType: "graph",
    run,
    pseudocode: [
        "initialize count[k] ← 0 for every nullity k",
        "for each vertex subset S ⊆ V:",
        "  build the induced adjacency matrix A[S] over GF(2)",
        "  r ← rank of A[S] over GF(2)",
        "  count[|S| − r] ← count[|S| − r] + 1",
        "expand q(x) ← Σ count[k] · (x − 1)^k",
        "return q(x) as the interlace polynomial",
    ],
    education: {
        intuition:
            "The interlace polynomial packages the GF(2) ranks of all induced adjacency matrices into one polynomial. Each subset contributes (x − 1) raised to its nullity, so subsets whose induced graph has many dependencies contribute higher powers. It is the graph analogue of a circuit-partition invariant and behaves well under local complementation.",
        invariants: [
            "Every subset of V is processed exactly once.",
            "count[k] is the number of subsets whose induced adjacency matrix has nullity k.",
            "Evaluating the final polynomial at x = 2 always yields 2^n.",
        ],
        correctness:
            "The loop enumerates all subsets, and the induced matrix uses only edges with both endpoints in the subset, so rankGF2 returns the rank of A[S] over GF(2). By rank-nullity, |S| minus that rank is the nullity, which is exactly the exponent in the definition. Accumulating and applying the binomial expansion therefore produces the vertex-nullity interlace polynomial.",
        complexityRationale:
            "There are 2^n subsets, and each one builds an n × n submatrix and performs elimination in O(n^2), giving O(2^n · n^2) time. The matrix, histogram and coefficient array each hold O(n) numbers, while the bitmask rows hold O(n^2) bits.",
        uses: [
            "Knot and graph invariants through circuit partitions",
            "Studying local complementation and vertex-minors",
            "Testing graph invariants for isomorphism heuristics",
            "Connections to the Martin and Tutte polynomials",
        ],
        references: [
            'R. Arratia, B. Bollobás, and G. Sorkin, "The interlace polynomial of a graph", Journal of Combinatorial Theory B, 2004',
            'A. Bouchet, "Recognizing locally equivalent graphs", Discrete Mathematics, 1993',
            "M. Aigner and H. van der Holst, Interlace polynomials, 2004",
        ],
        workedExample:
            "For a single edge, ∅ has nullity 0, each singleton has nullity 1, and {u, v} has full rank 2 because its 2 × 2 adjacency matrix is invertible over GF(2), so its nullity is 0. The histogram is count[0] = 2 and count[1] = 2, so q(x) = 2 + 2(x − 1) = 2x. At x = 2 this gives 4 = 2^2 as required.",
    },
};

export default module;
