/**
 * mha-star.ts - Multi-Heuristic A* (MHA*)
 *
 * A single heuristic can be safe but weak, or strong but inadmissible. MHA*
 * keeps one open list per heuristic and expands them round-robin. An extra
 * anchor list carries an admissible heuristic and is used only to bound the
 * search: once a goal has been found, any entry whose anchor estimate cannot
 * beat the incumbent is pruned. The result is optimal as soon as the admissible
 * list settles the goal, while the inadmissible lists often reach a good goal
 * much earlier.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Grid = number[][];
type Cell = [number, number];

interface Entry {
    key: string;
    g: number;
    f: number;
}

const keyOf = (r: number, c: number): string => `${r},${c}`;
const parseKey = (key: string): Cell => {
    const [r, c] = key.split(",").map(Number);
    return [r ?? 0, c ?? 0];
};

function popMin(list: Entry[]): Entry | undefined {
    if (list.length === 0) return undefined;
    list.sort((a, b) => a.f - b.f || a.key.localeCompare(b.key));
    return list.shift();
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            grid?: Grid;
            start?: Cell;
            goal?: Cell;
            weights?: number[];
        } | null) ?? {};
    const grid: Grid = task.grid ?? [
        [0, 0, 0, 0, 0],
        [0, 1, 1, 0, 0],
        [0, 0, 0, 0, 0],
        [0, 0, 1, 1, 0],
        [0, 0, 0, 0, 0],
    ];
    const rows = grid.length;
    const cols = grid[0]?.length ?? 0;
    const start: Cell = task.start ?? [0, 0];
    const goal: Cell = task.goal ?? [rows - 1, cols - 1];
    const weights = task.weights ?? [1, 3];
    const admissibleIndex = weights.findIndex((weight) => weight <= 1);
    const anchorWeight = Math.min(...weights.filter((w) => w >= 1), 1);
    const heuristics = weights.map(
        (w) =>
            (r: number, c: number): number =>
                w * (Math.abs(r - goal[0]) + Math.abs(c - goal[1])),
    );
    const anchor = (r: number, c: number): number =>
        anchorWeight * (Math.abs(r - goal[0]) + Math.abs(c - goal[1]));

    const g = new Map<string, number>();
    const parent = new Map<string, string>();
    const closed = new Set<string>();
    const open: Entry[][] = heuristics.map(() => []);
    const anchorList: Entry[] = [];
    const startKey = keyOf(start[0], start[1]);
    const goalKey = keyOf(goal[0], goal[1]);

    let step = 0;
    let incumbent = Infinity;
    let optimal: number | null = null;
    let expansion = 0;
    let turn = 0;

    const frame = (
        description: string,
        codeLineNumber: number,
        extra: Map<string, EntityState> = new Map(),
        meta: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let r = 0; r < rows; r += 1) {
            for (let c = 0; c < cols; c += 1) {
                const key = keyOf(r, c);
                let state: EntityState = grid[r]?.[c] === 1 ? "error" : "idle";
                if (closed.has(key)) state = "visited";
                if (open.some((list) => list.some((e) => e.key === key))) state = "comparing";
                if (key === startKey) state = "highlight";
                if (key === goalKey) state = grid[r]?.[c] === 1 ? "error" : "active";
                const extraState = extra.get(key);
                if (extraState) state = extraState;
                entities.push({
                    id: `cell-${key}`,
                    type: "cell" as const,
                    label:
                        grid[r]?.[c] === 1
                            ? "#"
                            : key === goalKey
                              ? "G"
                              : key === startKey
                                ? "S"
                                : "",
                    value: g.get(key) ?? 0,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: r, col: c, wall: grid[r]?.[c] === 1 },
                });
            }
        }
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: {
                expansions: expansion,
                incumbent: Number.isFinite(incumbent) ? incumbent : -1,
                cost: optimal ?? -1,
                ...meta,
            },
        };
    };

    const push = (key: string, value: number): void => {
        heuristics.forEach((hFn, i) => {
            const [r, c] = parseKey(key);
            open[i]!.push({ key, g: value, f: value + hFn(r, c) });
        });
        const [r, c] = parseKey(key);
        anchorList.push({ key, g: value, f: value + anchor(r, c) });
    };

    yield frame(
        `MHA* on a ${rows}x${cols} grid from S to G with heuristic weights ${weights.join(" and ")}.`,
        0,
    );
    step += 1;

    g.set(startKey, 0);
    push(startKey, 0);
    yield frame(
        `Insert the start into every open list and the anchor, with g = 0.`,
        1,
        new Map([[startKey, "active"]]),
    );
    step += 1;

    while (open.some((list) => list.length > 0)) {
        const listIndex = turn % open.length;
        turn += 1;
        const list = open[listIndex] as Entry[];
        yield frame(
            `Round ${turn}: expanding from open list ${listIndex} (heuristic weight ${weights[listIndex]}).`,
            2,
        );
        step += 1;

        const entry = popMin(list);
        if (!entry) {
            continue;
        }
        yield frame(
            `Pop ${entry.key} with f = g + h = ${entry.g} + ${entry.f - entry.g} = ${entry.f}.`,
            2,
            new Map([[entry.key, "comparing"]]),
        );
        step += 1;

        if (entry.g !== (g.get(entry.key) ?? Infinity)) {
            yield frame(
                `Skip ${entry.key}: its stored g ${entry.g} is stale (current ${g.get(entry.key)}).`,
                2,
                new Map([[entry.key, "unvisited"]]),
            );
            step += 1;
            continue;
        }
        yield frame(
            `Entry for ${entry.key} is current at g = ${entry.g}.`,
            2,
            new Map([[entry.key, "active"]]),
        );
        step += 1;

        if (entry.key === goalKey) {
            incumbent = Math.min(incumbent, entry.g);
            yield frame(
                `Goal reached with cost ${entry.g} – incumbent is now ${incumbent}.`,
                3,
                new Map([[goalKey, "sorted"]]),
                { goalCost: entry.g },
            );
            step += 1;
            if (listIndex === admissibleIndex) {
                optimal = entry.g;
                break;
            }
            continue;
        }

        const [r, c] = parseKey(entry.key);
        if (entry.g + anchor(r, c) >= incumbent) {
            yield frame(
                `Prune ${entry.key}: anchor bound ${entry.g + anchor(r, c)} cannot beat ${incumbent}.`,
                4,
                new Map([[entry.key, "swapped"]]),
            );
            step += 1;
            continue;
        }
        yield frame(
            `Keep ${entry.key}: anchor bound ${entry.g + anchor(r, c)} is below ${incumbent === Infinity ? "infinity" : incumbent}.`,
            4,
            new Map([[entry.key, "active"]]),
        );
        step += 1;

        closed.add(entry.key);
        expansion += 1;
        let improved = 0;
        for (const [dr, dc] of [
            [-1, 0],
            [1, 0],
            [0, -1],
            [0, 1],
        ] as Array<[number, number]>) {
            const nr = r + dr;
            const nc = c + dc;
            if (nr < 0 || nr >= rows || nc < 0 || nc >= cols || grid[nr]?.[nc] === 1) {
                continue;
            }
            const nextKey = keyOf(nr, nc);
            const nextG = entry.g + 1;
            if (nextG < (g.get(nextKey) ?? Infinity)) {
                g.set(nextKey, nextG);
                parent.set(nextKey, entry.key);
                push(nextKey, nextG);
                improved += 1;
            }
        }
        yield frame(
            improved > 0
                ? `Relaxed ${improved} neighbor(s) of ${entry.key} into every list.`
                : `No neighbor of ${entry.key} improved.`,
            4,
            new Map([[entry.key, "visited"]]),
        );
        step += 1;
    }

    yield frame(
        optimal !== null
            ? `The admissible list settled the goal – no cheaper path can exist.`
            : `Open lists are exhausted – best goal cost found is ${Number.isFinite(incumbent) ? incumbent : "none"}.`,
        5,
        new Map(),
        { optimal: optimal !== null },
    );
    step += 1;

    const path: string[] = [];
    if (optimal !== null) {
        let cursor = goalKey;
        while (cursor !== startKey) {
            path.push(cursor);
            const next = parent.get(cursor);
            if (next === undefined) break;
            cursor = next;
        }
        path.push(startKey);
        path.reverse();
    }
    yield frame(
        optimal !== null
            ? `Done: optimal cost ${optimal} along ${path.length - 1} moves.`
            : "Done: no path reaches the goal.",
        5,
        new Map(path.map((key) => [key, "path"] as [string, EntityState])),
        { cost: optimal ?? -1, pathLength: Math.max(0, path.length - 1) },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A heuristic that ignores obstacles is safe but explores too much; an inflated heuristic is fast but may overshoot. MHA* runs both searches side by side in a round-robin, sharing one g table. The inflated search races toward the goal and produces an incumbent cost, while the admissible search keeps a provable bound. Entries whose optimistic estimate already exceeds the incumbent are discarded, so the fast search prunes the slow one and the slow one certifies the answer.",
        invariants: [
            "Every open entry stores a g value that was current when it was inserted.",
            "The incumbent is the cost of some real path to the goal, so it is an upper bound on the optimum.",
            "The anchor heuristic is admissible, so no entry with anchor estimate at least the incumbent can lie on a cheaper path.",
        ],
        correctness:
            "The anchor estimate is a lower bound on the cost of any completion of an entry, because the anchor heuristic never overestimates. Pruning entries whose bound reaches the incumbent therefore cannot discard a path cheaper than the best known one. When the admissible list pops the goal, its g is the minimal admissible f and equals the optimal cost, since every unexplored entry has f at least that value. If the lists empty first, the incumbent is optimal among all explored paths and no cheaper path remains.",
        complexityRationale:
            "Each expansion relaxes four grid neighbors and inserts into k lists, O(k log(k V)) with a heap; with the small array-based lists used here each pop is O(V). In the worst case every reachable cell is expanded once per list, so time is O(k V^2) here and space is O(k V) for the open lists plus O(V) for g and parents.",
        uses: [
            "Robot navigation where several cheap heuristics are available",
            "Anytime planning that needs a fast incumbent and a later proof",
            "Teaching the difference between admissible and inadmissible guidance",
        ],
        references: [
            "S. Aine, S. Swaminathan, V. Narayanan, V. Hwang, and M. Likhachev, 'Multi-Heuristic A*', International Journal of Robotics Research, 2016",
            "Hart, Nilsson, and Raphael, 'A Formal Basis for the Heuristic Determination of Minimum Cost Paths', 1968",
        ],
        workedExample:
            "On a 5x5 grid with a wall band, the inflated heuristic drives straight at the goal and quickly finds an 8-move path around the walls. The admissible list continues; every remaining entry has an anchor bound of at least 8, so they are pruned one by one and the 8-move path is certified optimal.",
    },
    id: "mha-star",
    name: "Multi-Heuristic A* (MHA*)",
    category: "shortest-path",
    complexity: { time: "O(k V^2)", space: "O(k V)" },
    defaultInput: {
        grid: [
            [0, 0, 0, 0, 0],
            [0, 1, 1, 0, 0],
            [0, 0, 0, 0, 0],
            [0, 0, 1, 1, 0],
            [0, 0, 0, 0, 0],
        ],
        start: [0, 0],
        goal: [4, 4],
        weights: [1, 3],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "compute admissible and inadmissible heuristics for every cell",
        "insert the start into every open list and the anchor list",
        "choose the next open list and pop the smallest f = g + h_i (skip stale)",
        "if the cell is the goal, update the incumbent cost",
        "relax neighbors into every list; prune when the anchor bound cannot beat",
        "stop when the admissible list settles the goal; done: report cost and path",
    ],
};

export default module;
