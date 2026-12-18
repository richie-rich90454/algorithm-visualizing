/**
 * best-theorem-eulerian-circuits.ts – Counting Eulerian Circuits (BEST Theorem)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An Eulerian circuit of a directed graph is a closed walk that uses every arc
 * exactly once. Finding one is easy (Hierholzer), but counting them is a lovely
 * application of the directed Matrix-Tree theorem. For a connected directed
 * graph whose in-degree equals its out-degree at every vertex, the BEST theorem
 * states
 *
 *   number of Eulerian circuits starting with a fixed arc
 *       = t_w · ∏_v (outdeg(v) − 1)!
 *
 * where t_w is the number of in-arborescences rooted at w, i.e. spanning trees
 * whose arcs all point toward w. By the directed Matrix-Tree theorem t_w is the
 * determinant of the Laplacian L = D_out − A with row and column w deleted.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^3 + n! ) for the exact determinant by expansion on small graphs
 *   Space: O(n^2)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Vertices with balanced degrees are BLUE (visited); an imbalance is RED.
 *   - The chosen root is PURPLE (pivot).
 *   - The arcs of the graph are drawn with arrowheads.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The formula applies exactly when the graph is Eulerian.
 *   - t_w does not depend on the choice of root in an Eulerian graph.
 *   - A non-Eulerian graph reports zero circuits.
 */

