/**
 * rrt-star-motion-planning.ts – RRT* Sampling-Based Motion Planning
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * RRT* grows a tree of collision-free configurations from a start point in a
 * continuous space. Each iteration:
 *
 *   1. Sample a random point (with a periodic goal bias).
 *   2. Find the nearest tree node.
 *   3. Steer from it toward the sample by at most the step size.
 *   4. If the segment is collision-free, insert the new point choosing the
 *      cheapest nearby parent, then *rewire* nearby nodes whose cost improves
 *      by routing through the new point.
 *
 * The rewiring step is what separates RRT* from plain RRT: the tree keeps
 * improving, and with enough samples it converges to the optimal path. This
 * module runs a fixed number of iterations, so it is deterministic and
 * terminates by construction.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations · n) for nearest and rewire scans
 *   Space: O(n) for the tree
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Obstacles are red CELL rectangles.
 *   - The growing tree is drawn as edges between POINT nodes.
 *   - The best path to the goal is CYAN (path).
 *   - The newest node is YELLOW (comparing).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Probabilistically complete and asymptotically optimal.
 *   - Every tree edge is collision-free.
 *   - Costs are consistent with parent pointers after every rewire.
 */

import type { AlgorithmModule, MetaValue, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface TreeNode {
    id: number;
    x: number;
    y: number;
    parent: number;
    cost: number;
}

type Rect = [number, number, number, number];

function distance(ax: number, ay: number, bx: number, by: number): number {
    return Math.hypot(ax - bx, ay - by);
}

/**
 * Liang–Barsky segment/rectangle overlap test.
 *
 * @param ax start x, ay start y, bx end x, by end y
 * @param rect `[x, y, width, height]`
 * @returns true when the closed segment touches the closed rectangle.
 */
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
            if (r > t1) {
                return false;
            }
            if (r > t0) {
                t0 = r;
            }
        } else {
            if (r < t0) {
                return false;
            }
            if (r < t1) {
                t1 = r;
            }
        }
        return true;
    };
    return (
        clip(-dx, ax - minX) && clip(dx, maxX - ax) && clip(-dy, ay - minY) && clip(dy, maxY - ay)
    );
}

/**
 * True when the segment avoids every obstacle.
 *
 * @param ax start x, ay start y, bx end x, by end y
 * @param obstacles axis-aligned rectangles
 */
export function segmentFree(
    ax: number,
    ay: number,
    bx: number,
    by: number,
    obstacles: Rect[],
): boolean {
    return obstacles.every((rect) => !segmentHitsRect(ax, ay, bx, by, rect));
}

