/**
 * effective-resistance.ts – Effective Resistance (electrical networks)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Replace every edge of a graph with a one-ohm resistor. The effective
 * resistance between two vertices u and v is the voltage difference that
 * appears when one unit of current is injected at u and withdrawn at v. It is
 * a genuine metric on the vertices and it equals the expected number of times
 * a random walk from u crosses the edge to v before returning to u. To get the
 * value for an edge, solve the linear system L x = e_u − e_v, where L is the
 * graph Laplacian, and read off x[u] − x[v].
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(E · V^3) – one dense solve per edge
 *   Space: O(V^2) for the Laplacian
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The edge being measured is BLUE (active).
 *   - Its endpoints are YELLOW (comparing) and CYAN (highlight).
 *   - Measured edges turn GREEN (path) once their resistance is known.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The resistance of an edge is 1 minus the fraction of spanning trees
 *     that avoid it, which connects it to Kirchhoff's tree theorem.
 *   - Edges in series add, edges in parallel combine reciprocally.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEdge, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

const DEFAULT_GRAPH: Record<string, string[]> = {
    A: ["B", "C"],
    B: ["A", "C", "D"],
    C: ["A", "B", "D"],
    D: ["B", "C", "E"],
    E: ["D"],
};

function edgeKey(a: string, b: string): string {
    return a < b ? `${a}|${b}` : `${b}|${a}`;
}

/** One undirected edge per unordered pair, regardless of input symmetry. */
function uniqueEdges(adjacency: Record<string, string[]>): Array<[string, string]> {
    const seen = new Set<string>();
    const edges: Array<[string, string]> = [];
    for (const [u, neighbors] of Object.entries(adjacency)) {
        for (const v of neighbors) {
            if (u === v) {
                continue;
            }
            const key = edgeKey(u, v);
            if (seen.has(key)) {
                continue;
            }
            seen.add(key);
            edges.push(u < v ? [u, v] : [v, u]);
        }
    }
    return edges;
}

/** Gaussian elimination with partial pivoting; null when the system is singular. */
function solveLinear(matrix: number[][], rhs: number[]): number[] | null {
    const n = rhs.length;
    const a = matrix.map((row, i) => [...row, rhs[i] as number]);
    for (let col = 0; col < n; col += 1) {
        let pivot = col;
        for (let row = col + 1; row < n; row += 1) {
            if (Math.abs(a[row]?.[col] ?? 0) > Math.abs(a[pivot]?.[col] ?? 0)) {
                pivot = row;
            }
        }
        if (Math.abs(a[pivot]?.[col] ?? 0) < 1e-12) {
            return null;
        }
        if (pivot !== col) {
            const tmp = a[pivot] as number[];
            a[pivot] = a[col] as number[];
            a[col] = tmp;
        }
        const pv = a[col]?.[col] ?? 1;
        for (let row = col + 1; row < n; row += 1) {
            const factor = (a[row]?.[col] ?? 0) / pv;
            if (factor === 0) {
                continue;
            }
            for (let k = col; k <= n; k += 1) {
                a[row]![k] = (a[row]?.[k] ?? 0) - factor * (a[col]?.[k] ?? 0);
            }
        }
    }
    const x = new Array<number>(n).fill(0);
    for (let row = n - 1; row >= 0; row -= 1) {
        let sum = a[row]?.[n] ?? 0;
        for (let col = row + 1; col < n; col += 1) {
            sum -= (a[row]?.[col] ?? 0) * (x[col] as number);
        }
        x[row] = sum / (a[row]?.[row] ?? 1);
    }
    return x;
}

