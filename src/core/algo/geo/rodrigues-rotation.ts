/**
 * rodrigues-rotation.ts - Rodrigues Rotation Formula
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Rotates a 3D vector v by an angle theta around a unit axis k using
 * Rodrigues' formula:
 *
 *   v_rot = v cos(theta) + (k x v) sin(theta) + k (k . v)(1 - cos(theta))
 *
 * The three terms are the component along the axis, the component in the
 * rotation plane, and the perpendicular component that swings around.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(1)
 *   Space: O(1)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Nodes mark the original vector v, the axis k, and the rotated vector.
 *   - The directed edge shows v turning into the rotated vector.
 *   - The rotated vector is GREEN (sorted) at the end.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The rotation preserves the vector's length.
 *   - The component along the axis is unchanged.
 */
import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

type Vec3 = [number, number, number];

function dot(u: Vec3, v: Vec3): number {
    return u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
}

function cross(u: Vec3, v: Vec3): Vec3 {
    return [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
}

function normalize(u: Vec3): Vec3 {
    const len = Math.hypot(u[0], u[1], u[2]) || 1;
    return [u[0] / len, u[1] / len, u[2] / len];
}

function node(
    id: string,
    label: string,
    x: number,
    y: number,
    state: VisualEntity["state"],
): VisualEntity {
    return {
        id,
        type: "node",
        label,
        value: [x, y],
        state,
        x: x * 120,
        y: -y * 120,
        width: 0,
        height: 0,
        metadata: { x, y },
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { vector?: Vec3; axis?: Vec3; angleDeg?: number } | null) ?? {};
    const v: Vec3 = [task.vector?.[0] ?? 1, task.vector?.[1] ?? 0, task.vector?.[2] ?? 0];
    const rawAxis: Vec3 = [task.axis?.[0] ?? 0, task.axis?.[1] ?? 0, task.axis?.[2] ?? 1];
    const angleDeg = typeof task.angleDeg === "number" ? task.angleDeg : 90;
    const k = normalize(rawAxis);
    const theta = (angleDeg * Math.PI) / 180;
    const c = Math.cos(theta);
    const s = Math.sin(theta);
    const projection = dot(k, v);
    const cr = cross(k, v);
    const rotated: Vec3 = [
        v[0] * c + cr[0] * s + k[0] * projection * (1 - c),
        v[1] * c + cr[1] * s + k[1] * projection * (1 - c),
        v[2] * c + cr[2] * s + k[2] * projection * (1 - c),
    ];
    let step = 0;
    const base = () => [
        node("v", "v", v[0], v[1], "active"),
        node("k", "k", k[0], k[1], "highlight"),
    ];
    yield {
        stepNumber: step,
        entities: base(),
        edges: [
            { id: "e-v", sourceId: "k", targetId: "v", label: "", state: "idle", directed: true },
        ],
        description: `Rotate v = (${v.join(", ")}) about k = (${k.map((x) => x.toFixed(3)).join(", ")}) by ${angleDeg} degrees.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { angleDeg },
    };
    step += 1;
    yield {
        stepNumber: step,
        entities: base(),
        edges: [
            { id: "e-v", sourceId: "k", targetId: "v", label: "", state: "idle", directed: true },
        ],
        description: `Normalize k and set c = cos(theta) = ${c.toFixed(4)}, s = sin(theta) = ${s.toFixed(4)}.`,
        codeLineNumber: 1,
        layout: "point",
        meta: { c, s },
    };
    step += 1;
    yield {
        stepNumber: step,
        entities: base(),
        edges: [
            { id: "e-v", sourceId: "k", targetId: "v", label: "", state: "idle", directed: true },
        ],
        description: `Projection along the axis: k . v = ${projection.toFixed(4)}.`,
        codeLineNumber: 2,
        layout: "point",
        meta: { projection },
    };
    step += 1;
    yield {
        stepNumber: step,
        entities: base(),
        edges: [
            { id: "e-v", sourceId: "k", targetId: "v", label: "", state: "idle", directed: true },
        ],
        description: `Cross product k x v = (${cr.map((x) => x.toFixed(4)).join(", ")}).`,
        codeLineNumber: 3,
        layout: "point",
        meta: { cr0: cr[0], cr1: cr[1], cr2: cr[2] },
    };
    step += 1;
    yield {
        stepNumber: step,
        entities: [...base(), node("r", "v'", rotated[0], rotated[1], "comparing")],
        edges: [
            { id: "e-v", sourceId: "k", targetId: "v", label: "", state: "idle", directed: true },
            {
                id: "e-rot",
                sourceId: "v",
                targetId: "r",
                label: "rotate",
                state: "comparing",
                directed: true,
            },
        ],
        description: `Combine: v' = (${rotated.map((x) => x.toFixed(4)).join(", ")}).`,
        codeLineNumber: 4,
        layout: "point",
        meta: { rotated },
    };
    step += 1;
    yield {
        stepNumber: step,
        entities: [...base(), node("r", "v'", rotated[0], rotated[1], "sorted")],
        edges: [
            { id: "e-v", sourceId: "k", targetId: "v", label: "", state: "idle", directed: true },
            {
                id: "e-rot",
                sourceId: "v",
                targetId: "r",
                label: "rotate",
                state: "sorted",
                directed: true,
            },
        ],
        description: `Done: rotated vector (${rotated.map((x) => x.toFixed(4)).join(", ")}).`,
        codeLineNumber: 5,
        layout: "point",
        meta: { answer: rotated, length: Math.hypot(...rotated) },
    };
}

const module: AlgorithmModule = {
    id: "rodrigues-rotation",
    name: "Rodrigues Rotation",
    category: "geometry",
    complexity: { time: "O(1)", space: "O(1)" },
    defaultInput: { vector: [1, 0, 0], axis: [0, 0, 1], angleDeg: 90 },
    visualType: "point",
    run,
    pseudocode: [
        "start from vector v, axis k, and angle theta",
        "normalize k; c <- cos(theta), s <- sin(theta)",
        "projection <- k (k dot v)",
        "cross <- k cross v",
        "rotated <- v c + cross s + projection (1 - c)",
        "done: rotated vector",
    ],
    education: {
        intuition:
            "Split v into a part along the axis and a part perpendicular to it. The along-axis part is unchanged by the rotation. The perpendicular part rotates within a plane like a 2D vector, and the cross product supplies the perpendicular direction that is 90 degrees ahead of v.",
        invariants: [
            "The component k (k . v) of the vector along the axis is unchanged.",
            "The length of v is preserved because the rotation is a rigid motion.",
            "The rotated vector stays in the plane spanned by v and k x v.",
        ],
        correctness:
            "Decompose v = k (k . v) + p where p is perpendicular to k. The axis term contributes k (k . v) to the formula. For p, the rotation by theta in the plane spanned by p and k x p is p cos(theta) + (k x p) sin(theta), and since k x v = k x p, the formula reproduces it. Adding the two parts gives the exact rotated vector.",
        complexityRationale:
            "The formula uses a fixed number of dot products, cross products, and scalar operations, so time and space are both constant.",
        uses: [
            "Animating 3D objects around an axis",
            "Robotics joint rotations and spacecraft attitude updates",
            "Building rotation matrices without trigonometry tables",
        ],
        references: [
            "Rodrigues, Journal de mathematiques pures et appliquees, 1840",
            "Eberly, Geometric Tools for Computer Graphics",
        ],
        workedExample:
            "Rotating v = (1, 0, 0) by 90 degrees about k = (0, 0, 1) gives (0, 1, 0): the x-axis turns into the y-axis and the length stays 1.",
    },
};

export default module;
