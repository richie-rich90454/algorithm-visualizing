/**
 * fast-sweeping.ts – Fast Sweeping Method for Grid Shortest Paths
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Fast sweeping solves the discrete shortest-path equations on a grid by
 * Gauss-Seidel iteration. Distances start at 0 for the source and ∞
 * elsewhere. A sweep visits every cell in one of four orders – down-right,
 * down-left, up-right, up-left – and relaxes each open cell from its four
 * neighbors in place:
 *
 *   d[cell] ← min over neighbors n of ( d[n] + cost(n, cell) )
 *
 * Each sweep order propagates distances in one characteristic direction, so a
 * round of four sweeps carries information across corners and around
 * obstacles. Repeating rounds until nothing changes converges to the exact
 * grid distances.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(rounds · R · C) – a few rounds in practice
 *   Space: O(R · C)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each grid cell is a cell entity; walls show a block glyph.
 *   - The source is PIVOT; cells relaxed in the current sweep are ACTIVE.
 *   - Settled distances turn SORTED at the end.
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Every sweep only lowers distances, so the iteration is monotone.
 *   - The fixed point is the unique shortest-path distance function.
 *   - The result is independent of the sweep order used, only the rounds
 *     needed to converge differ.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DIRECTIONS: Array<{ name: string; rowStep: 1 | -1; colStep: 1 | -1 }> = [
    { name: "down-right", rowStep: 1, colStep: 1 },
    { name: "down-left", rowStep: 1, colStep: -1 },
    { name: "up-right", rowStep: -1, colStep: 1 },
    { name: "up-left", rowStep: -1, colStep: -1 },
];

/**
 * The fast sweeping generator.
 *
 * @param input `{ rows, cols, walls, source, weights }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            rows?: number;
            cols?: number;
            walls?: Array<[number, number]>;
            source?: [number, number];
            weights?: number[][];
        } | null) ?? {};
    const rows = task.rows ?? 5;
    const cols = task.cols ?? 6;
    const walls = new Set((task.walls ?? [
        [1, 1],
        [1, 2],
        [1, 3],
        [3, 4],
        [2, 4],
    ]).map(([r, c]) => `${r}-${c}`));
    const [sourceRow, sourceCol] = task.source ?? [0, 0];
    const weights = task.weights;

    const costOf = (row: number, col: number): number => weights?.[row]?.[col] ?? 1;
    const isWall = (row: number, col: number): boolean =>
        row < 0 || col < 0 || row >= rows || col >= cols || walls.has(`${row}-${col}`);

    const dist: number[][] = Array.from({ length: rows }, () =>
        Array.from({ length: cols }, () => Infinity),
    );
    if (!isWall(sourceRow, sourceCol)) {
        dist[sourceRow]![sourceCol] = 0;
    }

    let step = 0;
    let round = 0;
    let converged = false;

    interface Highlight {
        changed?: Set<string>;
        sweep?: string;
        final?: boolean;
    }

    const buildEntities = (highlight: Highlight): VisualEntity[] => {
        const entities: VisualEntity[] = [];
        for (let row = 0; row < rows; row += 1) {
            for (let col = 0; col < cols; col += 1) {
                const wall = isWall(row, col);
                const value = dist[row]?.[col] ?? Infinity;
                const isSource = row === sourceRow && col === sourceCol;
                let state: EntityState = "idle";
                if (wall) state = "error";
                else if (isSource) state = "pivot";
                else if (highlight.changed?.has(`${row}-${col}`)) state = "active";
                else if (highlight.final && Number.isFinite(value)) state = "sorted";
                else if (Number.isFinite(value)) state = "visited";
                entities.push({
                    id: `cell-${row}-${col}`,
                    type: "cell",
                    label: wall ? "█" : Number.isFinite(value) ? String(value) : "∞",
                    value: wall ? -1 : Number.isFinite(value) ? value : -2,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row, col, wall },
                });
            }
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
                round,
                sweep: highlight.sweep ?? "",
                changes: highlight.changed?.size ?? 0,
                converged,
                distances: JSON.stringify(dist, (_key, value) =>
                    value === Infinity ? -1 : value,
                ),
            },
        };
    };

    yield frame(
        `${rows}×${cols} grid with ${walls.size} wall(s); the source starts at distance 0.`,
        0,
        {},
    );

    // shortcut: rounds are capped at R*C+4, raise the cap for adversarial weighted grids
    const maxRounds = rows * cols + 4;
    while (round < maxRounds) {
        round += 1;
        let roundChanges = 0;
        yield frame(`Round ${round}: four directional sweeps.`, 1, {});

        for (const direction of DIRECTIONS) {
            yield frame(
                `Sweep ${direction.name}: rows ${direction.rowStep > 0 ? "top to bottom" : "bottom to top"}, columns ${direction.colStep > 0 ? "left to right" : "right to left"}.`,
                2,
                { sweep: direction.name },
            );
            yield frame(`Visiting every cell in ${direction.name} order.`, 3, {
                sweep: direction.name,
            });

            const changed = new Set<string>();
            const rowOrder = Array.from({ length: rows }, (_, i) => i);
            const colOrder = Array.from({ length: cols }, (_, i) => i);
            if (direction.rowStep < 0) rowOrder.reverse();
            if (direction.colStep < 0) colOrder.reverse();

            for (const row of rowOrder) {
                for (const col of colOrder) {
                    if (isWall(row, col)) continue;
                    if (row === sourceRow && col === sourceCol) continue;
                    let best = dist[row]?.[col] ?? Infinity;
                    for (const [dr, dc] of [
                        [-1, 0],
                        [1, 0],
                        [0, -1],
                        [0, 1],
                    ] as Array<[number, number]>) {
                        const nr = row + dr;
                        const nc = col + dc;
                        if (isWall(nr, nc)) continue;
                        const neighbor = dist[nr]?.[nc] ?? Infinity;
                        if (Number.isFinite(neighbor)) {
                            best = Math.min(best, neighbor + costOf(row, col));
                        }
                    }
                    if (best < (dist[row]?.[col] ?? Infinity) - 1e-12) {
                        dist[row][col] = best;
                        changed.add(`${row}-${col}`);
                    }
                }
            }

            roundChanges += changed.size;
            yield frame(
                `Sweep ${direction.name} relaxed ${changed.size} cell(s)${changed.size > 0 ? `: ${[...changed].slice(0, 6).join(", ")}${changed.size > 6 ? "…" : ""}` : ""}.`,
                4,
                { changed, sweep: direction.name },
            );
        }

        if (roundChanges === 0) {
            converged = true;
            break;
        }
    }

    yield frame(
        converged
            ? `Done: converged after ${round} round(s); distances are exact shortest paths.`
            : `Done: stopped after ${round} round(s) without full convergence.`,
        5,
        { final: true },
    );
}

/** The Fast Sweeping module, registered with the engine. */
const module: AlgorithmModule = {
    id: "fast-sweeping",
    name: "Fast Sweeping Method",
    category: "shortest-path",
    complexity: { time: "O(rounds · R · C)", space: "O(R · C)" },
    defaultInput: {
        rows: 5,
        cols: 6,
        walls: [
            [1, 1],
            [1, 2],
            [1, 3],
            [3, 4],
            [2, 4],
        ],
        source: [0, 0],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "set d[source] ← 0 and d[v] ← ∞ for every other cell",
        "repeat until a full round changes nothing:",
        "for each of the four sweep orders (down-right, down-left, up-right, up-left):",
        "visit cells in that order",
        "for each open cell: relax d[cell] from its neighbors and mark it when it decreases",
        "done: d holds the shortest-path distance to every reachable cell",
    ],
    education: {
        intuition:
            "Shortest-path distances satisfy a local equation: each cell is one edge beyond its best neighbor. Fast sweeping applies that equation in place, walking the grid in four directions that match the four ways information can travel around obstacles. Each sweep fixes everything that lies downstream in its direction, and a few rounds settle the whole grid.",
        invariants: [
            "Distances never increase during the iteration.",
            "Every finite distance is the length of some actual path from the source.",
            "At a fixed point, each cell equals the minimum over neighbors plus the edge cost.",
        ],
        correctness:
            "The update is the Bellman equation for the grid graph, so any fixed point is a shortest-path distance function, which is unique for nonnegative costs. Starting from the source and iterating is monotone from above: distances only decrease and always correspond to real paths. Four directional sweeps let a correction propagate in every combination of row and column direction, so no cell can stay above its true distance forever in a finite grid.",
        complexityRationale:
            "A round touches every cell four times, O(R·C) work. The number of rounds is bounded by the grid size in the worst case but is typically small, often 2–4, because each sweep spreads corrections across a whole diagonal. Distances use one number per cell, O(R·C) space.",
        uses: [
            "Distance transforms in image processing",
            "Eikonal solvers for motion planning on grids",
            "Terrain cost surfaces in geographic information systems",
        ],
        references: [
            "Y.-H. Tsai, L.-T. Cheng, S. Osher, H.-K. Zhao, \"Fast Sweeping Algorithms for a Class of Hamilton-Jacobi Equations\", SIAM Journal on Numerical Analysis, 2003",
            "H. Zhao, \"A Fast Sweeping Method for Eikonal Equations\", Mathematics of Computation, 2005",
        ],
        workedExample:
            "On a 3×3 empty grid with the source at a corner and unit costs, the down-right sweep alone fills the first row and column, and the up-left sweep fixes cells that were reached from below or the right. Two rounds give d = [[0,1,2],[1,2,3],[2,3,4]], matching BFS.",
    },
};

export default module;
