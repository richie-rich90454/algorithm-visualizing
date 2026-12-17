/**
 * velocity-obstacle.ts - Velocity Obstacle Avoidance
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A robot moving toward a goal must avoid circular obstacles that are also
 * moving. For each candidate velocity it computes the closest approach to
 * every obstacle over a time horizon using relative position and velocity.
 * Candidates whose closest approach stays outside the combined radius are
 * collision-free, and the robot picks the free candidate closest to its
 * desired velocity.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(S * C * O) for S steps, C candidate velocities, O obstacles
 *   Space: O(S + C + O)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Obstacles, the robot, and the goal are nodes.
 *   - Candidate velocity endpoints are nodes, colored by safety.
 *   - The traveled trail is a growing path.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Clearance is the exact minimum over the horizon of distance minus the
 *     combined radius, computed from the closest-approach time.
 *   - The chosen velocity is collision-free whenever any candidate is.
 *   - The robot moves by chosen velocity times dt.
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

interface Point {
    x: number;
    y: number;
}

interface Obstacle extends Point {
    vx: number;
    vy: number;
    radius: number;
}

interface Task {
    start?: Point;
    goal?: Point;
    obstacles?: Obstacle[];
    robotRadius?: number;
    horizon?: number;
    speed?: number;
    dt?: number;
    maxSteps?: number;
}

interface Candidate {
    vx: number;
    vy: number;
    clearance: number;
    safe: boolean;
    cost: number;
}

function clamp(value: number, low: number, high: number): number {
    return Math.max(low, Math.min(high, value));
}

function clearance(
    robot: Point,
    velocity: Point,
    obstacles: Obstacle[],
    robotRadius: number,
    horizon: number,
): number {
    let worst = Infinity;
    for (const obstacle of obstacles) {
        const px = obstacle.x - robot.x;
        const py = obstacle.y - robot.y;
        const vx = velocity.x - obstacle.vx;
        const vy = velocity.y - obstacle.vy;
        const speedSq = vx * vx + vy * vy;
        const t = speedSq > 1e-12 ? clamp(-(px * vx + py * vy) / speedSq, 0, horizon) : 0;
        const distance = Math.hypot(px + vx * t, py + vy * t);
        worst = Math.min(worst, distance - (robotRadius + obstacle.radius));
    }
    return worst;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const start: Point = task.start ?? { x: 100, y: 300 };
    const goal: Point = task.goal ?? { x: 420, y: 300 };
    const obstacles: Obstacle[] = (
        task.obstacles ?? [
            { x: 260, y: 300, vx: 0, vy: 15, radius: 14 },
            { x: 320, y: 260, vx: -5, vy: 5, radius: 12 },
            { x: 200, y: 340, vx: 8, vy: -4, radius: 10 },
        ]
    ).map((o) => ({ ...o }));
    const robotRadius = Math.max(1, task.robotRadius ?? 6);
    const horizon = Math.max(0.2, task.horizon ?? 2);
    const speed = Math.max(1, task.speed ?? 12);
    const dt = Math.max(0.01, task.dt ?? 0.2);
    const maxSteps = Math.max(1, Math.min(150, Math.floor(task.maxSteps ?? 60)));

    let robot: Point = { x: start.x, y: start.y };
    const trail: Point[] = [{ x: robot.x, y: robot.y }];
    let step = 0;

    const node = (id: string, p: Point, state: EntityState, label: string): VisualEntity => ({
        id,
        type: "node",
        label,
        value: [p.x, p.y],
        state,
        x: p.x,
        y: p.y,
        width: 0,
        height: 0,
        metadata: { x: p.x, y: p.y },
    });

    const obstacleNodes = (): VisualEntity[] =>
        obstacles.map((o, i) => node(`o-${i}`, o, "error", `o${i}`));

    const trailNodes = (): VisualEntity[] => trail.map((p, i) => node(`t-${i}`, p, "path", ""));

    const trailEdges = (): VisualEdge[] =>
        trail.slice(0, -1).map((_, i) => ({
            id: `te-${i}`,
            sourceId: `t-${i}`,
            targetId: `t-${i + 1}`,
            label: "",
            state: "path" as EntityState,
            directed: true,
        }));

    const snap = (
        description: string,
        line: number,
        extra: VisualEntity[],
        meta: Record<string, MetaValue>,
    ): VisualFrame => ({
        stepNumber: step,
        entities: [
            ...obstacleNodes(),
            ...trailNodes(),
            node("robot", robot, "active", "R"),
            node("goal", goal, "highlight", "G"),
            ...extra,
        ],
        edges: trailEdges(),
        description,
        codeLineNumber: line,
        layout: "point",
        meta: {
            robotRadius,
            horizon,
            speed,
            dt,
            pose: [robot.x, robot.y],
            distanceToGoal: Math.hypot(goal.x - robot.x, goal.y - robot.y),
            obstacleState: obstacles.map((o) => [o.x, o.y, o.vx, o.vy, o.radius]),
            ...meta,
        },
    });

    yield snap(
        `Set up the robot at (${robot.x}, ${robot.y}), goal (${goal.x}, ${goal.y}), and ${obstacles.length} moving obstacles.`,
        0,
        [],
        { step: 0 },
    );
    step += 1;

    for (let k = 0; k < maxSteps; k += 1) {
        const dx = goal.x - robot.x;
        const dy = goal.y - robot.y;
        const goalDistance = Math.hypot(dx, dy) || 1;
        const desired: Point = { x: (dx / goalDistance) * speed, y: (dy / goalDistance) * speed };

        const relatives = obstacles.map((o) => [o.x - robot.x, o.y - robot.y, o.vx, o.vy]);
        yield snap(`Compute relative position and velocity for each obstacle.`, 1, [], {
            step: k,
            desired: [desired.x, desired.y],
            relatives,
        });
        step += 1;

        const candidates: Candidate[] = [];
        for (const factor of [1, 0.6, 0.3]) {
            for (let i = -8; i <= 8; i += 1) {
                const angle = i * 0.15;
                const c = Math.cos(angle);
                const s = Math.sin(angle);
                const vx = (desired.x * c - desired.y * s) * factor;
                const vy = (desired.x * s + desired.y * c) * factor;
                const gap = clearance(robot, { x: vx, y: vy }, obstacles, robotRadius, horizon);
                candidates.push({ vx, vy, clearance: gap, safe: gap >= 0, cost: 0 });
            }
        }

        const candidateNodes = (active: number | null): VisualEntity[] =>
            candidates.map((c, i) =>
                node(
                    `c-${i}`,
                    { x: robot.x + c.vx * 4, y: robot.y + c.vy * 4 },
                    i === active ? "highlight" : c.safe ? "unvisited" : "error",
                    "",
                ),
            );

        yield snap(
            `Evaluate ${candidates.length} candidate velocities by closest approach.`,
            1,
            candidateNodes(null),
            {
                step: k,
                desired: [desired.x, desired.y],
                candidates: candidates.map((c) => [c.vx, c.vy, c.clearance]),
            },
        );
        step += 1;

        for (const candidate of candidates) candidate.safe = candidate.clearance >= 0;
        const safeCount = candidates.filter((c) => c.safe).length;
        yield snap(
            `${safeCount} of ${candidates.length} candidates are collision-free.`,
            2,
            candidateNodes(null),
            {
                step: k,
                desired: [desired.x, desired.y],
                safeCount,
                candidates: candidates.map((c) => [c.vx, c.vy, c.clearance, c.safe ? 1 : 0]),
            },
        );
        step += 1;

        for (const candidate of candidates) {
            candidate.cost = (candidate.vx - desired.x) ** 2 + (candidate.vy - desired.y) ** 2;
        }
        yield snap(
            `Score each candidate by its squared deviation from the desired velocity.`,
            3,
            candidateNodes(null),
            {
                step: k,
                desired: [desired.x, desired.y],
                candidates: candidates.map((c) => [
                    c.vx,
                    c.vy,
                    c.clearance,
                    c.safe ? 1 : 0,
                    c.cost,
                ]),
            },
        );
        step += 1;

        let chosen = -1;
        for (let i = 0; i < candidates.length; i += 1) {
            const candidate = candidates[i]!;
            if (!candidate.safe) continue;
            if (chosen === -1 || candidate.cost < (candidates[chosen]?.cost ?? Infinity))
                chosen = i;
        }
        if (chosen === -1) {
            chosen = candidates.reduce(
                (best, candidate, i) =>
                    candidate.clearance > (candidates[best]?.clearance ?? -Infinity) ? i : best,
                0,
            );
        }
        const best = candidates[chosen]!;
        robot = { x: robot.x + best.vx * dt, y: robot.y + best.vy * dt };
        trail.push({ x: robot.x, y: robot.y });
        for (const obstacle of obstacles) {
            obstacle.x += obstacle.vx * dt;
            obstacle.y += obstacle.vy * dt;
        }
        yield snap(
            `Choose candidate ${chosen} at (${best.vx.toFixed(2)}, ${best.vy.toFixed(2)}) and move the robot.`,
            4,
            candidateNodes(chosen),
            {
                step: k,
                desired: [desired.x, desired.y],
                chosen,
                chosenVelocity: [best.vx, best.vy],
                chosenClearance: best.clearance,
                chosenSafe: best.safe,
                candidates: candidates.map((c) => [
                    c.vx,
                    c.vy,
                    c.clearance,
                    c.safe ? 1 : 0,
                    c.cost,
                ]),
            },
        );
        step += 1;

        if (Math.hypot(goal.x - robot.x, goal.y - robot.y) < 12) break;
    }

    yield snap(
        `Done after ${trail.length - 1} steps: ${Math.hypot(goal.x - robot.x, goal.y - robot.y).toFixed(2)} from the goal.`,
        5,
        [],
        {
            steps: trail.length - 1,
            finalPose: [robot.x, robot.y],
            distanceToGoal: Math.hypot(goal.x - robot.x, goal.y - robot.y),
            trailLength: trail.length,
        },
    );
}

const module: AlgorithmModule = {
    id: "velocity-obstacle",
    name: "Velocity Obstacle Avoidance",
    category: "robotics",
    complexity: { time: "O(S C O)", space: "O(S + C + O)" },
    defaultInput: {
        start: { x: 100, y: 300 },
        goal: { x: 420, y: 300 },
        obstacles: [
            { x: 260, y: 300, vx: 0, vy: 15, radius: 14 },
            { x: 320, y: 260, vx: -5, vy: 5, radius: 12 },
            { x: 200, y: 340, vx: 8, vy: -4, radius: 10 },
        ],
        robotRadius: 6,
        horizon: 2,
        speed: 12,
        dt: 0.2,
        maxSteps: 60,
    },
    visualType: "point",
    run,
    pseudocode: [
        "set up the robot, goal, moving obstacles, and time horizon",
        "compute relative position and velocity for each obstacle; for each candidate velocity, find the minimum clearance over the horizon",
        "mark candidates with clearance at least zero as collision-free",
        "score the safe candidates by deviation from the desired velocity",
        "choose the best candidate and move the robot by v dt",
        "done: report the final pose and distance to the goal",
    ],
    education: {
        intuition:
            "If you stand still and an obstacle moves toward you, it will hit you; if you both move, whether you collide depends on your relative velocity. A velocity obstacle is exactly that: the set of your velocities that would cause a collision, drawn as a cone in velocity space. Checking a fan of candidate velocities and keeping the ones outside every cone gives smooth, moving-obstacle-aware avoidance.",
        invariants: [
            "Relative motion determines clearance: only the difference between robot and obstacle velocity matters.",
            "Clearance is the minimum over the horizon of distance minus the combined radius.",
            "The chosen candidate is collision-free whenever at least one candidate is.",
        ],
        correctness:
            "For constant velocities the relative position is linear in time, p(t) = p0 + v t, so the squared distance is a convex quadratic whose minimizer t* = -(p0 . v)/|v|^2 is found exactly and clamped to the horizon. Evaluating the distance at the clamped t* gives the true minimum clearance. A candidate is safe exactly when every obstacle's clearance is nonnegative, which means no collision can occur within the horizon. Choosing the safe candidate with the smallest deviation therefore keeps the robot both safe and as close to its intended motion as possible.",
        complexityRationale:
            "Each step evaluates C candidate velocities against O obstacles, then moves and rescales the trail. Over S steps this is O(S C O) time, with the trail, candidate list, and obstacle list taking O(S + C + O) space.",
        uses: [
            "Warehouse robots sharing aisles with humans and other robots",
            "Autonomous vehicles and drones in dynamic environments",
            "Teaching velocity-space reasoning before reciprocal collision avoidance",
        ],
        references: [
            "Fiorini and Shiller, Motion Planning in Dynamic Environments Using Velocity Obstacles, 1998",
            "van den Berg, Lin, and Manocha, Reciprocal Velocity Obstacles for Real-Time Multi-Agent Navigation, 2008",
        ],
        workedExample:
            "An obstacle 160 units ahead moving sideways at 15 while the robot moves forward at 12: the relative velocity points across the obstacle, so the forward candidate has negative clearance. Steer left or right and the closest-approach distance grows past the combined radius, turning that candidate safe.",
    },
};

export default module;
