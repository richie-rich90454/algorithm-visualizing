/**
 * pure-pursuit-tracking.ts - Pure Pursuit Path Tracking
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A differential-drive robot follows a polyline. At each step it finds the
 * closest point on the path, walks a fixed lookahead distance L further along
 * it, and steers toward that target. The heading error alpha to the target
 * gives the commanded curvature k = 2 sin(alpha) / L, which the unicycle model
 * turns into a new heading and position.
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
 *   - Path waypoints are nodes connected by idle edges.
 *   - The robot is a node; the closest point and lookahead target are nodes.
 *   - The traveled trail is drawn as a growing path.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The lookahead target is exactly L along the path from the closest point,
 *     unless the path is shorter and the endpoint is used.
 *   - The commanded curvature obeys k = 2 sin(alpha) / L.
 *   - The cross-track error stays small on a gently curving path.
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
    lookahead?: number;
    speed?: number;
    dt?: number;
    maxSteps?: number;
}

interface Projection {
    point: Point;
    segment: number;
    t: number;
    distance: number;
    arcLength: number;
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

/** Closest point on the polyline and its arc length from the start. */
function project(path: Point[], p: Point): Projection {
    let best: Projection = {
        point: path[0] ?? p,
        segment: 0,
        t: 0,
        distance: Infinity,
        arcLength: 0,
    };
    let traveled = 0;
    for (let i = 0; i + 1 < path.length; i += 1) {
        const a = path[i]!;
        const b = path[i + 1]!;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const lengthSq = dx * dx + dy * dy;
        const t = lengthSq < 1e-12 ? 0 : clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / lengthSq, 0, 1);
        const point = { x: a.x + dx * t, y: a.y + dy * t };
        const distance = Math.hypot(p.x - point.x, p.y - point.y);
        if (distance < best.distance) {
            best = { point, segment: i, t, distance, arcLength: traveled + t * Math.sqrt(lengthSq) };
        }
        traveled += Math.sqrt(lengthSq);
    }
    return best;
}

/** Point at a given arc length along the polyline. */
function atArcLength(path: Point[], target: number): Point {
    let traveled = 0;
    for (let i = 0; i + 1 < path.length; i += 1) {
        const a = path[i]!;
        const b = path[i + 1]!;
        const length = Math.hypot(b.x - a.x, b.y - a.y);
        if (traveled + length >= target) {
            const t = length < 1e-12 ? 0 : (target - traveled) / length;
            return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
        }
        traveled += length;
    }
    return path[path.length - 1] ?? { x: 0, y: 0 };
}

