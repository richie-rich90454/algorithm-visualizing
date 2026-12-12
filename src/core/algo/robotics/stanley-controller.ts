/**
 * stanley-controller.ts - Stanley Front-Axle Path Tracking
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A car-like robot follows a polyline using the Stanley steering law. At the
 * front axle it measures the signed cross-track error e to the nearest path
 * point and the heading error psi between the path tangent and the robot. The
 * steering angle is delta = psi + atan(k e / v), which corrects heading error
 * directly and cross-track error more aggressively at low speed.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(S * N + S^2) for S steps over N segments plus trail redraws
 *   Space: O(S + N)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Path waypoints are nodes joined by idle edges.
 *   - The robot, its front axle, and the closest path point are nodes.
 *   - The traveled trail is a growing path.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The steering command obeys delta = psi + atan(k e / v).
 *   - The signed cross-track error is positive to the right of the path.
 *   - The absolute cross-track error shrinks on a smooth path.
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

interface Task {
    waypoints?: Array<[number, number]>;
    speed?: number;
    gain?: number;
    wheelbase?: number;
    maxSteer?: number;
    dt?: number;
    maxSteps?: number;
}

function clamp(value: number, low: number, high: number): number {
    return Math.max(low, Math.min(high, value));
}

function wrap(angle: number): number {
    let a = angle;
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
}

interface Closest {
    point: Point;
    tangent: Point;
    distance: number;
    signed: number;
}

/** Closest point on the polyline plus the signed cross-track error. */
function closestOnPath(path: Point[], p: Point): Closest {
    let best: Closest = {
        point: path[0] ?? p,
        tangent: { x: 1, y: 0 },
        distance: Infinity,
        signed: 0,
    };
    for (let i = 0; i + 1 < path.length; i += 1) {
        const a = path[i]!;
        const b = path[i + 1]!;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const length = Math.hypot(dx, dy);
        const lengthSq = dx * dx + dy * dy;
        const t = lengthSq < 1e-12 ? 0 : clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / lengthSq, 0, 1);
        const point = { x: a.x + dx * t, y: a.y + dy * t };
        const distance = Math.hypot(p.x - point.x, p.y - point.y);
        if (distance < best.distance) {
            const tangent = length < 1e-12 ? { x: 1, y: 0 } : { x: dx / length, y: dy / length };
            const signed = tangent.y * (p.x - point.x) - tangent.x * (p.y - point.y);
            best = { point, tangent, distance, signed };
        }
    }
    return best;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const raw = task.waypoints ?? [
        [70, 340],
        [160, 280],
        [260, 250],
        [360, 265],
        [450, 330],
    ];
    const path: Point[] = raw.map(([x, y]) => ({ x, y }));
    const speed = Math.max(1, task.speed ?? 30);
    const gain = Math.max(0.01, task.gain ?? 2.5);
    const wheelbase = Math.max(5, task.wheelbase ?? 40);
    const maxSteer = Math.max(0.05, Math.min(1.2, task.maxSteer ?? 0.6));
    const dt = Math.max(0.01, task.dt ?? 0.4);
    const maxSteps = Math.max(1, Math.min(150, Math.floor(task.maxSteps ?? 60)));

    let pose = { x: path[0]?.x ?? 0, y: path[0]?.y ?? 0, theta: 0 };
    const trail: Point[] = [{ x: pose.x, y: pose.y }];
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

    const pathNodes = (): VisualEntity[] => path.map((p, i) => node(`w-${i}`, p, "idle", `${i}`));

    const pathEdges = (): VisualEdge[] =>
        path.slice(0, -1).map((_, i) => ({
            id: `we-${i}`,
            sourceId: `w-${i}`,
            targetId: `w-${i + 1}`,
            label: "",
            state: "idle" as EntityState,
            directed: false,
        }));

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
        entities: [...pathNodes(), ...trailNodes(), ...extra],
        edges: [...pathEdges(), ...trailEdges()],
        description,
        codeLineNumber: line,
        layout: "point",
        meta: { speed, gain, wheelbase, maxSteer, pose: [pose.x, pose.y, pose.theta], ...meta },
    });

    const robot = (): VisualEntity => node("robot", pose, "active", "R");

    yield snap(
        `Set up a ${path.length}-point path, speed ${speed}, gain ${gain}, wheelbase ${wheelbase}.`,
        0,
        [robot()],
        { step: 0 },
    );
    step += 1;

    for (let k = 0; k < maxSteps; k += 1) {
        const front = {
            x: pose.x + wheelbase * Math.cos(pose.theta),
            y: pose.y + wheelbase * Math.sin(pose.theta),
        };
        const closest = closestOnPath(path, front);
        const frontNode = node("front", front, "comparing", "F");
        yield snap(
            `Front axle cross-track error is ${closest.signed.toFixed(2)} (distance ${closest.distance.toFixed(2)}).`,
            1,
            [robot(), frontNode, node("closest", closest.point, "highlight", "C")],
            { step: k, crossTrack: closest.signed, distance: closest.distance },
        );
        step += 1;

        const pathHeading = Math.atan2(closest.tangent.y, closest.tangent.x);
        const headingError = wrap(pathHeading - pose.theta);
        yield snap(
            `Path heading ${pathHeading.toFixed(3)} minus robot heading ${pose.theta.toFixed(3)} gives psi ${headingError.toFixed(3)}.`,
            2,
            [robot(), frontNode, node("closest", closest.point, "highlight", "C")],
            { step: k, crossTrack: closest.signed, headingError },
        );
        step += 1;

        const steering = clamp(headingError + Math.atan((gain * closest.signed) / speed), -maxSteer, maxSteer);
        yield snap(
            `Steering delta = clamp(psi + atan(k e / v)) = ${steering.toFixed(3)} rad (limit ${maxSteer}).`,
            3,
            [robot(), frontNode],
            { step: k, crossTrack: closest.signed, headingError, steering },
        );
        step += 1;

        pose = {
            x: pose.x + speed * Math.cos(pose.theta) * dt,
            y: pose.y + speed * Math.sin(pose.theta) * dt,
            theta: wrap(pose.theta + ((speed * Math.tan(steering)) / wheelbase) * dt),
        };
        trail.push({ x: pose.x, y: pose.y });
        yield snap(
            `Drive with the bicycle model: pose (${pose.x.toFixed(1)}, ${pose.y.toFixed(1)}, ${pose.theta.toFixed(2)}).`,
            4,
            [robot()],
            {
                step: k,
                crossTrack: closest.signed,
                headingError,
                steering,
                distanceToGoal: Math.hypot(pose.x - (path[path.length - 1]?.x ?? 0), pose.y - (path[path.length - 1]?.y ?? 0)),
            },
        );
        step += 1;

        if (Math.hypot(pose.x - (path[path.length - 1]?.x ?? 0), pose.y - (path[path.length - 1]?.y ?? 0)) < 12) break;
    }

    const goal = path[path.length - 1] ?? pose;
    yield snap(
        `Done after ${trail.length - 1} steps: ${Math.hypot(pose.x - goal.x, pose.y - goal.y).toFixed(2)} from the goal.`,
        5,
        [robot()],
        {
            steps: trail.length - 1,
            finalPose: [pose.x, pose.y, pose.theta],
            distanceToGoal: Math.hypot(pose.x - goal.x, pose.y - goal.y),
            trailLength: trail.length,
        },
    );
}