import type { AlgorithmModule, MetaValue, VisualEdge, VisualEntity, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

const factorial = (k: number): number => {
    let result = 1;
    for (let i = 2; i <= k; i += 1) {
        result *= i;
    }
    return result;
};

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { graph?: Record<string, string[]>; root?: string } | null) ?? {};
    const adjacency: Record<string, string[]> = task.graph ?? {
        A: ["B", "C"],
        B: ["A", "C"],
        C: ["A", "B"],
    };

    const labels = [
        ...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()]),
    ].sort();
    const n = labels.length;
    const index = new Map(labels.map((label, i) => [label, i]));

    const arcs: Array<[string, string]> = [];
    const arcSet = new Set<string>();
    for (const u of labels) {
        for (const v of adjacency[u] ?? []) {
            if (u === v) {
                continue;
            }
            const k = `${u}->${v}`;
            if (!arcSet.has(k)) {
                arcSet.add(k);
                arcs.push([u, v]);
            }
        }
    }

    const outdeg = new Map<string, number>(labels.map((l) => [l, 0]));
    const indeg = new Map<string, number>(labels.map((l) => [l, 0]));
    for (const [u, v] of arcs) {
        outdeg.set(u, (outdeg.get(u) ?? 0) + 1);
        indeg.set(v, (indeg.get(v) ?? 0) + 1);
    }

    const nodes = makeGraphNodes(labels);
    const edges: VisualEdge[] = arcs.map(([u, v]) => ({
        id: `edge-${u}-${v}`,
        sourceId: `node-${u}`,
        targetId: `node-${v}`,
        label: "",
        state: "idle",
        directed: true,
    }));

    let step = 0;
    const snap = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
        focus: string[] = [],
        bad: string[] = [],
    ): VisualFrame => {
        const entities: VisualEntity[] = nodes.map((node) => ({
            ...node,
            state: bad.includes(node.label)
                ? "error"
                : focus.includes(node.label)
                  ? "comparing"
                  : "visited",
        }));
        return {
            stepNumber: step++,
            entities,
            edges: edges.map((edge) => ({ ...edge })),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: { vertices: n, arcs: arcs.length, ...extra },
        };
    };

    yield snap(
        `Read ${arcs.length} directed arc(s) on ${n} vertices: ${arcs.map(([u, v]) => `${u}→${v}`).join(", ") || "none"}.`,
        0,
    );

    // shortcut: the determinant is expanded along rows, which is n! work.
    if (n > 8) {
        yield snap(`Input has ${n} vertices; the exact determinant is capped at 8.`, 0, {
            eulerian: "undecided",
            capped: true,
        });
        return;
    }

    const unbalanced = labels.filter((l) => (outdeg.get(l) ?? 0) !== (indeg.get(l) ?? 0));
    const balanced = unbalanced.length === 0;
    yield snap(
        balanced
            ? "Every vertex has in-degree = out-degree."
            : `Degree imbalance at ${unbalanced.join(", ")}.`,
        1,
        { balanced },
        [],
        unbalanced,
    );

    const active = labels.filter((l) => (outdeg.get(l) ?? 0) + (indeg.get(l) ?? 0) > 0);
    const seen = new Set<string>();
    if (active.length > 0) {
        const stack = [active[0] as string];
        seen.add(active[0] as string);
        while (stack.length > 0) {
            const u = stack.pop() as string;
            for (const v of adjacency[u] ?? []) {
                if (!seen.has(v)) {
                    seen.add(v);
                    stack.push(v);
                }
            }
            for (const [a, b] of arcs) {
                if (b === u && !seen.has(a)) {
                    seen.add(a);
                    stack.push(a);
                }
            }
        }
    }
    const connected = active.every((l) => seen.has(l));
    yield snap(
        connected
            ? "All arcs lie in one weakly connected component."
            : "The arcs split into several components.",
        2,
        { connected },
    );

    const root =
        task.root && index.has(task.root)
            ? task.root
            : (labels.find((l) => (outdeg.get(l) ?? 0) > 0) ?? labels[0] ?? "");
    yield snap(`Choose the root w = ${root}.`, 3, { root }, [root]);

    const eulerian = balanced && connected && arcs.length > 0;

    const laplacian: number[][] = Array.from({ length: n }, (_, i) =>
        Array.from({ length: n }, (_, j) => (i === j ? (outdeg.get(labels[i] ?? "") ?? 0) : 0)),
    );
    for (const [u, v] of arcs) {
        const iu = index.get(u);
        const iv = index.get(v);
        if (iu !== undefined && iv !== undefined) {
            laplacian[iu]![iv] = (laplacian[iu]?.[iv] ?? 0) - 1;
        }
    }
    yield snap("Build the directed Laplacian L = D_out − A.", 4, {
        laplacian: laplacian.map((row) => [...row]),
    });

    function* determinant(m: number[][]): Generator<VisualFrame, number, unknown> {
        const size = m.length;
        if (size === 0) {
            return 1;
        }
        if (size === 1) {
            const value = m[0]?.[0] ?? 0;
            yield snap(`1×1 minor [${value}] has determinant ${value}.`, 5, { determinant: value });
            return value;
        }
        if (size === 2) {
            const value = (m[0]?.[0] ?? 0) * (m[1]?.[1] ?? 0) - (m[0]?.[1] ?? 0) * (m[1]?.[0] ?? 0);
            yield snap(`2×2 minor has determinant ${value}.`, 5, { determinant: value });
            return value;
        }
        let sum = 0;
        for (let col = 0; col < size; col += 1) {
            const minor = m.slice(1).map((row) => row.filter((_, j) => j !== col));
            const sub = yield* determinant(minor);
            const sign = col % 2 === 0 ? 1 : -1;
            sum += sign * (m[0]?.[col] ?? 0) * sub;
        }
        yield snap(`Expanded a ${size}×${size} minor to determinant ${sum}.`, 5, {
            determinant: sum,
        });
        return sum;
    }

    let arborescences = 0;
    if (eulerian) {
        const rootIndex = index.get(root) ?? 0;
        const minor = laplacian
            .filter((_, i) => i !== rootIndex)
            .map((row) => row.filter((_, j) => j !== rootIndex));
        arborescences = yield* determinant(minor);
    } else {
        yield snap("The graph is not Eulerian, so the arborescence count is not used.", 5, {
            determinant: 0,
        });
    }

    let product = 1;
    const factors: number[] = [];
    for (const label of labels) {
        const out = outdeg.get(label) ?? 0;
        const factor = factorial(Math.max(0, out - 1));
        factors.push(factor);
        product *= factor;
        yield snap(`(outdeg(${label}) − 1)! = ${factor}.`, 6, { factor }, [label]);
    }
    yield snap(`Multiply the factors: ${product}.`, 6, { product });

    const count = eulerian ? arborescences * product : 0;
    yield snap(
        eulerian
            ? `Done – ${arborescences} arborescence(s) × ${product} = ${count} Eulerian circuit(s) per fixed first arc.`
            : "Done – the graph is not Eulerian, so there are 0 Eulerian circuits.",
        7,
        {
            eulerian,
            arborescences,
            factors,
            count,
        },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "An Eulerian circuit walks every arc once and returns home. Think of each visit as choosing an outgoing arc; the last arc out of every vertex other than the start is forced into a tree that funnels back to the start. Counting those trees (a determinant) and the ways to order the remaining arcs at each vertex (factorials) counts the circuits.",
        invariants: [
            "A graph with an Eulerian circuit must be balanced and all its arcs must lie in one component.",
            "The arborescence count is independent of the root in an Eulerian graph.",
            "Each Eulerian circuit corresponds to one arborescence plus one ordering of the non-final outgoing arcs at every vertex.",
        ],
        correctness:
            "Fix the first arc out of w. For every other arc leaving a vertex, the BEST bijection pairs a circuit with (a) the last-exit tree toward w and (b) an ordering of the other outgoing arcs at each vertex. The tree is an in-arborescence rooted at w, counted by the directed Matrix-Tree theorem as the determinant of the reduced Laplacian. The orderings contribute ∏(outdeg−1)!. Multiplying the two independent choices gives the count, and a non-Eulerian graph has no circuit at all.",
        complexityRationale:
            "Building the Laplacian is O(n + m). The determinant is computed by Laplace expansion, which is O(n!) in the worst case but fine for the small graphs shown; a production version would use fraction-free elimination in O(n^3). The matrices take O(n^2) space.",
        uses: [
            "Counting Eulerian circuits in de Bruijn and genome assembly graphs",
            "Sanity checks in Eulerian path solvers",
            "Enumerating circular sequences and universal cycles",
            "Teaching the directed Matrix-Tree theorem",
        ],
        references: [
            "W. T. Tutte and C. A. B. Smith, On unicursal paths in a network of degree 4, 1941",
            "N. G. de Bruijn and T. van Aardenne-Ehrenfest, Circuits and trees in oriented linear graphs, 1951",
            "J. A. Davis and J. B. LeBrun, BEST theorem, in Handbook of Graph Theory",
        ],
        workedExample:
            "For the complete directed graph on three vertices each vertex has out-degree 2. The reduced Laplacian is [[2, −1], [−1, 2]] with determinant 3, and ∏(2−1)! = 1, so exactly 3 Eulerian circuits start with a fixed arc.",
    },
    id: "best-theorem-eulerian-circuits",
    name: "Counting Eulerian Circuits (BEST)",
    category: "graph",
    complexity: { time: "O(n^3 + n!)", space: "O(n^2)" },
    defaultInput: {
        graph: { A: ["B", "C"], B: ["A", "C"], C: ["A", "B"] },
    },
    visualType: "graph",
    run,
    pseudocode: [
        "read the directed graph and list every arc",
        "check in-degree(v) = out-degree(v) for every vertex",
        "check that all arcs lie in one connected component",
        "choose a root vertex w",
        "build the Laplacian L = D_out − A",
        "delete row and column w and compute t_w ← det(L_w)",
        "multiply t_w by (outdeg(v) − 1)! for every vertex",
        "done: report t_w, the factorial factors, and the circuit count",
    ],
};

export default module;
