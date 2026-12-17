/**
 * nowhere-zero-flow.ts - Nowhere-Zero Z_k Flow
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A nowhere-zero Z_k flow assigns an orientation to every edge and a nonzero
 * value in Z_k to each edge so that flow is conserved at every vertex. The
 * assignments form the kernel of the incidence matrix taken modulo k. For a
 * prime k that matrix is over a field, so elimination gives a basis of the
 * kernel and a short enumeration over basis combinations finds a vector with
 * no zero coordinate. A bridge can never carry nonzero flow, so such a graph
 * has no nowhere-zero flow for any k.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V E^2 + k^(E - V + 1) E) for elimination and the combination scan
 *   Space: O(V E) for the incidence matrix and the basis
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Edges are drawn with the chosen reference orientation.
 *   - An edge assigned zero is RED (error); nonzero edges are ORANGE.
 *   - The final frame shows the orientation and the green flow values.
 */
import type { AlgorithmModule, MetaValue, VisualEdge, VisualEntity, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

interface Input {
    edges?: Array<[string, string]>;
    modulus?: number;
}

const FALLBACK: Array<[string, string]> = [
    ["A", "B"],
    ["A", "C"],
    ["A", "D"],
    ["B", "C"],
    ["B", "D"],
    ["C", "D"],
];

function inverse(value: number, modulus: number): number {
    let old_r = ((value % modulus) + modulus) % modulus;
    let r = modulus;
    let old_s = 1;
    let s = 0;
    while (r !== 0) {
        const quotient = Math.floor(old_r / r);
        [old_r, r] = [r, old_r - quotient * r];
        [old_s, s] = [s, old_s - quotient * s];
    }
    return ((old_s % modulus) + modulus) % modulus;
}

function isPrime(value: number): boolean {
    if (value < 2) return false;
    for (let divisor = 2; divisor * divisor <= value; divisor += 1) {
        if (value % divisor === 0) return false;
    }
    return true;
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
    const requested = typeof task.modulus === "number" ? Math.floor(task.modulus) : 3;
    const k = isPrime(requested) ? requested : 3;
    const edgeList = pairs.map(([a, b]) => {
        const i = index.get(a) ?? 0;
        const j = index.get(b) ?? 0;
        return i <= j ? { from: a, to: b, u: i, v: j } : { from: b, to: a, u: j, v: i };
    });
    const m = edgeList.length;

    const nodes = makeGraphNodes(labels);
    const nodeById = new Map(nodes.map((node) => [node.id, node]));
    const buildEdges = (values: number[] | null, attempts: boolean): VisualEdge[] =>
        edgeList.map((edge, e) => {
            const value = values ? values[e] : null;
            let state: VisualEdge["state"] = "idle";
            if (attempts && value !== null && value !== undefined)
                state = value === 0 ? "error" : "comparing";
            return {
                id: `edge-${edge.from}-${edge.to}`,
                sourceId: `node-${edge.from}`,
                targetId: `node-${edge.to}`,
                label: value === null || value === undefined ? "" : String(value),
                state,
                directed: true,
            };
        });

    let step = 0;
    const snap = (
        description: string,
        line: number,
        values: number[] | null,
        meta: Record<string, MetaValue>,
        attempts = false,
        done = false,
    ): VisualFrame => {
        for (const node of nodes) node.state = done ? "sorted" : "visited";
        const frame: VisualFrame = {
            stepNumber: step,
            entities: nodes.map((node) => ({ ...node })) as VisualEntity[],
            edges: buildEdges(values, attempts),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta,
        };
        step += 1;
        return frame;
    };

    yield snap(
        `Read ${m} edge(s) over ${n} vertex(s); look for a nowhere-zero flow modulo ${k}.`,
        0,
        null,
        { vertices: n, edges: m, modulus: k },
    );

    const matrix: number[][] = Array.from({ length: n }, () => new Array<number>(m).fill(0));
    for (let e = 0; e < m; e += 1) {
        const edge = edgeList[e];
        if (!edge) continue;
        (matrix[edge.u] as number[])[e] = k - 1;
        (matrix[edge.v] as number[])[e] = 1;
    }
    yield snap(
        "Orient each edge from its first endpoint to its second and place -1 and +1 in the incidence matrix.",
        1,
        null,
        { vertices: n, edges: m, modulus: k },
    );

    const reduced = matrix.map((row) => row.map((value) => ((value % k) + k) % k));
    const pivotColumns: number[] = [];
    let pivotRow = 0;
    for (let col = 0; col < m && pivotRow < n; col += 1) {
        let chosen = -1;
        for (let row = pivotRow; row < n; row += 1) {
            if ((reduced[row]?.[col] ?? 0) !== 0) {
                chosen = row;
                break;
            }
        }
        if (chosen < 0) continue;
        const swap = reduced[chosen] as number[];
        reduced[chosen] = reduced[pivotRow] as number[];
        reduced[pivotRow] = swap;
        const scale = inverse(reduced[pivotRow]?.[col] ?? 1, k);
        for (let j = 0; j < m; j += 1) {
            (reduced[pivotRow] as number[])[j] = ((reduced[pivotRow]?.[j] ?? 0) * scale) % k;
        }
        for (let row = 0; row < n; row += 1) {
            if (row === pivotRow) continue;
            const factor = reduced[row]?.[col] ?? 0;
            if (factor === 0) continue;
            for (let j = 0; j < m; j += 1) {
                const value =
                    ((reduced[row]?.[j] ?? 0) - factor * (reduced[pivotRow]?.[j] ?? 0)) % k;
                (reduced[row] as number[])[j] = ((value % k) + k) % k;
            }
        }
        pivotColumns.push(col);
        pivotRow += 1;
        yield snap(
            `Pivot on column ${col}: row ${pivotRow} of the reduced incidence matrix is fixed.`,
            2,
            null,
            { rank: pivotRow, pivot: col, modulus: k },
        );
    }
    const rank = pivotColumns.length;
    const freeColumns: number[] = [];
    for (let col = 0; col < m; col += 1) if (!pivotColumns.includes(col)) freeColumns.push(col);
    const dimension = freeColumns.length;
    const basis: number[][] = freeColumns.map((free) => {
        const vector = new Array<number>(m).fill(0);
        vector[free] = 1;
        pivotColumns.forEach((pivot, row) => {
            vector[pivot] = (k - (reduced[row]?.[free] ?? 0)) % k;
        });
        return vector;
    });
    yield snap(
        `The flow space has dimension ${dimension} (cycle rank); each free column gives one basis vector.`,
        3,
        null,
        { rank, dimension, basis: basis.map((vector) => vector.join(",")) },
    );

    let found: number[] | null = null;
    let attempts = 0;
    const limit = Math.min(k ** dimension, 200000);
    for (let code = 0; code < limit; code += 1) {
        const coefficients: number[] = [];
        let rest = code;
        for (let i = 0; i < dimension; i += 1) {
            coefficients.push(rest % k);
            rest = Math.floor(rest / k);
        }
        const vector = new Array<number>(m).fill(0);
        for (let i = 0; i < dimension; i += 1) {
            const coefficient = coefficients[i] ?? 0;
            if (coefficient === 0) continue;
            const base = basis[i];
            if (!base) continue;
            for (let e = 0; e < m; e += 1) {
                vector[e] = ((vector[e] ?? 0) + coefficient * (base[e] ?? 0)) % k;
            }
        }
        attempts += 1;
        const zeros = vector.filter((value) => value === 0).length;
        const show = attempts <= 24 || zeros === 0;
        if (show) {
            yield snap(
                `Combination [${coefficients.join(", ")}]: ${zeros} edge(s) carry zero, ${m - zeros} carry a nonzero value.`,
                4,
                vector,
                { attempt: attempts, zeros, coefficients: coefficients.join(",") },
                true,
            );
        }
        if (zeros === 0) {
            found = vector;
            break;
        }
        if (show) {
            yield snap(
                `Reject it: a nowhere-zero flow needs every edge nonzero.`,
                5,
                vector,
                { attempt: attempts },
                true,
            );
        }
    }

    if (found) {
        yield snap(
            `Done: orientation plus flow [${found.join(", ")}] is nowhere zero and conserved at every vertex.`,
            6,
            found,
            { found: true, attempts, flow: [...found], modulus: k, rank, dimension },
            false,
            true,
        );
    } else {
        const total = k ** dimension;
        const capped = limit < total;
        yield snap(
            capped
                ? `No nowhere-zero flow among the first ${attempts} of ${Number.isFinite(total) ? total : "many"} combinations; the scan is capped and existence is undecided.`
                : `No nowhere-zero Z_${k} flow exists for this graph.`,
            6,
            null,
            { found: false, capped, attempts, modulus: k, rank, dimension },
            false,
            true,
        );
    }
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Think of each edge as a pipe carrying a nonzero amount of fluid around a closed network. Conservation says the same amount enters and leaves every vertex, and working modulo k means amounts wrap around. A bridge is a pipe every circulation must cross twice, so it can never be nonzero, which is the only obstruction the search has to respect.",
        invariants: [
            "Every candidate vector lies in the kernel of the incidence matrix modulo k.",
            "The kernel has dimension E - V + 1 for a connected graph, the cycle rank.",
            "A vector with no zero coordinate defines both an orientation and a nowhere-zero flow.",
        ],
        correctness:
            "The incidence matrix encodes conservation: its kernel is exactly the set of circulations. Row reduction over the field Z_k preserves the kernel and exposes one basis vector per free column, so every circulation is a unique combination of the basis. Scanning all coefficient vectors therefore examines the whole space, and the first one without a zero coordinate is a valid nowhere-zero flow. A bridge forces its edge to zero in every circulation, so failure is reported correctly when the space has no such vector.",
        complexityRationale:
            "Elimination touches O(V E) entries across at most V pivots, giving O(V E^2) arithmetic operations, and the combination scan costs O(k^(E - V + 1) E) in the worst case. The incidence matrix is V by E and the basis is at most E vectors of length E.",
        uses: [
            "Tutte's flow theory and the flow-coloring duality with the four-color theorem",
            "Designing balanced schedules and circulations in networks",
            "Certifying bridgeless structures in graph minors and embeddings",
        ],
        references: [
            "Tutte, A Contribution to the Theory of Chromatic Polynomials, 1954",
            "Seymour, Nowhere-Zero 6-Flows, 1981",
            "Jaeger, Flows and Generalized Coloring Theorems in Graphs, 1979",
        ],
        workedExample:
            "On a triangle with modulus 3, orient the edges cyclically. The incidence matrix has rank two and one free column, so the flow space is one-dimensional. The basis vector has entries 1, 1, 1, and the combination with coefficient one is already nowhere zero: each vertex gains one unit and loses one unit modulo 3.",
    },
    id: "nowhere-zero-flow",
    name: "Nowhere-Zero Z_k Flow",
    category: "graph",
    complexity: { time: "O(V E^2 + k^(E - V + 1) E)", space: "O(V E)" },
    defaultInput: {
        edges: [
            ["A", "B"],
            ["B", "C"],
            ["C", "A"],
            ["C", "D"],
            ["D", "E"],
            ["E", "C"],
        ],
        modulus: 3,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "read the graph and the modulus k",
        "orient every edge and build the incidence matrix over Z_k",
        "eliminate to reduced row echelon form over Z_k",
        "read a basis of the flow space from the free columns",
        "try combinations of basis vectors with coefficients in Z_k",
        "reject a combination if any edge receives the value zero",
        "done: report the orientation and a nowhere-zero flow",
    ],
};

export default module;
