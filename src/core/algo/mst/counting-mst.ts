/**
 * counting-mst.ts – Counting Minimum Spanning Trees
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * How many different edge sets achieve the minimum spanning tree weight? The
 * answer comes from the weight-group structure of Kruskal's algorithm:
 *
 *   1. Process edge weights in increasing order.
 *   2. Contract every edge lighter than the current weight.
 *   3. The current-weight edges form a multigraph between the contracted
 *      components. Any maximal forest of that multigraph can join the MST.
 *   4. Kirchhoff's matrix-tree theorem counts the spanning trees of each
 *      connected piece: the determinant of any cofactor of its Laplacian.
 *   5. Multiply the counts over all weight groups.
 *
 * Different MSTs always differ inside a single weight group, so the groups
 * are independent and the product is exact.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(E log E + Σ d_i³) for group sizes d_i (exact determinant)
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The edge under the current weight group is COMPARING (yellow).
 *   - Edges fixed into the MST are SORTED (green).
 *   - Edges rejected inside a group flash SWAPPED (red).
 *   - The final minimum spanning tree is PATH (cyan).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Every MST has the same multiset of weight counts per weight value.
 *   - A group multigraph may be disconnected; each piece is counted alone.
 *   - Counts grow exponentially, so the running product uses BigInt.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Edge = { index: number; a: string; b: string; w: number };

/**
 * A small union-find over string labels.
 */
class Dsu {
    private parent = new Map<string, string>();

    find(x: string): string {
        if (!this.parent.has(x)) this.parent.set(x, x);
        const root = this.parent.get(x) as string;
        if (root !== x) {
            const compressed = this.find(root);
            this.parent.set(x, compressed);
            return compressed;
        }
        return root;
    }

    union(a: string, b: string): boolean {
        const ra = this.find(a);
        const rb = this.find(b);
        if (ra === rb) return false;
        this.parent.set(ra, rb);
        return true;
    }
}

/**
 * Exact determinant by the fraction-free Bareiss algorithm.
 *
 * @param matrix A square BigInt matrix.
 * @returns Its determinant.
 */
function determinant(matrix: bigint[][]): bigint {
    const n = matrix.length;
    if (n === 0) return 1n;
    const a = matrix.map((row) => row.slice());
    let sign = 1n;
    let previous = 1n;
    for (let k = 0; k < n - 1; k += 1) {
        if ((a[k]?.[k] ?? 0n) === 0n) {
            let swap = -1;
            for (let i = k + 1; i < n; i += 1) {
                if ((a[i]?.[k] ?? 0n) !== 0n) {
                    swap = i;
                    break;
                }
            }
            if (swap === -1) return 0n;
            const tmp = a[k] as bigint[];
            a[k] = a[swap] as bigint[];
            a[swap] = tmp;
            sign = -sign;
        }
        const pivot = a[k]?.[k] ?? 0n;
        for (let i = k + 1; i < n; i += 1) {
            for (let j = k + 1; j < n; j += 1) {
                a[i]![j] = (((a[i]?.[j] ?? 0n) * pivot - (a[i]?.[k] ?? 0n) * (a[k]?.[j] ?? 0n)) /
                    previous) as bigint;
            }
        }
        previous = pivot;
    }
    return sign * (a[n - 1]?.[n - 1] ?? 0n);
}

/**
 * Count spanning trees of a component of a multigraph.
 *
 * @param nodes The component's node labels.
 * @param edges Weight-group edges, as pairs of node labels.
 * @returns The number of spanning trees (BigInt).
 */
function countSpanningTrees(nodes: string[], edges: Array<[string, string]>): bigint {
    const size = nodes.length;
    if (size <= 1) return 1n;
    const index = new Map(nodes.map((node, i) => [node, i] as const));
    const laplacian = Array.from({ length: size }, () => Array.from({ length: size }, () => 0n));
    for (const [a, b] of edges) {
        const i = index.get(a);
        const j = index.get(b);
        if (i === undefined || j === undefined || i === j) continue;
        laplacian[i]![i] = (laplacian[i]?.[i] ?? 0n) + 1n;
        laplacian[j]![j] = (laplacian[j]?.[j] ?? 0n) + 1n;
        laplacian[i]![j] = (laplacian[i]?.[j] ?? 0n) - 1n;
        laplacian[j]![i] = (laplacian[j]?.[i] ?? 0n) - 1n;
    }
    const cofactor = laplacian.slice(0, size - 1).map((row) => row.slice(0, size - 1));
    return determinant(cofactor);
}

