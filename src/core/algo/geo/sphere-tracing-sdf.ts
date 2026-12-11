/**
 * sphere-tracing-sdf.ts – Sphere tracing a 2D signed distance field
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A signed distance field (SDF) returns, for any point, the distance to the
 * nearest surface: positive outside, negative inside. That bound makes ray
 * marching safe: from a point p we can jump forward by exactly sdf(p) without
 * ever crossing a surface. Repeating the jump either lands within ε of a
 * surface or runs past the far plane. The technique, called sphere tracing,
 * is the backbone of real-time SDF rendering.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(rays · steps · primitives) – each step evaluates the scene
 *   Space: O(rays · steps) – the marched points
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Scene primitives are outlined as nodes at their centers.
 *   - Marched points are BLUE nodes joined by the ray's path edges.
 *   - The point being tested is YELLOW, and a surface hit turns GREEN.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The signed distance is 1-Lipschitz, so a step never overshoots.
 *   - A ray that reports a hit is within ε of the surface.
 *   - Rays pointing away from the scene terminate as misses.
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Vec = [number, number];

const SCALE = 55;
const RAYS = 5;
const MAX_STEPS = 30;
const MAX_T = 9;
const EPS = 0.02;

const CIRCLE = { center: [-2, 0] as Vec, radius: 1.2 };
const BOX = { center: [1.5, 0.2] as Vec, half: [1.0, 0.8] as Vec };
const ORIGIN: Vec = [0, -3.2];

/** Signed distance to a circle. */
function sdCircle(p: Vec): number {
    return Math.hypot(p[0] - CIRCLE.center[0], p[1] - CIRCLE.center[1]) - CIRCLE.radius;
}

/** Signed distance to an axis-aligned box. */
function sdBox(p: Vec): number {
    const qx = Math.abs(p[0] - BOX.center[0]) - BOX.half[0];
    const qy = Math.abs(p[1] - BOX.center[1]) - BOX.half[1];
    const outside = Math.hypot(Math.max(qx, 0), Math.max(qy, 0));
    return outside + Math.min(Math.max(qx, qy), 0);
}

/** Union of the scene primitives. */
function sceneSDF(p: Vec): number {
    return Math.min(sdCircle(p), sdBox(p));
}

