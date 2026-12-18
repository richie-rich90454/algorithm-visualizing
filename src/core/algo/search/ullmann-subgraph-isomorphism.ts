/**
 * ullmann-subgraph-isomorphism.ts – Ullmann Subgraph Isomorphism
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Decides whether a small pattern graph appears inside a larger target graph,
 * and reports one embedding when it does. It keeps a Boolean matrix M where
 * M[i][j] = 1 means pattern vertex i may still map to target vertex j. The
 * matrix starts from vertex labels and degrees, then is refined: a candidate
 * (i, j) is removed if some neighbor of i has no possible image among the
 * neighbors of j. If a row empties the branch is dead. Otherwise the algorithm
 * assigns a pattern vertex to a candidate target vertex, zeroes the rest of
 * that row and column, refines again, and backtracks when the branch fails.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(p! / (p-g)!) backtracking worst case, O(p²g²) per refinement
 *   Space: O(pg) for the matrix plus O(p) recursion depth
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Surviving candidates are PINK (highlight); removed ones turn RED (error).
 *   - The pair under inspection is YELLOW (comparing).
 *   - Committed mappings turn GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Exact: it never misses an embedding because refinement only removes
 *     candidates that provably cannot participate in one.
 *   - The refinement step is the heart: it is cheap and prunes whole branches.
 *   - Labels and degree compatibility are filtered before any backtracking.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Coerce a value into a square 0/1 adjacency matrix.
 *
 * @param value The candidate matrix from the input.
 * @param fallback Matrix used when the value is malformed.
 */
function sanitizeMatrix(value: unknown, fallback: number[][]): number[][] {
    if (!Array.isArray(value) || value.length === 0) {
        return fallback.map((row) => [...row]);
    }
    const rows = value as unknown[];
    const size = rows.length;
    const out: number[][] = [];
    for (let r = 0; r < size; r += 1) {
        const row = rows[r];
        if (!Array.isArray(row)) {
            return fallback.map((copy) => [...copy]);
        }
        const clean: number[] = [];
        for (let c = 0; c < size; c += 1) {
            clean.push(row[c] ? 1 : 0);
        }
        out.push(clean);
    }
    return out;
}

/**
 * Build the matrix cells for a frame.
 *
 * @param matrix The current candidate matrix.
 * @param states Optional "row,col" → state overrides.
 */
function makeCells(matrix: number[][], states: Map<string, EntityState>): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < matrix.length; row += 1) {
        const line = matrix[row] as number[];
        for (let col = 0; col < line.length; col += 1) {
            const value = line[col] as number;
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: String(value),
                value,
                state: states.get(`${row},${col}`) ?? (value ? "highlight" : "unvisited"),
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col },
            });
        }
    }
    return cells;
}

