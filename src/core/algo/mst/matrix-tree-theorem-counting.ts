/**
 * matrix-tree-theorem-counting.ts – Matrix-Tree Theorem Counting.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Kirchhoff's Matrix-Tree theorem counts spanning trees without listing them:
 * build the Laplacian L = D - A (degree minus adjacency), delete any one row
 * and column, and take the determinant of the remaining minor. That cofactor
 * equals the number of spanning trees. The demo uses fraction-free Bareiss
 * elimination for exact integer arithmetic.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V^3) – determinant of a (V-1) by (V-1) minor
 *   Space: O(V^2) for the Laplacian matrix
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Graph edges stay idle while the matrix work proceeds in captions.
 *   - The final frame highlights every edge of the counted graph.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
type E3 = { a: string; b: string; w: number };
const N = (labels: string[], st: Map<string, EntityState> = new Map()): VisualEntity[] =>
    labels.map((l) => ({
        id: `node-${l}`,
        type: "node" as const,
        label: l,
        value: l,
        state: st.get(l) ?? "unvisited",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { label: l },
    }));
const FR = (
    stepNumber: number,
    entities: VisualEntity[],
    edges: VisualFrame["edges"],
    description: string,
    codeLineNumber = 0,
): VisualFrame => ({
    stepNumber,
    entities,
    edges,
    description,
    codeLineNumber,
    layout: "graph",
    meta: {},
});
const ME = (
    list: E3[],
    st: Map<number, EntityState> = new Map(),
    directed = false,
): VisualFrame["edges"] =>
    list.map((e, i) => ({
        id: `edge-${i}`,
        sourceId: `node-${e.a}`,
        targetId: `node-${e.b}`,
        label: String(e.w),
        state: st.get(i) ?? "idle",
        directed,
    })) as unknown as VisualFrame["edges"];
const EMPTY = (step: number, what: string): VisualFrame => ({
    stepNumber: step,
    entities: [],
    edges: [],
    description: `Empty input — no ${what} to process.`,
    codeLineNumber: 0,
    layout: "graph",
    meta: {},
});
const isEmptyInput = (input: unknown): boolean =>
    input == null ||
    (typeof input === "object" && Object.keys(input as Record<string, unknown>).length === 0);

type In = { vertices: string[]; edges: [string, string, number][] };
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    if (isEmptyInput(input)) {
        yield EMPTY(0, "graph");
        return;
    }
    const d = input as In;
    const verts = [...d.vertices];
    const list: E3[] = d.edges.map((e) => ({ a: e[0], b: e[1], w: e[2] }));
    let step = 0;
    yield {
        ...FR(
            step++,
            N(verts),
            ME(list),
            `Counting spanning trees of the triangle A–B–C via Kirchhoff: Laplacian L = D - A.`,
            0,
        ),
        meta: { count: 0, accepted: 0, totalWeight: 0 },
    };
    const n = verts.length;
    const idx = new Map(verts.map((v, i) => [v, i]));
    const L: number[][] = Array.from({ length: n }, () => Array(n).fill(0));
    for (const e of list) {
        const a = idx.get(e.a);
        const b = idx.get(e.b);
        if (a === undefined || b === undefined) continue;
        L[a]![a]! += 1;
        L[b]![b]! += 1;
        L[a]![b]! -= 1;
        L[b]![a]! -= 1;
    }
    if (n < 2) {
        const count = n === 1 ? 1 : 0;
        yield {
            ...FR(step++, N(verts), ME(list), `Minor is empty: ${count} spanning tree(s).`, 3),
            meta: { count, accepted: 0, totalWeight: count },
        };
        return;
    }
    yield {
        ...FR(
            step++,
            N(verts),
            ME(list),
            `Laplacian rows from edges A–B(1), B–C(1), A–C(1): [${(L[0] ?? []).join(",")}] / [${(L[1] ?? []).join(",")}] / [${(L[2] ?? []).join(",")}].`,
            1,
        ),
        meta: { count: 0, accepted: 0, totalWeight: 0 },
    };
    const M: number[][] = L.slice(0, n - 1).map((r) => (r as number[]).slice(0, n - 1));
    yield {
        ...FR(
            step++,
            N(verts),
            ME(list),
            `Delete the last row and column: 2x2 minor [[${(M[0] ?? []).join(",")}], [${(M[1] ?? []).join(",")}]].`,
            2,
        ),
        meta: { count: 0, accepted: 0, totalWeight: 0 },
    };
    // Fraction-free Bareiss determinant of the (n-1) by (n-1) minor.
    const det = (() => {
        const a = M.map((row) => row.slice());
        const size = a.length;
        let sign = 1;
        let previous = 1;
        for (let k = 0; k < size - 1; k += 1) {
            if ((a[k]?.[k] ?? 0) === 0) {
                let swap = -1;
                for (let i = k + 1; i < size; i += 1) {
                    if ((a[i]?.[k] ?? 0) !== 0) {
                        swap = i;
                        break;
                    }
                }
                if (swap === -1) return 0;
                const tmp = a[k] as number[];
                a[k] = a[swap] as number[];
                a[swap] = tmp;
                sign = -sign;
            }
            const pivot = a[k]?.[k] ?? 0;
            for (let i = k + 1; i < size; i += 1) {
                for (let j = k + 1; j < size; j += 1) {
                    a[i]![j] =
                        ((a[i]?.[j] ?? 0) * pivot - (a[i]?.[k] ?? 0) * (a[k]?.[j] ?? 0)) /
                            previous || 0;
                }
            }
            previous = pivot;
        }
        return sign * (a[size - 1]?.[size - 1] ?? 0);
    })();
    yield {
        ...FR(
            step++,
            N(verts),
            ME(list),
            `Bareiss elimination finished: cofactor determinant = ${det} from edges A–B, B–C, A–C.`,
            3,
        ),
        meta: { count: det, accepted: 0, totalWeight: 0 },
    };
    yield {
        ...FR(
            step++,
            N(verts),
            ME(list, new Map(list.map((_, i) => [i, "sorted"] as [number, EntityState]))),
            `The graph has exactly ${det} spanning trees, total weight ${det}.`,
            4,
        ),
        meta: { count: det, totalWeight: det, accepted: list.length },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Kirchhoff's Matrix-Tree theorem counts spanning trees without enumerating them. Build the Laplacian as degree matrix minus adjacency, delete any one row and column, and take the determinant of the remaining minor. That determinant equals the number of spanning trees.",
        invariants: [
            "Each row of the Laplacian sums to zero.",
            "All cofactors of the Laplacian are equal.",
            "The cofactor determinant is a nonnegative integer equal to the tree count.",
        ],
        correctness:
            "The Laplacian encodes incidence structure so that its determinant minor expands as a sum over subsets of edges, and a subset contributes one exactly when it forms a spanning tree. Hence the cofactor counts spanning trees exactly, and fraction-free elimination preserves the integer result.",
        complexityRationale:
            "Computing a determinant of a (V-1) by (V-1) matrix costs O(V^3), and the Laplacian plus working matrix use O(V^2) space.",
        uses: [
            "Counting spanning trees in networks and electrical circuits",
            "Analyzing random walk and network reliability quantities",
            "Checking enumeration algorithms on small graphs",
        ],
        references: [
            "Kirchhoff, Uber die Auflosung der Gleichungen, auf welche man bei der Untersuchung der linearen Vertheilung galvanischer Strome gefuhrt wird (1847)",
            "Stanley, Enumerative Combinatorics, matrix-tree theorem",
        ],
        workedExample:
            "For the triangle A-B-C with unit edges, the Laplacian has degree 2 on the diagonal and minus one for each neighbor. Deleting one row and column leaves a 2 by 2 matrix with determinant 3, so the triangle has three spanning trees, one for each choice of two edges.",
    },
    id: "matrix-tree-theorem-counting",
    name: "Matrix-Tree Theorem Counting",
    category: "mst",
    complexity: { time: "O(V^3)", space: "O(V^2)" },
    defaultInput: {
        vertices: ["A", "B", "C"],
        edges: [
            ["A", "B", 1],
            ["B", "C", 1],
            ["A", "C", 1],
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "build the Laplacian matrix L from degrees and adjacency",
        "delete the last row and column to form the minor",
        "run fraction-free elimination on the minor matrix",
        "take the determinant of the reduced minor matrix",
        "read the cofactor as the spanning tree count; done: it equals the total number of spanning trees",
    ],
};
export default module;