function node(id: string, p: Vec, state: VisualEntity["state"], label = ""): VisualEntity {
    return {
        id,
        type: "node",
        label,
        value: p,
        state,
        x: p[0] * SCALE,
        y: -p[1] * SCALE,
        width: 0,
        height: 0,
        metadata: { x: p[0], y: p[1] },
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { rays?: number } | null) ?? {};
    const rays = Math.min(9, Math.max(1, Math.round(task.rays ?? RAYS)));

    let step = 0;
    const nodes: VisualEntity[] = [
        node("scene-circle", CIRCLE.center, "highlight", "circle"),
        node("scene-box", BOX.center, "highlight", "box"),
        node("camera", ORIGIN, "active", "camera"),
    ];
    const edges: VisualEdge[] = [];

    const snapshot = () => ({
        entities: nodes.map((item) => ({ ...item })),
        edges: edges.map((edge) => ({ ...edge })),
    });

    yield {
        stepNumber: step,
        ...snapshot(),
        description: "Camera below a scene holding a circle and a box.",
        codeLineNumber: 0,
        layout: "point",
        meta: { rays, eps: EPS },
    };
    step += 1;

    const targets: Vec[] = [];
    for (let i = 0; i < rays; i += 1) {
        const x = rays === 1 ? 0 : -3.2 + (i * 6.4) / (rays - 1);
        targets.push([x, 2.4]);
        nodes.push(node(`target-${i}`, [x, 2.4], "unvisited", `ray ${i}`));
    }

    yield {
        stepNumber: step,
        ...snapshot(),
        description: `Built ${rays} camera rays through equally spaced screen points.`,
        codeLineNumber: 1,
        layout: "point",
        meta: { rays },
    };
    step += 1;

    const hits: number[] = [];
    let misses = 0;

    for (let r = 0; r < rays; r += 1) {
        const target = targets[r]!;
        const dx = target[0] - ORIGIN[0];
        const dy = target[1] - ORIGIN[1];
        const length = Math.hypot(dx, dy);
        const dir: Vec = [dx / length, dy / length];

        let t = 0;
        let pathIndex = 0;
        const rayStartId = `r${r}-p0`;
        nodes.push(node(rayStartId, ORIGIN, "active"));

        yield {
            stepNumber: step,
            ...snapshot(),
            description: `Ray ${r}: reset the traveled distance t to 0.`,
            codeLineNumber: 2,
            layout: "point",
            meta: { ray: r, t },
        };
        step += 1;

        let hit = false;
        for (let march = 0; march < MAX_STEPS; march += 1) {
            const p: Vec = [ORIGIN[0] + t * dir[0], ORIGIN[1] + t * dir[1]];
            const pointId = `r${r}-p${pathIndex + 1}`;
            nodes.push(node(pointId, p, "comparing"));
            edges.push({
                id: `r${r}-e${pathIndex}`,
                sourceId: `r${r}-p${pathIndex}`,
                targetId: pointId,
                label: "",
                state: "path",
                directed: true,
            });
            pathIndex += 1;

            yield {
                stepNumber: step,
                ...snapshot(),
                description: `Ray ${r}: sample p = o + ${t.toFixed(3)}·d.`,
                codeLineNumber: 3,
                layout: "point",
                meta: { ray: r, march, t, x: p[0], y: p[1] },
            };
            step += 1;

            const dist = sceneSDF(p);

            yield {
                stepNumber: step,
                ...snapshot(),
                description: `Ray ${r}: scene distance at p is ${dist.toFixed(4)}.`,
                codeLineNumber: 4,
                layout: "point",
                meta: { ray: r, march, t, dist },
            };
            step += 1;

            if (dist < EPS) {
                const hitNode = nodes[nodes.length - 1];
                if (hitNode) hitNode.state = "sorted";
                hit = true;

                yield {
                    stepNumber: step,
                    ...snapshot(),
                    description: `Ray ${r}: distance below ε, so the ray stops on the surface at t = ${t.toFixed(3)}.`,
                    codeLineNumber: 5,
                    layout: "point",
                    meta: { ray: r, t, dist },
                };
                step += 1;
                break;
            }

            t += dist;
            if (t > MAX_T) {
                t = MAX_T;
            }

            yield {
                stepNumber: step,
                ...snapshot(),
                description: `Ray ${r}: advanced t by ${dist.toFixed(4)} to ${t.toFixed(3)}.`,
                codeLineNumber: 6,
                layout: "point",
                meta: { ray: r, t, dist },
            };
            step += 1;

            if (t >= MAX_T) {
                break;
            }
        }

        if (!hit) {
            misses += 1;
            hits.push(-1);
            yield {
                stepNumber: step,
                ...snapshot(),
                description: `Ray ${r}: t reached the far plane, so it missed the scene.`,
                codeLineNumber: 7,
                layout: "point",
                meta: { ray: r, t },
            };
            step += 1;
        } else {
            hits.push(t);
        }

        yield {
            stepNumber: step,
            ...snapshot(),
            description: hit ? `Ray ${r}: recorded a surface hit at t = ${t.toFixed(3)}.` : `Ray ${r}: recorded a background miss.`,
            codeLineNumber: 8,
            layout: "point",
            meta: { ray: r, t, hit },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        ...snapshot(),
        description: `Done: ${rays - misses} rays hit a surface and ${misses} missed.`,
        codeLineNumber: 9,
        layout: "point",
        meta: { hits, misses },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "If you know the exact distance to the nearest wall, you can safely walk that far toward it without touching anything. A signed distance field provides that number everywhere, so each marching step is as large as possible while remaining collision-free. Near a surface the distance shrinks and the steps get tiny, which is exactly the precision you want.",
        invariants: [
            "Every marched segment stays outside the surface because the step never exceeds the distance.",
            "The distance is 1-Lipschitz, so it cannot drop faster than the step length.",
            "A reported hit lies within ε of the surface.",
        ],
        correctness:
            "The signed distance is positive outside the shape and satisfies |sdf(a) − sdf(b)| ≤ |a − b|. Starting at p with distance d, every point within d of p is outside the surface, so advancing by d cannot cross it. The process therefore never tunnels through geometry. It either reaches a point with distance below ε, which by definition is within ε of the surface, or leaves the far plane, in which case no surface was closer than the remaining distance along that ray.",
        complexityRationale:
            "Each marching step evaluates the scene, which costs O(primitives), and at most MAX_STEPS steps are taken per ray. The marched points are stored so the path can be drawn, giving O(rays · steps) time and space.",
        uses: [
            "Real-time rendering of implicit surfaces and fractal distance fields",
            "Collision queries for robots and particles",
            "Font and vector-graphics rendering from distance textures",
        ],
        references: [
            "Hart, Sphere Tracing: A Geometric Method for the Antialiased Ray Tracing of Implicit Surfaces, The Visual Computer 12 (1996)",
            "Quilez, Distance Functions, iquilezles.org articles (2008)",
        ],
        workedExample:
            "A ray starts 5 units from a circle of radius 1 centered at the origin. The first distance is 4, so it jumps to t = 4, where the distance is 1. It jumps to t = 5, lands on the surface, and stops because the distance is below ε.",
    },

    id: "sphere-tracing-sdf",
    name: "Sphere Tracing (SDF)",
    category: "geometry",
    complexity: { time: "O(rays · steps · primitives)", space: "O(rays · steps)" },
    defaultInput: { rays: RAYS },
    visualType: "point",
    run,
    pseudocode: [
        "place the camera and the signed distance scene",
        "for each screen pixel, build one ray",
        "set the traveled distance t ← 0",
        "p ← o + t·d",
        "dist ← sceneSDF(p)",
        "if dist < ε, stop: the ray hit a surface",
        "otherwise advance t ← t + dist",
        "if t exceeds the far plane, the ray missed",
        "record the hit point or the background",
        "done: every ray is classified",
    ],
};

export default module;
