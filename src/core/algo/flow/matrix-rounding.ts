/**
 * matrix-rounding.ts – Matrix Rounding via Network Flow
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Given a real matrix and its row and column sums, round every entry either
 * down or up so that the rounded matrix keeps the (rounded) row and column
 * totals. The classic result is that such a rounding always exists.
 *
 * The construction is a small flow network:
 *
 *   1. Start by flooring every entry.
 *   2. Row i still needs R[i] extra units and column j still needs C[j].
 *   3. Connect source → row i (capacity R[i]), row i → column j (capacity 1
 *      when the entry has a fractional part), and column j → sink (C[j]).
 *   4. Each unit of flow through row i → column j rounds that entry up by one.
 *
 * Because the row and column totals agree, a saturating flow exists, and the
 * resulting matrix is a valid rounding.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V · E²) with BFS augmenting paths
 *   Space: O(V + E) for the residual network
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The original matrix is the top block of cells.
 *   - The rounded matrix is the second block, with remaining demands at the
 *     right and bottom margins.
 *   - The entry being rounded up is ACTIVE; the augmenting path is COMPARING.
 *   - A finalized matrix entry is SORTED (green).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every rounded entry is either floor(a) or ceil(a).
 *   - Row and column totals are preserved exactly.
 *   - The flow value equals the number of rounded-up entries.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Tolerance for recognizing a fractional part. */
const EPS = 1e-9;

