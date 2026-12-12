/**
 * quaternion-slerp.ts – Quaternion SLERP
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Quaternions represent rotations compactly and compose without gimbal lock.
 * Interpolating between two unit quaternions q0 and q1 along the shortest arc
 * on the unit sphere is spherical linear interpolation:
 *
 *   cos θ = q0 · q1
 *   q(t)  = (sin((1−t)θ) / sin θ) · q0 + (sin(tθ) / sin θ) · q1
 *
 * Negating q1 when the dot product is negative picks the shorter of the two
 * arcs, because q and −q describe the same rotation.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(steps · points)
 *   Space: O(points)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The shape at t = 0 is BLUE (active).
 *   - Intermediate rotations are YELLOW (comparing).
 *   - The final orientation is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - The interpolated quaternion stays unit length.
 *   - Angular velocity is constant, unlike naive component lerp.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualEdge, VisualFrame } from "@/types";

/** Default start and end orientations and the shape to rotate. */
const DEFAULT_START = [1, 0, 0, 0];
const DEFAULT_AXIS = [1, 1, 0];
const DEFAULT_ANGLE = (120 * Math.PI) / 180;
const DEFAULT_POINTS: Array<[number, number, number]> = [
    [1, 0, 0],
    [0.6, 0.6, 0],
    [0, 0.6, 0],
    [0, 1.2, 0],
    [1.2, 0, 0],
];
const DEFAULT_STEPS = 8;

/**
 * Quaternion from an axis and angle.
 *
 * @param axis Rotation axis (need not be unit).
 * @param angle Rotation angle in radians.
 * @returns Unit quaternion [w, x, y, z].
 */
function axisAngle(axis: number[], angle: number): number[] {
    const length = Math.hypot(axis[0] ?? 0, axis[1] ?? 0, axis[2] ?? 0) || 1;
    const half = angle / 2;
    const sine = Math.sin(half);
    return [
        Math.cos(half),
        ((axis[0] ?? 0) / length) * sine,
        ((axis[1] ?? 0) / length) * sine,
        ((axis[2] ?? 0) / length) * sine,
    ];
}

/** Dot product of two quaternions. */
function dot(a: number[], b: number[]): number {
    return (a[0] ?? 0) * (b[0] ?? 0) + (a[1] ?? 0) * (b[1] ?? 0) + (a[2] ?? 0) * (b[2] ?? 0) + (a[3] ?? 0) * (b[3] ?? 0);
}

/** Unit-length copy of a quaternion. */
function normalize(q: number[]): number[] {
    const length = Math.hypot(q[0] ?? 0, q[1] ?? 0, q[2] ?? 0, q[3] ?? 0) || 1;
    return q.map((value) => value / length);
}

/** Component-wise sum. */
function add(a: number[], b: number[]): number[] {
    return a.map((value, index) => value + (b[index] ?? 0));
}

/** Component-wise scale. */
function scale(q: number[], factor: number): number[] {
    return q.map((value) => value * factor);
}

/**
 * Rotate a 3D vector by a unit quaternion.
 *
 * @param q Unit quaternion [w, x, y, z].
 * @param v Vector to rotate.
 * @returns Rotated vector.
 */
function rotate(q: number[], v: [number, number, number]): [number, number, number] {
    const w = q[0] ?? 1;
    const qv: [number, number, number] = [q[1] ?? 0, q[2] ?? 0, q[3] ?? 0];
    const cross = (a: [number, number, number], b: [number, number, number]): [number, number, number] => [
        a[1] * b[2] - a[2] * b[1],
        a[2] * b[0] - a[0] * b[2],
        a[0] * b[1] - a[1] * b[0],
    ];
    const t = scale(cross(qv, v), 2) as [number, number, number];
    const second = cross(qv, t);
    return [v[0] + w * t[0] + second[0], v[1] + w * t[1] + second[1], v[2] + w * t[2] + second[2]];
}

/**
 * Node entities for the projected shape.
 *
 * @param points 3D points already rotated.
 * @param state Visual state for this frame.
 * @returns Node entities.
 */