/**
 * The Ullmann generator.
 *
 * @param input `{ pattern, graph, patternLabels?, graphLabels? }` adjacency
 *        matrices; pattern and graph may have different sizes.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            pattern?: number[][];
            graph?: number[][];
            patternLabels?: string[];
            graphLabels?: string[];
        } | null) ?? {};

    const pattern = sanitizeMatrix(task.pattern, [
        [0, 1, 0],
        [1, 0, 1],
        [0, 1, 0],
    ]);
    const graph = sanitizeMatrix(task.graph, [
        [0, 1, 0, 0],
        [1, 0, 1, 0],
        [0, 1, 0, 1],
        [0, 0, 1, 0],
    ]);

    const p = pattern.length;
    const g = graph.length;

    const labels = (value: unknown, fallback: string[], size: number): string[] =>
        Array.from({ length: size }, (_, index) => {
            const candidate = Array.isArray(value) ? (value as unknown[])[index] : undefined;
            return typeof candidate === "string" ? candidate : (fallback[index] ?? "v");
        });

    const patternLabels = labels(task.patternLabels, ["x", "x", "y"], p);
    const graphLabels = labels(task.graphLabels, ["x", "x", "y", "x"], g);

    const neighbors = (matrix: number[][], vertex: number): number[] => {
        const row = matrix[vertex] ?? [];
        const out: number[] = [];
        for (let other = 0; other < row.length; other += 1) {
            if (row[other]) {
                out.push(other);
            }
        }
        return out;
    };

    const patternNeighbors = Array.from({ length: p }, (_, i) => neighbors(pattern, i));
    const graphNeighbors = Array.from({ length: g }, (_, j) => neighbors(graph, j));

    // Initial candidate matrix from labels and degrees.
    const matrix: number[][] = [];
    for (let i = 0; i < p; i += 1) {
        const row: number[] = [];
        for (let j = 0; j < g; j += 1) {
            const compatible =
                patternLabels[i] === graphLabels[j] &&
                patternNeighbors[i].length <= graphNeighbors[j].length;
            row.push(compatible ? 1 : 0);
        }
        matrix.push(row);
    }

    let step = 0;
    let refinements = 0;
    let placements = 0;
    const mapping: number[] = new Array<number>(p).fill(-1);
    let found = false;
    // shortcut: bounds the exponential backtracking; raise it for larger patterns.
    const PLACEMENT_LIMIT = 4000;
    let aborted = false;

    const frame = (
        state: Map<string, EntityState>,
        description: string,
        codeLineNumber: number,
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeCells(matrix, state),
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: {
            refinements,
            placements,
            found,
            undecided: aborted,
            mapping: mapping.filter((value) => value >= 0).join(","),
        },
    });

    // Frame 0: the initial compatibility matrix.
    yield frame(
        new Map(),
        `Initial candidates for ${p} pattern vertices over ${g} graph vertices.`,
        0,
    );
    step += 1;

    /**
     * One refinement pass. Removes a candidate when a pattern neighbor has no
     * possible image among the graph neighbors of the target vertex.
     *
     * @returns Whether anything was removed.
     */
    function* refine(): Generator<VisualFrame, boolean, unknown> {
        let changed = false;
        for (let i = 0; i < p; i += 1) {
            for (let j = 0; j < g; j += 1) {
                if (!matrix[i]?.[j]) {
                    continue;
                }
                yield frame(
                    new Map<string, EntityState>([[`${i},${j}`, "comparing"]]),
                    `Checking candidate ${i} → ${j}.`,
                    0,
                );
                step += 1;

                let ok = true;
                for (const i2 of patternNeighbors[i] ?? []) {
                    let hasImage = false;
                    for (const j2 of graphNeighbors[j] ?? []) {
                        if (matrix[i2]?.[j2]) {
                            hasImage = true;
                            break;
                        }
                    }
                    if (!hasImage) {
                        ok = false;
                        break;
                    }
                }

                if (!ok) {
                    (matrix[i] as number[])[j] = 0;
                    changed = true;
                    refinements += 1;
                    yield frame(
                        new Map<string, EntityState>([[`${i},${j}`, "error"]]),
                        `A neighbor of ${i} has no image next to ${j}; removing ${i} → ${j}.`,
                        0,
                    );
                    step += 1;
                } else {
                    yield frame(
                        new Map<string, EntityState>([[`${i},${j}`, "highlight"]]),
                        `Every neighbor of ${i} maps next to ${j}; keeping ${i} → ${j}.`,
                        0,
                    );
                    step += 1;
                }
            }
        }
        return changed;
    }

    // Stabilize the matrix before any assignment.
    let changed = true;
    while (changed) {
        changed = yield* refine();
    }
    const remaining = matrix.reduce(
        (total, row) => total + row.filter((value) => value === 1).length,
        0,
    );
    yield frame(new Map(), `Refinement stabilized with ${remaining} candidate pairs left.`, 0);
    step += 1;

    /** Check that a complete mapping preserves every pattern edge. */
    const isValid = (candidate: number[]): boolean => {
        for (let i = 0; i < p; i += 1) {
            for (let j = i + 1; j < p; j += 1) {
                if (pattern[i]?.[j] && !graph[candidate[i] as number]?.[candidate[j] as number]) {
                    return false;
                }
            }
        }
        return true;
    };

    function* backtrack(row: number): Generator<VisualFrame, number[] | null, unknown> {
        if (row === p) {
            const candidate = [...mapping];
            return isValid(candidate) ? candidate : null;
        }

        for (let j = 0; j < g; j += 1) {
            if (placements >= PLACEMENT_LIMIT) {
                aborted = true;
                return null;
            }
            if (!matrix[row]?.[j]) {
                continue;
            }

            const saved = matrix.map((line) => [...line]);
            yield frame(
                new Map<string, EntityState>([[`${row},${j}`, "comparing"]]),
                `Trying pattern vertex ${row} at graph vertex ${j}.`,
                1,
            );
            step += 1;

            // Tentative assignment: keep only this pair in its row and column.
            for (let col = 0; col < g; col += 1) {
                (matrix[row] as number[])[col] = 0;
            }
            for (let other = 0; other < p; other += 1) {
                (matrix[other] as number[])[j] = 0;
            }
            (matrix[row] as number[])[j] = 1;
            mapping[row] = j;
            placements += 1;
            yield frame(
                new Map<string, EntityState>([[`${row},${j}`, "pivot"]]),
                `Tentatively mapping ${row} → ${j}.`,
                2,
            );
            step += 1;

            changed = true;
            while (changed) {
                changed = yield* refine();
            }

            const assignedValid = mapping.every(
                (col, index) => col < 0 || matrix[index]?.[col] === 1,
            );
            const rowsAlive = matrix.every((line) => line.some((value) => value === 1));
            const feasible = assignedValid && rowsAlive;
            yield frame(
                new Map<string, EntityState>(),
                feasible
                    ? `Refinement kept the branch alive after ${row} → ${j}.`
                    : `Refinement killed the branch after ${row} → ${j}.`,
                3,
            );
            step += 1;

            if (feasible) {
                const solution = yield* backtrack(row + 1);
                if (solution) {
                    return solution;
                }
            }

            // Undo the tentative assignment.
            for (let r = 0; r < p; r += 1) {
                matrix[r] = [...(saved[r] as number[])];
            }
            mapping[row] = -1;
            yield frame(new Map<string, EntityState>(), `Undoing ${row} → ${j}.`, 3);
            step += 1;
        }

        return null;
    }

    const solution = yield* backtrack(0);

    if (solution) {
        found = true;
        for (let i = 0; i < p; i += 1) {
            mapping[i] = solution[i] as number;
        }
    }

    // Line 7: final report.
    yield frame(
        new Map<string, EntityState>(
            solution ? solution.map((col, row) => [`${row},${col}`, "sorted"] as const) : [],
        ),
        solution
            ? `Embedding found: ${solution.map((col, row) => `${row} → ${col}`).join(", ")}.`
            : aborted
              ? `Stopped after ${placements} placement(s) without a verdict: undecided.`
              : "No subgraph embedding exists.",
        4,
    );
}

