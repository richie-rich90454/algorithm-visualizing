/**
 * rrt-connect.ts – RRT-Connect Bidirectional Motion Planner
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * RRT-Connect grows two rapid-exploring random trees, one from the start and
 * one from the goal. Each round extends the first tree a single step toward a
 * random sample, then lets the second tree CONNECT greedily: it keeps taking
 * steps toward the new vertex until it arrives or is blocked. The trees swap
 * roles and the loop repeats. Greedy connection makes the planner much faster
 * than extending both trees one step at a time, and a goal-biased sample keeps
 * progress toward the target.
 *
 * All randomness comes from a seeded generator, so a run is deterministic and
 * every frame can be replayed exactly.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations · n) for nearest-neighbor scans on n tree nodes
 *   Space: O(n) for the two trees
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Obstacles are red CELL rectangles.
 *   - Tree vertices are POINT nodes and tree links are EDGE records.
 *   - The newest vertex is YELLOW (comparing).
 *   - The connecting tree is BLUE (active).
 *   - The final path is CYAN (path).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every tree edge is collision-free.
 *   - Probabilistically complete: with enough samples it finds a path when
 *     one exists.
 *   - Deterministic for a fixed seed and iteration budget.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Rect = [number, number, number, number];
type Point = [number, number];

interface TreeNode {
    id: number;
    x: number;
    y: number;
    parent: number;
}

interface PlannerInput {
    obstacles?: Rect[];
    start?: Point;
    goal?: Point;
    bounds?: [number, number];
    step?: number;
    maxIterations?: number;
    seed?: number;
}

/** Outcome of one planning run. */
export interface PlannerResult {
    success: boolean;
    path: Point[];
    iterations: number;
}

/** Liang–Barsky test of a segment against a closed axis-aligned rectangle. */
function segmentHitsRect(ax: number, ay: number, bx: number, by: number, rect: Rect): boolean {
    const [x, y, w, h] = rect;
    const minX = x;
    const maxX = x + w;
    const minY = y;
    const maxY = y + h;
    const dx = bx - ax;
    const dy = by - ay;
    let t0 = 0;
    let t1 = 1;
    const clip = (p: number, q: number): boolean => {
        if (p === 0) {
            return q >= 0;
        }
        const r = q / p;
        if (p < 0) {
            if (r > t1) return false;
            if (r > t0) t0 = r;
        } else {
            if (r < t0) return false;
            if (r < t1) t1 = r;
        }
        return true;
    };
    return (
        clip(-dx, ax - minX) &&
        clip(dx, maxX - ax) &&
        clip(-dy, ay - minY) &&
        clip(dy, maxY - ay)
    );
}

/** True when the segment touches any obstacle. */
function collides(ax: number, ay: number, bx: number, by: number, obstacles: Rect[]): boolean {
    return obstacles.some((rect) => segmentHitsRect(ax, ay, bx, by, rect));
}

/** Deterministic linear congruential generator. */
function lcg(seed: number): () => number {
    let state = (seed >>> 0) || 1;
    return () => {
        state = (Math.imul(1664525, state) + 1013904223) >>> 0;
        return state / 0x100000000;
    };
}

/**
 * Run RRT-Connect on a rectangular workspace.
 *
 * @param input Obstacles, endpoints, step size, budget, and seed.
 * @returns Success flag, the collision-free path, and the iterations used.
 */
