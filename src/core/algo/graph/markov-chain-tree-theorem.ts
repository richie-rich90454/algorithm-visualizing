/**
 * markov-chain-tree-theorem.ts - Markov Chain Tree Theorem
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * For an irreducible Markov chain with transition matrix P, the stationary
 * distribution is proportional to the weights of directed spanning trees.
 * Root a tree at vertex r and orient every edge toward r; the weight of such
 * an in-arborescence is the product of its transition probabilities. The
 * theorem says pi[r] is the sum of those weights over all in-arborescences
 * rooted at r, divided by the total over all roots. The sums are exactly the
 * principal minors of I - P, so one determinant per root yields pi.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V^4) - one O(V^3) determinant for each of the V roots
 *   Space: O(V^2) for the transition matrix and its minors
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The root being processed is PINK (highlight).
 *   - Every other vertex is ORANGE (visited) while its minor is evaluated.
 *   - The final frame paints the vertices by their stationary mass.
 */
import type { AlgorithmModule, EntityState, MetaValue, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

interface WeightedEdge {
    from: string;
    to: string;
    weight: number;
}

interface Input {
    edges?: Array<[string, string, number]>;
}

const FALLBACK: Array<[string, string, number]> = [
    ["A", "B", 2],
    ["B", "A", 1],
    ["B", "C", 3],
    ["C", "A", 1],
    ["C", "B", 1],
];

/** Determinant by Gaussian elimination with partial pivoting. */
function determinant(matrix: number[][]): number {
    const n = matrix.length;
    const work = matrix.map((row) => row.slice());
    let result = 1;
    for (let col = 0; col < n; col += 1) {
        let pivot = col;
        for (let row = col + 1; row < n; row += 1) {
            if (Math.abs(work[row]?.[col] ?? 0) > Math.abs(work[pivot]?.[col] ?? 0)) {
                pivot = row;
            }
        }
        if (Math.abs(work[pivot]?.[col] ?? 0) < 1e-12) {
            return 0;
        }
        if (pivot !== col) {
            const swap = work[pivot] as number[];
            work[pivot] = work[col] as number[];
            work[col] = swap;
            result = -result;
        }
        const diagonal = work[col]?.[col] ?? 0;
        result *= diagonal;
        for (let row = col + 1; row < n; row += 1) {
            const factor = (work[row]?.[col] ?? 0) / diagonal;
            for (let j = col; j < n; j += 1) {
                (work[row] as number[])[j] = (work[row]?.[j] ?? 0) - factor * (work[col]?.[j] ?? 0);
            }
        }
    }
    return result;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Input | null) ?? {};
    const rawEdges = Array.isArray(task.edges) && task.edges.length > 0 ? task.edges : FALLBACK;
    const seen = new Set<string>();
    const parsed: WeightedEdge[] = [];
    for (const entry of rawEdges) {
        if (!Array.isArray(entry) || entry.length < 3) continue;
        const [from, to, weight] = entry;
        if (typeof from !== "string" || typeof to !== "string" || from === to) continue;
        const numeric = Number(weight);
        if (!Number.isFinite(numeric) || numeric <= 0) continue;
        const key = `${from}|${to}`;
        if (seen.has(key)) continue;
        seen.add(key);
        parsed.push({ from, to, weight: numeric });
    }
    const labels = [...new Set(parsed.flatMap((edge) => [edge.from, edge.to]))].sort();
    if (labels.length === 0) {
        labels.push("A");
    }
    const index = new Map(labels.map((label, position) => [label, position]));
    const size = labels.length;
    const weights: number[][] = Array.from({ length: size }, () => new Array<number>(size).fill(0));
    for (const edge of parsed) {
        const i = index.get(edge.from) ?? 0;
        const j = index.get(edge.to) ?? 0;
        (weights[i] as number[])[j] = (weights[i]?.[j] ?? 0) + edge.weight;
    }
    const transition: number[][] = Array.from({ length: size }, (_, i) => {
        const row = weights[i] ?? [];
        const total = row.reduce((sum, value) => sum + value, 0);
        return row.map((value) => (total > 0 ? value / total : 0));
    });
    for (let i = 0; i < size; i += 1) {
        if ((weights[i] ?? []).every((value) => value === 0)) {
            (transition[i] as number[])[i] = 1;
        }
    }

    const adjacency: Record<string, string[]> = {};
    for (const label of labels) {
        adjacency[label] = [];
    }
    for (const edge of parsed) {
        adjacency[edge.from]?.push(edge.to);
    }
    const nodes = makeGraphNodes(labels);
    const edges = makeGraphEdges(adjacency);
    const nodeById = new Map(nodes.map((node) => [node.id, node]));
    for (const edge of edges) {
        const source = edge.sourceId.replace("node-", "");
        const target = edge.targetId.replace("node-", "");
        const weight =
            parsed.find((entry) => entry.from === source && entry.to === target)?.weight ?? 0;
        edge.label = String(weight);
    }
    const setNode = (label: string, state: EntityState): void => {
        const node = nodeById.get(`node-${label}`);
        if (node) node.state = state;
    };

    let step = 0;
    const snap = (
        description: string,
        line: number,
        meta: Record<string, MetaValue>,
    ): VisualFrame => {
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
        `Read ${parsed.length} directed edge(s) and normalize each row into a transition matrix.`,
        0,
        { vertices: size },
    );

    const laplacian: number[][] = Array.from({ length: size }, (_, i) =>
        Array.from({ length: size }, (_, j) =>
            i === j ? 1 - (transition[i]?.[i] ?? 0) : -(transition[i]?.[j] ?? 0),
        ),
    );

    const tau = new Array<number>(size).fill(0);
    for (let root = 0; root < size; root += 1) {
        for (const label of labels) {
            setNode(label, label === labels[root] ? "highlight" : "visited");
        }
        const minor: number[][] = [];
        for (let i = 0; i < size; i += 1) {
            if (i === root) continue;
            const row: number[] = [];
            for (let j = 0; j < size; j += 1) {
                if (j === root) continue;
                row.push(laplacian[i]?.[j] ?? 0);
            }
            minor.push(row);
        }
        yield snap(
            `Root ${labels[root]}: delete row and column ${labels[root]} from I - P to form the minor.`,
            1,
            { root: labels[root] ?? "", minorSize: minor.length },
        );
        const value = determinant(minor);
        tau[root] = value;
        const node = nodeById.get(`node-${labels[root]}`);
        if (node) node.label = value.toFixed(3);
        yield snap(
            `Root ${labels[root]}: tau = ${value.toFixed(4)} is the total weight of in-arborescences rooted there.`,
            2,
            { root: labels[root] ?? "", tau: value, tauSoFar: [...tau] },
        );
    }

    const total = tau.reduce((sum, value) => sum + value, 0);
    yield snap(
        `Sum the tree weights: ${tau.map((value) => value.toFixed(3)).join(" + ")} = ${total.toFixed(4)}.`,
        3,
        {
            tau: [...tau],
            total,
        },
    );

    const pi = tau.map((value) => (total > 0 ? value / total : 1 / size));
    for (let i = 0; i < size; i += 1) {
        const node = nodeById.get(`node-${labels[i]}`);
        if (node) {
            node.label = pi[i]?.toFixed(3) ?? "0";
            node.state = "comparing";
        }
    }
    yield snap(`Normalize: pi = [${pi.map((value) => value.toFixed(4)).join(", ")}].`, 4, {
        pi: [...pi],
    });

    let residual = 0;
    for (let j = 0; j < size; j += 1) {
        let value = 0;
        for (let i = 0; i < size; i += 1) {
            value += (pi[i] ?? 0) * (transition[i]?.[j] ?? 0);
        }
        residual = Math.max(residual, Math.abs(value - (pi[j] ?? 0)));
    }
    yield snap(`Check pi times P = pi: largest residual ${residual.toExponential(2)}.`, 5, {
        residual,
        pi: [...pi],
    });

    for (const label of labels) {
        setNode(label, "sorted");
    }
    yield snap(
        `Done: stationary distribution ${labels.map((label, i) => `${label}=${(pi[i] ?? 0).toFixed(3)}`).join(", ")}.`,
        6,
        { pi: [...pi], tau: [...tau] },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A stationary distribution is a long-run balance of probability mass. The tree theorem explains where that balance comes from: every directed spanning tree rooted at a vertex contributes with the product of its edge probabilities, so a vertex that many high-probability trees flow into receives more stationary mass.",
        invariants: [
            "Each in-arborescence rooted at r has exactly one outgoing edge from every non-root vertex on the path toward r.",
            "The determinant of the r-th principal minor of I - P equals the total in-arborescence weight at r.",
            "The normalized tree weights form a probability vector that satisfies pi times P equals pi.",
        ],
        correctness:
            "Expanding the principal minor of I - P enumerates a cycle-free selection of one outgoing edge per non-root vertex, and each surviving term is exactly an in-arborescence weight, so the determinant is the tree weight at the root. Because every stationary vector must satisfy balance at each vertex, the vector of tree weights is stationary, and normalizing makes it a probability distribution. Irreducibility makes the stationary distribution unique, so the normalized tree weights are exactly pi.",
        complexityRationale:
            "Each determinant costs O(V^3) by Gaussian elimination and there are V roots, giving O(V^4) time. The transition matrix and one minor are held at a time, which is O(V^2) space.",
        uses: [
            "Proving the existence and uniqueness of stationary distributions in Markov chain theory",
            "Combinatorial formulas for equilibrium in queuing and reliability models",
            "Sensitivity analysis of how edge probabilities reshape long-run behavior",
        ],
        references: [
            "Broder and Karlin, Bounds on the Cover Time, 1989",
            "Aldous and Fill, Reversible Markov Chains and Random Walks on Graphs, Chapter 2",
            "Tutte, Graph Theory, Chapter 6 (directed matrix-tree theorem)",
        ],
        workedExample:
            "For the chain A to B (2), B to A (1), B to C (3), C to A (1), C to B (1), row normalization gives P. Deleting root A leaves a two-by-two minor whose determinant is the total weight of trees flowing into A, and the same is done for B and C; dividing each determinant by their sum gives the stationary probabilities.",
    },
    id: "markov-chain-tree-theorem",
    name: "Markov Chain Tree Theorem",
    category: "graph",
    complexity: { time: "O(V^4)", space: "O(V^2)" },
    defaultInput: {
        edges: [
            ["A", "B", 2],
            ["B", "A", 1],
            ["B", "C", 3],
            ["C", "A", 1],
            ["C", "B", 1],
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "read the directed weighted graph and normalize each row into a transition matrix P",
        "for each root r build L = I - P and delete row r and column r",
        "compute tau[r] as the determinant of that minor",
        "sum the tau values over all roots",
        "set pi[r] = tau[r] divided by the sum of tau",
        "verify that pi times P equals pi",
        "done: report the stationary distribution",
    ],
};

export default module;
