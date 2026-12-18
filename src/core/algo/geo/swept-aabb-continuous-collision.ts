/**
 * swept-aabb-continuous-collision.ts – Time of impact for two moving boxes.
 *
 * Two axis-aligned boxes translate at constant velocity. Along each axis the
 * projections overlap over a closed time interval found by solving two linear
 * inequalities. The boxes collide exactly when the x and y intervals overlap,
 * and the first such time is the time of impact. This is the slab method, the
 * same idea used for ray-box intersection but applied to relative motion.
 *
 * Complexity: time O(1), space O(1).
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface Box {
    min: [number, number];
    max: [number, number];
    vel: [number, number];
}

const SCALE = 34;

const DEFAULT_A: Box = { min: [0, 0], max: [2, 2], vel: [1, 0] };
const DEFAULT_B: Box = { min: [5, 1], max: [7, 3], vel: [-1, 0] };

/** Time interval where the projections of A and B overlap on one axis. */
function axisInterval(a: Box, b: Box, axis: 0 | 1): [number, number] | null {
    const p = a.min[axis] - b.max[axis];
    const q = a.max[axis] - b.min[axis];
    const v = a.vel[axis] - b.vel[axis];
    if (Math.abs(v) < 1e-12) {
        return p <= 0 && q >= 0 ? [-Infinity, Infinity] : null;
    }
    const t1 = -p / v;
    const t2 = -q / v;
    return [Math.min(t1, t2), Math.max(t1, t2)];
}

