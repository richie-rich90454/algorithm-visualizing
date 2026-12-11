/**
 * sandpile-group-invariants.ts – Sandpile Group via the Reduced Laplacian
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The sandpile group of a connected graph is the torsion part of its critical
 * group, the cokernel of the graph Laplacian. Its order equals the number of
 * spanning trees (Kirchhoff's matrix-tree theorem), and its structure is read
 * off the Smith normal form of any reduced Laplacian: delete one row and one
 * column of L = D − A, then diagonalize the resulting integer matrix with
 * unimodular row and column operations. The surviving diagonal entries
 * d_1 | d_2 | … are the invariant factors, and the group is
 * Z/d_1 × Z/d_2 × … .
 *
 * The visualization runs the integer Smith normal form step by step: it
 * locates a pivot, uses Euclidean division to shrink the pivot row and column,
 * and repairs any entry the pivot fails to divide.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^3 log M) integer operations on an n × n matrix with entries ≤ M
 *   Space: O(n^2) for the working matrix
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The vertex that owns the current pivot is YELLOW (comparing).
 *   - Vertices whose diagonal entry is settled are ORANGE (visited).
 *   - The omitted vertex stays IDLE (unvisited); the final graph is GREEN.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The product of the invariant factors equals the spanning-tree count.
 *   - Each invariant factor divides the next one.
 *   - The group is independent of which row and column are deleted.
 */