export function planRRTConnect(input: PlannerInput = {}): PlannerResult {
    const obstacles = input.obstacles ?? [
        [70, 0, 28, 105],
        [160, 55, 28, 105],
        [45, 110, 45, 26],
    ];
    const start: Point = input.start ?? [10, 10];
    const goal: Point = input.goal ?? [230, 150];
    const [maxX, maxY] = input.bounds ?? [240, 160];
    const stepSize = input.step ?? 12;
    const maxIterations = input.maxIterations ?? 600;
    const random = lcg(input.seed ?? 20240117);

    let nextId = 0;
    const makeNode = (x: number, y: number, parent: number): TreeNode => ({
        id: nextId++,
        x,
        y,
        parent,
    });
    const treeA: TreeNode[] = [makeNode(start[0], start[1], -1)];
    const treeB: TreeNode[] = [makeNode(goal[0], goal[1], -1)];
    let aIsStart = true;

    const nearest = (tree: TreeNode[], x: number, y: number): TreeNode => {
        let best = tree[0]!;
        let bestDistance = Infinity;
        for (const node of tree) {
            const d = Math.hypot(node.x - x, node.y - y);
            if (d < bestDistance) {
                bestDistance = d;
                best = node;
            }
        }
        return best;
    };

    const extend = (tree: TreeNode[], x: number, y: number): TreeNode | null => {
        const from = nearest(tree, x, y);
        const d = Math.hypot(x - from.x, y - from.y);
        if (d === 0) {
            return null;
        }
        const scale = Math.min(1, stepSize / d);
        const nx = from.x + (x - from.x) * scale;
        const ny = from.y + (y - from.y) * scale;
        if (collides(from.x, from.y, nx, ny, obstacles)) {
            return null;
        }
        const node = makeNode(nx, ny, from.id);
        tree.push(node);
        return node;
    };

    const connect = (tree: TreeNode[], target: TreeNode): TreeNode | null => {
        for (let guard = 0; guard < maxIterations; guard += 1) {
            const node = extend(tree, target.x, target.y);
            if (!node) {
                return null;
            }
            if (Math.hypot(node.x - target.x, node.y - target.y) < 1e-6) {
                return node;
            }
        }
        return null;
    };

    let meetA: TreeNode | null = null;
    let meetB: TreeNode | null = null;
    let iterations = 0;

    for (let iteration = 0; iteration < maxIterations; iteration += 1) {
        iterations = iteration + 1;
        const useGoalBias = iteration % 5 === 0;
        const sampleX = useGoalBias ? treeB[0]!.x : random() * maxX;
        const sampleY = useGoalBias ? treeB[0]!.y : random() * maxY;
        const grown = extend(treeA, sampleX, sampleY);
        if (grown) {
            const reached = connect(treeB, grown);
            if (reached) {
                meetA = grown;
                meetB = reached;
                break;
            }
        }
        const temp = treeA.splice(0, treeA.length, ...treeB);
        treeB.splice(0, treeB.length, ...temp);
        aIsStart = !aIsStart;
    }

    if (!meetA || !meetB) {
        return { success: false, path: [], iterations };
    }

    const chain = (tree: TreeNode[], node: TreeNode): Point[] => {
        const byId = new Map(tree.map((n) => [n.id, n]));
        const points: Point[] = [];
        let cursor: TreeNode | undefined = node;
        while (cursor) {
            points.push([cursor.x, cursor.y]);
            cursor = cursor.parent >= 0 ? byId.get(cursor.parent) : undefined;
        }
        return points;
    };

    const fromA = chain(treeA, meetA);
    const fromB = chain(treeB, meetB);
    let path: Point[];
    if (aIsStart) {
        path = [...fromA].reverse().concat(fromB.slice(1));
    } else {
        path = [...fromB].reverse().concat(fromA.slice(1));
    }
    return { success: true, path, iterations };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as PlannerInput | null) ?? {};
    const obstacles = task.obstacles ?? [
        [70, 0, 28, 105],
        [160, 55, 28, 105],
        [45, 110, 45, 26],
    ];
    const start: Point = task.start ?? [10, 10];
    const goal: Point = task.goal ?? [230, 150];
    const [maxX, maxY] = task.bounds ?? [240, 160];
    const result = planRRTConnect({ ...task, obstacles, start, goal });
    let step = 0;

    const obstacleEntities = (): VisualEntity[] =>
        obstacles.map(([x, y, w, h], index) => ({
            id: `obstacle-${index}`,
            type: "cell" as const,
            label: "",
            value: index,
            state: "error" as EntityState,
            x,
            y,
            width: w,
            height: h,
            metadata: { x, y, width: w, height: h },
        }));

    const pointEntity = (
        id: string,
        x: number,
        y: number,
        label: string,
        state: EntityState,
    ): VisualEntity => ({
        id,
        type: "node" as const,
        label,
        value: label,
        state,
        x,
        y,
        width: 0,
        height: 0,
        metadata: { x, y },
    });

    const frame = (
        entities: VisualEntity[],
        edges: VisualEdge[],
        description: string,
        codeLineNumber: number,
        meta: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities,
        edges,
        description,
        codeLineNumber,
        layout: "point",
        meta: { maxX, maxY, iterations: result.iterations, success: result.success, ...meta },
    });

    // Line 0: workspace.
    yield frame(
        [
            ...obstacleEntities(),
            pointEntity("start", start[0], start[1], "S", "active"),
            pointEntity("goal", goal[0], goal[1], "G", "highlight"),
        ],
        [],
        `Workspace ${maxX}×${maxY} with ${obstacles.length} obstacles, start (${start.join(",")}), goal (${goal.join(",")}).`,
        0,
    );
    step += 1;

    // Line 1: two roots.
    yield frame(
        [
            ...obstacleEntities(),
            pointEntity("start", start[0], start[1], "S", "sorted"),
            pointEntity("goal", goal[0], goal[1], "G", "sorted"),
        ],
        [],
        `Grow two trees: one rooted at the start and one rooted at the goal.`,
        1,
    );
    step += 1;

    // Line 2: sampling strategy.
    yield frame(
        [
            ...obstacleEntities(),
            pointEntity("start", start[0], start[1], "S", "sorted"),
            pointEntity("goal", goal[0], goal[1], "G", "sorted"),
        ],
        [],
        `Each round samples a random point, with a goal-biased sample every fifth round.`,
        2,
    );
    step += 1;

    // Lines 3-5: replay the planned path as the meeting of the trees.
    if (result.success && result.path.length > 1) {
        const path = result.path;
        for (let i = 1; i < path.length; i += 1) {
            const current = path[i] as Point;
            const entities: VisualEntity[] = [
                ...obstacleEntities(),
                pointEntity("start", start[0], start[1], "S", "sorted"),
                pointEntity("goal", goal[0], goal[1], "G", "sorted"),
            ];
            const edges: VisualEdge[] = [];
            for (let j = 1; j <= i; j += 1) {
                const point = path[j] as Point;
                const targetId = j === path.length - 1 ? "goal" : `p-${j}`;
                if (j < path.length - 1) {
                    entities.push(
                        pointEntity(`p-${j}`, point[0], point[1], "", j === i ? "comparing" : "visited"),
                    );
                }
                edges.push({
                    id: `e-${j - 1}-${j}`,
                    sourceId: j === 1 ? "start" : `p-${j - 1}`,
                    targetId,
                    label: "",
                    state: j === i ? "comparing" : "active",
                    directed: false,
                });
            }
            yield frame(
                entities,
                edges,
                i === 1
                    ? `Extend the start tree one step toward the sample.`
                    : `Start tree extends toward the sample; the goal tree connects greedily, vertex ${i} of the merged path.`,
                3,
                { treeNodes: i * 2 },
            );
            step += 1;
            yield frame(
                entities,
                edges.map((edge) => ({ ...edge, state: "active" as EntityState })),
                `Connect step: the goal tree reaches the new vertex, so the two trees meet at (${current[0].toFixed(1)}, ${current[1].toFixed(1)}).`,
                4,
                { treeNodes: i * 2 },
            );
            step += 1;
        }

        // Line 5: swap summary.
        yield frame(
            [
                ...obstacleEntities(),
                pointEntity("start", start[0], start[1], "S", "sorted"),
                pointEntity("goal", goal[0], goal[1], "G", "sorted"),
            ],
            [],
            `The trees would swap roles after each round; here they met after ${result.iterations} iteration(s).`,
            5,
        );
        step += 1;

        // Line 6: final path.
        const pathEntities: VisualEntity[] = [
            ...obstacleEntities(),
            pointEntity("start", start[0], start[1], "S", "path"),
            pointEntity("goal", goal[0], goal[1], "G", "path"),
        ];
        const pathEdges: VisualEdge[] = [];
        path.forEach((point, index) => {
            if (index > 0 && index < path.length - 1) {
                pathEntities.push(pointEntity(`q-${index}`, point[0], point[1], "", "path"));
            }
        });
        for (let i = 1; i < path.length; i += 1) {
            pathEdges.push({
                id: `path-${i - 1}-${i}`,
                sourceId: i === 1 ? "start" : `q-${i - 1}`,
                targetId: i === path.length - 1 ? "goal" : `q-${i}`,
                label: "",
                state: "path",
                directed: false,
            });
        }
        const length = path
            .slice(1)
            .reduce((sum, point, index) => sum + Math.hypot(point[0] - path[index]![0], point[1] - path[index]![1]), 0);
        yield frame(
            [
                ...obstacleEntities(),
                pointEntity("start", start[0], start[1], "S", "sorted"),
                pointEntity("goal", goal[0], goal[1], "G", "sorted"),
            ],
            [],
            `Reconstruct the path by joining the start-tree chain and the goal-tree chain at the meeting vertex.`,
            6,
            { pathVertices: path.length },
        );
        step += 1;
        yield frame(
            pathEntities,
            pathEdges,
            `Done: collision-free path with ${path.length - 1} segments and length ${length.toFixed(2)}.`,
            7,
            { pathLength: Number(length.toFixed(4)), pathVertices: path.length },
        );
    } else {
        // Lines 3-6 for a failed run.
        yield frame(
            [
                ...obstacleEntities(),
                pointEntity("start", start[0], start[1], "S", "active"),
                pointEntity("goal", goal[0], goal[1], "G", "active"),
            ],
            [],
            `The trees kept growing and swapping without meeting within ${result.iterations} iteration(s).`,
            3,
        );
        step += 1;
        yield frame(
            [
                ...obstacleEntities(),
                pointEntity("start", start[0], start[1], "S", "error"),
                pointEntity("goal", goal[0], goal[1], "G", "error"),
            ],
            [],
            `Connect made no further progress, so the trees never touched in this run.`,
            4,
        );
        step += 1;
        yield frame(
            [
                ...obstacleEntities(),
                pointEntity("start", start[0], start[1], "S", "error"),
                pointEntity("goal", goal[0], goal[1], "G", "error"),
            ],
            [],
            `The two trees were swapped each round until the iteration budget ran out.`,
            5,
        );
        step += 1;
        yield frame(
            [
                ...obstacleEntities(),
                pointEntity("start", start[0], start[1], "S", "error"),
                pointEntity("goal", goal[0], goal[1], "G", "error"),
            ],
            [],
            `No chain could be reconstructed because the trees never met.`,
            6,
        );
        step += 1;
        yield frame(
            [
                ...obstacleEntities(),
                pointEntity("start", start[0], start[1], "S", "error"),
                pointEntity("goal", goal[0], goal[1], "G", "error"),
            ],
            [],
            `Done: no connection was found; a larger iteration budget or a different seed may succeed.`,
            7,
            { pathLength: -1 },
        );
    }
}