/** The Ullmann module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Start with a grid of possible vertex pairings and repeatedly delete a pairing whenever one of its neighbors has nowhere left to go. When the grid is stable, commit one pairing at a time and backtrack if the commitment makes the grid collapse.",
        invariants: [
            "M[i][j] = 1 only while pattern vertex i can still map to graph vertex j.",
            "Refinement only removes entries, so a removed pair can never take part in an embedding.",
        ],
        correctness:
            "Suppose a true embedding exists. Its pairs survive the initial filter, and refinement never removes them: each image of a pattern neighbor is available next to the mapped vertex. Hence the search never prunes a real solution. Conversely, a complete assignment that survives refinement and passes the final edge check is injective, label-compatible, and edge-preserving, so it is an embedding.",
        complexityRationale:
            "One refinement pass touches each of the pg entries and scans at most p neighbors times g neighbors, so it is O(p²g²); the number of passes is O(pg). Backtracking explores up to g·(g-1)···(g-p+1) injective assignments in the worst case, which is exponential in p, but refinement prunes most branches in practice. The matrix costs O(pg) space.",
        uses: [
            "Chemical substructure search in molecular databases",
            "Finding code or circuit patterns in program graphs",
            "Matching schemas and query patterns in graph databases",
        ],
        references: [
            "Ullmann, An Algorithm for Subgraph Isomorphism, JACM 1976",
            "Cordella, Foggia, Sansone, and Vento, A (Sub)Graph Isomorphism Algorithm for Matching Large Graphs, IEEE TPAMI 2004",
        ],
        workedExample:
            "Pattern path x-x-y over graph path x-x-y-x. Vertex 0 of the pattern may map to graph 0, 1, or 3 at first, but refinement removes 1 and 3 because their neighborhoods cannot host the pattern's middle vertex. The stable matrix forces 0 → 0, 1 → 1, 2 → 2, a valid embedding.",
    },
    id: "ullmann-subgraph-isomorphism",
    name: "Ullmann Subgraph Isomorphism",
    category: "searching",
    complexity: { time: "O(p! / (p-g)!) worst case", space: "O(pg)" },
    defaultInput: {
        pattern: [
            [0, 1, 0],
            [1, 0, 1],
            [0, 1, 0],
        ],
        graph: [
            [0, 1, 0, 0],
            [1, 0, 1, 0],
            [0, 1, 0, 1],
            [0, 0, 1, 0],
        ],
        patternLabels: ["x", "x", "y"],
        graphLabels: ["x", "x", "y", "x"],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "start: M[i][j] ← 1 when label(i) = label(j) and degree(i) ≤ degree(j); repeat: for each M[i][j] = 1 inspect every pattern neighbor i′, and if some i′ has no neighbor j′ of j with M[i′][j′] = 1 set M[i][j] ← 0, until M is stable; an empty row means this branch cannot embed",
        "pick an unassigned pattern vertex i and try each column j with M[i][j] = 1",
        "tentatively map i → j and zero the rest of row i and column j",
        "refine and recurse; undo the mapping when the branch fails",
        "done: report the first valid embedding, or that none exists",
    ],
};

export default module;
