/**
 * vector-field-histogram.ts - Vector Field Histogram (VFH)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Local obstacle avoidance for a mobile robot. Obstacles are binned by angle
 * into a polar histogram weighted by distance, the histogram is smoothed, and
 * sectors below a threshold become candidate valleys. The robot steers toward
 * the valley whose direction is closest to the goal and moves forward.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(S * (O + N)) for S steps over O obstacles and N sectors
 *   Space: O(S + O + N)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Obstacles, the robot, and the goal are nodes.
 *   - The traveled trail is a growing path; the histogram lives in metadata.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The chosen sector is a valley closest to the goal direction, or the
 *     minimum-density sector when no valley exists.
 *   - The robot moves along the chosen sector center.
 *   - The histogram value is a deterministic function of obstacle geometry.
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
    start?: Point;
    goal?: Point;
    obstacles?: Point[];
    sectors?: number;
    maxRange?: number;
    threshold?: number;
    speed?: number;
    dt?: number;
    maxSteps?: number;
}

const TAU = Math.PI * 2;

function wrap(angle: number): number {
    let a = angle;
    while (a > Math.PI) a -= TAU;
    while (a < -Math.PI) a += TAU;
    return a;
}

function rawHistogram(
    robot: Point,
    obstacles: Point[],
    sectors: number,
    maxRange: number,
): number[] {
    const histogram = new Array<number>(sectors).fill(0);
    for (const obstacle of obstacles) {
        const dx = obstacle.x - robot.x;
        const dy = obstacle.y - robot.y;
        const distance = Math.hypot(dx, dy);
        if (distance >= maxRange) continue;
        const angle = Math.atan2(dy, dx);
        const index = Math.floor((((angle % TAU) + TAU) % TAU) / (TAU / sectors)) % sectors;
        const weight = (1 - distance / maxRange) ** 2 * 8;
        histogram[index] = (histogram[index] ?? 0) + weight;
    }
    return histogram;
}

function smooth(histogram: number[]): number[] {
    const kernel = [1, 2, 3, 2, 1];
    const n = histogram.length;
    const out = new Array<number>(n).fill(0);
    for (let i = 0; i < n; i += 1) {
        let sum = 0;
        for (let k = -2; k <= 2; k += 1) {
            sum += (histogram[(((i + k) % n) + n) % n] ?? 0) * (kernel[k + 2] ?? 0);
        }
        out[i] = sum / 9;
    }
    return out;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const start: Point = task.start ?? { x: 100, y: 300 };
    const goal: Point = task.goal ?? { x: 420, y: 300 };
    const obstacles: Point[] = task.obstacles ?? [
        { x: 250, y: 300 },
        { x: 255, y: 245 },
        { x: 255, y: 355 },
        { x: 330, y: 275 },
        { x: 335, y: 340 },
    ];
    const sectors = Math.max(8, Math.min(72, Math.floor(task.sectors ?? 36)));
    const maxRange = Math.max(20, task.maxRange ?? 250);
    const threshold = Math.max(0.01, task.threshold ?? 0.8);
    const speed = Math.max(1, task.speed ?? 20);
    const dt = Math.max(0.01, task.dt ?? 0.5);
    const maxSteps = Math.max(1, Math.min(120, Math.floor(task.maxSteps ?? 45)));
    const sectorWidth = TAU / sectors;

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
            sectors,
            threshold,
            sectorWidth,
            goalAngle: Math.atan2(goal.y - robot.y, goal.x - robot.x),
            pose: [robot.x, robot.y],
            distanceToGoal: Math.hypot(goal.x - robot.x, goal.y - robot.y),
            ...meta,
        },
    });

    yield snap(
        `Set up ${obstacles.length} obstacles, ${sectors} sectors of ${((sectorWidth * 180) / Math.PI).toFixed(1)} degrees, threshold ${threshold}.`,
        0,
        [],
        { step: 0 },
    );
    step += 1;

    for (let k = 0; k < maxSteps; k += 1) {
        const raw = rawHistogram(robot, obstacles, sectors, maxRange);
        yield snap(`Bin every obstacle into its sector, weighted by distance.`, 1, [], {
            step: k,
            histogram: raw,
        });
        step += 1;

        const smoothed = smooth(raw);
        yield snap(`Smooth the histogram with a 1-2-3-2-1 kernel.`, 1, [], {
            step: k,
            histogram: smoothed,
        });
        step += 1;

        const valleys = smoothed
            .map((value, index) => ({ value, index }))
            .filter((entry) => entry.value < threshold)
            .map((entry) => entry.index);
        yield snap(`Mark ${valleys.length} sectors below ${threshold} as valleys.`, 2, [], {
            step: k,
            histogram: smoothed,
            valleys,
        });
        step += 1;

        const goalAngle = Math.atan2(goal.y - robot.y, goal.x - robot.x);
        const center = (index: number): number => wrap((index + 0.5) * sectorWidth);
        let chosen: number;
        if (valleys.length > 0) {
            chosen = valleys.reduce((best, index) =>
                Math.abs(wrap(center(index) - goalAngle)) < Math.abs(wrap(center(best) - goalAngle))
                    ? index
                    : best,
            );
        } else {
            chosen = smoothed.reduce(
                (best, value, index) => (value < (smoothed[best] ?? Infinity) ? index : best),
                0,
            );
        }
        const chosenAngle = center(chosen);
        yield snap(
            `Choose sector ${chosen} at ${((chosenAngle * 180) / Math.PI).toFixed(1)} degrees, closest to the goal direction.`,
            3,
            [],
            { step: k, histogram: smoothed, valleys, chosen, chosenAngle, goalAngle },
        );
        step += 1;

        robot = {
            x: robot.x + speed * dt * Math.cos(chosenAngle),
            y: robot.y + speed * dt * Math.sin(chosenAngle),
        };
        trail.push({ x: robot.x, y: robot.y });
        yield snap(
            `Steer along the chosen sector and move to (${robot.x.toFixed(1)}, ${robot.y.toFixed(1)}).`,
            4,
            [],
            { step: k, histogram: smoothed, valleys, chosen, chosenAngle, goalAngle },
        );
        step += 1;

        if (Math.hypot(goal.x - robot.x, goal.y - robot.y) < 10) break;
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
    id: "vector-field-histogram",
    name: "Vector Field Histogram (VFH)",
    category: "robotics",
    complexity: { time: "O(S(O + N))", space: "O(S + O + N)" },
    defaultInput: {
        start: { x: 100, y: 300 },
        goal: { x: 420, y: 300 },
        obstacles: [
            { x: 250, y: 300 },
            { x: 255, y: 245 },
            { x: 255, y: 355 },
            { x: 330, y: 275 },
            { x: 335, y: 340 },
        ],
        sectors: 36,
        maxRange: 250,
        threshold: 0.8,
        speed: 20,
        dt: 0.5,
        maxSteps: 45,
    },
    visualType: "point",
    run,
    pseudocode: [
        "set up the robot, goal, obstacles, sector count, and threshold",
        "bin each obstacle into its angular sector weighted by distance; smooth the histogram over neighboring sectors",
        "mark sectors below the threshold as candidate valleys",
        "choose the valley whose angle is closest to the goal direction",
        "steer along the chosen sector and move the robot forward",
        "done: report the traveled path and final distance to the goal",
    ],
    education: {
        intuition:
            "Think of the space around the robot as a fan of directions. Nearby obstacles raise the height of the sectors they occupy, and smoothing spreads each obstacle over its neighbors so narrow gaps are not mistaken for openings. The robot then heads for the lowest nearby valley that still points roughly at the goal.",
        invariants: [
            "Obstacle contributions fall with distance and vanish beyond maxRange.",
            "A sector's smoothed value is the weighted average of its neighborhood.",
            "The chosen valley minimizes angular distance to the goal among valleys, or has minimum density if none exist.",
        ],
        correctness:
            "The histogram is a deterministic summary of obstacle geometry: each obstacle adds a nonnegative weight to exactly one sector, and smoothing preserves nonnegativity. Any sector under the threshold is certified to have little obstacle evidence in its neighborhood, so steering into it is locally safe. Selecting the valley nearest the goal direction keeps the motion both safe and purposeful, and recomputing every step adapts to the new robot position.",
        complexityRationale:
            "Each step bins O obstacles, smooths N sectors with a fixed kernel, scans N sectors for valleys, and then moves. Over S steps this is O(S(O + N)) time. The trail, obstacle list, and histogram are O(S + O + N) space.",
        uses: [
            "Mobile robot local navigation in cluttered rooms",
            "Wheelchair and service robot obstacle avoidance",
            "Teaching local planning before optimization-based methods",
        ],
        references: [
            "Borenstein and Koren, The Vector Field Histogram for Fast Mobile Robot Obstacle Avoidance, 1991",
            "Ulrich and Borenstein, VFH*: Local Obstacle Avoidance with Look-Ahead Verification, 2000",
        ],
        workedExample:
            "An obstacle 50 units ahead with maxRange 250 contributes (1 - 0.2)^2 * 8 = 5.12 to the forward sector. After smoothing, neighboring sectors rise too, so the robot picks a valley to the side that is still close to the goal direction.",
    },
};

export default module;
