/**
 * boustrophedon-coverage.ts - Boustrophedon Coverage Planning
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Boustrophedon ("as the ox turns") coverage walks a workspace back and forth
 * along parallel lanes. Slicing a grid into maximal vertical free intervals per
 * column gives the cells of the decomposition: an interval starts or ends where
 * an obstacle appears, exactly the critical points of the classic algorithm.
 * Intervals in adjacent columns that share a free row are connected, a spanning
 * tree of that graph is built, and a depth-first tour covers each interval with
 * a vertical sweep while moving between intervals along shared rows.
 *
 * Every free cell belongs to exactly one interval, so sweeping every interval
 * covers the workspace completely.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(W * H) to slice and O(F) to walk F free cells
 *   Space: O(W * H) for the grid, intervals, and path
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One grid cell per workspace cell; obstacles are RED (error).
 *   - The robot is YELLOW (comparing), covered cells GREEN (sorted).
 *   - The interval being swept is PINK (highlight).
 *   - meta carries the position, interval list, tree edges, and coverage.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Interval {
    id: number;
    col: number;
    y0: number;
    y1: number;
}

interface Task {
    grid: number[][];
}

const DEFAULT_GRID: number[][] = [
    [0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 1, 0, 0, 0],
    [0, 0, 0, 0, 1, 0, 0, 0],
    [0, 0, 0, 0, 1, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0],
];

function normalize(input: unknown): number[][] {
    const task = (input as { grid?: unknown } | null) ?? {};
    if (!Array.isArray(task.grid) || task.grid.length === 0) {
        return DEFAULT_GRID.map((row) => [...row]);
    }
    const raw = task.grid as unknown[][];
    const width = Math.max(1, raw[0]?.length ?? 1);
    return raw.map((row) =>
        Array.from({ length: width }, (_, col) => (Array.isArray(row) && Number(row[col]) ? 1 : 0)),
    );
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const grid = normalize(input);
    const height = grid.length;
    const width = grid[0]?.length ?? 1;
    const free = (x: number, y: number): boolean =>
        x >= 0 && y >= 0 && x < width && y < height && grid[y]?.[x] === 0;

    const covered = new Set<string>();
    const treeEdges: string[] = [];
    let intervals: Interval[] = [];
    let current = -1;
    let rx = 0;
    let ry = 0;
    let step = 0;

    const frame = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let y = 0; y < height; y += 1) {
            for (let x = 0; x < width; x += 1) {
                const blocked = grid[y]?.[x] === 1;
                const isRobot = x === rx && y === ry;
                const inCurrent = intervals[current] !== undefined &&
                    intervals[current]!.col === x &&
                    y >= intervals[current]!.y0 &&
                    y <= intervals[current]!.y1;
                let state: EntityState = "idle";
                if (blocked) state = "error";
                else if (isRobot) state = "comparing";
                else if (inCurrent) state = "highlight";
                else if (covered.has(`${x},${y}`)) state = "sorted";
                entities.push({
                    id: `cell-${x}-${y}`,
                    type: "cell" as const,
                    label: blocked ? "#" : isRobot ? "R" : covered.has(`${x},${y}`) ? "." : "",
                    value: blocked ? 1 : 0,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: y, col: x, blocked },
                });
            }
        }
        const freeCount = grid.flat().filter((v) => v === 0).length;
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                rows: height,
                cols: width,
                robot: [rx, ry],
                current,
                covered: covered.size,
                free: freeCount,
                intervals: intervals.map((i) => `I${i.id}@${i.col}:${i.y0}-${i.y1}`),
                tree: [...treeEdges],
                ...extra,
            },
        };
    };

    yield frame(`Read the ${width}×${height} workspace; count the free cells.`, 0);

    for (let x = 0; x < width; x += 1) {
        let y = 0;
        while (y < height) {
            if (!free(x, y)) {
                y += 1;
                continue;
            }
            const start = y;
            while (y + 1 < height && free(x, y + 1)) y += 1;
            intervals.push({ id: intervals.length, col: x, y0: start, y1: y });
            y += 1;
        }
    }
    yield frame(`Slice every column into ${intervals.length} maximal free interval(s).`, 1, {
        intervalCount: intervals.length,
    });

    const neighbors = new Map<number, number[]>();
    for (const interval of intervals) neighbors.set(interval.id, []);
    for (const a of intervals) {
        for (const b of intervals) {
            if (b.col !== a.col + 1) continue;
            if (Math.min(a.y1, b.y1) >= Math.max(a.y0, b.y0)) {
                neighbors.get(a.id)?.push(b.id);
                neighbors.get(b.id)?.push(a.id);
            }
        }
    }
    const edgeCount = [...neighbors.values()].reduce((sum, list) => sum + list.length, 0) / 2;
    yield frame(`Connect intervals in adjacent columns that share a free row: ${edgeCount} edge(s).`, 2, {
        edgeCount,
    });

    const parent = new Map<number, number>();
    const visited = new Set<number>();
    if (intervals.length > 0) {
        const queue = [intervals[0]!.id];
        visited.add(queue[0]!);
        while (queue.length > 0) {
            const id = queue.shift() as number;
            for (const next of (neighbors.get(id) ?? []).sort((a, b) => a - b)) {
                if (visited.has(next)) continue;
                visited.add(next);
                parent.set(next, id);
                treeEdges.push(`${id}-${next}`);
                queue.push(next);
            }
        }
    }
    yield frame(
        `Grow a spanning tree over the interval graph: ${treeEdges.length} tree edge(s).`,
        3,
        { tree: [...treeEdges] },
    );

    const children = new Map<number, number[]>();
    for (const interval of intervals) children.set(interval.id, []);
    for (const [child, p] of parent) children.get(p)?.push(child);

    const start = intervals[0];
    if (start) {
        rx = start.col;
        ry = start.y0;
        covered.add(`${rx},${ry}`);
    }

    const overlapRow = (a: Interval, b: Interval): number => {
        const lo = Math.max(a.y0, b.y0);
        const hi = Math.min(a.y1, b.y1);
        return Math.min(hi, Math.max(lo, ry));
    };

    function* moveTo(tx: number, ty: number, line: number): Generator<VisualFrame, void, unknown> {
        while (rx !== tx || ry !== ty) {
            if (rx !== tx) rx += Math.sign(tx - rx);
            else ry += Math.sign(ty - ry);
            covered.add(`${rx},${ry}`);
            yield frame(`Move to (${rx}, ${ry}) and cover it.`, line, {});
        }
    }

    function* visit(id: number): Generator<VisualFrame, void, unknown> {
        const interval = intervals[id] as Interval;
        current = id;
        yield frame(`Enter interval I${id} at (${rx}, ${ry}) on column ${interval.col}.`, 4, {});

        const top = Math.abs(ry - interval.y0) <= Math.abs(ry - interval.y1);
        const first = top ? interval.y0 : interval.y1;
        const second = top ? interval.y1 : interval.y0;
        yield* moveTo(interval.col, first, 5);
        yield* moveTo(interval.col, second, 5);
        yield frame(`Interval I${id} swept from row ${first} to ${second}.`, 5, {});

        for (const child of (children.get(id) ?? []).sort((a, b) => a - b)) {
            const target = intervals[child] as Interval;
            const shared = overlapRow(interval, target);
            yield* moveTo(interval.col, shared, 6);
            yield* moveTo(target.col, shared, 6);
            yield* visit(child);
            yield* moveTo(target.col, shared, 7);
            yield* moveTo(interval.col, shared, 7);
            yield frame(`Return from I${child} to I${id} along row ${shared}.`, 7, {});
        }
    }

    if (intervals.length > 0) {
        yield* visit(intervals[0]!.id);
    }

    current = -1;
    const freeCount = grid.flat().filter((v) => v === 0).length;
    yield frame(
        `Every free cell belongs to one swept interval: ${covered.size} of ${freeCount} covered.`,
        8,
        { complete: covered.size >= freeCount },
    );
    yield frame(
        `Done: ${covered.size} cell(s) covered with ${treeEdges.length} interval connection(s).`,
        9,
        { pathCovered: covered.size },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Cover a room with a vacuum that only moves in straight lines: go up a lane, shift over, come back down the next lane. Obstacles break lanes into segments, and the places where a segment splits or merges are exactly where the shape of the free space changes. Treating each segment as a cell and walking a spanning tree over the cells gives a complete, connected tour.",
        invariants: [
            "Every free cell lies in exactly one interval.",
            "The robot only steps onto free cells.",
            "Consecutive robot positions are 4-neighbors.",
            "The tree tour visits every interval at least once, so every free cell is covered.",
        ],
        correctness:
            "Maximal vertical runs partition the free cells of each column, so the intervals partition the free space. Two intervals are adjacent exactly when the robot can cross between their columns at a shared free row, so the interval graph captures reachability. A spanning tree of that graph contains every interval, and the depth-first tour visits each node, sweeping its whole column segment. Hence every free cell is visited, and the moves are legal because each traversed row is free on both sides. If the free space is connected, the graph is connected and one tree covers everything.",
        complexityRationale:
            "Slicing scans each cell once, building adjacency compares interval pairs across neighboring columns, and the tour moves over O(F) free cells plus the tree backtracks, so the total is O(W * H + F). The grid, interval list, and covered set each hold O(W * H) entries.",
        uses: [
            "Floor-cleaning and agricultural robots",
            "Survey and inspection drones flying lawnmower patterns",
            "Painting, welding, and additive manufacturing tool paths",
        ],
        references: [
            "H. Choset, P. Pignon, 'Coverage Path Planning: The Boustrophedon Cellular Decomposition', Field and Service Robotics, 1998",
            "E. Galceran, M. Carreras, 'A Survey on Coverage Path Planning for Robotics', Robotics and Autonomous Systems, 2013",
            "S. LaValle, Planning Algorithms, Cambridge University Press, coverage chapters",
        ],
        workedExample:
            "On the 8×6 workspace with a short wall in column 4, the wall splits that column into two intervals while its neighbors stay single. The interval graph connects the upper and lower segments through the free columns on both sides, so the spanning tree reaches both, and the tour sweeps each column segment, crossing around the wall's ends rather than through it.",
    },
    id: "boustrophedon-coverage",
    name: "Boustrophedon Coverage",
    category: "robotics",
    complexity: { time: "O(W*H + F)", space: "O(W*H)" },
    defaultInput: { grid: DEFAULT_GRID },
    visualType: "grid",
    run,
    pseudocode: [
        "read the grid, mark free cells and obstacles",
        "slice the grid into maximal vertical free intervals per column",
        "connect intervals in adjacent columns that share a free row",
        "build a spanning tree of the interval graph",
        "walk the tree depth first from the first interval",
        "in each interval, sweep from the entry end to the other end and cover every cell",
        "move along the shared row to the next interval",
        "after the subtree, return to the parent interval",
        "every free cell belongs to one covered interval",
        "done: report the path and the coverage",
    ],
};

export default module;
