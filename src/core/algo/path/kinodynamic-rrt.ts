/**
 * kinodynamic-rrt.ts – Kinodynamic Rapidly Exploring Random Tree
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A plain RRT grows in configuration space, but many robots cannot jump
 * between configurations: a car has velocity and limits on acceleration. The
 * kinodynamic RRT keeps a full state (position and velocity) and grows the
 * tree by sampling a control input, integrating the dynamics for one time
 * step, and keeping the extension only when the resulting motion is
 * collision-free.
 *
 *   1. Sample a random state (sometimes the goal, to bias growth).
 *   2. Find the nearest tree state.
 *   3. Try every control and keep the one that lands closest to the sample.
 *   4. Add the new state and the edge that produced it.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations × controls × tree size) for the nearest-neighbor scan
 *   Space: O(states)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Tree states are nodes placed at their real positions (point layout).
 *   - Tree edges are directed edges from parent to child.
 *   - The goal region is a CYAN node; circular obstacles are RED nodes.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Probabilistically complete under mild conditions, not optimal.
 *   - Respects the motion model, unlike a purely geometric RRT.
 */

import type {
    AlgorithmModule,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

interface Vec {
    x: number;
    y: number;
}

interface KinoState extends Vec {
    vx: number;
    vy: number;
}

interface Circle extends Vec {
    r: number;
}

interface KinoInput {
    start?: Vec;
    goal?: { x: number; y: number; radius: number };
    obstacles?: Circle[];
    bounds?: { minX: number; maxX: number; minY: number; maxY: number };
    controls?: Array<[number, number]>;
    dt?: number;
    maxSpeed?: number;
    maxIterations?: number;
    seed?: number;
}

interface TreeNode {
    state: KinoState;
    parent: number;
    control: [number, number];
}

/** Deterministic 32-bit PRNG so the whole run is reproducible. */
function mulberry32(seed: number): () => number {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function segmentDistance(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
    const dx = bx - ax;
    const dy = by - ay;
    const lengthSq = dx * dx + dy * dy;
    if (lengthSq === 0) {
        return Math.hypot(px - ax, py - ay);
    }
    const raw = ((px - ax) * dx + (py - ay) * dy) / lengthSq;
    const t = Math.max(0, Math.min(1, raw));
    return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

const round = (value: number): number => Math.round(value * 1e6) / 1e6;

/**
 * The kinodynamic RRT generator.
 *
 * @param input `{ start, goal, obstacles, bounds, controls, dt, seed }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as KinoInput | null) ?? {};
    const start: Vec = task.start ?? { x: 0, y: 0 };
    const goal = task.goal ?? { x: 8, y: 8, radius: 1 };
    const obstacles: Circle[] = task.obstacles ?? [
        { x: 3, y: 3, r: 1.2 },
        { x: 6, y: 2, r: 1 },
        { x: 2, y: 7, r: 1 },
    ];
    const bounds = task.bounds ?? { minX: -1, maxX: 10, minY: -1, maxY: 10 };
    const controls: Array<[number, number]> = task.controls ?? [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
        [0.7, 0.7],
        [-0.7, 0.7],
        [0.7, -0.7],
        [-0.7, -0.7],
    ];
    const dt = Math.max(1e-3, task.dt ?? 0.4);
    const maxSpeed = Math.max(1e-3, task.maxSpeed ?? 2);
    const maxIterations = Math.max(1, Math.floor(task.maxIterations ?? 400));
    const rng = mulberry32(task.seed ?? 11);

    const clamp = (value: number, low: number, high: number): number =>
        Math.max(low, Math.min(high, value));

    const clear = (a: Vec, b: Vec): boolean => {
        if (a.x < bounds.minX || a.x > bounds.maxX || a.y < bounds.minY || a.y > bounds.maxY) {
            return false;
        }
        if (b.x < bounds.minX || b.x > bounds.maxX || b.y < bounds.minY || b.y > bounds.maxY) {
            return false;
        }
        for (const obstacle of obstacles) {
            if (segmentDistance(obstacle.x, obstacle.y, a.x, a.y, b.x, b.y) <= obstacle.r) {
                return false;
            }
        }
        return true;
    };

    const propagate = (state: KinoState, control: [number, number]): KinoState => {
        const vx = clamp(state.vx + control[0] * dt, -maxSpeed, maxSpeed);
        const vy = clamp(state.vy + control[1] * dt, -maxSpeed, maxSpeed);
        return { x: state.x + vx * dt, y: state.y + vy * dt, vx, vy };
    };

    const nodes: TreeNode[] = [
        { state: { x: start.x, y: start.y, vx: 0, vy: 0 }, parent: -1, control: [0, 0] },
    ];
    let step = 0;
    let reached = -1;

    const makeEntities = (): VisualEntity[] => {
        const entities: VisualEntity[] = nodes.map((node, index) => ({
            id: `node-${index}`,
            type: "node" as const,
            label: index === 0 ? "start" : "",
            value: index,
            state:
                index === reached
                    ? "path"
                    : index === nodes.length - 1
                      ? "active"
                      : "visited",
            x: node.state.x,
            y: node.state.y,
            width: 0,
            height: 0,
            metadata: {
                index,
                x: round(node.state.x),
                y: round(node.state.y),
                vx: round(node.state.vx),
                vy: round(node.state.vy),
            },
        }));
        entities.push({
            id: "goal",
            type: "node" as const,
            label: "goal",
            value: "goal",
            state: "highlight",
            x: goal.x,
            y: goal.y,
            width: 0,
            height: 0,
            metadata: { radius: goal.radius },
        });
        obstacles.forEach((obstacle, index) => {
            entities.push({
                id: `obstacle-${index}`,
                type: "node" as const,
                label: "",
                value: "obstacle",
                state: "error",
                x: obstacle.x,
                y: obstacle.y,
                width: 0,
                height: 0,
                metadata: { radius: obstacle.r },
            });
        });
        return entities;
    };

    const makeEdges = (): VisualEdge[] =>
        nodes.slice(1).map((node, offset) => {
            const child = offset + 1;
            return {
                id: `edge-${node.parent}-${child}`,
                sourceId: `node-${node.parent}`,
                targetId: `node-${child}`,
                label: "",
                state: child === reached ? "path" : "visited",
                directed: true,
            };
        });

    const snapshot = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeEntities(),
        edges: makeEdges(),
        description,
        codeLineNumber: line,
        layout: "point",
        meta: {
            nodes: nodes.length,
            reached: reached !== -1,
            frames: step,
            ...extra,
        },
    });

    yield snapshot(
        `Start at (${start.x}, ${start.y}) with zero velocity; goal near (${goal.x}, ${goal.y}).`,
        0,
    );
    step += 1;

    for (let iteration = 0; iteration < maxIterations && reached === -1; iteration += 1) {
        const useGoal = rng() < 0.2;
        const sample: Vec = useGoal
            ? { x: goal.x, y: goal.y }
            : {
                  x: bounds.minX + rng() * (bounds.maxX - bounds.minX),
                  y: bounds.minY + rng() * (bounds.maxY - bounds.minY),
              };

        if (iteration === 0) {
            yield snapshot(
                `Sample ${useGoal ? "the goal" : "a random state"} at (${round(sample.x)}, ${round(sample.y)}).`,
                1,
            );
            step += 1;
        }

        let nearest = 0;
        let nearestDistance = Number.POSITIVE_INFINITY;
        nodes.forEach((node, index) => {
            const distance = (node.state.x - sample.x) ** 2 + (node.state.y - sample.y) ** 2;
            if (distance < nearestDistance) {
                nearestDistance = distance;
                nearest = index;
            }
        });

        const from = nodes[nearest];
        let best: { state: KinoState; control: [number, number] } | null = null;
        let bestDistance = Number.POSITIVE_INFINITY;
        if (from) {
            for (const control of controls) {
                const state = propagate(from.state, control);
                if (!clear(from.state, state)) {
                    continue;
                }
                const distance = (state.x - sample.x) ** 2 + (state.y - sample.y) ** 2;
                if (distance < bestDistance) {
                    bestDistance = distance;
                    best = { state, control };
                }
            }
        }

        if (iteration === 0) {
            yield snapshot(
                best
                    ? `Steer from node ${nearest} with control (${best.control[0]}, ${best.control[1]}).`
                    : "No collision-free control from the nearest node.",
                2,
            );
            step += 1;
        }

        if (!best) {
            continue;
        }

        nodes.push({ state: best.state, parent: nearest, control: best.control });
        const child = nodes.length - 1;
        if (nodes.length % 3 === 0) {
            yield snapshot(
                `Add node ${child} at (${round(best.state.x)}, ${round(best.state.y)}) to the tree.`,
                3,
            );
            step += 1;
        }

        if (Math.hypot(best.state.x - goal.x, best.state.y - goal.y) <= goal.radius) {
            reached = child;
            yield snapshot(`Reached the goal region at node ${child}.`, 4);
            step += 1;
        }
    }

    const path: number[] = [];
    if (reached !== -1) {
        let cursor = reached;
        while (cursor !== -1) {
            path.push(cursor);
            cursor = nodes[cursor]?.parent ?? -1;
        }
        path.reverse();
    }

    const tree: MetaValue[] = nodes.map((node, index) => ({
        index,
        parent: node.parent,
        x: round(node.state.x),
        y: round(node.state.y),
        vx: round(node.state.vx),
        vy: round(node.state.vy),
        ax: node.control[0],
        ay: node.control[1],
    }));

    yield snapshot(
        reached !== -1
            ? `Done: goal reached with a ${path.length}-state path through ${nodes.length} tree nodes.`
            : `Done: goal not reached after ${maxIterations} iterations (${nodes.length} tree nodes).`,
        5,
        { path: path.join("-"), tree },
    );
}

/** The kinodynamic RRT module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Grow a tree of reachable states instead of reachable positions. From the nearest state, try each allowed control, simulate the robot forward one time step, and keep the control that gets closest to a random sample while staying collision-free. Repeating this explores both where the robot can go and how fast it can get there.",
        invariants: [
            "Every tree edge is a collision-free trajectory segment that obeys the motion equations.",
            "Each node stores the exact state reached from its parent by one control application.",
            "The tree is connected and acyclic because each node has exactly one parent.",
        ],
        correctness:
            "The planner is probabilistically complete: in a space where the dynamics are controllable and the free region is well behaved, the tree's samples become dense and any feasible trajectory is eventually approximated arbitrarily well. It is not optimal, since the first connection to the goal is returned. Every returned edge is verified to satisfy the dynamics and the collision test, so the path is feasible whenever one is reported.",
        complexityRationale:
            "Each iteration scans the tree for the nearest state, O(tree size), and tries a constant number of controls, each costing a segment collision check against the obstacles. Over N iterations this is O(N² × controls) in the worst case, or O(N log N) with a spatial index. Storage is one state and one control per node.",
        uses: [
            "Motion planning for cars, drones, and manipulators with dynamics",
            "Trajectory generation under acceleration limits",
            "Spacecraft and underwater vehicle planning",
            "Games that need physically plausible agent motion",
        ],
        references: [
            "Steven M. LaValle and James J. Kuffner, Randomized Kinodynamic Planning, IJRR, 2001",
            "Steven M. LaValle, Planning Algorithms, Cambridge University Press, 2006",
            "Sertac Karaman and Emilio Frazzoli, Sampling-based Algorithms for Optimal Motion Planning, IJRR, 2011",
        ],
        workedExample:
            "A point with velocity starts at rest at (0,0) and must reach a goal near (8,8) around three circular obstacles. A sample at (5,2) selects the nearest state, and trying the eight accelerations shows that (0.7,0.7) lands closest to the sample without hitting an obstacle. The new state is added, and the process repeats until a state falls inside the goal radius.",
    },
    id: "kinodynamic-rrt",
    name: "Kinodynamic RRT",
    category: "shortest-path",
    complexity: { time: "O(iterations² × controls)", space: "O(states)" },
    defaultInput: {
        start: { x: 0, y: 0 },
        goal: { x: 8, y: 8, radius: 1 },
        obstacles: [
            { x: 3, y: 3, r: 1.2 },
            { x: 6, y: 2, r: 1 },
            { x: 2, y: 7, r: 1 },
        ],
        bounds: { minX: -1, maxX: 10, minY: -1, maxY: 10 },
        controls: [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1],
            [0.7, 0.7],
            [-0.7, 0.7],
            [0.7, -0.7],
            [-0.7, -0.7],
        ],
        dt: 0.4,
        maxSpeed: 2,
        maxIterations: 1500,
        seed: 11,
    },
    visualType: "point",
    run,
    pseudocode: [
        "initialize the tree with the start state and seed the sampler",
        "sample a random state, biased toward the goal",
        "extend the nearest tree node with the best collision-free control",
        "add the new state and edge to the tree",
        "stop when a state reaches the goal region",
        "done: return the tree path from start to goal or report failure",
    ],
};

export default module;
