/**
 * informed-rrt-star.ts - Informed RRT*
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * RRT* converges to an optimal path but keeps sampling the whole space even
 * after it has found a solution. Informed RRT* fixes that: as soon as a path of
 * cost c_best exists, every sample is drawn from the prolate spheroid (an
 * ellipse in the plane) with foci at start and goal and major axis c_best.
 * Any path that can improve c_best must lie inside that ellipse, so the sampler
 * spends its effort only where an improvement is possible. The tree mechanics
 * (nearest extension, best parent, rewiring) are the same as in RRT*.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations * n) for nearest and rewire scans
 *   Space: O(n) for the tree
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Obstacles are red CELL rectangles.
 *   - Tree edges are POINT-to-POINT connections; the newest node is YELLOW.
 *   - The best path to the goal is CYAN (path).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Probabilistically complete and asymptotically optimal like RRT*.
 *   - Once a solution exists, samples outside the ellipse are never drawn.
 *   - The run is deterministic: a seeded generator replaces randomness.
 */

import type { AlgorithmModule, MetaValue, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Rect = [number, number, number, number];

interface TreeNode {
    id: number;
    x: number;
    y: number;
    parent: number;
    cost: number;
}

function segmentHitsRect(ax: number, ay: number, bx: number, by: number, rect: Rect): boolean {
    const [x, y, w, h] = rect;
    const dx = bx - ax;
    const dy = by - ay;
    let t0 = 0;
    let t1 = 1;
    const p = [-dx, dx, -dy, dy];
    const q = [ax - x, x + w - ax, ay - y, y + h - ay];
    for (let i = 0; i < 4; i += 1) {
        const pi = p[i] as number;
        const qi = q[i] as number;
        if (Math.abs(pi) < 1e-12) {
            if (qi < 0) return false;
        } else {
            const r = qi / pi;
            if (pi < 0) {
                if (r > t1) return false;
                if (r > t0) t0 = r;
            } else {
                if (r < t0) return false;
                if (r < t1) t1 = r;
            }
        }
    }
    return true;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            bounds?: [number, number];
            start?: [number, number];
            goal?: [number, number];
            obstacles?: Rect[];
            iterations?: number;
            stepSize?: number;
            radius?: number;
            seed?: number;
        } | null) ?? {};
    const bounds = task.bounds ?? [100, 100];
    const width = Number.isFinite(bounds[0]) ? (bounds[0] as number) : 100;
    const height = Number.isFinite(bounds[1]) ? (bounds[1] as number) : 100;
    const start = task.start ?? [10, 50];
    const goal = task.goal ?? [90, 50];
    const obstacles = task.obstacles ?? ([[38, 30, 24, 40]] as Rect[]);
    const iterations = Math.max(1, Math.min(600, task.iterations ?? 220));
    const stepSize = task.stepSize ?? 8;
    const radius = task.radius ?? 20;
    let seed = (task.seed ?? 7) >>> 0;
    const random = (): number => {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        return seed / 4294967296;
    };

    const dist = (ax: number, ay: number, bx: number, by: number): number =>
        Math.hypot(ax - bx, ay - by);
    const free = (ax: number, ay: number, bx: number, by: number): boolean =>
        !obstacles.some((rect) => segmentHitsRect(ax, ay, bx, by, rect));

    const tree: TreeNode[] = [{ id: 0, x: start[0], y: start[1], parent: -1, cost: 0 }];
    let cBest = Infinity;
    let goalNode = -1;
    let goalTail = 0;
    let rewiredTotal = 0;

    const isAncestor = (candidate: number, of: number): boolean => {
        let cursor: number = of;
        while (cursor !== -1) {
            if (cursor === candidate) return true;
            cursor = tree[cursor]?.parent ?? -1;
        }
        return false;
    };

    const adjustSubtree = (root: number, delta: number): void => {
        if (delta === 0) return;
        const stack = [root];
        while (stack.length > 0) {
            const current = stack.pop() as number;
            for (const node of tree) {
                if (node.parent === current) {
                    node.cost += delta;
                    stack.push(node.id);
                }
            }
        }
    };

    let step = 0;
    const bestPath = (): number[] => {
        const ids: number[] = [];
        let cursor = goalNode;
        for (let guard = 0; cursor !== -1 && guard <= tree.length; guard += 1) {
            ids.push(cursor);
            cursor = tree[cursor]?.parent ?? -1;
        }
        return ids.reverse();
    };

    const snap = (
        description: string,
        line: number,
        current: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const pathIds = new Set(bestPath());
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
                bestCost: goalNode === -1 ? -1 : Number(cBest.toFixed(3)),
                rewired: rewiredTotal,
                ...extra,
            },
        };
    };

    yield snap(`Informed RRT* from (${start[0]},${start[1]}) to (${goal[0]},${goal[1]}).`, 0, -1);

    for (let iteration = 0; iteration < iterations; iteration += 1) {
        let sampleX: number;
        let sampleY: number;
        if (iteration % 5 === 4) {
            sampleX = goal[0];
            sampleY = goal[1];
        } else if (cBest === Infinity) {
            sampleX = random() * width;
            sampleY = random() * height;
        } else {
            const dx = goal[0] - start[0];
            const dy = goal[1] - start[1];
            const focus = Math.hypot(dx, dy);
            const a = cBest / 2;
            const b = Math.sqrt(Math.max(0, a * a - (focus * focus) / 4));
            const theta = Math.atan2(dy, dx);
            const r = Math.sqrt(random());
            const phi = 2 * Math.PI * random();
            const ex = a * r * Math.cos(phi);
            const ey = b * r * Math.sin(phi);
            sampleX = (start[0] + goal[0]) / 2 + ex * Math.cos(theta) - ey * Math.sin(theta);
            sampleY = (start[1] + goal[1]) / 2 + ex * Math.sin(theta) + ey * Math.cos(theta);
            sampleX = Math.max(0, Math.min(width, sampleX));
            sampleY = Math.max(0, Math.min(height, sampleY));
        }
        yield snap(
            `Iteration ${iteration + 1}: sample (${sampleX.toFixed(1)}, ${sampleY.toFixed(1)})${cBest === Infinity ? " uniformly" : ` inside the ellipse of cost ${cBest.toFixed(2)}`}.`,
            1,
            -1,
            { informed: cBest !== Infinity },
        );

        let nearest = 0;
        let nearestDist = Infinity;
        for (const node of tree) {
            const d = dist(node.x, node.y, sampleX, sampleY);
            if (d < nearestDist) {
                nearestDist = d;
                nearest = node.id;
            }
        }
        const base = tree[nearest] as TreeNode;
        if (nearestDist < 1e-9) continue;
        const stepLen = Math.min(stepSize, nearestDist);
        const newX = base.x + ((sampleX - base.x) * stepLen) / nearestDist;
        const newY = base.y + ((sampleY - base.y) * stepLen) / nearestDist;
        if (!free(base.x, base.y, newX, newY)) {
            yield snap(`Extension toward the sample is blocked by an obstacle.`, 2, nearest);
            continue;
        }

        const neighbors = tree
            .filter((node) => dist(node.x, node.y, newX, newY) <= radius)
            .map((node) => ({ node, d: dist(node.x, node.y, newX, newY) }))
            .sort((a, b) => a.d - b.d || a.node.id - b.node.id);

        let parent = nearest;
        let cost = base.cost + stepLen;
        for (const { node, d } of neighbors) {
            if (node.cost + d < cost - 1e-12 && free(node.x, node.y, newX, newY)) {
                parent = node.id;
                cost = node.cost + d;
            }
        }

        const id = tree.length;
        tree.push({ id, x: newX, y: newY, parent, cost });
        yield snap(
            `Insert node ${id} at (${newX.toFixed(1)}, ${newY.toFixed(1)}) under parent ${parent} with cost ${cost.toFixed(2)}.`,
            3,
            id,
        );

        let rewired = 0;
        for (const { node, d } of neighbors) {
            if (node.id === parent || isAncestor(node.id, id)) continue;
            if (cost + d < node.cost - 1e-12 && free(newX, newY, node.x, node.y)) {
                const oldCost = node.cost;
                node.parent = id;
                node.cost = cost + d;
                adjustSubtree(node.id, node.cost - oldCost);
                rewired += 1;
            }
        }
        if (rewired > 0) {
            rewiredTotal += rewired;
            if (goalNode !== -1)
                cBest = Math.min(cBest, (tree[goalNode]?.cost ?? cBest) + goalTail);
            yield snap(`Rewired ${rewired} nearby node(s) through node ${id}.`, 4, id);
        }

        const toGoal = dist(newX, newY, goal[0], goal[1]);
        if (toGoal <= stepSize && free(newX, newY, goal[0], goal[1])) {
            if (cost + toGoal < cBest - 1e-12) {
                cBest = cost + toGoal;
                goalTail = toGoal;
                goalNode = id;
                yield snap(
                    `Node ${id} reaches the goal; best cost improves to ${cBest.toFixed(2)}.`,
                    5,
                    id,
                );
            }
        }
    }

    yield snap("Iteration budget exhausted.", 6, -1);
    const path = bestPath();
    yield snap(
        goalNode >= 0
            ? `Done: best path ${path.join(" -> ")} to the goal costs ${cBest.toFixed(2)}.`
            : "Done: no path to the goal was found.",
        7,
        goalNode,
        { path, pathCost: goalNode >= 0 ? Number(cBest.toFixed(3)) : -1 },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Once a path of cost c_best exists, no better path can leave the ellipse whose foci are the endpoints and whose major axis is c_best, because the sum of distances to the foci along any path is at least the straight-line distance and at most the path cost. Sampling inside that ellipse instead of the whole box concentrates the search exactly where improvements can live.",
        invariants: [
            "Every tree edge is collision free.",
            "Node costs equal the path length from the start along parent pointers.",
            "c_best is the cost of a real collision-free start-goal path, or infinity.",
            "After a solution exists, every sample lies inside the ellipse of cost c_best.",
        ],
        correctness:
            "The extension, best-parent, and rewiring steps maintain a tree of collision-free edges whose costs are exact path lengths; rewiring only lowers a cost when a shorter route through the new node exists. Any path shorter than c_best stays within the ellipse by the triangle inequality, so restricting samples there cannot discard an improving solution. As iterations grow, the tree becomes dense in the free space inside the ellipse, and the standard RRT* argument gives asymptotic optimality.",
        complexityRationale:
            "Each iteration scans all n tree nodes for the nearest neighbor and again for the rewire neighborhood, costing O(n), so the run is O(iterations * n). The tree stores n nodes with one parent each, giving O(n) space.",
        uses: [
            "Robot arm and vehicle motion planning with expensive collision checks",
            "Any sampling-based optimizer that benefits from focusing on the improving region",
            "Teaching how a bound on the objective reshapes the sampling distribution",
        ],
        references: [
            "Gammell, Srinivasa, and Barfoot, Informed RRT*: Optimal Sampling-based Path Planning Focused via Direct Sampling of an Admissible Ellipsoidal Heuristic, IEEE IROS (2014)",
            "Karaman and Frazzoli, Sampling-based Algorithms for Optimal Motion Planning, International Journal of Robotics Research (2011)",
            "LaValle, Planning Algorithms (2006)",
        ],
        workedExample:
            "With a wall having a gap above and below, the first solution typically detours far around, giving a large c_best. The ellipse for that bound is almost the whole box, so little changes at first. As rewiring shortens the path, the ellipse narrows around the straight corridor, and later samples land near the direct route, which is why the cost drops quickly once a solution is known.",
    },
    id: "informed-rrt-star",
    name: "Informed RRT*",
    category: "shortest-path",
    complexity: { time: "O(iterations * n)", space: "O(n)" },
    defaultInput: {
        bounds: [100, 100],
        start: [10, 50],
        goal: [90, 50],
        obstacles: [[38, 30, 24, 40]],
        iterations: 220,
        stepSize: 8,
        radius: 20,
        seed: 7,
    },
    visualType: "point",
    run,
    pseudocode: [
        "initialize the tree with the start node; no solution yet",
        "sample a point: uniformly, or inside the informed ellipse once a solution exists",
        "find the nearest node and extend toward the sample by one step; stop if blocked",
        "insert the new node under its cheapest collision-free neighbor",
        "rewire nearby nodes through the new node when that lowers their cost",
        "when the new node reaches the goal, record the improved best cost",
        "repeat until the iteration budget is exhausted",
        "done: return the best start-goal path found",
    ],
};

export default module;
