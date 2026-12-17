/**
 * hitting-time-matrix.ts – Expected Hitting Times and the Kemeny Constant
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * For a random walk on an undirected graph, the hitting time H(i, j) is the
 * expected number of steps to reach j starting from i. First-step analysis
 * gives H(j, j) = 0 and, for i ≠ j, H(i, j) = 1 + average of H(k, j) over the
 * neighbors k of i. That is one linear system per target j, solved here by
 * Gaussian elimination. Averaging the rows against the stationary
 * distribution gives the Kemeny constant, the expected time to reach a
 * random vertex drawn from the stationary distribution, which measures how
 * fast the walk mixes.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V^4) – V targets times an O(V^3) solve
 *   Space: O(V^2) for the matrix and the elimination workspace
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The target vertex is GOLD (comparing); its component is BLUE (visited).
 *   - Vertices outside the component stay gray and get the sentinel -1.
 *   - Meta carries the current row, the matrix so far, and the Kemeny constant.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every finite row satisfies the Bellman equations exactly.
 *   - On the complete graph K_n, H(i, j) = n - 1 and the Kemeny constant is
 *     (n - 1)^2 / n.
 *   - Unreachable pairs are marked -1 rather than reported as infinity.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

const DEFAULT_GRAPH: Record<string, string[]> = {
    A: ["B", "C"],
    B: ["A", "D"],
    C: ["A", "D", "E"],
    D: ["B", "C", "E"],
    E: ["C", "D", "F"],
    F: ["E"],
};

/** Turn the input into a symmetric, sorted adjacency list. */
function normalize(input: unknown): Record<string, string[]> {
    const task = (input as { graph?: Record<string, string[]> } | null) ?? {};
    const source = task.graph ?? DEFAULT_GRAPH;
    const labels = [...new Set([...Object.keys(source), ...Object.values(source).flat()])].sort();
    const sets = new Map(labels.map((label) => [label, new Set<string>()]));
    for (const [u, neighbors] of Object.entries(source)) {
        const su = sets.get(u);
        if (!su) continue;
        for (const v of neighbors) {
            const sv = sets.get(v);
            if (!sv || v === u) continue;
            su.add(v);
            sv.add(u);
        }
    }
    const adjacency: Record<string, string[]> = {};
    for (const label of labels) adjacency[label] = [...(sets.get(label) as Set<string>)].sort();
    return adjacency;
}