import type { AlgorithmModule, MetaValue, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

type Matrix = number[][];

const DEFAULT_GRAPH: Record<string, string[]> = {
    A: ["B", "D"],
    B: ["A", "C"],
    C: ["B", "D"],
    D: ["C", "A"],
};

/** Build the combinatorial Laplacian L = D − A for an undirected graph. */
function laplacian(labels: string[], adjacency: Record<string, string[]>): Matrix {
    const index = new Map(labels.map((label, i) => [label, i] as const));
    const n = labels.length;
    const matrix: Matrix = Array.from({ length: n }, () => new Array<number>(n).fill(0));
    for (const [source, neighbors] of Object.entries(adjacency)) {
        const i = index.get(source);
        if (i === undefined) continue;
        for (const raw of neighbors) {
            const j = index.get(String(raw));
            if (j === undefined || i === j) continue;
            matrix[i][j] = -1;
            matrix[i][i] += 1;
        }
    }
    return matrix;
}

/** Determinant by fraction-free Bareiss elimination. */
function determinant(matrix: Matrix): number {
    const n = matrix.length;
    if (n === 0) return 1;
    const m = matrix.map((row) => [...row]);
    let sign = 1;
    let previous = 1;
    for (let k = 0; k < n - 1; k += 1) {
        if (m[k][k] === 0) {
            let swap = -1;
            for (let i = k + 1; i < n; i += 1) {
                if (m[i][k] !== 0) {
                    swap = i;
                    break;
                }
            }
            if (swap < 0) return 0;
            [m[k], m[swap]] = [m[swap], m[k]];
            sign = -sign;
        }
        for (let i = k + 1; i < n; i += 1) {
            for (let j = k + 1; j < n; j += 1) {
                m[i][j] = Math.round((m[i][j] * m[k][k] - m[i][k] * m[k][j]) / previous);
            }
        }
        previous = m[k][k];
        for (let i = k + 1; i < n; i += 1) m[i][k] = 0;
    }
    return sign * m[n - 1][n - 1];
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { graph?: Record<string, string[]> } | null) ?? {};
    const adjacency = task.graph ?? DEFAULT_GRAPH;
    const labels = [
        ...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()]),
    ].sort();
    const nodes = makeGraphNodes(labels.length > 0 ? labels : ["A"]);
    const byId = new Map(nodes.map((node) => [node.id, node]));

    let step = 0;
    const snap = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((node) => ({ ...node })),
        edges: [],
        description,
        codeLineNumber,
        layout: "graph",
        meta,
    });

    if (labels.length === 0) {
        yield snap("Empty graph – the reduced Laplacian is empty and the group is trivial.", 0);
        return;
    }

    const full = laplacian(labels, adjacency);
    yield snap("Build the Laplacian L = D − A from the edge list.", 0, {
        matrix: full.flat(),
        size: labels.length,
    });
    step += 1;

    const reduced = full.slice(0, -1).map((row) => row.slice(0, -1));
    const work = reduced.map((row) => [...row]);
    const omitted = labels[labels.length - 1];
    const omittedNode = byId.get(`node-${omitted}`);
    if (omittedNode) omittedNode.state = "unvisited";
    yield snap(`Delete the row and column of ${omitted} to get the reduced Laplacian M.`, 1, {
        matrix: work.flat(),
        omitted,
    });
    step += 1;

    const size = work.length;
    const factors: number[] = [];

    for (let k = 0; k < size; k += 1) {
        let pivotRow = -1;
        let pivotCol = -1;
        for (let i = k; i < size && pivotRow < 0; i += 1) {
            for (let j = k; j < size; j += 1) {
                if (work[i][j] !== 0) {
                    pivotRow = i;
                    pivotCol = j;
                    break;
                }
            }
        }
        if (pivotRow < 0) {
            break;
        }
        if (pivotRow !== k) {
            [work[k], work[pivotRow]] = [work[pivotRow], work[k]];
        }
        if (pivotCol !== k) {
            for (let i = 0; i < size; i += 1) {
                [work[i][k], work[i][pivotCol]] = [work[i][pivotCol], work[i][k]];
            }
        }
        const pivotNode = byId.get(`node-${labels[k]}`);
        if (pivotNode) pivotNode.state = "comparing";
        yield snap(`Move a nonzero entry to the pivot position (${k + 1}, ${k + 1}).`, 2, {
            matrix: work.flat(),
            pivot: k,
            pivotValue: work[k][k],
        });
        step += 1;

        let changed = true;
        while (changed) {
            changed = false;
            for (let i = k + 1; i < size; i += 1) {
                if (work[i][k] === 0) continue;
                const q = Math.trunc(work[i][k] / work[k][k]);
                for (let j = k; j < size; j += 1) work[i][j] -= q * work[k][j];
                yield snap(`Row ${i + 1} ← row ${i + 1} − (${q}) · row ${k + 1}.`, 3, {
                    matrix: work.flat(),
                    pivot: k,
                });
                step += 1;
                if (work[i][k] !== 0) {
                    [work[k], work[i]] = [work[i], work[k]];
                    yield snap(`The remainder is nonzero, so swap rows ${k + 1} and ${i + 1}.`, 2, {
                        matrix: work.flat(),
                        pivot: k,
                    });
                    step += 1;
                    changed = true;
                }
            }
            for (let j = k + 1; j < size; j += 1) {
                if (work[k][j] === 0) continue;
                const q = Math.trunc(work[k][j] / work[k][k]);
                for (let i = k; i < size; i += 1) work[i][j] -= q * work[i][k];
                yield snap(`Column ${j + 1} ← column ${j + 1} − (${q}) · column ${k + 1}.`, 3, {
                    matrix: work.flat(),
                    pivot: k,
                });
                step += 1;
                if (work[k][j] !== 0) {
                    for (let i = 0; i < size; i += 1) {
                        [work[i][k], work[i][j]] = [work[i][j], work[i][k]];
                    }
                    yield snap(
                        `The remainder is nonzero, so swap columns ${k + 1} and ${j + 1}.`,
                        2,
                        {
                            matrix: work.flat(),
                            pivot: k,
                        },
                    );
                    step += 1;
                    changed = true;
                }
            }
            if (changed) continue;
            let offender = -1;
            for (let i = k + 1; i < size && offender < 0; i += 1) {
                for (let j = k + 1; j < size; j += 1) {
                    if (work[i][j] % work[k][k] !== 0) {
                        offender = i;
                        break;
                    }
                }
            }
            if (offender >= 0) {
                for (let j = k; j < size; j += 1) work[k][j] += work[offender][j];
                yield snap(
                    `The pivot misses a divisor, so add row ${offender + 1} to row ${k + 1}.`,
                    4,
                    {
                        matrix: work.flat(),
                        pivot: k,
                    },
                );
                step += 1;
                changed = true;
            }
        }

        if (work[k][k] < 0) {
            for (let j = k; j < size; j += 1) work[k][j] = -work[k][j];
        }
        yield snap(`Divisibility check: ${work[k][k]} divides every remaining entry.`, 4, {
            matrix: work.flat(),
            pivot: k,
        });
        step += 1;
        factors.push(Math.abs(work[k][k]));
        if (pivotNode) pivotNode.state = "sorted";
        for (let i = k + 1; i < size; i += 1) {
            const node = byId.get(`node-${labels[i]}`);
            if (node && node.state === "unvisited") node.state = "visited";
        }
        yield snap(`The pivot row and column are clear; record d_${k + 1} = ${factors[k]}.`, 5, {
            matrix: work.flat(),
            factor: factors[k],
            factors: [...factors],
        });
        step += 1;
    }

    yield snap("Every diagonal position has been processed.", 6, { factors: [...factors] });
    step += 1;

    const spanningTrees = determinant(reduced);
    const groupOrder = factors.reduce((product, factor) => product * factor, 1);
    for (const node of nodes) node.state = "sorted";
    yield snap(
        `Done: invariant factors [${factors.join(", ")}] and group order ${groupOrder} = ${spanningTrees} spanning trees.`,
        7,
        {
            factors: [...factors],
            groupOrder,
            spanningTrees,
            group: factors.map((factor) => `Z/${factor}`).join(" × "),
        },
    );
}

