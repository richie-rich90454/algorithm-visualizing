/**
 * ackermann-steering.ts - Ackermann Steering Kinematics
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A car-like robot steers with its front wheels while its rear axle follows.
 * With wheelbase L and steering angle delta, the rear axle traces an arc of
 * curvature
 *
 *   kappa = tan(delta) / L,   turning radius R = 1 / kappa
 *
 * Moving at speed v for a time step dt advances the heading by v·kappa·dt and
 * the position along the exact arc, so no small-angle approximation is needed:
 *
 *   theta' = theta + v·kappa·dt
 *   x' = x + (sin theta' - sin theta) / kappa
 *   y' = y - (cos theta' - cos theta) / kappa
 *
 * When the steering is straight (kappa = 0) the arc formula degenerates to a
 * straight line and the code falls back to x' = x + v·cos(theta)·dt and
 * y' = y + v·sin(theta)·dt.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(steps) - constant work per step
 *   Space: O(steps) for the recorded poses
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One node per recorded pose at its (x, y) position.
 *   - Consecutive poses are joined by a path edge.
 *   - The current pose is YELLOW (comparing); earlier poses are GREEN
 *     (sorted); the edges already driven are BLUE (path).
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface Task {
    wheelbase?: number;
    steering?: number;
    speed?: number;
    dt?: number;
    steps?: number;
    start?: [number, number, number];
}

const DEFAULTS = {
    wheelbase: 2.5,
    steering: 0.5,
    speed: 3,
    dt: 0.2,
    steps: 10,
    start: [0, 0, 0] as [number, number, number],
};

const round6 = (value: number): number => Number(value.toFixed(6));

function normalize(input: unknown): Required<Task> {
    const task = (input as Task | null) ?? {};
    const number = (value: unknown, fallback: number, min: number, max: number): number =>
        Number.isFinite(value) ? Math.max(min, Math.min(max, Number(value))) : fallback;
    const startRaw = Array.isArray(task.start) && task.start.length === 3 ? task.start : DEFAULTS.start;
    const start: [number, number, number] = [
        number(startRaw[0], DEFAULTS.start[0], -1000, 1000),
        number(startRaw[1], DEFAULTS.start[1], -1000, 1000),
        number(startRaw[2], DEFAULTS.start[2], -Math.PI, Math.PI),
    ];
    return {
        wheelbase: number(task.wheelbase, DEFAULTS.wheelbase, 0.1, 100),
        steering: number(task.steering, DEFAULTS.steering, -1.4, 1.4),
        speed: number(task.speed, DEFAULTS.speed, -100, 100),
        dt: number(task.dt, DEFAULTS.dt, 0.001, 1),
        steps: Math.max(1, Math.min(60, Math.floor(number(task.steps, DEFAULTS.steps, 1, 60)))),
        start,
    };
}

interface Pose {
    x: number;
    y: number;
    theta: number;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { wheelbase, steering, speed, dt, steps, start } = normalize(input);
    const curvature = Math.tan(steering) / wheelbase;
    const radius = Math.abs(curvature) > 1e-9 ? 1 / Math.abs(curvature) : Number.POSITIVE_INFINITY;
    const [x0, y0, theta0] = start;

    const extent = Math.max(1, Math.abs(speed) * dt * steps + 1);
    const scale = 300 / extent;
    const centerX = 260;
    const centerY = 200;

    const poses: Pose[] = [{ x: x0, y: y0, theta: theta0 }];
    let current = 0;
    let step = 0;

    const frame = (description: string, line: number, extra: Record<string, MetaValue> = {}): VisualFrame => {
        const entities: VisualEntity[] = poses.map((pose, index) => {
            let state: EntityState = "idle";
            if (index === current) state = "comparing";
            else if (index < current) state = "sorted";
            return {
                id: `pose-${index}`,
                type: "node",
                label: `${index}`,
                value: [round6(pose.x), round6(pose.y)],
                state,
                x: centerX + (pose.x - x0) * scale,
                y: centerY - (pose.y - y0) * scale,
                width: 0,
                height: 0,
                metadata: { index, x: round6(pose.x), y: round6(pose.y), theta: round6(pose.theta) },
            };
        });
        const edges: VisualEdge[] = [];
        for (let index = 1; index < poses.length; index += 1) {
            edges.push({
                id: `leg-${index}`,
                sourceId: `pose-${index - 1}`,
                targetId: `pose-${index}`,
                label: "",
                state: index <= current ? "path" : "idle",
                directed: true,
            });
        }
        const last = poses[poses.length - 1] as Pose;
        return {
            stepNumber: step++,
            entities,
            edges,
            description,
            codeLineNumber: line,
            layout: "point",
            meta: {
                x: round6(last.x),
                y: round6(last.y),
                theta: round6(last.theta),
                xs: poses.map((pose) => round6(pose.x)),
                ys: poses.map((pose) => round6(pose.y)),
                thetas: poses.map((pose) => round6(pose.theta)),
                curvature: round6(curvature),
                radius: Number.isFinite(radius) ? round6(radius) : -1,
                wheelbase,
                steering,
                speed,
                dt,
                ...extra,
            },
        };
    };

    yield frame(
        `Start at (${x0}, ${y0}) heading ${theta0} with wheelbase ${wheelbase}, steering ${steering}, speed ${speed}, dt ${dt}.`,
        0,
    );
    yield frame(
        curvature === 0
            ? "Curvature is zero: the robot drives straight."
            : `Curvature = tan(${steering}) / ${wheelbase} = ${curvature.toFixed(6)}; turning radius ${radius.toFixed(6)}.`,
        1,
    );

    for (let k = 1; k <= steps; k += 1) {
        current = k - 1;
        yield frame(`Step ${k}: advance from pose ${k - 1}.`, 2);
        const previous = poses[poses.length - 1] as Pose;
        const thetaOld = previous.theta;
        const thetaNew = thetaOld + speed * curvature * dt;
        yield frame(`Heading: ${thetaOld.toFixed(6)} + ${speed}·${curvature.toFixed(6)}·${dt} = ${thetaNew.toFixed(6)}.`, 3);
        let x = previous.x;
        let y = previous.y;
        if (Math.abs(curvature) > 1e-9) {
            x += (Math.sin(thetaNew) - Math.sin(thetaOld)) / curvature;
            y -= (Math.cos(thetaNew) - Math.cos(thetaOld)) / curvature;
        } else {
            x += speed * Math.cos(thetaOld) * dt;
            y += speed * Math.sin(thetaOld) * dt;
        }
        poses.push({ x, y, theta: thetaNew });
        yield frame(`Arc update: x = ${x.toFixed(6)}, y = ${y.toFixed(6)}.`, 4);
        current = k;
        yield frame(`Record pose ${k}: (${x.toFixed(6)}, ${y.toFixed(6)}) heading ${thetaNew.toFixed(6)}.`, 5);
    }

    current = poses.length;
    yield frame(
        Number.isFinite(radius)
            ? `Done: ${steps} step(s) along a circle of radius ${radius.toFixed(4)}.`
            : `Done: ${steps} step(s) in a straight line.`,
        6,
        { poseCount: poses.length },
    );
}

const module: AlgorithmModule = {
    id: "ackermann-steering",
    name: "Ackermann Steering Kinematics",
    category: "robotics",
    complexity: { time: "O(steps)", space: "O(steps)" },
    defaultInput: { ...DEFAULTS },
    visualType: "point",
    run,
    pseudocode: [
        "input: wheelbase L, steering delta, speed v, time step dt, steps, start pose",
        "curvature kappa <- tan(delta) / L",
        "for k = 1 to steps",
        "  theta_old <- theta; theta <- theta + v · kappa · dt",
        "  x <- x + (sin theta - sin theta_old)/kappa; y <- y - (cos theta - cos theta_old)/kappa, or the straight-line update when kappa = 0",
        "  record the pose (x, y, theta)",
        "done: report the path and the turning radius 1/kappa",
    ],
    education: {
        intuition:
            "The rear axle of a car cannot move sideways, so it always travels along the direction it points - a tangent to whatever curve it draws. Fixing the steering angle fixes the curvature, and curvature times speed is how fast the heading turns. Walking the tangent forward in small exact arcs gives the path: a circle when the wheel is turned, a line when it is straight. The rear axle is the simplest point to track because the front wheel angle maps to curvature through just the wheelbase.",
        invariants: [
            "The turning radius is 1/|kappa| and depends only on the wheelbase and steering angle.",
            "The heading changes by exactly v·kappa·dt per step.",
            "Each step's chord length equals the arc length v·dt up to the exact arc formula.",
            "With zero steering every pose stays on the initial tangent line.",
        ],
        correctness:
            "For constant curvature the heading is the integral of kappa with respect to arc length, so theta(s) = theta0 + kappa·s with s = v·t. The position is the integral of the unit tangent, and integrating cos and sin of a linear angle gives exactly the sine and cosine differences divided by kappa. Because the update uses the exact antiderivative rather than a Euler step, each recorded pose satisfies (x - cx)² + (y - cy)² = 1/kappa² about the instantaneous center, and the special case kappa = 0 is the limit of that formula, a straight line.",
        complexityRationale:
            "Each of the steps performs a fixed number of trigonometric and arithmetic operations, so the run is linear in the number of steps. Storing every pose for the frames takes one entry per step.",
        uses: [
            "Rear-axle dead reckoning for car-like mobile robots",
            "Parking and lane-change planners with minimum turning radius",
            "Simulating vehicles with a bicycle or Ackermann model",
            "Computing reachable curves in hybrid A* motion primitives",
        ],
        references: [
            "S. M. LaValle, Planning Algorithms, Cambridge University Press, 2006, chapter on nonholonomic planning",
            "R. Siegwart, I. Nourbakhsh, D. Scaramuzza, Introduction to Autonomous Mobile Robots, chapter on kinematics",
            "J. Reeds and L. Shepp, Optimal paths for a car that goes both forwards and backwards, Pacific Journal of Mathematics, 1990",
        ],
        workedExample:
            "With wheelbase 2.5 and steering 0.5 radians, kappa = tan(0.5)/2.5 = 0.2185, so the turning radius is about 4.58. After one step at speed 3 for 0.2 seconds the heading grows by 0.131 radians and the rear axle moves about 0.6 units along a circle of that radius, matching the exact arc formula rather than a straight-line Euler step.",
    },
};

export default module;
