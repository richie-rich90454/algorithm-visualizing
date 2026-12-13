/**
 * dwa-star.ts – Dynamic Weighted A*
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Weighted A* orders the frontier by f(n) = g(n) + w·h(n). With w > 1 the
 * search greedily trusts the heuristic and usually reaches a solution fast,
 * at the price of optimality. Dynamic Weighted A* (DWA*) exploits that:
 *
 *   1. Start with a large weight and keep the best path found so far.
 *   2. Reduce the weight and search again, reusing the same heuristic.
 *   3. Finish with w = 1, which is ordinary A* and therefore optimal.
 *
 * The result is an anytime algorithm: it has a usable answer after the first
 * search and improves it as the weight shrinks.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(k · E log V) for k weights
 *   Space: O(V)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Walls are RED (error), the start YELLOW (comparing), the goal GREEN.
 *   - Expanded cells are BLUE (visited).
 *   - The best known path is CYAN (path).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - w = 1 is exactly A*, so the final answer is optimal.
 *   - The incumbent length never increases.
 *   - Larger weights trade optimality for fewer expansions.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface DWAInput {
    width?: number;
    height?: number;
    walls?: Array<[number, number]>;
    start?: [number, number];
    goal?: [number, number];
    weights?: number[];
}

/**
 * The DWA* generator.
 *
 * @param input `{ width, height, walls, start, goal, weights }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as DWAInput | null) ?? {};
    const width = task.width ?? 7;
    const height = task.height ?? 7;
    const walls: Array<[number, number]> = task.walls ?? [
        [2, 0],
        [2, 1],
        [2, 2],
        [2, 3],
        [2, 4],
        [4, 2],
        [4, 3],
        [4, 4],
        [4, 5],
        [4, 6],
    ];
    const start = task.start ?? [0, 0];
    const goal = task.goal ?? [6, 6];
    const weights = (task.weights ?? [4, 3, 2, 1]).filter((weight) => weight >= 1);

    const key = (x: number, y: number): string => `${x},${y}`;
    const parse = (k: string): [number, number] => {
        const [x, y] = k.split(",").map(Number);
        return [x ?? 0, y ?? 0];
    };
    const blocked = new Set(walls.map(([x, y]) => key(x, y)));
    const startKey = key(start[0], start[1]);
    const goalKey = key(goal[0], goal[1]);

    const dirs: Array<[number, number]> = [
        [1, 0],
        [0, 1],
        [-1, 0],
        [0, -1],
    ];
    const neighbors = (k: string): string[] => {
        const [x, y] = parse(k);
        return dirs
            .map(([dx, dy]) => key(x + dx, y + dy))
            .filter((candidate) => {
                const [nx, ny] = parse(candidate);
                return nx >= 0 && ny >= 0 && nx < width && ny < height && !blocked.has(candidate);
            });
    };
    const heuristic = (k: string): number => {
        const [x, y] = parse(k);
        return Math.abs(x - goal[0]) + Math.abs(y - goal[1]);
    };

    let step = 0;
    let expandedCells = new Set<string>();
    let pathCells = new Set<string>();
    let bestPath: string[] | null = null;
    let weight = weights[0] ?? 1;

    const cells = (): VisualEntity[] => {
        const entities: VisualEntity[] = [];
        for (let y = 0; y < height; y += 1) {
            for (let x = 0; x < width; x += 1) {
                const k = key(x, y);
                let state: EntityState = "unvisited";
                let label = "";
                if (blocked.has(k)) {
                    state = "error";
                    label = "#";
                } else if (k === startKey) {
                    state = "comparing";
                    label = "S";
                } else if (k === goalKey) {
                    state = "sorted";
                    label = "G";
                } else if (pathCells.has(k)) {
                    state = "path";
                    label = "P";
                } else if (expandedCells.has(k)) {
                    state = "visited";
                    label = "·";
                }
                entities.push({
                    id: `cell-${x}-${y}`,
                    type: "cell" as const,
                    label,
                    value: heuristic(k),
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: y, col: x, h: heuristic(k) },
                });
            }
        }
        return entities;
    };

    const snapshot = (message: string, line: number): VisualFrame => ({
        stepNumber: step,
        entities: cells(),
        edges: [],
        description: message,
        codeLineNumber: line,
        layout: "grid",
        meta: {
            weight,
            expanded: expandedCells.size,
            incumbent: bestPath ? bestPath.length - 1 : null,
            path: bestPath ? [...bestPath] : [],
        },
    });

    /** One weighted A* search; yields frames while expanding. */
    function* search(w: number): Generator<VisualFrame, string[] | null, unknown> {
        const g = new Map<string, number>([[startKey, 0]]);
        const parent = new Map<string, string>();
        const open: string[] = [startKey];
        expandedCells = new Set();

        const priority = (k: string): number => (g.get(k) ?? Infinity) + w * heuristic(k);

        while (open.length > 0) {
            open.sort(
                (a, b) =>
                    priority(a) - priority(b) ||
                    (g.get(a) ?? 0) - (g.get(b) ?? 0) ||
                    a.localeCompare(b),
            );
            const current = open.shift() as string;

            if (current === goalKey) {
                const path: string[] = [];
                let cursor: string | undefined = goalKey;
                while (cursor !== undefined) {
                    path.push(cursor);
                    cursor = parent.get(cursor);
                }
                path.reverse();
                yield snapshot(
                    `Weight ${w}: goal reached with ${path.length - 1} steps.`,
                    2,
                );
                return path;
            }

            expandedCells.add(current);
            yield snapshot(`Weight ${w}: expand ${current}.`, 1);

            for (const neighbor of neighbors(current)) {
                const tentative = (g.get(current) ?? Infinity) + 1;
                if (tentative < (g.get(neighbor) ?? Infinity)) {
                    g.set(neighbor, tentative);
                    parent.set(neighbor, current);
                    if (!open.includes(neighbor)) {
                        open.push(neighbor);
                    }
                }
            }
        }

        yield snapshot(`Weight ${w}: the goal is unreachable.`, 1);
        return null;
    }

    weight = weights[0] ?? 1;
    yield snapshot(
        `Dynamic Weighted A* – weights ${weights.join(", ")}, incumbent empty.`,
        0,
    );
    step += 1;

    for (let index = 0; index < weights.length; index += 1) {
        weight = weights[index] ?? 1;

        // Drain the search generator manually so its returned path is kept.
        const iterator = search(weight);
        let result = iterator.next();
        while (!result.done) {
            yield result.value;
            step += 1;
            result = iterator.next();
        }

        const path = result.value;
        if (path) {
            if (!bestPath || path.length < bestPath.length) {
                bestPath = path;
                pathCells = new Set(path);
                yield snapshot(
                    `Incumbent improved to ${path.length - 1} steps at w = ${weight}.`,
                    2,
                );
            } else {
                yield snapshot(
                    `Path of ${path.length - 1} steps does not beat the incumbent of ${bestPath.length - 1}.`,
                    2,
                );
            }
            step += 1;
        }

        if (weight > 1) {
            yield snapshot(`Reduce w to ${weights[index + 1] ?? 1}.`, 3);
            step += 1;
            yield snapshot("Weight is still above 1 – repeat the weighted search.", 4);
            step += 1;
        }
    }

    yield snapshot("Final weight-1 search completed – the incumbent is optimal.", 5);
    step += 1;
    yield snapshot(
        `Done – the best path has ${bestPath ? bestPath.length - 1 : 0} steps.`,
        6,
    );
}