/**
 * The RRT* generator.
 *
 * @param input `{ start, goal, obstacles, bounds, iterations, stepSize, radius, seed }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            start?: [number, number];
            goal?: [number, number];
            obstacles?: Rect[];
            bounds?: [number, number];
            iterations?: number;
            stepSize?: number;
            radius?: number;
            seed?: number;
        } | null) ?? {};
    const pair = (value: unknown, fallback: [number, number]): [number, number] => {
        if (!Array.isArray(value)) return fallback;
        const a = Number(value[0]);
        const b = Number(value[1]);
        return [Number.isFinite(a) ? a : fallback[0], Number.isFinite(b) ? b : fallback[1]];
    };
    const start = pair(task.start, [10, 50]);
    const goal = pair(task.goal, [90, 50]);
    const obstacles: Rect[] = task.obstacles ?? [[38, 30, 24, 40]];
    const bounds = pair(task.bounds, [100, 100]);
    const iterations = task.iterations ?? 120;
    const stepSize = task.stepSize ?? 10;
    const radius = task.radius ?? 22;
    let seed = (task.seed ?? 7) >>> 0;
    const random = (): number => {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        return seed / 4294967296;
    };

    const [width, height] = bounds;
    const tree: TreeNode[] = [{ id: 0, x: start[0], y: start[1], parent: -1, cost: 0 }];
    let goalNode = -1;
    let rewiredTotal = 0;

    let step = 0;
    const bestPathIds = (): number[] => {
        const ids: number[] = [];
        let cursor = goalNode;
        for (let guard = 0; cursor !== -1 && guard <= tree.length; guard += 1) {
            ids.push(cursor);
            cursor = tree[cursor]?.parent ?? -1;
        }
        return ids.reverse();
    };

    const snapshot = (
        description: string,
        line: number,
        current: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const pathIds = new Set(bestPathIds());
        const entities: VisualEntity[] = [];

        obstacles.forEach(([x, y, w, h], index) => {
            entities.push({
                id: `obstacle-${index}`,
                type: "cell",
                label: "",
                value: "obstacle",
                state: "error",
                x,
                y,
                width: w,
                height: h,
                metadata: { obstacle: true },
            });
        });
        entities.push({
            id: "goal",
            type: "node",
            label: "G",
            value: "goal",
            state: goalNode === -1 ? "highlight" : "sorted",
            x: goal[0],
            y: goal[1],
            width: 0,
            height: 0,
            metadata: { goal: true },
        });

        for (const node of tree) {
            entities.push({
                id: `tree-${node.id}`,
                type: "node",
                label: String(node.id),
                value: Number(node.cost.toFixed(3)),
                state:
                    node.id === current ? "comparing" : pathIds.has(node.id) ? "path" : "visited",
                x: node.x,
                y: node.y,
                width: 0,
                height: 0,
                metadata: { cost: Number(node.cost.toFixed(3)), parent: node.parent },
            });
        }

        const edges: VisualEdge[] = tree
            .filter((node) => node.parent !== -1)
            .map((node) => ({
                id: `tree-edge-${node.id}`,
                sourceId: `tree-${node.parent}`,
                targetId: `tree-${node.id}`,
                label: "",
                state: pathIds.has(node.id) && pathIds.has(node.parent) ? "path" : "idle",
                directed: false,
            }));

        const currentStep = step;
        step += 1;
        return {
            stepNumber: currentStep,
            entities,
            edges,
            description,
            codeLineNumber: line,
            layout: "point",
            meta: {
                nodes: tree.length,
                bestCost: goalNode === -1 ? -1 : Number((tree[goalNode]?.cost ?? 0).toFixed(3)),
                rewired: rewiredTotal,
                ...extra,
            },
        };
    };

    yield snapshot(
        `RRT* from (${start[0]},${start[1]}) to (${goal[0]},${goal[1]}) with ${obstacles.length} obstacle(s).`,
        0,
        -1,
    );

    yield snapshot(`Run ${iterations} sampling iteration(s).`, 1, -1);

    for (let iteration = 0; iteration < iterations; iteration += 1) {
        // 1. Sample, with periodic goal bias.
        const sample: [number, number] =
            iteration % 4 === 3 ? [goal[0], goal[1]] : [random() * width, random() * height];
        if (iteration === 0) {
            yield snapshot(
                `Sample (${sample[0].toFixed(1)}, ${sample[1].toFixed(1)}) with periodic goal bias.`,
                2,
                -1,
            );
        }

        // 2. Nearest tree node.
        let nearest = tree[0] as TreeNode;
        let nearestDistance = Infinity;
        for (const node of tree) {
            const d = distance(node.x, node.y, sample[0], sample[1]);
            if (d < nearestDistance) {
                nearestDistance = d;
                nearest = node;
            }
        }
        yield snapshot(`Nearest node is ${nearest.id}.`, 3, nearest.id);

        // 3. Steer toward the sample.
        let nx: number;
        let ny: number;
        if (nearestDistance <= stepSize) {
            nx = sample[0];
            ny = sample[1];
        } else {
            const ratio = stepSize / nearestDistance;
            nx = nearest.x + (sample[0] - nearest.x) * ratio;
            ny = nearest.y + (sample[1] - nearest.y) * ratio;
        }
        nx = Math.max(0, Math.min(width, nx));
        ny = Math.max(0, Math.min(height, ny));
        yield snapshot(`Steer to (${nx.toFixed(1)}, ${ny.toFixed(1)}).`, 4, nearest.id);

        // 4. Collision check.
        const free = segmentFree(nearest.x, nearest.y, nx, ny, obstacles);
        yield snapshot(
            free
                ? "The steering segment is collision-free."
                : "The steering segment hits an obstacle – discard.",
            5,
            nearest.id,
        );
        if (!free) {
            continue;
        }

        // 5. Choose the cheapest parent among nearby nodes.
        const near = tree.filter((node) => distance(node.x, node.y, nx, ny) <= radius);
        let parent = nearest;
        let bestCost = nearest.cost + distance(nearest.x, nearest.y, nx, ny);
        for (const node of near) {
            if (!segmentFree(node.x, node.y, nx, ny, obstacles)) {
                continue;
            }
            const candidate = node.cost + distance(node.x, node.y, nx, ny);
            if (candidate < bestCost) {
                bestCost = candidate;
                parent = node;
            }
        }
        if (iteration === 0) {
            yield snapshot(
                `Choose parent ${parent.id} with cost-to-come ${bestCost.toFixed(2)}.`,
                6,
                parent.id,
            );
        }

        // 6. Insert the new node.
        const newNode: TreeNode = {
            id: tree.length,
            x: nx,
            y: ny,
            parent: parent.id,
            cost: bestCost,
        };
        tree.push(newNode);
        if (iteration === 0) {
            yield snapshot(`Add node ${newNode.id} under parent ${parent.id}.`, 7, newNode.id);
        }

        // 7. Rewire nearby nodes whose cost improves through the new node.
        let rewired = 0;
        const propagate = (rootId: number): void => {
            const stack = [rootId];
            while (stack.length > 0) {
                const u = stack.pop() as number;
                const uNode = tree[u];
                if (!uNode) {
                    continue;
                }
                for (const child of tree) {
                    if (child.parent === u) {
                        child.cost = uNode.cost + distance(uNode.x, uNode.y, child.x, child.y);
                        stack.push(child.id);
                    }
                }
            }
        };
        for (const node of near) {
            if (node.id === parent.id || node.id === newNode.id || node.id === goalNode) {
                continue;
            }
            if (!segmentFree(newNode.x, newNode.y, node.x, node.y, obstacles)) {
                continue;
            }
            const candidate = newNode.cost + distance(newNode.x, newNode.y, node.x, node.y);
            if (candidate + 1e-9 < node.cost) {
                node.parent = newNode.id;
                node.cost = candidate;
                propagate(node.id);
                rewired += 1;
            }
        }
        rewiredTotal += rewired;

        // 8. Try to connect the goal.
        if (goalNode === -1 && distance(nx, ny, goal[0], goal[1]) <= stepSize) {
            if (segmentFree(nx, ny, goal[0], goal[1], obstacles)) {
                goalNode = tree.length;
                tree.push({
                    id: goalNode,
                    x: goal[0],
                    y: goal[1],
                    parent: newNode.id,
                    cost: newNode.cost + distance(nx, ny, goal[0], goal[1]),
                });
            }
        }

        if (iteration === 0) {
            yield snapshot(
                `Iteration ${iteration + 1} complete – rewired ${rewired} node(s)${goalNode !== -1 ? ", goal connected" : ""}.`,
                8,
                newNode.id,
            );
        }
    }

    const pathIds = bestPathIds();
    const path = pathIds.map((id) => [tree[id]?.x ?? 0, tree[id]?.y ?? 0]);

    yield snapshot(
        goalNode === -1
            ? `Done: no path to the goal after ${iterations} iteration(s).`
            : `Done: path to goal with cost ${(tree[goalNode]?.cost ?? 0).toFixed(2)}.`,
        9,
        -1,
        {
            goalNode,
            path,
            tree: tree.map((node) => ({
                id: node.id,
                x: node.x,
                y: node.y,
                parent: node.parent,
                cost: node.cost,
            })),
        },
    );
}

/** The RRT* module, registered with the engine. */
const module: AlgorithmModule = {
    id: "rrt-star-motion-planning",
    name: "RRT* Motion Planning",
    category: "shortest-path",
    complexity: { time: "O(iterations · n)", space: "O(n)" },
    defaultInput: {
        start: [10, 50],
        goal: [90, 50],
        obstacles: [[38, 30, 24, 40]],
        bounds: [100, 100],
        iterations: 120,
        stepSize: 10,
        radius: 22,
        seed: 7,
    },
    visualType: "point",
    run,
    pseudocode: [
        "tree ← {start}; best ← ∞",
        "for i ← 1 to maxIterations",
        "  x_rand ← sample free point (with goal bias)",
        "  x_near ← nearest tree node to x_rand",
        "  x_new ← steer x_near toward x_rand by step size",
        "  if segment x_near–x_new is collision-free",
        "    choose parent among near nodes minimizing cost-to-come",
        "    add x_new with that parent",
        "    rewire near nodes whose cost improves through x_new",
        "done: return tree and best path to goal",
    ],
    education: {
        intuition:
            "RRT* explores a continuous space by growing a tree toward random samples. The two ingredients beyond plain RRT are choosing the cheapest parent for each new node and rewiring nearby nodes afterward. Together they make the tree locally optimal and, as samples accumulate, globally optimal toward the goal.",
        invariants: [
            "Every tree edge is collision-free.",
            "Each node's cost equals its parent's cost plus the edge length.",
            "Rewiring only lowers costs, so the best goal cost never increases.",
        ],
        correctness:
            "The parent-selection step gives each new node the cheapest connection among nearby nodes, and rewiring applies the same test to existing nodes. Costs are propagated to descendants, so the invariant holds after every update. The tree remains a tree because only nodes with strictly higher cost can be rewired under a descendant, and a positive-length edge cannot satisfy that. Collision checks keep every edge feasible, so any goal path is a valid route; asymptotic optimality follows from the shrinking neighborhood radius used in the full algorithm.",
        complexityRationale:
            "Each iteration scans all n tree nodes for nearest, near, and rewire, O(n), so the total is O(iterations · n). Cost propagation after a rewire is O(n²) in the worst case here, still small for teaching sizes. The tree stores O(n) nodes and edges.",
        uses: [
            "Robot arm and mobile robot path planning",
            "Spacecraft and drone trajectory planning with obstacles",
            "Games and simulations needing fast feasible paths in continuous maps",
        ],
        references: [
            "Karaman and Frazzoli, Sampling-based algorithms for optimal motion planning (2011)",
            "LaValle, Planning Algorithms, sampling-based planning chapters",
            "Gammell, Srinivasa, and Barfoot, Informed RRT* (2014)",
        ],
        workedExample:
            "With a wall at x 38–62, y 30–70, the straight segment from start to goal is blocked. The tree samples points above and below the wall; a node near the top edge becomes the cheapest parent for the next steering step, and rewiring pulls a previously long detour onto that shorter route. Once a node comes within one step of the goal with a clear segment, the goal is attached and its cost becomes the reported best path.",
    },
};

export default module;
