/**
 * gessel-viennot-nonintersecting-paths.ts - Gessel-Viennot path families
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Counts families of pairwise nonintersecting monotone lattice paths between
 * two ordered sources and two ordered targets. Each single-path count is a
 * plain grid DP. The Lindstrom-Gessel-Viennot lemma then says that the
 * determinant of the 2x2 matrix of those counts is the signed count of path
 * families; when the sources and targets are ordered the same way, the sign is
 * positive and the determinant counts exactly the disjoint families.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(k * rows * cols) for k sources, plus O(k^3) for the determinant
 *   Space: O(rows * cols)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Source cells are BLUE (highlight / active) and target cells GREEN (sorted).
 *   - The cell being filled is YELLOW (comparing); its up and left neighbors are
 *     BLUE (active).
 *   - Reached cells with a positive count are PURPLE (visited).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every path moves only right or down, so the grid order already is a
 *     topological order of the path DAG.
 *   - Any two monotone paths that swap their endpoints must share a cell.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Cell = [number, number];

function clampInt(value: number, lo: number, hi: number): number {
    if (!Number.isFinite(value)) {
        return lo;
    }
    return Math.min(hi, Math.max(lo, Math.round(value)));
}

function normalizePoints(points: Cell[] | undefined, fallback: Cell[], rows: number, cols: number): Cell[] {
    const source = Array.isArray(points) && points.length >= 2 ? points : fallback;
    return source.slice(0, 2).map((point) => {
        const row = Array.isArray(point) ? Number(point[0]) : 0;
        const col = Array.isArray(point) ? Number(point[1]) : 0;
        return [clampInt(row, 0, rows - 1), clampInt(col, 0, cols - 1)] as Cell;
    });
}

function makeCells(
    rows: number,
    cols: number,
    values: number[][],
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < rows; row += 1) {
        for (let col = 0; col < cols; col += 1) {
            const value = values[row]?.[col] ?? 0;
            const key = `${row},${col}`;
            const state = states.get(key) ?? (value > 0 ? "visited" : "idle");
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell",
                label: String(value),
                value,
                state,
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

function emptyGrid(rows: number, cols: number): number[][] {
    return Array.from({ length: rows }, () => new Array<number>(cols).fill(0));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { rows?: number; cols?: number; sources?: Cell[]; targets?: Cell[] } | null) ?? {};
    const rows = clampInt(task.rows ?? 5, 2, 6);
    const cols = clampInt(task.cols ?? 5, 2, 6);
    const sources = normalizePoints(task.sources, [[0, 0], [1, 0]], rows, cols);
    const targets = normalizePoints(task.targets, [[rows - 2, cols - 1], [rows - 1, cols - 1]], rows, cols);
    const s0 = sources[0] as Cell;
    const s1 = sources[1] as Cell;
    const t0 = targets[0] as Cell;
    const t1 = targets[1] as Cell;

    let step = 0;
    const baseStates = (): Map<string, EntityState> => {
        const states = new Map<string, EntityState>();
        states.set(`${s0[0]},${s0[1]}`, "highlight");
        states.set(`${s1[0]},${s1[1]}`, "active");
        states.set(`${t0[0]},${t0[1]}`, "sorted");
        states.set(`${t1[0]},${t1[1]}`, "sorted");
        return states;
    };

    yield {
        stepNumber: step,
        entities: makeCells(rows, cols, emptyGrid(rows, cols), baseStates()),
        edges: [],
        description: `Grid ${rows} x ${cols}: sources s0=(${s0[0]},${s0[1]}), s1=(${s1[0]},${s1[1]}) and targets t0=(${t0[0]},${t0[1]}), t1=(${t1[0]},${t1[1]}).`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { rows, cols },
    };
    step += 1;

    const counts: number[][] = [];
    for (let sourceIndex = 0; sourceIndex < 2; sourceIndex += 1) {
        const source = sources[sourceIndex] as Cell;
        const dp = emptyGrid(rows, cols);
        const sweepStates = baseStates();
        sweepStates.set(`${source[0]},${source[1]}`, "comparing");
        yield {
            stepNumber: step,
            entities: makeCells(rows, cols, dp, sweepStates),
            edges: [],
            description: `Sweep from s${sourceIndex} = (${source[0]},${source[1]}); every cell starts at 0.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { source: sourceIndex },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeCells(rows, cols, dp, sweepStates),
            edges: [],
            description: `Visit cells left to right, top to bottom: a path reaches a cell only from above or from the left.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { source: sourceIndex },
        };
        step += 1;

        for (let row = 0; row < rows; row += 1) {
            for (let col = 0; col < cols; col += 1) {
                const isSource = row === source[0] && col === source[1];
                const up = row > 0 ? (dp[row - 1]?.[col] ?? 0) : 0;
                const left = col > 0 ? (dp[row]?.[col - 1] ?? 0) : 0;
                const value = isSource ? 1 : up + left;
                const at = dp[row];
                if (at) {
                    at[col] = value;
                }
                const states = baseStates();
                states.set(`${row},${col}`, "comparing");
                if (!isSource) {
                    if (row > 0) states.set(`${row - 1},${col}`, "active");
                    if (col > 0) states.set(`${row},${col - 1}`, "active");
                }
                yield {
                    stepNumber: step,
                    entities: makeCells(rows, cols, dp, states),
                    edges: [],
                    description: isSource
                        ? `Source cell (${row},${col}) seeds the sweep with 1.`
                        : `Cell (${row},${col}) = up ${up} + left ${left} = ${value}.`,
                    codeLineNumber: isSource ? 1 : 3,
                    layout: "grid",
                    meta: { source: sourceIndex, row, col, value },
                };
                step += 1;
            }
        }

        const rowCounts = targets.map(([row, col]) => dp[row]?.[col] ?? 0);
        counts.push(rowCounts);
        const matrixStates = new Map<string, EntityState>();
        matrixStates.set("0,0", "sorted");
        matrixStates.set("0,1", "highlight");
        yield {
            stepNumber: step,
            entities: makeCells(1, 2, [rowCounts], matrixStates),
            edges: [],
            description: `Path counts from s${sourceIndex}: to t0 = ${rowCounts[0] ?? 0}, to t1 = ${rowCounts[1] ?? 0}.`,
            codeLineNumber: 4,
            layout: "grid",
            meta: { source: sourceIndex, toT0: rowCounts[0] ?? 0, toT1: rowCounts[1] ?? 0 },
        };
        step += 1;
    }

    const m00 = counts[0]?.[0] ?? 0;
    const m01 = counts[0]?.[1] ?? 0;
    const m10 = counts[1]?.[0] ?? 0;
    const m11 = counts[1]?.[1] ?? 0;
    const matrix: number[][] = [
        [m00, m01],
        [m10, m11],
    ];
    const matrixStates = new Map<string, EntityState>([
        ["0,0", "sorted"],
        ["1,1", "sorted"],
        ["0,1", "highlight"],
        ["1,0", "highlight"],
    ]);
    yield {
        stepNumber: step,
        entities: makeCells(2, 2, matrix, matrixStates),
        edges: [],
        description: `M = [[${m00}, ${m01}], [${m10}, ${m11}]] collects every source-to-target count.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: {
            matrix: [
                [m00, m01],
                [m10, m11],
            ],
        },
    };
    step += 1;

    const positive = m00 * m11;
    const negative = m01 * m10;
    const det = positive - negative;
    yield {
        stepNumber: step,
        entities: makeCells(2, 2, matrix, matrixStates),
        edges: [],
        description: `det = M00*M11 - M01*M10 = ${m00}*${m11} - ${m01}*${m10} = ${positive} - ${negative} = ${det}.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: { positive, negative, det },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(2, 2, matrix, matrixStates),
        edges: [],
        description: `Done: ${det} families of pairwise nonintersecting paths connect the ordered sources to the ordered targets.`,
        codeLineNumber: 7,
        layout: "grid",
        meta: { det, nonIntersecting: det },
    };
}

const module: AlgorithmModule = {
    id: "gessel-viennot-nonintersecting-paths",
    name: "Gessel-Viennot Nonintersecting Paths",
    category: "dynamic-programming",
    complexity: { time: "O(k\u00b7rows\u00b7cols + k\u00b3)", space: "O(rows\u00b7cols)" },
    defaultInput: {
        rows: 5,
        cols: 5,
        sources: [
            [0, 0],
            [1, 0],
        ],
        targets: [
            [3, 4],
            [4, 4],
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "set up the grid with sources s0, s1 and targets t0, t1",
        "for each source s, set dp[s] <- 1",
        "sweep the grid in row-major order using right and down moves",
        "dp[cell] <- dp[up] + dp[left]",
        "M[i][j] <- path count from source i to target j",
        "det <- M[0][0]*M[1][1] - M[0][1]*M[1][0]",
        "the determinant is the signed count of path families",
        "done: det counts the pairwise nonintersecting families",
    ],
    education: {
        intuition:
            "Two walkers move through a grid without ever meeting. Counting every pair of routes directly is messy because the routes interact. Gessel-Viennot instead counts each route separately, then combines the four counts in a determinant. The determinant's minus signs encode exactly which pairs are impossible: whenever two routes cross, swapping their tails gives another pair with the opposite sign, so crossing pairs cancel and only the disjoint families survive.",
        invariants: [
            "dp[row][col] equals the number of monotone paths from the current source to that cell.",
            "Cells before the source in the sweep order stay at zero because no path can move left or up.",
            "The determinant equals the alternating sum over all pairings of sources to targets.",
        ],
        correctness:
            "The single-path DP is correct by induction on the topological order: a path to a cell arrives either from above or from the left, and the two sets are disjoint. For the determinant, expand it as the signed sum over permutations pairing sources with targets. Given any family of paths for a pairing, if two paths share a cell, swap the two tails at the first shared cell; this pairs families of opposite sign and is an involution. Only families with no shared cell survive. With sources and targets ordered the same way, such families exist only for the identity pairing, whose sign is positive, so the determinant equals their count.",
        complexityRationale:
            "Each source needs one sweep over rows times cols cells, and there are k sources, giving O(k*rows*cols). The determinant of a k by k matrix costs O(k^3). The sweep keeps one table of rows times cols integers, so space is O(rows*cols).",
        uses: [
            "Counting lozenge tilings and plane partitions that reduce to nonintersecting lattice paths",
            "Proving determinantal formulas for Young tableaux and alternating sign matrices",
            "Proportional fair resource allocation and enumerative combinatorics",
        ],
        references: [
            "Lindstrom, 'On the vector representations of induced matroids', Bulletin of the London Mathematical Society (1973)",
            "Gessel and Viennot, 'Binomial determinants, paths, and hook length formulae', Advances in Mathematics (1985)",
            "Aigner and Ziegler, Proofs from THE BOOK, Chapter on the Lindstrom-Gessel-Viennot lemma",
        ],
        workedExample:
            "On a 5 by 5 grid with s0=(0,0), s1=(1,0), t0=(3,4), t1=(4,4): the counts are 35, 70, 15, 35. The determinant is 35*35 - 70*15 = 1225 - 1050 = 175. Of the 2275 path pairs, the 175 disjoint ones all pair s0 with t0 and s1 with t1; every swapped pair crosses.",
    },
};

export default module;