/**
 * The counting MST generator.
 *
 * @param input `{ vertices, edges }` – an undirected weighted graph.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { vertices?: string[]; edges?: Array<[string, string, number]> } | null) ?? {};
    const vertices = task.vertices ?? ["A", "B", "C", "D"];
    const rawEdges: Array<[string, string, number]> = task.edges ?? [
        ["A", "B", 1],
        ["A", "C", 1],
        ["B", "C", 1],
        ["B", "D", 2],
        ["C", "D", 2],
    ];

    const edges: Edge[] = rawEdges.map(([a, b, w], index) => ({ index, a, b, w }));
    const sorted = [...edges].sort((x, y) => x.w - y.w || (x.a + x.b).localeCompare(y.a + y.b) || x.index - y.index);
    const weights = [...new Set(sorted.map((edge) => edge.w))].sort((a, b) => a - b);

    const dsu = new Dsu();
    for (const vertex of vertices) dsu.find(vertex);

    let count = 1n;
    let totalWeight = 0;
    const mstEdges = new Set<number>();

    // Reference Kruskal run for the final highlight.
    {
        const reference = new Dsu();
        for (const edge of sorted) {
            if (reference.union(edge.a, edge.b)) mstEdges.add(edge.index);
        }
    }

    const nodes: VisualEntity[] = vertices.map((label) => ({
        id: `node-${label}`,
        type: "node" as const,
        label,
        value: label,
        state: "unvisited",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { label },
    }));

    const visualEdges: VisualEdge[] = edges.map((edge) => ({
        id: `edge-${edge.index}`,
        sourceId: `node-${edge.a}`,
        targetId: `node-${edge.b}`,
        label: String(edge.w),
        state: "idle",
        directed: false,
    }));

    let step = 0;

    interface Highlight {
        group?: Set<number>;
        accepted?: Set<number>;
        rejected?: Set<number>;
        contract?: boolean;
        final?: boolean;
    }

    const frame = (description: string, line: number, highlight: Highlight = {}): VisualFrame => {
        const entities = nodes.map((node) => {
            const label = String(node.value);
            const root = highlight.contract ? dsu.find(label) : label;
            const state: EntityState = highlight.final
                ? "sorted"
                : highlight.contract
                  ? "visited"
                  : "unvisited";
            return {
                ...node,
                label: highlight.contract ? `${label}@${root}` : label,
                state,
                metadata: { label, component: root },
            };
        });
        const drawn = visualEdges.map((edge) => {
            const index = Number(edge.id.slice("edge-".length));
            let state: EntityState = "idle";
            if (highlight.accepted?.has(index)) state = "sorted";
            if (highlight.group?.has(index)) state = "comparing";
            if (highlight.rejected?.has(index)) state = "swapped";
            if (highlight.final && mstEdges.has(index)) state = "path";
            return { ...edge, state };
        });
        const current = step;
        step += 1;
        return {
            stepNumber: current,
            entities,
            edges: drawn,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                count: count.toString(),
                totalWeight,
                components: new Set(vertices.map((v) => dsu.find(v))).size,
            },
        };
    };

    yield frame(`Graph with ${vertices.length} vertices and ${edges.length} edges – counting minimum spanning trees.`, 0);
    yield frame(
        `Sort edges by weight: ${sorted.map((edge) => `${edge.a}${edge.b}(${edge.w})`).join(", ")}.`,
        1,
    );

    for (const weight of weights) {
        const group = sorted.filter((edge) => edge.w === weight);
        const groupIndex = new Set(group.map((edge) => edge.index));
        yield frame(`Weight group ${weight}: ${group.length} edge(s) considered together.`, 2, {
            group: groupIndex,
        });

        const componentOf = new Map<string, string>();
        const present = new Set<string>();
        for (const vertex of vertices) {
            const root = dsu.find(vertex);
            componentOf.set(vertex, root);
            present.add(root);
        }
        yield frame(
            `Contract lighter edges: ${present.size} component(s) remain.`,
            3,
            { group: groupIndex, contract: true },
        );

        const cross = group.filter((edge) => componentOf.get(edge.a) !== componentOf.get(edge.b));
        const rejected = new Set(group.filter((edge) => !cross.includes(edge)).map((edge) => edge.index));
        const pairEdges: Array<[string, string]> = cross.map((edge) => [
            componentOf.get(edge.a) as string,
            componentOf.get(edge.b) as string,
        ]);
        yield frame(
            `${cross.length} edge(s) cross components – they form the weight-${weight} multigraph.`,
            4,
            { group: new Set(cross.map((edge) => edge.index)), rejected, contract: true },
        );

        // Connected pieces of the group multigraph.
        const pieceDsu = new Dsu();
        for (const [a, b] of pairEdges) pieceDsu.union(a, b);
        const pieces = new Map<string, string[]>();
        for (const [a] of pairEdges) {
            const root = pieceDsu.find(a);
            const list = pieces.get(root) ?? [];
            if (!list.includes(a)) list.push(a);
            pieces.set(root, list);
        }
        for (const [a, b] of pairEdges) {
            const root = pieceDsu.find(b);
            const list = pieces.get(root) ?? [];
            if (!list.includes(b)) list.push(b);
            pieces.set(root, list);
        }

        let groupCount = 1n;
        const treeCounts: string[] = [];
        for (const piece of pieces.values()) {
            if (piece.length < 2) continue;
            const pieceSet = new Set(piece);
            const localEdges = pairEdges.filter(([a, b]) => pieceSet.has(a) && pieceSet.has(b));
            const trees = countSpanningTrees(piece, localEdges);
            treeCounts.push(trees.toString());
            groupCount *= trees;
        }
        yield frame(
            `Kirchhoff on each piece (sizes ${[...pieces.values()].map((p) => p.length).join(", ")}): determinant product ${treeCounts.join(" × ") || "1"} = ${groupCount}.`,
            5,
            { group: new Set(cross.map((edge) => edge.index)), contract: true },
        );

        count *= groupCount;
        yield frame(`Running product of MST counts is now ${count}.`, 6, {
            group: new Set(cross.map((edge) => edge.index)),
            contract: true,
        });

        const accepted = new Set<number>();
        for (const edge of group) {
            if (dsu.union(edge.a, edge.b)) {
                totalWeight += weight;
                accepted.add(edge.index);
            }
        }
        yield frame(
            `Union every weight-${weight} edge; ${accepted.size} edge(s) extend the MST, total weight ${totalWeight}.`,
            7,
            { accepted, rejected },
        );
    }

    yield frame(
        `Done: ${count} distinct minimum spanning tree(s) of total weight ${totalWeight}.`,
        8,
        { final: true },
    );
}

/** The Counting MST module, registered with the engine. */
const module: AlgorithmModule = {
    id: "counting-mst",
    name: "Counting Minimum Spanning Trees",
    category: "mst",
    complexity: { time: "O(E log E + Σ d³)", space: "O(V + E)" },
    defaultInput: {
        vertices: ["A", "B", "C", "D"],
        edges: [
            ["A", "B", 1],
            ["A", "C", 1],
            ["B", "C", 1],
            ["B", "D", 2],
            ["C", "D", 2],
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "sort edges by weight and start with one component per vertex",
        "for each distinct weight w in increasing order:",
        "contract all edges of weight less than w to get components",
        "build a multigraph of weight-w edges between distinct components",
        "form its Laplacian matrix L (degrees on the diagonal)",
        "delete one row and column and take the determinant",
        "multiply the running count by that determinant",
        "union every weight-w edge into the component structure",
        "done: product is the number of distinct minimum spanning trees",
    ],
    education: {
        intuition:
            "All minimum spanning trees share the same number of edges of each weight. Inside one weight group the heavier groups cannot interfere, so the choices decompose: contract what is already fixed, count the ways to pick a maximal forest from this group, then move on. Kirchhoff turns each forest count into a determinant of a tiny Laplacian.",
        invariants: [
            "After processing weight w, the union-find components equal those of any MST restricted to edges of weight at most w.",
            "Every MST uses exactly rank(H) edges from the weight-w multigraph H.",
            "The running product counts the MSTs of the processed weight classes.",
        ],
        correctness:
            "The graphic matroid exchange property implies that for each weight group the sets of edges that can appear in an MST are exactly the maximal forests of the group multigraph. Maximal forests in a graph with components C are independent products of spanning trees, one per component, so their number is the product of the Kirchhoff determinants. Choices in different groups are independent because contracting one group fixes its vertices, hence the product over groups is the total count.",
        complexityRationale:
            "Sorting costs O(E log E). The determinants run on matrices whose size is the number of components touched by a group, so the total determinant cost is Σ d_i³ for group sizes d_i, small for sparse graphs. Union-find work is near linear, and BigInt keeps the exponentially growing count exact.",
        uses: [
            "Reliability and redundancy analysis of networks",
            "Counting optimal designs in clustering and circuit layout",
            "Teaching the matroid structure behind Kruskal's algorithm",
        ],
        references: [
            "J. B. Kruskal, \"On the Shortest Spanning Subtree of a Graph\", 1956",
            "G. Kirchhoff, \"Über die Auflösung der Gleichungen, auf welche man bei der Untersuchung der linearen Vertheilung galvanischer Ströme geführt wird\", 1847",
        ],
        workedExample:
            "On the triangle A-B, A-C, B-C with unit weights plus B-D and C-D of weight 2: the weight-1 group is a triangle on A, B, C, which has 3 spanning trees; the weight-2 group joins the contracted triangle to D through two parallel edges, which has 2 spanning trees. The product 3 × 2 = 6 equals the MST count.",
    },
};

export default module;
