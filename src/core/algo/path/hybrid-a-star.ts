/**
 * hybrid-a-star.ts – Hybrid A* for a Car-Like Robot
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Hybrid A* searches over *poses* (x, y, heading) instead of bare grid cells,
 * so the result respects a vehicle's turning limit. The continuous pose space
 * is discretized into a lattice: from a pose the robot may steer left, go
 * straight, or steer right by one heading unit, then move one step in the new
 * heading. The search is ordinary A* on this lattice with the holonomic
 * Euclidean distance as an admissible heuristic.
 *
 *   f(pose) = g(pose) + h(pose),   h = Euclidean distance to the goal.
 *
 * Because h ignores the heading it never overestimates, so the first goal pose
 * popped is optimal for the discretized model. Unlike pure lattice A* the
 * heading dimension is what makes the paths drivable.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V · H · log(V · H)) for V cells and H headings
 *   Space: O(V · H) for the pose table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The expanded pose's cell is YELLOW (comparing).
 *   - Closed cells are GREEN (sorted), open cells ORANGE (visited).
 *   - The final drivable path is CYAN (path) with directed edges.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The heading change between consecutive path poses is at most 45°.
 *   - Every path cell is collision-free.
 *   - h is admissible because each step costs at least its Euclidean length.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";
import { makeGraphNodes } from "../graph/graph-util";

const HEADINGS = 8;

function headingDelta(h: number): [number, number] {
    const angle = (h * Math.PI) / 4;
    return [Math.round(Math.cos(angle)), Math.round(Math.sin(angle))];
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            size?: number;
            obstacles?: Array<[number, number]>;
            start?: [number, number];
            goal?: [number, number];
            maxExpansions?: number;
        } | null) ?? {};
    const size = Math.max(2, Math.min(24, task.size ?? 6));
    const obstacles = task.obstacles ?? [
        [3, 0],
        [3, 1],
        [3, 2],
        [3, 4],
        [3, 5],
        [1, 4],
        [2, 4],
    ];
    const [sx, sy] = task.start ?? [0, 0];
    const [gx, gy] = task.goal ?? [5, 5];
    const maxExpansions = task.maxExpansions ?? 2000;

    const blocked = new Set(obstacles.map(([x, y]) => `${x},${y}`));
    const free = (x: number, y: number): boolean =>
        x >= 0 && y >= 0 && x < size && y < size && !blocked.has(`${x},${y}`);

    const cells: string[] = [];
    for (let y = 0; y < size; y += 1) {
        for (let x = 0; x < size; x += 1) {
            if (free(x, y)) cells.push(`${x},${y}`);
        }
    }
    const nodes: VisualEntity[] = makeGraphNodes(cells);
    const nodeById = new Map(nodes.map((n) => [n.id, n]));

    interface Pose {
        x: number;
        y: number;
        h: number;
        g: number;
        parent: string | null;
    }
    const keyOf = (x: number, y: number, h: number): string => `${x},${y},${h}`;
    const best = new Map<string, Pose>();
    const open = new Set<string>();
    const closed = new Set<string>();
    const openCells = new Set<string>();
    const closedCells = new Set<string>();
    const startKey = keyOf(sx, sy, 0);
    best.set(startKey, { x: sx, y: sy, h: 0, g: 0, parent: null });
    open.add(startKey);

    let step = 0;
    let expansions = 0;
    let goalKey: string | null = null;

    const paint = (current: Pose | null, path: Set<string> = new Set()): void => {
        for (const node of nodes) {
            const cell = node.id.slice("node-".length);
            node.label = cell;
            if (path.has(cell)) node.state = "path";
            else if (closedCells.has(cell)) node.state = "sorted";
            else if (openCells.has(cell)) node.state = "visited";
            else node.state = "unvisited";
        }
        if (current) {
            const node = nodeById.get(`node-${current.x},${current.y}`);
            if (node) {
                node.state = "comparing";
                node.label = `${current.x},${current.y} h${current.h}`;
            }
        }
    };

    const snap = (description: string, line: number): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "graph",
        meta: { expansions, open: open.size, closed: closed.size },
    });

    paint(null);
    yield snap(
        `Hybrid A* on a ${size}×${size} grid: poses are (x, y, heading) with ${HEADINGS} headings, start (${sx},${sy}), goal (${gx},${gy}).`,
        0,
    );
    step += 1;

    paint(best.get(startKey) ?? null);
    yield snap(
        `Start pose (${sx},${sy}) pushed with g = 0 and h = ${Math.hypot(gx - sx, gy - sy).toFixed(2)}.`,
        1,
    );
    step += 1;

    while (open.size > 0 && expansions < maxExpansions && goalKey === null) {
        // Pop the pose with the smallest f = g + h.
        let pick = "";
        let pickF = Infinity;
        for (const key of open) {
            const pose = best.get(key);
            if (!pose) continue;
            const f = pose.g + Math.hypot(gx - pose.x, gy - pose.y);
            if (f < pickF) {
                pickF = f;
                pick = key;
            }
        }
        if (pick === "") break;
        open.delete(pick);
        const current = best.get(pick) as Pose;
        if (closed.has(keyOf(current.x, current.y, current.h))) continue;
        closed.add(keyOf(current.x, current.y, current.h));
        closedCells.add(`${current.x},${current.y}`);
        expansions += 1;

        paint(current);
        yield snap(
            `Pop (${current.x},${current.y},h${current.h}) with g = ${current.g.toFixed(2)}, f = ${pickF.toFixed(2)}.`,
            2,
        );
        step += 1;

        if (current.x === gx && current.y === gy) {
            goalKey = pick;
            yield snap(
                `Reached the goal cell at heading h${current.h} – reconstructing the drivable path.`,
                3,
            );
            step += 1;
            break;
        }
        yield snap(
            `Pose (${current.x},${current.y},h${current.h}) is not the goal – keep expanding.`,
            3,
        );
        step += 1;

        const successors: string[] = [];
        for (const steer of [-1, 0, 1]) {
            const nh = (current.h + steer + HEADINGS) % HEADINGS;
            const [dx, dy] = headingDelta(nh);
            const nx = current.x + dx;
            const ny = current.y + dy;
            if (!free(nx, ny)) continue;
            successors.push(`${nx},${ny},h${nh}`);
        }
        paint(current);
        yield snap(
            `Generated ${successors.length} collision-free successor(s) by steering left/straight/right.`,
            4,
        );
        step += 1;

        for (const steer of [-1, 0, 1]) {
            const nh = (current.h + steer + HEADINGS) % HEADINGS;
            const [dx, dy] = headingDelta(nh);
            const nx = current.x + dx;
            const ny = current.y + dy;
            if (!free(nx, ny)) continue;
            const cost = Math.hypot(dx, dy);
            const ng = current.g + cost;
            const nk = keyOf(nx, ny, nh);
            const previous = best.get(nk);
            if (previous === undefined || ng < previous.g - 1e-9) {
                best.set(nk, { x: nx, y: ny, h: nh, g: ng, parent: pick });
                open.add(nk);
                openCells.add(`${nx},${ny}`);
                paint(current);
                yield snap(
                    `Relaxed (${nx},${ny},h${nh}): g = ${ng.toFixed(2)} (heuristic ${Math.hypot(gx - nx, gy - ny).toFixed(2)}).`,
                    5,
                );
                step += 1;
            }
        }
    }

    yield snap(
        `Expansion loop finished: ${closed.size} pose(s) closed, ${open.size} left open${goalKey ? "; goal reached" : ""}.`,
        6,
    );
    step += 1;

    // Reconstruct the pose chain.
    const chain: Pose[] = [];
    let cursor: string | null = goalKey;
    while (cursor !== null) {
        const pose = best.get(cursor);
        if (!pose) break;
        chain.push(pose);
        cursor = pose.parent;
    }
    chain.reverse();
    const pathCells = new Set(chain.map((p) => `${p.x},${p.y}`));
    paint(null, pathCells);

    const pathEdges = chain.slice(1).map((pose, index) => {
        const prev = chain[index] as Pose;
        return {
            id: `path-${index}`,
            sourceId: `node-${prev.x},${prev.y}`,
            targetId: `node-${pose.x},${pose.y}`,
            label: `h${pose.h}`,
            state: "path" as const,
            directed: true,
        };
    });

    const cost = goalKey ? (best.get(goalKey)?.g ?? 0) : Infinity;
    yield {
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: pathEdges,
        description: goalKey
            ? `Done: drivable path of cost ${cost.toFixed(2)} through ${chain.length} poses after ${expansions} expansions.`
            : `Done: no drivable path after ${expansions} expansions.`,
        codeLineNumber: 7,
        layout: "graph",
        meta: {
            cost: Number.isFinite(cost) ? cost : -1,
            expansions,
            found: goalKey !== null,
            path: chain.map((p) => `${p.x},${p.y},${p.h}`).join(";"),
        },
    };
}

const module: AlgorithmModule = {
    id: "hybrid-a-star",
    name: "Hybrid A*",
    category: "shortest-path",
    complexity: { time: "O(V·H log(V·H))", space: "O(V·H)" },
    defaultInput: {
        size: 6,
        obstacles: [
            [3, 0],
            [3, 1],
            [3, 2],
            [3, 4],
            [3, 5],
            [1, 4],
            [2, 4],
        ],
        start: [0, 0],
        goal: [5, 5],
        maxExpansions: 2000,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "discretize poses (x, y, heading) and mark blocked cells",
        "insert the start pose with g = 0 into the open set",
        "pop the pose with the smallest f = g + h(pose)",
        "if it is at the goal, reconstruct the path and stop",
        "for each steering action: generate the successor pose",
        "if it is collision-free and improves g, push it",
        "mark the pose closed and repeat while the open set is nonempty",
        "done: return the lowest-cost collision-free path",
    ],
    education: {
        intuition:
            "A car cannot move sideways, so the search state must include heading. Hybrid A* runs A* on a lattice of poses, turning by at most one heading unit per step. The Euclidean heuristic ignores heading, which keeps it admissible.",
        invariants: [
            "Each stored g is the cheapest known cost to that pose.",
            "A closed pose has its final optimal g.",
            "Every expanded pose is reachable from the start by valid car moves.",
        ],
        correctness:
            "The lattice is a finite graph whose edges are the steering primitives. A* on a graph with an admissible heuristic settles each pose at its true shortest cost, and h is the straight-line distance, which never exceeds the remaining path length. The first goal pose popped therefore has minimum cost over all drivable paths.",
        complexityRationale:
            "There are V·H poses. Each is expanded once and relaxes three successors, and selection scans the open set, giving O((V·H)²) in the naive version or O(V·H log(V·H)) with a heap. The pose table and path use O(V·H) space.",
        uses: [
            "Parking and tight-maneuver planning for cars",
            "Nonholonomic robot navigation in occupancy grids",
            "Baseline planner in autonomous-driving stacks",
        ],
        references: [
            "Dolgov, Thrun, Montemerlo, and Diebel, Practical Search Techniques in Path Planning for Autonomous Driving, AAAI 2008",
            "Hart, Nilsson, and Raphael, A Formal Basis for the Heuristic Determination of Minimum Cost Paths, 1968",
        ],
        workedExample:
            "A robot at (0,0) facing east cannot reach (0,1) in one step; it must turn to heading north first. The heading dimension forces such maneuvers, which plain grid A* would ignore.",
    },
};

export default module;