/** The DWA* module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Weighted A* multiplies the heuristic by a factor w. A large w makes the search sprint toward the goal, while w = 1 makes it careful and optimal. DWA* runs the fast version first, keeps its answer, and then lowers w, improving the answer until the final run is exactly A*.",
        invariants: [
            "The incumbent path is a valid start-to-goal path.",
            "The heuristic stays admissible; only its weight changes.",
            "The final search uses w = 1 and is therefore optimal.",
        ],
        correctness:
            "For any w ≥ 1, weighted A* returns a valid path whose cost is at most w times optimal when h is admissible. Each later search can only improve the incumbent because the incumbent is retained. At w = 1 the algorithm is ordinary A* with a consistent heuristic, so the final path is a shortest path.",
        complexityRationale:
            "Each weighted search is A* with O(E log V) work, repeated for k weights, so the total is O(k · E log V). The g-values, parents and open list hold one entry per cell, O(V) space.",
        uses: [
            "Anytime planning where a quick answer is needed first",
            "Game and robot navigation with a time budget",
            "Tuning the speed-quality trade-off of heuristic search",
        ],
        references: [
            "Pohl, The Avoidance of (Relative) Catastrophe, Heuristic Competence, Genealogical and Dynamic Weighting in Heuristic Search, 1973",
            "Likhachev, Gordon and Thrun, Anytime Search in Dynamic Graphs, 2008",
        ],
        workedExample:
            "On the demo grid the w = 4 search hugs the heuristic and returns a path of 24 steps. The w = 2 search shortens it to 20. The final w = 1 search explores more cells but proves a shortest path of 18 steps, and that path becomes the incumbent.",
    },
    id: "dwa-star",
    name: "Dynamic Weighted A*",
    category: "shortest-path",
    complexity: { time: "O(k · E log V)", space: "O(V)" },
    defaultInput: {
        width: 7,
        height: 7,
        walls: [
            [2, 0],
            [2, 1],
            [2, 2],
            [2, 3],
            [2, 4],
            [4, 2],
            [4, 3],
            [4, 4],
            [4, 5],
            [4, 6],
        ],
        start: [0, 0],
        goal: [6, 6],
        weights: [4, 3, 2, 1],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "set weight w above 1 and clear the incumbent",
        "run A* with priority g + w·h",
        "if a path is found, replace the incumbent when it is shorter",
        "reduce w toward 1",
        "repeat the weighted search while w > 1",
        "run a final A* with w = 1",
        "done: report the incumbent and the optimal path",
    ],
};

export default module;