function round(value: number): number {
    return Math.round(value * 10000) / 10000;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { graph?: Record<string, string[]> } | null) ?? {};
    const adjacency = task.graph ?? DEFAULT_GRAPH;

    const vertices = [
        ...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()]),
    ].sort();
    const pairs = uniqueEdges(adjacency);
    const indexOf = new Map(vertices.map((v, i) => [v, i]));
    const n = vertices.length;

    const nodes = makeGraphNodes(vertices.length > 0 ? vertices : ["A"]);
    const edges: VisualEdge[] = pairs.map(([u, v]) => ({
        id: `edge-${u}-${v}`,
        sourceId: `node-${u}`,
        targetId: `node-${v}`,
        label: "",
        state: "idle",
        directed: false,
    }));
    const nodeById = new Map(nodes.map((node) => [node.id, node]));

    const setNode = (v: string, state: EntityState): void => {
        const node = nodeById.get(`node-${v}`);
        if (node) {
            node.state = state;
        }
    };

    let step = 0;
    const snap = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((node) => ({ ...node })),
        edges: edges.map((edge) => ({ ...edge })),
        description,
        codeLineNumber,
        layout: "graph",
        meta,
    });

    yield snap("Building the Laplacian and choosing a ground vertex.", 0, {
        vertices: vertices.length,
        edges: pairs.length,
    });
    step += 1;

    if (n === 0) {
        yield snap("Empty graph – there is no resistance to measure.", 6, { resistances: {} });
        return;
    }

    const laplacian: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(0));
    for (const [u, v] of pairs) {
        const i = indexOf.get(u) as number;
        const j = indexOf.get(v) as number;
        laplacian[i]![i] = (laplacian[i]?.[i] ?? 0) + 1;
        laplacian[j]![j] = (laplacian[j]?.[j] ?? 0) + 1;
        laplacian[i]![j] = (laplacian[i]?.[j] ?? 0) - 1;
        laplacian[j]![i] = (laplacian[j]?.[i] ?? 0) - 1;
    }

    const ground = n - 1;
    const kept = vertices.map((_, i) => i).filter((i) => i !== ground);
    const reduced = kept.map((row) => kept.map((col) => laplacian[row]?.[col] ?? 0));

    const resistances: Record<string, number> = {};

    for (const [u, v] of pairs) {
        for (const node of nodes) {
            node.state = "unvisited";
        }
        for (const edge of edges) {
            edge.state = "idle";
        }
        setNode(u, "comparing");
        setNode(v, "highlight");
        const currentEdge = edges.find(
            (edge) => edge.sourceId === `node-${u}` && edge.targetId === `node-${v}`,
        );
        if (currentEdge) {
            currentEdge.state = "active";
        }

        yield snap(`Measuring the edge ${u}–${v}.`, 1, { edge: `${u}-${v}` });
        step += 1;

        const b = new Array<number>(n).fill(0);
        b[indexOf.get(u) as number] = 1;
        b[indexOf.get(v) as number] = -1;
        yield snap(`Inject one unit at ${u} and withdraw it at ${v}.`, 2, {
            source: u,
            sink: v,
        });
        step += 1;

        const rhs = kept.map((i) => b[i] as number);
        const solved = solveLinear(reduced, rhs);
        const potential = new Array<number>(n).fill(0);
        if (solved) {
            kept.forEach((vertexIndex, k) => {
                potential[vertexIndex] = solved[k] as number;
            });
        }
        const potentialMeta: Record<string, number> = {};
        vertices.forEach((vertex, i) => {
            potentialMeta[vertex] = round(potential[i] as number);
        });
        yield snap(
            solved
                ? `Solved the grounded system – potentials are ${vertices
                      .map((vertex, i) => `${vertex}=${round(potential[i] as number)}`)
                      .join(", ")}.`
                : "The grounded system is singular – the graph is disconnected.",
            3,
            { potentials: potentialMeta },
        );
        step += 1;

        const resistance = solved
            ? (potential[indexOf.get(u) as number] as number) -
              (potential[indexOf.get(v) as number] as number)
            : Number.POSITIVE_INFINITY;
        resistances[`${u}-${v}`] = resistance;
        yield snap(
            solved
                ? `The voltage drop gives R(${u}, ${v}) = ${round(resistance)}.`
                : `R(${u}, ${v}) is infinite because no current can flow.`,
            4,
            { resistance: Number.isFinite(resistance) ? round(resistance) : "infinite" },
        );
        step += 1;

        if (currentEdge) {
            currentEdge.state = "path";
            currentEdge.label = Number.isFinite(resistance) ? String(round(resistance)) : "∞";
        }
        yield snap(`Stored the resistance on the edge ${u}–${v}.`, 5, {
            measured: Object.keys(resistances).length,
        });
        step += 1;
    }

    for (const node of nodes) {
        node.state = "sorted";
    }
    for (const edge of edges) {
        edge.state = "path";
    }
    yield snap("Done: every edge carries its effective resistance.", 6, {
        resistances: Object.fromEntries(
            Object.entries(resistances).map(([key, value]) => [
                key,
                Number.isFinite(value) ? value : "infinite",
            ]),
        ) as Record<string, number | string>,
    });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Treat edges as one-ohm resistors. Inject one unit of current at one endpoint and pull it out at the other; the voltage difference that the network settles into is the effective resistance. It behaves like a distance and also measures how strongly an edge participates in connecting the graph.",
        invariants: [
            "Potentials are defined up to an additive constant, fixed by grounding one vertex at zero.",
            "Kirchhoff's current law holds at every non-terminal vertex.",
            "Effective resistance is symmetric and satisfies the triangle inequality.",
        ],
        correctness:
            "The current vector b is divergence-free, so it is orthogonal to the constant vector and lies in the range of the Laplacian. Removing the ground row and column leaves an invertible system on a connected graph, whose solution gives the unique potential with grounded value zero. The voltage drop across the edge is then the effective resistance by definition, and Ohm's law confirms the injected current equals the drop divided by resistance.",
        complexityRationale:
            "Each edge needs one dense solve of an (V−1) by (V−1) system, which costs O(V^3) with Gaussian elimination, for O(E·V^3) overall. The Laplacian and its factorization use O(V^2) space.",
        uses: [
            "Measuring how tightly two vertices are coupled in a network",
            "Random-walk hitting times and commute times",
            "Spectral sparsification and graph partitioning",
            "Robustness analysis of power and communication grids",
        ],
        references: [
            "Doyle and Snell, Random Walks and Electric Networks (1984)",
            "Klein and Randic, Resistance distance (Journal of Mathematical Chemistry, 1993)",
            "Kirchhoff's matrix-tree theorem (1847)",
        ],
        workedExample:
            "On a triangle each edge sits in parallel with a two-edge path, so R = 1 || 2 = 2/3. Solving L x = e_u − e_v with the third vertex grounded reproduces x[u] − x[v] = 2/3.",
    },
    id: "effective-resistance",
    name: "Effective Resistance",
    category: "graph",
    complexity: { time: "O(E·V³)", space: "O(V²)" },
    defaultInput: { graph: DEFAULT_GRAPH },
    visualType: "graph",
    run,
    pseudocode: [
        "build the Laplacian L and pick a ground vertex",
        "for each edge (u, v) of the graph",
        "set the current vector b = e_u − e_v",
        "solve L x = b with the ground row removed",
        "set R(u, v) = x[u] − x[v]",
        "store the resistance on the edge",
        "done: every edge carries its effective resistance",
    ],
};

export default module;