/** Gaussian elimination with partial pivoting for a small dense system. */
function solveLinear(system: number[][], rhs: number[]): number[] {
    const n = rhs.length;
    const matrix = system.map((row, i) => [...row, rhs[i]]);
    for (let col = 0; col < n; col++) {
        let pivot = col;
        for (let row = col + 1; row < n; row++) {
            if (Math.abs(matrix[row][col]) > Math.abs(matrix[pivot][col])) pivot = row;
        }
        if (Math.abs(matrix[pivot][col]) < 1e-12) continue;
        [matrix[col], matrix[pivot]] = [matrix[pivot], matrix[col]];
        const lead = matrix[col][col];
        for (let c = col; c <= n; c++) matrix[col][c] /= lead;
        for (let row = 0; row < n; row++) {
            if (row === col) continue;
            const factor = matrix[row][col];
            if (factor === 0) continue;
            for (let c = col; c <= n; c++) matrix[row][c] -= factor * matrix[col][c];
        }
    }
    return matrix.map((row) => row[n]);
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const adjacency = normalize(input);
    const labels = Object.keys(adjacency);
    const n = labels.length;
    const index = new Map(labels.map((label, i) => [label, i]));
    const degree = labels.map((label) => adjacency[label].length);
    const nodes = makeGraphNodes(labels.length > 0 ? labels : ["A"]);
    const edges = makeGraphEdges(adjacency);
    let step = 0;

    const componentOf = (start: string): string[] => {
        const seen = new Set([start]);
        const queue = [start];
        while (queue.length > 0) {
            const u = queue.shift() as string;
            for (const v of adjacency[u]) {
                if (!seen.has(v)) {
                    seen.add(v);
                    queue.push(v);
                }
            }
        }
        return [...seen].sort();
    };
    const components: string[][] = [];
    const assigned = new Set<string>();
    for (const label of labels) {
        if (assigned.has(label)) continue;
        const comp = componentOf(label);
        for (const v of comp) assigned.add(v);
        components.push(comp);
    }
    const totalEdges = labels.reduce((sum, label) => sum + adjacency[label].length, 0) / 2;
    const stationary = labels.map((label) =>
        totalEdges === 0 ? 0 : degree[index.get(label) as number] / (2 * totalEdges),
    );

    const rows: number[][] = [];
    let target = "";
    let kemeny = 0;

    const paint = (): void => {
        const inComponent = new Set(target === "" ? [] : componentOf(target));
        for (const node of nodes) {
            node.state = (
                node.label === target
                    ? "comparing"
                    : inComponent.has(node.label)
                      ? "visited"
                      : "unvisited"
            ) as EntityState;
        }
        for (const edge of edges) edge.state = "idle";
    };

    const snap = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        paint();
        return {
            stepNumber: step++,
            entities: nodes.map((node) => ({ ...node })),
            edges: edges.map((edge) => ({ ...edge })),
            description,
            codeLineNumber,
            layout: "graph",
            meta: {
                labels: labels.join(","),
                target,
                stationary,
                matrix: rows.map((row) => [...row]),
                kemeny,
                ...meta,
            },
        };
    };

    if (labels.length === 0) {
        yield snap("Empty graph – there are no hitting times to compute.", 0);
        return;
    }

    yield snap(`Read ${n} node(s) and ${totalEdges} edge(s).`, 0);
    yield snap(
        `Transition probability along each edge is 1 / degree; stationary weight of a vertex is degree / (2E).`,
        1,
        { maxDegree: Math.max(...degree) },
    );

    for (const t of labels) {
        target = t;
        const comp = componentOf(t);
        const unknown = comp.filter((v) => v !== t);
        yield snap(
            `Target ${t}: write H(${t}, ${t}) = 0 and one first-step equation for each of the ${unknown.length} other node(s) in its component.`,
            2,
            { component: comp.join(","), unknowns: unknown.length },
        );

        const size = unknown.length;
        const solution: number[] = [];
        if (size > 0) {
            const system: number[][] = [];
            const rhs: number[] = [];
            for (let r = 0; r < size; r++) {
                const i = unknown[r];
                const row = new Array(size).fill(0);
                row[r] = 1;
                for (const k of adjacency[i]) {
                    const c = unknown.indexOf(k);
                    if (c >= 0) row[c] -= 1 / degree[index.get(i) as number];
                }
                system.push(row);
                rhs.push(1);
            }
            const solved = solveLinear(system, rhs);
            for (let r = 0; r < size; r++) solution.push(solved[r]);
        }

        const row = labels.map(() => -1);
        for (let r = 0; r < size; r++)
            row[index.get(unknown[r]) as number] = Math.round(solution[r] * 1e6) / 1e6;
        row[index.get(t) as number] = 0;
        rows.push(row);
        yield snap(
            `Solve the system; expected hitting times to ${t} are ${unknown.map((v, r) => `${v}=${solution[r].toFixed(3)}`).join(", ") || "empty"}.`,
            3,
            { hitting: row, solution },
        );
        yield snap(`Store the row for target ${t}; vertices outside its component stay at -1.`, 4, {
            hitting: row,
            unreachable: row.filter((x) => x === -1).length,
        });
    }

    let weighted = 0;
    const componentConstants: Array<[string, number]> = [];
    for (const comp of components) {
        const edgeCount = comp.reduce((sum, v) => sum + adjacency[v].length, 0) / 2;
        const start = comp[0];
        let constant = 0;
        for (const j of comp) {
            const localPi = edgeCount === 0 ? 0 : degree[index.get(j) as number] / (2 * edgeCount);
            constant += localPi * rows[index.get(start) as number][index.get(j) as number];
        }
        const weight = totalEdges === 0 ? 0 : edgeCount / totalEdges;
        weighted += weight * constant;
        componentConstants.push([comp.join("+"), Math.round(constant * 1e6) / 1e6]);
    }
    kemeny = Math.round(weighted * 1e6) / 1e6;
    target = "";
    yield snap(
        `Average the rows with the stationary distribution: Kemeny constant ${kemeny.toFixed(4)}.`,
        5,
        { componentConstants, stationary },
    );

    for (const node of nodes) node.state = "sorted";
    yield snap(
        `Done: the hitting-time matrix is complete and the Kemeny constant is ${kemeny.toFixed(4)}.`,
        6,
        { final: true },
    );
}