function pathLength(path: Point[]): number {
    let total = 0;
    for (let i = 0; i + 1 < path.length; i += 1) {
        total += Math.hypot(path[i + 1]!.x - path[i]!.x, path[i + 1]!.y - path[i]!.y);
    }
    return total;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const raw = task.waypoints ?? [
        [80, 330],
        [170, 270],
        [270, 240],
        [370, 255],
        [450, 320],
    ];
    const path: Point[] = raw.map(([x, y]) => ({ x, y }));
    const lookahead = Math.max(10, task.lookahead ?? 70);
    const speed = Math.max(1, task.speed ?? 34);
    const dt = Math.max(0.01, task.dt ?? 0.5);
    const maxSteps = Math.max(1, Math.min(120, Math.floor(task.maxSteps ?? 50)));
    const totalLength = pathLength(path);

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

    const pathNodes = (): VisualEntity[] =>
        path.map((p, i) => node(`w-${i}`, p, "idle", `${i}`));

    const pathEdges = (): VisualEdge[] =>
        path.slice(0, -1).map((_, i) => ({
            id: `we-${i}`,
            sourceId: `w-${i}`,
            targetId: `w-${i + 1}`,
            label: "",
            state: "idle" as EntityState,
            directed: false,
        }));

    const trailNodes = (): VisualEntity[] =>
        trail.map((p, i) => node(`t-${i}`, p, "path", ""));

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
        meta: { lookahead, speed, pathLength: totalLength, pose: [pose.x, pose.y, pose.theta], ...meta },
    });

    const robot = (): VisualEntity => node("robot", pose, "active", "R");

    yield snap(
        `Set up a ${path.length}-point path of length ${totalLength.toFixed(1)}, lookahead ${lookahead}, and the robot at the start.`,
        0,
        [robot()],
        { step: 0 },
    );
    step += 1;

    for (let k = 0; k < maxSteps; k += 1) {
        const proj = project(path, pose);
        yield snap(
            `Closest path point is ${proj.distance.toFixed(2)} away on segment ${proj.segment}.`,
            1,
            [robot(), node("closest", proj.point, "comparing", "C")],
            { step: k, crossTrack: proj.distance, closestArc: proj.arcLength },
        );
        step += 1;

        const target = atArcLength(path, Math.min(totalLength, proj.arcLength + lookahead));
        yield snap(
            `Walk ${lookahead} along the path to the lookahead target.`,
            2,
            [robot(), node("closest", proj.point, "idle", "C"), node("target", target, "highlight", "T")],
            { step: k, crossTrack: proj.distance, target: [target.x, target.y] },
        );
        step += 1;

        const targetHeading = Math.atan2(target.y - pose.y, target.x - pose.x);
        const alpha = wrap(targetHeading - pose.theta);
        const curvature = (2 * Math.sin(alpha)) / lookahead;
        yield snap(
            `Heading error ${alpha.toFixed(3)} rad gives curvature ${curvature.toFixed(4)} = 2 sin(alpha) / L.`,
            3,
            [robot(), node("target", target, "highlight", "T")],
            { step: k, crossTrack: proj.distance, alpha, curvature, target: [target.x, target.y] },
        );
        step += 1;

        pose = {
            x: pose.x + speed * Math.cos(pose.theta) * dt,
            y: pose.y + speed * Math.sin(pose.theta) * dt,
            theta: wrap(pose.theta + speed * curvature * dt),
        };
        trail.push({ x: pose.x, y: pose.y });
        yield snap(
            `Drive forward: pose becomes (${pose.x.toFixed(1)}, ${pose.y.toFixed(1)}, ${pose.theta.toFixed(2)}).`,
            4,
            [robot(), node("target", target, "idle", "T")],
            {
                step: k,
                crossTrack: proj.distance,
                alpha,
                curvature,
                target: [target.x, target.y],
                distanceToGoal: Math.hypot(pose.x - (path[path.length - 1]?.x ?? 0), pose.y - (path[path.length - 1]?.y ?? 0)),
            },
        );
        step += 1;

        if (Math.hypot(pose.x - (path[path.length - 1]?.x ?? 0), pose.y - (path[path.length - 1]?.y ?? 0)) < 12) break;
    }

    const goal = path[path.length - 1] ?? pose;
    yield snap(
        `Done after ${trail.length - 1} steps: the robot is ${Math.hypot(pose.x - goal.x, pose.y - goal.y).toFixed(2)} from the goal.`,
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
    id: "pure-pursuit-tracking",
    name: "Pure Pursuit Tracking",
    category: "robotics",
    complexity: { time: "O(S(N + S))", space: "O(S + N)" },
    defaultInput: {
        waypoints: [
            [80, 330],
            [170, 270],
            [270, 240],
            [370, 255],
            [450, 320],
        ],
        lookahead: 70,
        speed: 34,
        dt: 0.5,
        maxSteps: 50,
    },
    visualType: "point",
    run,
    pseudocode: [
        "set up the path, the lookahead distance L, and the start pose",
        "find the closest point on the path to the robot",
        "walk distance L along the path to the lookahead target",
        "alpha <- target heading - robot heading; curvature <- 2 sin(alpha) / L",
        "update heading and position with the unicycle model",
        "done: report the final pose and distance to the goal",
    ],
    education: {
        intuition:
            "A driver looking at a point some distance ahead on the road naturally turns toward it. Pure pursuit formalizes this: pick the point L ahead on the path, and choose the circular arc of curvature 2 sin(alpha)/L that passes through it. Because L is fixed, the steering command depends only on the heading error to that target.",
        invariants: [
            "The lookahead target is L along the path unless the remaining path is shorter.",
            "The commanded curvature satisfies k = 2 sin(alpha) / L for the heading error alpha.",
            "The robot pose evolves under the unicycle model x' = v cos(theta), y' = v sin(theta), theta' = v k.",
        ],
        correctness:
            "For a circular arc of radius 1/k through the robot tangent to its heading, chord geometry gives the chord to the lookahead point as L = 2 sin(alpha)/k, so k = 2 sin(alpha)/L. Steering toward the target keeps the robot on an arc that meets the target, and repeatedly re-projecting onto the path drives the cross-track error toward zero while the target stays on the path.",
        complexityRationale:
            "Each step projects the robot onto all N segments in O(N) and appends to a trail of at most S points. Over S steps the total is O(S N) time and O(S + N) space.",
        uses: [
            "Autonomous ground vehicles following recorded waypoints",
            "Mobile robot navigation and agricultural machinery guidance",
            "Teaching geometric path tracking before adding dynamics",
        ],
        references: [
            "Coulter, Implementation of the Pure Pursuit Path Tracking Algorithm, CMU Robotics Institute, 1992",
            "Thrun, Burgard, and Fox, Probabilistic Robotics, Chapter on path following",
        ],
        workedExample:
            "With L = 70 and a heading error alpha = 0.3 rad, the curvature is 2 sin(0.3)/70 = 0.00845, so the robot turns on a circle of radius about 118 while moving forward.",
    },
};

export default module;