function makeNodes(points: Array<[number, number, number]>, state: EntityState): VisualEntity[] {
    return points.map((point, index) => ({
        id: `point-${index}`,
        type: "node" as const,
        label: String(index),
        value: point,
        state,
        x: 220 + point[0] * 110,
        y: 220 - point[1] * 110,
        width: 0,
        height: 0,
        metadata: { index, depth: point[2] },
    }));
}

/**
 * Edges outlining the shape.
 *
 * @param count Number of points.
 * @returns Edge entities.
 */
function makeEdges(count: number): VisualEdge[] {
    const edges: VisualEdge[] = [];
    for (let index = 0; index < count; index += 1) {
        edges.push({
            id: `outline-${index}`,
            sourceId: `point-${index}`,
            targetId: `point-${(index + 1) % count}`,
            label: "",
            state: "path",
            directed: false,
        });
    }
    return edges;
}

/** Short label for a quaternion. */
function label(q: number[]): string {
    return q.map((value) => value.toFixed(3)).join(", ");
}

/**
 * The Quaternion SLERP generator.
 *
 * @param input `{ start, axis, angle, points, steps }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            start?: number[];
            axis?: number[];
            angle?: number;
            points?: Array<[number, number, number]>;
            steps?: number;
        } | null) ?? {};
    const q0 = normalize([...(task.start ?? DEFAULT_START)]);
    const q1Raw = axisAngle(task.axis ?? DEFAULT_AXIS, task.angle ?? DEFAULT_ANGLE);
    const points = task.points ?? DEFAULT_POINTS;
    const steps = Math.max(1, Math.min(24, task.steps ?? DEFAULT_STEPS));

    let step = 0;
    const emit = function* (
        line: number,
        description: string,
        quaternion: number[],
        t: number,
        state: EntityState,
        meta: Record<string, number | string | boolean | number[]> = {},
    ): Generator<VisualFrame, void, unknown> {
        const rotated = points.map((point) => rotate(quaternion, point));
        yield {
            stepNumber: step,
            entities: makeNodes(rotated, state),
            edges: makeEdges(points.length),
            description,
            codeLineNumber: line,
            layout: "point",
            meta: { ...meta, t, quaternion, quaternionLabel: label(quaternion) },
        };
        step += 1;
    };

    yield* emit(0, `Start q0 = [${label(q0)}], end axis ${JSON.stringify(task.axis ?? DEFAULT_AXIS)} at ${(((task.angle ?? DEFAULT_ANGLE) * 180) / Math.PI).toFixed(0)}°.`, q0, 0, "active", {
        points: points.length,
    });
    yield* emit(1, `Normalized q0 = [${label(q0)}] and q1 = [${label(normalize(q1Raw))}].`, q0, 0, "active", {});

    const cosine = Math.max(-1, Math.min(1, dot(q0, q1Raw)));
    yield* emit(2, `Dot product q0 · q1 = ${cosine.toFixed(4)}.`, q0, 0, "comparing", { cosine });

    let q1 = q1Raw;
    if (cosine < 0) {
        q1 = q1Raw.map((value) => -value);
        yield* emit(3, "The dot product is negative: negate q1 to take the short arc.", q0, 0, "comparing", { flipped: true });
    } else {
        yield* emit(3, "The dot product is nonnegative: keep q1.", q0, 0, "comparing", { flipped: false });
    }

    const cosineShort = Math.max(-1, Math.min(1, dot(q0, q1)));
    const nearParallel = cosineShort > 0.9995;
    yield* emit(
        4,
        nearParallel
            ? "Quaternions are nearly parallel: interpolate linearly."
            : "Quaternions are not parallel: use the spherical formula.",
        q0,
        0,
        "comparing",
        { nearParallel },
    );

    const theta = Math.acos(cosineShort);
    yield* emit(5, `Angle between the quaternions θ = ${theta.toFixed(4)} rad.`, q0, 0, "comparing", { theta });

    for (let index = 0; index <= steps; index += 1) {
        const t = index / steps;
        let blended: number[];
        if (nearParallel) {
            blended = normalize(add(scale(q0, 1 - t), scale(q1, t)));
            yield* emit(6, `t = ${t.toFixed(3)}: linear blend with weights ${(1 - t).toFixed(3)} and ${t.toFixed(3)}.`, q0, t, "comparing", {
                weight0: 1 - t,
                weight1: t,
            });
        } else {
            const sine = Math.sin(theta) || 1e-12;
            const weight0 = Math.sin((1 - t) * theta) / sine;
            const weight1 = Math.sin(t * theta) / sine;
            blended = add(scale(q0, weight0), scale(q1, weight1));
            yield* emit(
                6,
                `t = ${t.toFixed(3)}: sine weights ${weight0.toFixed(3)} and ${weight1.toFixed(3)}.`,
                q0,
                t,
                "comparing",
                { weight0, weight1 },
            );
        }
        const unit = normalize(blended);
        yield* emit(7, `Normalized blend q(${t.toFixed(2)}) = [${label(unit)}].`, unit, t, "comparing", {});
        yield* emit(
            8,
            index === 0 ? "Rotate the points at the start orientation." : index === steps ? "Rotate the points at the end orientation." : "Rotate the points by the blended quaternion.",
            unit,
            t,
            index === steps ? "sorted" : "active",
            {},
        );
    }

    const final = normalize(q1);
    yield* emit(9, `Return the final orientation [${label(final)}].`, final, 1, "sorted", {});
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A unit quaternion is a point on a four-dimensional sphere, and every such point is a rotation. Interpolating rotations means walking along the great-circle arc between two points on that sphere. Slerp does exactly that: it blends the endpoints with sine weights so the angular speed stays constant, and it flips one endpoint when the dot product is negative so the walk takes the shorter arc.",
        invariants: [
            "Both endpoints and every interpolated quaternion have unit length.",
            "q and −q represent the same rotation, so the sign choice does not change the result.",
            "The angle from q0 to q(t) grows linearly in t.",
            "At t = 0 and t = 1 the blend equals q0 and q1 respectively.",
        ],
        correctness:
            "On the unit sphere the shortest path between two points is a great-circle arc, and the sine-weighted combination is the standard parametrization of that arc by angle. Normalizing removes floating-point drift. If the dot product is negative the endpoints are more than 90 degrees apart in quaternion space, and negating one endpoint selects the complementary, shorter arc without changing the represented rotation. When the endpoints are nearly equal, the sine denominator vanishes and the linear blend is the stable limit.",
        complexityRationale:
            "Each time step evaluates a constant number of quaternion operations and rotates every point, which costs O(points). With steps fixed by the caller, the total is O(steps · points) time. Only the point array and the current quaternion are stored, so the space is O(points).",
        uses: [
            "Keyframe animation of cameras and characters",
            "Robot joint and end-effector orientation blending",
            "Aerospace attitude interpolation",
            "Avoiding gimbal lock in 3D user interfaces",
        ],
        references: [
            "Shoemake, Animating rotation with quaternion curves, SIGGRAPH, 1985",
            "Eberly, Rotation representations and interpolation, Geometric Tools, 2015",
            "Hanson, Visualizing Quaternions, Morgan Kaufmann, 2006",
        ],
        workedExample:
            "Interpolating from the identity to a 120° rotation about (1, 1, 0) with t = 0.5 blends the endpoints with equal sine weights because the angle in quaternion space is 60°. The normalized midpoint is a 60° rotation about the same axis, and rotating the shape by it lands exactly halfway along the arc.",
    },
    id: "quaternion-slerp",
    name: "Quaternion SLERP",
    category: "geometry",
    complexity: { time: "O(steps·points)", space: "O(points)" },
    defaultInput: {
        start: DEFAULT_START,
        axis: DEFAULT_AXIS,
        angle: DEFAULT_ANGLE,
        points: DEFAULT_POINTS,
        steps: DEFAULT_STEPS,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "set up the start and end quaternions and the point set",
        "normalize both quaternions",
        "compute the dot product between them",
        "if the dot product is negative, negate the end quaternion",
        "if the quaternions are nearly parallel, interpolate linearly",
        "otherwise compute the angle between them",
        "for each parameter t, blend the quaternions with sine weights",
        "normalize the blended quaternion",
        "rotate the points and draw the projected shape",
        "return the final orientation",
    ],
};

export default module;