const module: AlgorithmModule = {
    id: "hitting-time-matrix",
    name: "Hitting Times and Kemeny Constant",
    category: "graph",
    complexity: { time: "O(V^4)", space: "O(V^2)" },
    defaultInput: { graph: DEFAULT_GRAPH },
    visualType: "graph",
    run,
    pseudocode: [
        "read the undirected graph and its degrees",
        "set the random-walk transition probability to 1 / degree at each vertex",
        "for each target vertex t, write H(t, t) = 0 and H(i, t) = 1 + average over neighbors",
        "solve the linear system for the expected hitting times",
        "store the row; unreachable vertices stay marked -1",
        "combine the rows with the stationary distribution to get the Kemeny constant",
        "done: report the hitting-time matrix and the Kemeny constant",
    ],
    education: {
        intuition:
            "Imagine a token wandering the graph, at each step choosing a random edge. Hitting time asks how long until the token first lands on a chosen vertex. Conditioning on the first step turns that question into equations: from i you spend one step and then land on a neighbor. Solving all of them at once gives the whole row. The Kemeny constant averages these times over a random destination, so it captures how quickly the walk forgets where it started.",
        invariants: [
            "The target has hitting time zero from itself.",
            "Every finite entry satisfies H(i, t) = 1 + average of H(k, t) over neighbors k.",
            "Vertices in other components are marked -1 because they are unreachable.",
        ],
        correctness:
            "First-step analysis is exact: conditioning on the first move gives the stated equations, and the matrix I - P restricted to the non-target vertices of an irreducible component is nonsingular, so the solution is unique. Uniqueness means Gaussian elimination recovers the true expected times. The Kemeny constant identity K = sum over j of pi_j H(i, j), independent of the start i, follows from stationarity, and averaging per component weights them correctly for a disconnected walk.",
        complexityRationale:
            "There are V targets, and each requires assembling and solving a system of at most V - 1 equations. Dense Gaussian elimination is O(V^3), so the V targets total O(V^4) time. The matrix and elimination workspace are O(V^2), plus O(V + E) for the graph.",
        uses: [
            "Estimating mixing time and the difficulty of navigating a network",
            "Ranking vertices by how central they are to random-walk reachability",
            "Analyzing cover times and search processes on graphs",
        ],
        references: [
            "Kemeny and Snell, Finite Markov Chains, Van Nostrand (1960)",
            "Aldous and Fill, Reversible Markov Chains and Random Walks on Graphs (2002)",
            "Doyle and Snell, Random Walks and Electric Networks, Carus Mathematical Monographs (1984)",
        ],
        workedExample:
            "On the triangle K3 every step reaches any other vertex with probability 1/2, so H(i, j) = 2 for i ≠ j. The stationary distribution is uniform, giving K = (1/3)(0 + 2 + 2) = 4/3, which matches (n - 1)^2 / n for n = 3.",
    },
};

export default module;