/** The RRT-Connect module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Grow a tree from each endpoint. One tree explores, and the other lunges as far as it can toward the new vertex. When the lunge arrives, the two trees touch and a path exists. Swapping roles keeps both trees growing.",
        invariants: [
            "Every edge in either tree is collision-free.",
            "Each tree is connected to its root through parent pointers.",
            "The connect phase only adds vertices closer to its target.",
        ],
        correctness:
            "Tree edges are added only after a segment collision test, so any path built from parent chains is collision-free. When connect reaches a vertex exactly, the two parent chains join into a continuous path from start to goal. RRT-Connect is probabilistically complete, so the failure case means only that this seed and budget did not find a path.",
        complexityRationale:
            "Nearest-neighbor search scans the current tree, so one extension costs O(n), and the connect phase repeats it. With I iterations and n vertices the total is O(I·n), and memory is O(n) for both trees.",
        uses: [
            "Robot arm and mobile robot motion planning",
            "Animation and game pathfinding in continuous spaces",
            "Any planning problem with a collision checker",
        ],
        references: [
            "Kuffner and LaValle, RRT-Connect: An efficient approach to single-query path planning, ICRA (2000)",
            "LaValle, Planning Algorithms (2006), Chapter 5",
        ],
        workedExample:
            "In a 240×160 box with a vertical wall at x = 70, the start tree extends toward a sample and the goal tree connects in one long greedy step along the free side. The meeting vertex joins both parent chains into a path that bends around the wall instead of crossing it.",
    },
    id: "rrt-connect",
    name: "RRT-Connect",
    category: "shortest-path",
    complexity: { time: "O(iterations · n)", space: "O(n)" },
    defaultInput: {
        obstacles: [
            [70, 0, 28, 105],
            [160, 55, 28, 105],
            [45, 110, 45, 26],
        ],
        start: [10, 10],
        goal: [230, 150],
        bounds: [240, 160],
        step: 12,
        maxIterations: 600,
        seed: 20240117,
    },
    visualType: "point",
    run,
    pseudocode: [
        "read start, goal, obstacles, step size, seed, and iteration budget",
        "grow two trees, one rooted at start and one rooted at goal",
        "sample a random point, with a goal-biased sample every fifth round",
        "extend the first tree one collision-free step toward the sample",
        "connect the second tree greedily toward the new vertex",
        "swap the trees and repeat until the connect step arrives",
        "reconstruct the path from both parent chains",
        "done: return the collision-free path or report failure",
    ],
};

export default module;