function moved(box: Box, t: number): Box {
    return {
        min: [box.min[0] + box.vel[0] * t, box.min[1] + box.vel[1] * t],
        max: [box.max[0] + box.vel[0] * t, box.max[1] + box.vel[1] * t],
        vel: box.vel,
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { a?: Box; b?: Box; tMax?: number } | null) ?? {};
    const normBox = (box: Box): Box => ({
        min: [box.min?.[0] ?? 0, box.min?.[1] ?? 0],
        max: [box.max?.[0] ?? 0, box.max?.[1] ?? 0],
        vel: [box.vel?.[0] ?? 0, box.vel?.[1] ?? 0],
    });
    const a = normBox(task.a ?? DEFAULT_A);
    const b = normBox(task.b ?? DEFAULT_B);
    const tMax = task.tMax ?? 10;

    let step = 0;
    const boxCells = (
        time: number,
        stateA: VisualEntity["state"],
        stateB: VisualEntity["state"],
    ): VisualEntity[] => {
        const ma = moved(a, time);
        const mb = moved(b, time);
        const make = (id: string, box: Box, state: VisualEntity["state"]): VisualEntity => ({
            id,
            type: "cell",
            label: id,
            value: [box.min[0], box.min[1], box.max[0], box.max[1]],
            state,
            x: box.min[0] * SCALE,
            y: -box.max[1] * SCALE,
            width: (box.max[0] - box.min[0]) * SCALE,
            height: (box.max[1] - box.min[1]) * SCALE,
            metadata: {
                minX: box.min[0],
                minY: box.min[1],
                maxX: box.max[0],
                maxY: box.max[1],
            },
        });
        return [make("A", ma, stateA), make("B", mb, stateB)];
    };

    const contactVisuals = (time: number): { entities: VisualEntity[]; edges: VisualEdge[] } => {
        const ma = moved(a, time);
        const mb = moved(b, time);
        const cx = (Math.max(ma.min[0], mb.min[0]) + Math.min(ma.max[0], mb.max[0])) / 2;
        const cy = (Math.max(ma.min[1], mb.min[1]) + Math.min(ma.max[1], mb.max[1])) / 2;
        const node: VisualEntity = {
            id: "contact",
            type: "node",
            label: `t=${time.toFixed(2)}`,
            value: [cx, cy],
            state: "sorted",
            x: cx * SCALE,
            y: -cy * SCALE,
            width: 0,
            height: 0,
            metadata: { x: cx, y: cy },
        };
        return { entities: [node], edges: [] };
    };

    const meta = (extra: Record<string, number | null | [number, number] | string> = {}) => ({
        tMax,
        ...extra,
    });

    yield {
        stepNumber: step,
        entities: boxCells(0, "active", "active"),
        edges: [],
        description: "Box A and box B move at constant velocity.",
        codeLineNumber: 0,
        layout: "point",
        meta: meta(),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: boxCells(0, "active", "active"),
        edges: [],
        description: "Treat each axis separately; the boxes collide when both projections overlap.",
        codeLineNumber: 1,
        layout: "point",
        meta: meta(),
    };
    step += 1;

    const intervals: Array<[number, number] | null> = [];
    const names = ["x", "y"] as const;
    for (const axis of [0, 1] as const) {
        const interval = axisInterval(a, b, axis);
        intervals.push(interval);
        const name = names[axis];

        yield {
            stepNumber: step,
            entities: boxCells(0, "comparing", "active"),
            edges: [],
            description: `Axis ${name}: relative position and velocity of the two projections.`,
            codeLineNumber: 2,
            layout: "point",
            meta: meta({ axis: name }),
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: boxCells(0, "comparing", "active"),
            edges: [],
            description:
                interval === null
                    ? `Axis ${name}: the projections never overlap, so there is no collision.`
                    : `Axis ${name}: overlap for t in [${interval[0]}, ${interval[1]}].`,
            codeLineNumber: 3,
            layout: "point",
            meta: meta({ axis: name, interval: interval ?? null }),
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: boxCells(0, "comparing", "comparing"),
        edges: [],
        description: "Both axes solved.",
        codeLineNumber: 4,
        layout: "point",
        meta: meta(),
    };
    step += 1;

    const x = intervals[0];
    const y = intervals[1];
    let enter = -Infinity;
    let exit = Infinity;
    if (x) {
        enter = Math.max(enter, x[0]);
        exit = Math.min(exit, x[1]);
    } else {
        exit = -Infinity;
    }
    if (y) {
        enter = Math.max(enter, y[0]);
        exit = Math.min(exit, y[1]);
    } else {
        exit = -Infinity;
    }

    yield {
        stepNumber: step,
        entities: boxCells(0, "comparing", "comparing"),
        edges: [],
        description: `Intersect the intervals: enter ${enter}, exit ${exit}.`,
        codeLineNumber: 5,
        layout: "point",
        meta: meta({ enter, exit }),
    };
    step += 1;

    const valid = enter <= exit && exit >= 0 && enter <= tMax;
    const toi = valid ? Math.max(enter, 0) : null;

    yield {
        stepNumber: step,
        entities: boxCells(toi ?? 0, "sorted", "sorted"),
        edges: [],
        description:
            toi === null
                ? "No collision within the time limit."
                : `First contact at t = ${toi.toFixed(2)}.`,
        codeLineNumber: 6,
        layout: "point",
        meta: meta({ toi }),
    };
    step += 1;

    const contact = toi === null ? { entities: [], edges: [] } : contactVisuals(toi);
    yield {
        stepNumber: step,
        entities: [...boxCells(toi ?? 0, "sorted", "sorted"), ...contact.entities],
        edges: contact.edges,
        description:
            toi === null
                ? "Done: the boxes stay apart."
                : "Done: the boxes touch at the time of impact.",
        codeLineNumber: 7,
        layout: "point",
        meta: meta({ toi }),
    };
}

const module: AlgorithmModule = {
    id: "swept-aabb-continuous-collision",
    name: "Swept AABB Continuous Collision",
    category: "geometry",
    complexity: { time: "O(1)", space: "O(1)" },
    defaultInput: { a: DEFAULT_A, b: DEFAULT_B, tMax: 10 },
    visualType: "point",
    run,
    pseudocode: [
        "start: read box A, box B, and their velocities",
        "for each axis x and y do",
        "  form the relative position and velocity of the two projections",
        "  solve the linear inequalities for the overlap interval",
        "end for (continue with the next item)",
        "intersect the x and y intervals to get [enter, exit]",
        "if enter <= exit and exit >= 0, a collision happens at max(enter, 0)",
        "done: report the time of impact",
    ],
    education: {
        intuition:
            "Two moving boxes touch exactly when their x projections overlap and their y projections overlap at the same moment. Each projection's overlap is a time interval, so the answer is the intersection of two intervals: it starts when the last axis begins to overlap and ends when the first axis stops.",
        invariants: [
            "Every time in [enter, exit] has both projections overlapping.",
            "The relative-motion formulation removes one box's velocity from the problem.",
            "If either axis never overlaps, the intersection is empty.",
        ],
        correctness:
            "On one axis, overlap is the conjunction of two linear inequalities, whose solution set is a single interval (possibly empty or all of the real line). Intersecting the two axes gives exactly the times when the boxes overlap on both axes. Taking the earliest nonnegative time yields the time of impact, and a nonempty intersection guarantees the boxes touch there.",
        complexityRationale:
            "Only a constant number of arithmetic operations per axis is performed, so time and space are constant.",
        uses: [
            "Physics engines detecting fast-moving objects",
            "Robotics checking swept volumes along a trajectory",
            "Game collision queries that must not tunnel through thin walls",
        ],
        references: [
            "Ericson, Real-Time Collision Detection, Chapter 5",
            "Williams et al., Discrete sliding for continuous collision detection, IEEE TVCG",
        ],
        workedExample:
            "Box A at [0,2] moving +x at 1, box B at [5,7] moving -x at 1. The x overlap is [1.5, 3.5] and the y projections overlap for all time, so first contact is t = 1.5.",
    },
};

export default module;