const module: AlgorithmModule = {
    id: "stanley-controller",
    name: "Stanley Controller",
    category: "robotics",
    complexity: { time: "O(S(N + S))", space: "O(S + N)" },
    defaultInput: {
        waypoints: [
            [70, 340],
            [160, 280],
            [260, 250],
            [360, 265],
            [450, 330],
        ],
        speed: 30,
        gain: 2.5,
        wheelbase: 40,
        maxSteer: 0.6,
        dt: 0.4,
        maxSteps: 60,
    },
    visualType: "point",
    run,
    pseudocode: [
        "set up the path, speed v, gain k, wheelbase, and start pose",
        "find the closest path point and signed cross-track error e at the front axle",
        "psi <- path heading - robot heading",
        "delta <- clamp(psi + atan(k e / v), -maxSteer, maxSteer)",
        "update heading and position with the bicycle model",
        "done: report the final pose and distance to the goal",
    ],
    education: {
        intuition:
            "Stanley steers like a driver aiming the front of the car at the road: it removes the heading mismatch with the path and adds a correction proportional to how far the front axle sits to the side. Dividing the lateral term by speed keeps the correction gentle at high speed, where a small steering change moves the car a lot.",
        invariants: [
            "The steering command is the saturated Stanley law clamp(psi + atan(k e / v), -maxSteer, maxSteer).",
            "The signed cross-track error uses the path tangent, so it is positive on the right.",
            "The pose evolves under the bicycle model theta' = v tan(delta) / L and x' = v cos(theta), y' = v sin(theta).",
        ],
        correctness:
            "The heading term drives psi to zero, aligning the robot with the path tangent. The lateral term atan(k e / v) points the front axle back toward the path with a magnitude that grows with e but saturates at pi/2. When both terms are zero the robot is on the path and aligned, and near that equilibrium the linearized error dynamics are stable for positive gain and speed.",
        complexityRationale:
            "Projecting the front axle onto N segments costs O(N) per step, and redrawing the trail costs O(S) per step, for O(S(N + S)) time. The trail and path hold O(S + N) points.",
        uses: [
            "Autonomous cars and golf carts following lane centerlines",
            "Agricultural and warehouse vehicles",
            "Teaching geometric tracking with a kinematic bicycle model",
        ],
        references: [
            "Thrun, Montemerlo, Dahlkamp, et al., Stanley: The Robot That Won the DARPA Grand Challenge, 2006",
            "Snider, Automatic Steering Methods for Autonomous Automobile Path Tracking, CMU, 2009",
        ],
        workedExample:
            "With v = 30, k = 2.5, e = 5 to the right, and psi = 0.1, the steering is 0.1 + atan(12.5/30) = 0.1 + 0.395 = 0.495 rad, turning the car back toward the path.",
    },
};

export default module;