const module: AlgorithmModule = {
    id: "sandpile-group-invariants",
    name: "Sandpile Group Invariants",
    category: "graph",
    complexity: { time: "O(n^3 log M)", space: "O(n^2)" },
    defaultInput: { graph: DEFAULT_GRAPH },
    visualType: "graph",
    run,
    pseudocode: [
        "build the Laplacian L = D − A",
        "delete one row and column to get the reduced Laplacian M",
        "for k ← 1 to n−1: find a nonzero pivot and move it to (k, k)",
        "reduce the pivot row and column by Euclidean division",
        "if the pivot does not divide some remaining entry, add that entry's row and repeat",
        "clear the pivot row and column, then record d_k ← |M[k][k]|",
        "repeat until every diagonal position is processed",
        "done: d_1 | d_2 | … and the sandpile group is Z/d_1 × Z/d_2 × …",
    ],
    education: {
        intuition:
            "Chip-firing on a graph reaches a stable configuration whose recurrent states form a finite abelian group, the sandpile group. Algebraically that group is the cokernel of the Laplacian, so diagonalizing a reduced Laplacian over the integers exposes its cyclic factors directly. The diagonal entries that survive are exactly the invariant factors of the group.",
        invariants: [
            "Every row and column operation is unimodular, so the Smith normal form has the same cokernel as the reduced Laplacian.",
            "After pivot k is processed, d_k divides every remaining entry and therefore divides every later invariant factor.",
            "The product of all invariant factors equals the determinant of the reduced Laplacian.",
        ],
        correctness:
            "Integer row and column operations by unimodular matrices preserve the cokernel of the matrix. The division loop terminates because each Euclidean step strictly decreases the absolute value of the pivot-relative remainder, and the repair step pulls any non-divisible entry into the pivot row so the reduction can continue. When the matrix is diagonal with d_1 | d_2 | …, the cokernel is exactly Z/d_1 × Z/d_2 × …, which is the sandpile group.",
        complexityRationale:
            "There are n pivots. Between two pivot settlements each Euclidean step shrinks an entry, giving O(log M) steps per pair of indices, and each row or column operation touches O(n) entries. The total is O(n^3 log M) integer operations and O(n^2) storage for the working matrix.",
        uses: [
            "Counting spanning trees through the matrix-tree theorem",
            "Analyzing self-organized criticality and the abelian sandpile model",
            "Computing the critical group of a graph in algebraic graph theory",
        ],
        references: [
            "Biggs, 'Chip-Firing and the Critical Group of a Graph', Journal of Algebraic Combinatorics (1999)",
            "Kirchhoff, 'Über die Auflösung der Gleichungen, auf welche man bei der Untersuchung der linearen Vertheilung galvanischer Ströme geführt wird' (1847)",
            "Dhar, 'Self-Organized Critical State of Sandpile Automaton Models', Physical Review Letters (1990)",
        ],
        workedExample:
            "For the 4-cycle, the reduced Laplacian is [[2,−1,0],[−1,2,−1],[0,−1,2]]. Its determinant is 4. The Smith normal form is diag(1,1,4), so the sandpile group is Z/4, of order 4, matching the four spanning trees of a 4-cycle.",
    },
};

export default module;