/**
 * The matrix rounding generator.
 *
 * @param input `{ matrix }` – the real matrix to round.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { matrix?: number[][] } | null) ?? {};
    const matrix = task.matrix ?? [
        [1.5, 2.5, 3],
        [2.5, 1.5, 4],
        [5, 6, 7],
    ];
    const rows = matrix.length;
    const cols = matrix[0]?.length ?? 0;

    const rounded: number[][] = matrix.map((row) =>
        Array.from({ length: cols }, (_, j) => Math.floor((row[j] ?? 0) + EPS)),
    );
    const rowDemand: number[] = matrix.map((row, i) => {
        const sum = row.reduce((s, x) => s + x, 0);
        const floors = row.reduce((s, x) => s + Math.floor(x + EPS), 0);
        return Math.max(0, Math.round(sum) - floors);
    });
    const colDemand: number[] = Array.from({ length: cols }, (_, j) => {
        let sum = 0;
        let floors = 0;
        for (let i = 0; i < rows; i += 1) {
            sum += matrix[i]?.[j] ?? 0;
            floors += Math.floor((matrix[i]?.[j] ?? 0) + EPS);
        }
        return Math.max(0, Math.round(sum) - floors);
    });

    // Residual network for the row/column circulation.
    const residual = new Map<string, Map<string, number>>();
    const setCap = (u: string, v: string, cap: number): void => {
        const row = residual.get(u) ?? new Map<string, number>();
        row.set(v, cap);
        residual.set(u, row);
    };
    const getCap = (u: string, v: string): number => residual.get(u)?.get(v) ?? 0;
    const addToCap = (u: string, v: string, amount: number): void => {
        setCap(u, v, getCap(u, v) + amount);
    };

    setCap("S", "T", 0);
    for (let i = 0; i < rows; i += 1) {
        setCap("S", `r${i}`, rowDemand[i] ?? 0);
        setCap(`r${i}`, "S", 0);
        for (let j = 0; j < cols; j += 1) {
            const frac = (matrix[i]?.[j] ?? 0) - Math.floor((matrix[i]?.[j] ?? 0) + EPS);
            if (frac > EPS) {
                setCap(`r${i}`, `c${j}`, 1);
                setCap(`c${j}`, `r${i}`, 0);
            }
        }
    }
    for (let j = 0; j < cols; j += 1) {
        setCap(`c${j}`, "T", colDemand[j] ?? 0);
        setCap("T", `c${j}`, 0);
    }

    let step = 0;
    let flow = 0;
    const totalDemand = rowDemand.reduce((s, x) => s + x, 0);
    const remainingRow = [...rowDemand];
    const remainingCol = [...colDemand];
    const roundedUp = new Set<string>();

    interface Highlight {
        floor?: boolean;
        demand?: boolean;
        rowEdge?: number;
        allEdges?: boolean;
        sinkEdges?: boolean;
        path?: Array<[number, number]>;
        entry?: [number, number];
    }

    const buildEntities = (highlight: Highlight): VisualEntity[] => {
        const entities: VisualEntity[] = [];
        for (let i = 0; i < rows; i += 1) {
            for (let j = 0; j < cols; j += 1) {
                const frac = (matrix[i]?.[j] ?? 0) - Math.floor((matrix[i]?.[j] ?? 0) + EPS);
                let originalState: EntityState = "idle";
                if (highlight.allEdges && frac > EPS) originalState = "comparing";
                if (highlight.entry?.[0] === i && highlight.entry[1] === j) originalState = "active";
                entities.push({
                    id: `orig-${i}-${j}`,
                    type: "cell",
                    label: String(matrix[i]?.[j] ?? 0),
                    value: matrix[i]?.[j] ?? 0,
                    state: originalState,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: i, col: j, kind: "original" },
                });
                const inPath = highlight.path?.some(([r, c]) => r === i && c === j) ?? false;
                entities.push({
                    id: `round-${i}-${j}`,
                    type: "cell",
                    label: String(rounded[i]?.[j] ?? 0),
                    value: rounded[i]?.[j] ?? 0,
                    state: inPath ? "comparing" : roundedUp.has(`${i}-${j}`) ? "sorted" : highlight.floor ? "visited" : "idle",
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: rows + i, col: j, kind: "rounded" },
                });
            }
            entities.push({
                id: `rd-${i}`,
                type: "cell",
                label: `R${i}:${remainingRow[i]}`,
                value: remainingRow[i] ?? 0,
                state: highlight.rowEdge === i ? "comparing" : "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: rows + i, col: cols, kind: "rowDemand" },
            });
        }
        for (let j = 0; j < cols; j += 1) {
            entities.push({
                id: `cd-${j}`,
                type: "cell",
                label: `C${j}:${remainingCol[j]}`,
                value: remainingCol[j] ?? 0,
                state: highlight.sinkEdges ? "comparing" : "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 2 * rows, col: j, kind: "colDemand" },
            });
        }
        return entities;
    };

    const frame = (description: string, line: number, highlight: Highlight): VisualFrame => {
        const current = step;
        step += 1;
        return {
            stepNumber: current,
            entities: buildEntities(highlight),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                rows,
                cols,
                flow,
                totalDemand,
                rounded: JSON.stringify(rounded),
            },
        };
    };

    yield frame(
        `Rounding a ${rows}×${cols} matrix while preserving its row and column totals.`,
        0,
        {},
    );

    yield frame("Floor every entry – the rounded matrix starts here.", 1, { floor: true });
    yield frame(
        `Remaining demands: rows ${rowDemand.join(", ")}; columns ${colDemand.join(", ")}.`,
        2,
        { demand: true },
    );

    for (let i = 0; i < rows; i += 1) {
        yield frame(
            `Source → row ${i} carries capacity ${rowDemand[i]} (one unit per rounded-up entry).`,
            2,
            { rowEdge: i },
        );
    }
    yield frame(
        "Fractional entries get unit-capacity edges from their row to their column.",
        3,
        { allEdges: true },
    );
    yield frame(
        "Each column → sink edge carries the column's remaining demand.",
        4,
        { sinkEdges: true },
    );

    // BFS augmenting paths in the residual network.
    for (;;) {
        const parent = new Map<string, string>();
        const queue: string[] = ["S"];
        const seen = new Set<string>(["S"]);
        while (queue.length > 0) {
            const u = queue.shift() as string;
            for (const [v, cap] of residual.get(u) ?? []) {
                if (cap > 0 && !seen.has(v)) {
                    seen.add(v);
                    parent.set(v, u);
                    queue.push(v);
                }
            }
        }
        if (!seen.has("T")) {
            break;
        }

        const pathNodes: string[] = [];
        let cursor = "T";
        while (cursor !== "S") {
            pathNodes.push(cursor);
            cursor = parent.get(cursor) ?? "S";
        }
        pathNodes.push("S");
        pathNodes.reverse();

        const pairs: Array<[number, number]> = [];
        for (let index = 0; index < pathNodes.length - 1; index += 1) {
            const u = pathNodes[index] ?? "";
            const v = pathNodes[index + 1] ?? "";
            const fromRow = /^r(\d+)$/.exec(u);
            const fromCol = /^c(\d+)$/.exec(v);
            const toRow = /^r(\d+)$/.exec(v);
            const toCol = /^c(\d+)$/.exec(u);
            if (fromRow && fromCol) {
                pairs.push([Number(fromRow[1]), Number(fromCol[1])]);
            } else if (toRow && toCol) {
                pairs.push([Number(toRow[1]), Number(toCol[1])]);
            }
        }

        yield frame(
            `BFS found an augmenting path ${pathNodes.join(" → ")}.`,
            5,
            { path: pairs },
        );

        for (let index = 0; index < pathNodes.length - 1; index += 1) {
            const u = pathNodes[index] ?? "";
            const v = pathNodes[index + 1] ?? "";
            const cap = getCap(u, v);
            addToCap(u, v, -1);
            addToCap(v, u, 1);
            const rowMatch = /^r(\d+)$/.exec(u);
            const colMatch = /^c(\d+)$/.exec(v);
            if (rowMatch && colMatch) {
                const i = Number(rowMatch[1]);
                const j = Number(colMatch[1]);
                rounded[i][j] = (rounded[i][j] ?? 0) + 1;
                roundedUp.add(`${i}-${j}`);
                remainingRow[i] = Math.max(0, (remainingRow[i] ?? 0) - 1);
                remainingCol[j] = Math.max(0, (remainingCol[j] ?? 0) - 1);
                yield frame(
                    `Pushed 1 unit along ${u} → ${v} (residual was ${cap}); entry (${i},${j}) rounds up.`,
                    6,
                    { entry: [i, j], path: pairs },
                );
            } else {
                const colMatch2 = /^c(\d+)$/.exec(u);
                const rowMatch2 = /^r(\d+)$/.exec(v);
                if (colMatch2 && rowMatch2) {
                    const i = Number(rowMatch2[1]);
                    const j = Number(colMatch2[1]);
                    rounded[i][j] = (rounded[i][j] ?? 0) - 1;
                    roundedUp.delete(`${i}-${j}`);
                    remainingRow[i] = (remainingRow[i] ?? 0) + 1;
                    remainingCol[j] = (remainingCol[j] ?? 0) + 1;
                    yield frame(
                        `Canceled 1 unit along ${u} → ${v}; entry (${i},${j}) rounds back down.`,
                        6,
                        { entry: [i, j], path: pairs },
                    );
                }
            }
        }
        flow += 1;
    }

    const saturated =
        remainingRow.every((demand) => demand === 0) &&
        remainingCol.every((demand) => demand === 0);
    yield frame(
        saturated
            ? `Flow ${flow} saturates every demand – the rounded matrix preserves all totals.`
            : `Flow ${flow} of ${totalDemand} – the given row and column totals are inconsistent.`,
        7,
        {},
    );
}

/** The Matrix Rounding module, registered with the engine. */
const module: AlgorithmModule = {
    id: "matrix-rounding",
    name: "Matrix Rounding (Flow)",
    category: "flow",
    complexity: { time: "O(V · E²)", space: "O(V + E)" },
    defaultInput: {
        matrix: [
            [1.5, 2.5, 3],
            [2.5, 1.5, 4],
            [5, 6, 7],
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize rounded[i][j] ← floor(a[i][j]) for every entry",
        "compute row demand R[i] and column demand C[j] from the rounded totals",
        "add source → row i with capacity R[i]",
        "add row i → column j with capacity 1 when a[i][j] is fractional",
        "add column j → sink with capacity C[j]",
        "while BFS finds an augmenting path from source to sink:",
        "push one unit along the path and add 1 to each rounded entry it crosses",
        "done: every row and column total matches its rounded sum",
    ],
    education: {
        intuition:
            "Rounding a single number is easy, but rounding a whole table while keeping every row and column total is a global constraint. Flooring everything leaves each row and column a few units short. A unit of flow from a row to a column means rounding that entry up, so a flow that meets every shortage rounds the matrix consistently.",
        invariants: [
            "Each rounded entry stays within one of its original value.",
            "Row i receives exactly R[i] units of flow before it is satisfied.",
            "Column j sends exactly C[j] units to the sink before it is satisfied.",
            "The flow value always equals the number of entries rounded up.",
        ],
        correctness:
            "The residual network enforces that a fractional entry is rounded up at most once and can be undone. When the flow saturates, every row and column shortage is met, so each rounded row sum equals the rounded original row sum and likewise for columns. A saturating flow exists because the row and column totals agree and the fractional support is a bipartite graph satisfying Hall's condition – a standard consequence of the rounding theorem.",
        complexityRationale:
            "The network has m + n + 2 vertices and at most mn + m + n edges. Each BFS augmentation costs O(E) and there are at most m + n augmentations, giving O((m+n) E) time in practice and O(V E²) as a safe bound; storage is linear in the network size.",
        uses: [
            "Statistical tabulation and disclosure control",
            "Rounding tables in reports so totals stay consistent",
            "Apportionment-style allocation with capacity constraints",
        ],
        references: [
            "T. C. T. Kotiah and D. I. Steinberg, \"On the Existence of Some Discrepancy Roundings\", 1978",
            "L. Bacharach, \"Matrix Rounding Problems\", in Mathematical Programming, 1966",
        ],
        workedExample:
            "For [[1.5, 2.5, 3], [2.5, 1.5, 4], [5, 6, 7]] the floors give row totals 6, 7, 18 and column totals 8, 9, 14, so rows 0 and 1 each need one unit and columns 0 and 1 each need one. Sending row 0 → column 0 and row 1 → column 1 rounds those two entries up, yielding [[2, 2, 3], [2, 2, 4], [5, 6, 7]] with the original totals.",
    },
};

export default module;
