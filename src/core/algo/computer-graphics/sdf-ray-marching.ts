/**
 * sdf-ray-marching.ts - Signed-Distance Ray Marching
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A scene is described by a signed distance function d(p) that returns the
 * distance from p to the nearest surface, negative inside. A ray o + t*dir is
 * advanced by sphere tracing: at the current point the distance d is a safe
 * step, because a ball of radius d around p touches no surface. So t grows by
 * d until d is below an epsilon (a hit) or t passes the far limit (a miss).
 * Nothing is intersected analytically; only the distance function is queried.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(steps) distance evaluations per ray
 *   Space: O(steps) for the recorded samples
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One grid cell per point of a 2D cross-section of the scene.
 *   - Cells inside a surface are BLUE; the ray's visited cells are GREEN.
 *   - The current march point is YELLOW and the hit point is PURPLE.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Circle {
    cx: number;
    cy: number;
    r: number;
}

interface Task {
    origin?: [number, number];
    direction?: [number, number];
    circles?: Circle[];
}

const DEFAULT_CIRCLES: Circle[] = [
    { cx: 0, cy: 0, r: 1.5 },
    { cx: 2.2, cy: 0.4, r: 0.8 },
];

const DEFAULT_ORIGIN: [number, number] = [-4, 0.3];
const DEFAULT_DIRECTION: [number, number] = [1, 0];
const T_MAX = 10;
const EPSILON = 1e-3;
const MAX_STEPS = 40;
const COLS = 17;
const ROWS = 9;
const X_MIN = -5.5;
const X_MAX = 5.5;
const Y_MIN = -3;
const Y_MAX = 3;

function sdf(x: number, y: number, circles: Circle[]): number {
    let best = Infinity;
    for (const circle of circles) {
        best = Math.min(best, Math.hypot(x - circle.cx, y - circle.cy) - circle.r);
    }
    return best;
}

function normalize(input: unknown): { origin: [number, number]; direction: [number, number]; circles: Circle[] } {
    const task = (input as Task | null) ?? {};
    const origin = Array.isArray(task.origin) && task.origin.length === 2 ? task.origin : DEFAULT_ORIGIN;
    const rawDirection =
        Array.isArray(task.direction) && task.direction.length === 2 ? task.direction : DEFAULT_DIRECTION;
    const length = Math.hypot(rawDirection[0], rawDirection[1]) || 1;
    const direction: [number, number] = [rawDirection[0] / length, rawDirection[1] / length];
    const circles =
        Array.isArray(task.circles) && task.circles.length > 0
            ? task.circles.filter((circle) => circle && Number.isFinite(circle.cx) && Number.isFinite(circle.cy) && circle.r > 0)
            : DEFAULT_CIRCLES;
    return { origin, direction, circles };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { origin, direction, circles } = normalize(input);
    const samples: Array<{ t: number; d: number; x: number; y: number }> = [];
    let t = 0;
    let px = origin[0];
    let py = origin[1];
    let hit = false;
    let hitT = 0;
    let step = 0;

    const cellAt = (col: number, row: number): [number, number] => [
        X_MIN + ((col + 0.5) * (X_MAX - X_MIN)) / COLS,
        Y_MIN + ((row + 0.5) * (Y_MAX - Y_MIN)) / ROWS,
    ];

    const frame = (description: string, line: number): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let row = 0; row < ROWS; row += 1) {
            for (let col = 0; col < COLS; col += 1) {
                const [x, y] = cellAt(col, row);
                const inside = sdf(x, y, circles) < 0;
                let state: EntityState = inside ? "active" : "idle";
                let label = inside ? "#" : ".";
                let sampleIndex = -1;
                for (let index = 0; index < samples.length; index += 1) {
                    const sample = samples[index]!;
                    if (Math.abs(sample.x - x) <= (X_MAX - X_MIN) / COLS / 2 &&
                        Math.abs(sample.y - y) <= (Y_MAX - Y_MIN) / ROWS / 2) {
                        sampleIndex = index;
                        state = index === samples.length - 1 ? "comparing" : "visited";
                        label = "o";
                    }
                }
                if (hit && Math.abs(px - x) <= (X_MAX - X_MIN) / COLS / 2 && Math.abs(py - y) <= (Y_MAX - Y_MIN) / ROWS / 2) {
                    state = "pivot";
                    label = "*";
                }
                entities.push({
                    id: `cell-${row}-${col}`,
                    type: "cell" as const,
                    label,
                    value: Number(sdf(x, y, circles).toFixed(4)),
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row, col, x: Number(x.toFixed(3)), y: Number(y.toFixed(3)), inside, sampleIndex },
                });
            }
        }
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                rows: ROWS,
                cols: COLS,
                origin,
                direction,
                t: Number(t.toFixed(6)),
                point: [Number(px.toFixed(6)), Number(py.toFixed(6))],
                hit,
                hitT: Number(hitT.toFixed(6)),
                samples: samples.map((sample) => [Number(sample.t.toFixed(6)), Number(sample.d.toFixed(6))]),
            },
        };
    };

    yield frame(`Scene is the union of ${circles.length} circle(s); d(p) is the nearest signed distance.`, 0);
    yield frame(`Start the ray at (${origin[0]}, ${origin[1]}) with direction (${direction[0]}, ${direction[1]}), t = 0.`, 1);

    for (let iteration = 0; iteration < MAX_STEPS; iteration += 1) {
        yield frame(`Iteration ${iteration}: t = ${t.toFixed(4)} is inside the march range.`, 2);

        const distance = sdf(px, py, circles);
        samples.push({ t, d: distance, x: px, y: py });
        yield frame(`Distance at the current point is ${distance.toFixed(4)}.`, 3);

        if (distance < EPSILON) {
            hit = true;
            hitT = t;
            yield frame(`Distance ${distance.toFixed(5)} is below epsilon; stop with a hit at t = ${t.toFixed(4)}.`, 4);
            break;
        }

        t += distance;
        px = origin[0] + t * direction[0];
        py = origin[1] + t * direction[1];
        yield frame(`Advance by the distance: t = ${t.toFixed(4)}, point (${px.toFixed(3)}, ${py.toFixed(3)}).`, 5);

        if (t > T_MAX) break;
    }

    yield frame(
        hit
            ? `Report the hit point (${px.toFixed(3)}, ${py.toFixed(3)}) at t = ${hitT.toFixed(4)}.`
            : `Report a miss: the ray left the scene after t = ${t.toFixed(4)}.`,
        6,
    );
    yield frame(
        `Done after ${samples.length} distance evaluation(s); ${hit ? "the ray reached a surface" : "no surface was reached"}.`,
        7,
    );
}

const module: AlgorithmModule = {
    id: "sdf-ray-marching",
    name: "SDF Ray Marching",
    category: "computer-graphics",
    complexity: { time: "O(steps)", space: "O(steps)" },
    defaultInput: { origin: DEFAULT_ORIGIN, direction: DEFAULT_DIRECTION, circles: DEFAULT_CIRCLES },
    visualType: "grid",
    run,
    pseudocode: [
        "scene <- union of circles with d(p) = min over i of |p - ci| - ri",
        "p <- origin; t <- 0",
        "while t < tMax and steps < maxSteps",
        "  dist <- d(p)",
        "  if dist < epsilon, stop and report a hit at t",
        "  t <- t + dist; p <- origin + t * direction",
        "report the hit point, or a miss if the loop ended",
        "done: return the hit point or the miss",
    ],
    education: {
        intuition:
            "If you stand at a point and know the nearest wall is d away, you can safely jump d forward without crossing it. That is the whole idea: the distance field is a conservative map of free space, so each step is as large as provably safe. Near the surface the steps shrink, which is why the method converges quickly on open space and slows to refine the contact.",
        invariants: [
            "Every point along the ray before t is outside every surface.",
            "The step size is the distance to the nearest surface, so no step can tunnel through it.",
            "t is nondecreasing and increases by at least the current distance.",
            "A hit means the final point is within epsilon of a surface.",
        ],
        correctness:
            "A signed distance function satisfies |d(p) - d(q)| <= |p - q|, so the open ball of radius d(p) around p contains no surface. Advancing by exactly d(p) therefore cannot skip a surface, and the segment traveled stays in free space. When d falls below epsilon the point is within epsilon of the surface, which is the hit criterion. If t exceeds the far limit before that, the remaining ray is outside the region of interest, so reporting a miss is correct. Termination follows because each iteration either stops or advances t by a positive amount.",
        complexityRationale:
            "Each iteration evaluates the distance function once and records one sample, so a ray costs O(steps) time and O(steps) space. The step count depends on the geometry: flat open space converges in few steps while grazing rays need many.",
        uses: [
            "Real-time rendering of distance-field scenes and fractal landscapes",
            "Collision queries in signed-distance geometry",
            "Soft shadows, ambient occlusion, and glow from distance estimates",
            "Glyph and text rendering from signed distance fields",
        ],
        references: [
            "Hart, J. C., Sphere Tracing: A Geometric Method for the Antialiased Ray Tracing of Implicit Surfaces, The Visual Computer, 1996",
            "Quilez, I., Distance Functions and Raymarching articles, 2008-2020",
            "Akenine-Moller, Haines, and Hoffman, Real-Time Rendering",
        ],
        workedExample:
            "From (-4, 0.3) toward +x, the first circle centered at the origin with radius 1.5 is nearest. The initial distance is about 2.51, so the first step lands near x = -1.49, where the distance is small. A few shrinking steps later the distance is below epsilon, and the analytic circle intersection confirms the hit at t = 2.53.",
    },
};

export default module;
