/**
 * minimum-link-path.ts – Fewest-segment path on a grid.
 *
 * A link is one straight run. The search runs 0-1 BFS over states
 * (cell, direction): continuing straight costs 0 and changing direction costs
 * 1. The goal's cheapest state gives the minimum number of segments.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DIRECTIONS: Array<[number, number]> = [
    [-1, 0],
    [0, 1],
    [1, 0],
    [0, -1],
];

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { grid?: string[]; start?: [number, number]; goal?: [number, number] } | null) ??
        {};
    const grid = task.grid ?? [
        "#######.",
        "#.....#.",
        "#.###.#.",
        "#.#...#.",
        "#.#.###.",
        "#.....#.",
        "#######.",
    ];
    const [rawStartRow, rawStartCol] = task.start ?? [1, 1];
    const [rawGoalRow, rawGoalCol] = task.goal ?? [5, 5];
    const rows = grid.length;
    const cols = Math.max(0, ...grid.map((line) => line.length));
    const clamp = (value: number, limit: number): number => Math.max(0, Math.min(limit - 1, value));
    const startRow = clamp(rawStartRow, rows);
    const startCol = clamp(rawStartCol, cols);
    const goalRow = clamp(rawGoalRow, rows);
    const goalCol = clamp(rawGoalCol, cols);

    const free = (row: number, col: number): boolean =>
        row >= 0 && row < rows && col >= 0 && col < cols && (grid[row]?.[col] ?? "#") !== "#";

    const dist: number[][][] = Array.from({ length: rows }, () =>
        Array.from({ length: cols }, () => new Array<number>(4).fill(Infinity)),
    );
    const parent = new Map<string, string | null>();
    const best: number[][] = Array.from({ length: rows }, () =>
        new Array<number>(cols).fill(Infinity),
    );
    const deque: string[] = [];
    const stateKey = (row: number, col: number, dir: number): string => `${row},${col},${dir}`;
    const parseKey = (key: string): [number, number, number] => {
        const [row, col, dir] = key.split(",").map(Number);
        return [row as number, col as number, dir as number];
    };

    let step = 0;
    let pathCells: Array<[number, number]> = [];
    let segments = -1;
    let reachedCount = 0;

    const nodes = (): VisualEntity[] => {
        const pathSet = new Set(pathCells.map(([row, col]) => `${row},${col}`));
        const entities: VisualEntity[] = [];
        for (let row = 0; row < rows; row += 1) {
            for (let col = 0; col < cols; col += 1) {
                const blocked = !free(row, col);
                const key = `${row},${col}`;
                let state: EntityState = "unvisited";
                if (blocked) {
                    state = "error";
                } else if (pathSet.has(key)) {
                    state = "path";
                } else if (row === startRow && col === startCol) {
                    state = "active";
                } else if (row === goalRow && col === goalCol) {
                    state = "pivot";
                } else if (best[row]?.[col] !== Infinity) {
                    state = "visited";
                }
                entities.push({
                    id: `cell-${row}-${col}`,
                    type: "cell" as const,
                    label: blocked
                        ? "#"
                        : best[row]?.[col] === Infinity
                          ? "."
                          : String(best[row]?.[col]),
                    value: blocked ? "#" : (best[row]?.[col] ?? "."),
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: {
                        row,
                        col,
                        blocked,
                        segments: best[row]?.[col] === Infinity ? -1 : (best[row]?.[col] as number),
                    },
                });
            }
        }
        return entities;
    };

    const snap = (line: number, description: string): VisualFrame => ({
        stepNumber: step++,
        entities: nodes(),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: {
            segments,
            reached: reachedCount,
            frontier: deque.length,
            path: pathCells.map(([row, col]) => `${row},${col}`).join(">"),
        },
    });

    yield snap(
        0,
        `Grid ${rows}×${cols}: start (${startRow}, ${startCol}), goal (${goalRow}, ${goalCol}).`,
    );
    if (rows === 0 || cols === 0) return;
    best[startRow]![startCol] = 0;
    yield snap(
        1,
        "Every (cell, direction) state is ∞ except the four first moves from the start, which cost 1.",
    );
    if (startRow === goalRow && startCol === goalCol) {
        pathCells = [[startRow, startCol]];
        segments = 0;
        yield snap(5, "Start equals goal; rebuild the trivial path from parents.");
        yield snap(6, "Done: minimum-link path length is 0 segment(s).");
        return;
    }

    for (let dir = 0; dir < 4; dir += 1) {
        const [dr, dc] = DIRECTIONS[dir] as [number, number];
        if (free(startRow + dr, startCol + dc)) {
            dist[startRow]![startCol]![dir] = 1;
            parent.set(stateKey(startRow, startCol, dir), null);
            deque.push(stateKey(startRow, startCol, dir));
        }
    }

    let goalState: string | null = null;
    let guard = 0;
    while (deque.length > 0 && guard < rows * cols * 8) {
        guard += 1;
        const state = deque.shift() as string;
        const [row, col, dir] = parseKey(state);
        const cost = dist[row]?.[col]?.[dir] ?? Infinity;
        if (!Number.isFinite(cost)) {
            continue;
        }
        yield snap(2, `Pop state (${row}, ${col}) heading ${dir} with ${cost} segment(s).`);

        const improvements: Array<{ row: number; col: number; dir: number; cost: number }> = [];
        const relax = (
            nextRow: number,
            nextCol: number,
            nextDir: number,
            nextCost: number,
        ): void => {
            if (!free(nextRow, nextCol)) {
                return;
            }
            if (nextCost < (dist[nextRow]?.[nextCol]?.[nextDir] ?? Infinity)) {
                dist[nextRow]![nextCol]![nextDir] = nextCost;
                parent.set(stateKey(nextRow, nextCol, nextDir), state);
                if (nextCost === cost) {
                    deque.unshift(stateKey(nextRow, nextCol, nextDir));
                } else {
                    deque.push(stateKey(nextRow, nextCol, nextDir));
                }
                if (nextCost < (best[nextRow]?.[nextCol] ?? Infinity)) {
                    best[nextRow]![nextCol] = nextCost;
                    reachedCount += 1;
                }
                improvements.push({ row: nextRow, col: nextCol, dir: nextDir, cost: nextCost });
            }
        };

        const [dr, dc] = DIRECTIONS[dir] as [number, number];
        relax(row + dr, col + dc, dir, cost);
        yield snap(3, `Extended straight from (${row}, ${col}) heading ${dir} at no extra cost.`);

        for (let nextDir = 0; nextDir < 4; nextDir += 1) {
            if (nextDir !== dir) {
                relax(row, col, nextDir, cost + 1);
            }
        }
        for (const improvement of improvements) {
            yield snap(
                4,
                `Relaxed (${improvement.row}, ${improvement.col}) heading ${improvement.dir} to ${improvement.cost} segment(s).`,
            );
        }

        if (row === goalRow && col === goalCol) {
            goalState = state;
            if (cost === (best[goalRow]?.[goalCol] ?? Infinity)) break;
        }
    }

    if (goalState !== null) {
        const chain: string[] = [];
        let cursor: string | null = goalState;
        while (cursor !== null) {
            chain.push(cursor);
            cursor = parent.get(cursor) ?? null;
        }
        chain.reverse();
        const raw = chain.map((key) => {
            const [row, col] = parseKey(key);
            return [row, col] as [number, number];
        });
        pathCells = [];
        for (const cell of raw) {
            const last = pathCells.at(-1);
            if (!last || last[0] !== cell[0] || last[1] !== cell[1]) {
                pathCells.push(cell);
            }
        }
        segments = best[goalRow]?.[goalCol] ?? -1;
        yield snap(5, `Goal reached with ${segments} segment(s); rebuilt the path from parents.`);
    } else {
        yield snap(5, "Goal is unreachable from the start.");
    }

    yield snap(6, `Done: minimum-link path length is ${segments} segment(s).`);
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Count straight runs, not grid steps. The state must remember the direction of travel, because continuing straight is free while turning starts a new link. A 0-1 breadth-first search over (cell, direction) states settles each state in order of links used.",
        invariants: [
            "Every queued state holds the best known number of segments for its cell and direction.",
            "Zero-cost (straight) transitions are pushed to the front, one-cost (turns) to the back.",
            "The first goal state popped has the minimum number of segments.",
        ],
        correctness:
            "All edge costs are 0 or 1, so the deque invariant of 0-1 BFS guarantees states are popped in nondecreasing distance. Each path corresponds to a sequence of straight moves and turns whose cost is exactly its number of segments. Thus the cheapest goal state is the minimum-link path.",
        complexityRationale:
            "There are 4·R·C states and each has at most five transitions (one straight step and three turns), so the search is O(R·C). The distance and parent tables use O(R·C) space.",
        uses: [
            "Robot motion planning where turning is expensive",
            "Wire and pipe routing with bend penalties",
            "Game AI navigation on grids",
        ],
        references: [
            "Mitchell, Geometric shortest paths and network optimization, 1998",
            "Suri, A linear time algorithm for minimum link paths inside a simple polygon, 1986",
        ],
        workedExample:
            "From (1,1) heading right, the search walks to (1,5) for free. Turning down costs one extra segment, then heading left and down and right adds three more turns, so the goal at (5,5) is reached with five segments while every intermediate cell records the cheapest direction-aware distance.",
    },
    id: "minimum-link-path",
    name: "Minimum-Link Path",
    category: "shortest-path",
    complexity: { time: "O(R·C)", space: "O(R·C)" },
    defaultInput: {
        grid: ["#######.", "#.....#.", "#.###.#.", "#.#...#.", "#.#.###.", "#.....#.", "#######."],
        start: [1, 1],
        goal: [5, 5],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "read the grid, start, and goal; mark obstacles",
        "set every (cell, direction) state to ∞ and first moves to 1",
        "while the deque of states is not empty",
        "pop the cheapest state and extend straight for free",
        "relax a turn or a step if it improves the state",
        "stop when the goal is settled and rebuild the path from parents",
        "done: the path uses the minimum number of segments",
    ],
};

export default module;
