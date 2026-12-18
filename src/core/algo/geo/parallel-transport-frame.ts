/**
 * parallel-transport-frame.ts – Carry a frame along a 3D curve without twist.
 *
 * A Frenet frame flips whenever the curve has an inflection and spins with
 * torsion. A parallel transport frame instead moves the normal by the smallest
 * rotation that aligns each tangent with the next one, so the frame only turns
 * as much as the curve itself. The result is stable for animation, camera
 * paths, and tube generation.
 *
 * Time O(n), Space O(n) for n samples.
 */
import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Vec3 = [number, number, number];

const HELIX: Vec3[] = Array.from({ length: 18 }, (_, i) => {
    const t = (i / 17) * Math.PI * 3;
    return [4 * Math.cos(t), 4 * Math.sin(t), 1.2 * t];
});
const FRAME_SCALE = 2.2;

function add(a: Vec3, b: Vec3): Vec3 {
    return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

function sub(a: Vec3, b: Vec3): Vec3 {
    return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function scale(a: Vec3, s: number): Vec3 {
    return [a[0] * s, a[1] * s, a[2] * s];
}

function dot(a: Vec3, b: Vec3): number {
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function cross(a: Vec3, b: Vec3): Vec3 {
    return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

function length(a: Vec3): number {
    return Math.hypot(a[0], a[1], a[2]);
}

function normalize(a: Vec3): Vec3 {
    const n = length(a);
    return n < 1e-12 ? [0, 0, 0] : scale(a, 1 / n);
}

function projectPerp(v: Vec3, axis: Vec3): Vec3 {
    return sub(v, scale(axis, dot(v, axis)));
}

function minimalRotate(v: Vec3, from: Vec3, to: Vec3): Vec3 {
    const axis = cross(from, to);
    const s = length(axis);
    const c = Math.max(-1, Math.min(1, dot(from, to)));
    if (s < 1e-12) return c > 0 ? v : scale(v, -1);
    const k = scale(axis, 1 / s);
    const kv = cross(k, v);
    const kd = dot(k, v);
    return [
        v[0] * c + kv[0] * s + k[0] * kd * (1 - c),
        v[1] * c + kv[1] * s + k[1] * kd * (1 - c),
        v[2] * c + kv[2] * s + k[2] * kd * (1 - c),
    ];
}

function project(p: Vec3): [number, number] {
    return [p[0] + 0.45 * p[2], p[1] + 0.3 * p[2]];
}

function angleBetween(a: Vec3, b: Vec3): number {
    return Math.acos(Math.max(-1, Math.min(1, dot(normalize(a), normalize(b)))));
}

interface Sample {
    point: Vec3;
    tangent: Vec3;
    normal: Vec3;
    binormal: Vec3;
}

function buildSamples(points: Vec3[]): Sample[] {
    const n = points.length;
    const tangents: Vec3[] = points.map((p, i) => {
        const prev = points[Math.max(0, i - 1)] as Vec3;
        const next = points[Math.min(n - 1, i + 1)] as Vec3;
        return normalize(sub(next, prev));
    });
    const t0 = tangents[0] as Vec3;
    let normal = normalize(projectPerp([0, 0, 1], t0));
    if (length(normal) < 1e-9) normal = normalize(projectPerp([0, 1, 0], t0));
    const samples: Sample[] = [];
    samples.push({ point: points[0] as Vec3, tangent: t0, normal, binormal: cross(t0, normal) });
    for (let i = 1; i < n; i += 1) {
        const prev = tangents[i - 1] as Vec3;
        const cur = tangents[i] as Vec3;
        const rotated = minimalRotate(normal, prev, cur);
        normal = normalize(projectPerp(rotated, cur));
        samples.push({
            point: points[i] as Vec3,
            tangent: cur,
            normal,
            binormal: cross(cur, normal),
        });
    }
    return samples;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { points?: Vec3[] } | null) ?? {};
    const points: Vec3[] = (task.points ?? HELIX).map((p) => [p[0], p[1], p[2]] as Vec3);
    if (points.length === 0) {
        yield {
            stepNumber: 0,
            entities: [],
            edges: [],
            description: "No points – nothing to transport.",
            codeLineNumber: 0,
            layout: "point",
            meta: {},
        };
        return;
    }
    const samples = buildSamples(points);
    let step = 0;
    let normalTurn = 0;

    const frame = (
        description: string,
        line: number,
        current: number | null,
        stage: "tangent" | "rotate" | "normalize" | "binormal" | "record" | null,
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        const edges: VisualEdge[] = [];
        samples.forEach((s, i) => {
            const [x, y] = project(s.point);
            let state: VisualEntity["state"] = "idle";
            if (current !== null) {
                if (i === current) state = "active";
                else if (i < current) state = "sorted";
            }
            entities.push({
                id: `p-${i}`,
                type: "node",
                label: String(i),
                value: [s.point[0], s.point[1], s.point[2]],
                state,
                x,
                y,
                width: 0,
                height: 0,
                metadata: {
                    x: s.point[0],
                    y: s.point[1],
                    z: s.point[2],
                    tx: s.tangent[0],
                    ty: s.tangent[1],
                    tz: s.tangent[2],
                    nx: s.normal[0],
                    ny: s.normal[1],
                    nz: s.normal[2],
                    bx: s.binormal[0],
                    by: s.binormal[1],
                    bz: s.binormal[2],
                },
            });
            if (i > 0) {
                edges.push({
                    id: `curve-${i - 1}-${i}`,
                    sourceId: `p-${i - 1}`,
                    targetId: `p-${i}`,
                    label: "",
                    state: current !== null && i <= current ? "sorted" : "idle",
                    directed: false,
                });
            }
        });
        if (current !== null && stage !== null) {
            const s = samples[current] as Sample;
            const tips: Array<[string, Vec3, string, boolean]> = [
                ["t", s.tangent, "tangent", stage === "tangent" || stage === "record"],
                [
                    "n",
                    s.normal,
                    "normal",
                    stage === "rotate" || stage === "normalize" || stage === "record",
                ],
                ["b", s.binormal, "binormal", stage === "binormal" || stage === "record"],
            ];
            for (const [id, dir, label, shown] of tips) {
                if (!shown) continue;
                const tip = add(s.point, scale(dir, FRAME_SCALE));
                const [tx, ty] = project(tip);
                entities.push({
                    id: `${id}-${current}`,
                    type: "node",
                    label,
                    value: [tip[0], tip[1], tip[2]],
                    state: "highlight",
                    x: tx,
                    y: ty,
                    width: 0,
                    height: 0,
                    metadata: { dx: dir[0], dy: dir[1], dz: dir[2] },
                });
                edges.push({
                    id: `axis-${id}-${current}`,
                    sourceId: `p-${current}`,
                    targetId: `${id}-${current}`,
                    label,
                    state: "path",
                    directed: true,
                });
            }
        }
        return {
            stepNumber: step++,
            entities,
            edges,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                samples: samples.length,
                current: current ?? -1,
                normalTurn,
            },
        };
    };

    yield frame("Start with the first tangent and an initial normal.", 0, 0, "record");
    for (let i = 1; i < samples.length; i += 1) {
        const s = samples[i] as Sample;
        const prev = samples[i - 1] as Sample;
        normalTurn += angleBetween(prev.normal, s.normal);
        if (i <= 2) {
            yield frame("Take the new tangent at this sample.", 1, i, "tangent");
            yield frame("Rotate the previous normal by the minimal rotation.", 2, i, "rotate");
            yield frame(
                "Project it onto the plane perpendicular to the tangent.",
                3,
                i,
                "normalize",
            );
            yield frame("Normalize it to get the new normal.", 4, i, "normalize");
            yield frame(
                "Set the binormal to tangent × normal and record the frame.",
                5,
                i,
                "record",
            );
        } else {
            yield frame(
                "Record the frame: the normal turned exactly as far as the tangent.",
                5,
                i,
                "record",
            );
        }
    }
    yield frame("Done: the frame has no unnecessary twist.", 6, null, null);
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Imagine walking along a curve while holding a rod perpendicular to your direction. At every step you turn the rod by the smallest rotation that keeps it perpendicular to the new direction. The rod never spins around the path on its own, so the frame you carry is free of the sudden flips that a Frenet frame shows at inflections.",
        invariants: [
            "The tangent, normal, and binormal stay mutually perpendicular and unit length.",
            "The angle between consecutive normals equals the angle between consecutive tangents.",
            "The normal always lies in the plane perpendicular to the tangent.",
            "For a planar curve the binormal stays constant.",
        ],
        correctness:
            "Each step applies the unique minimal rotation taking one tangent to the next, then removes any numerical component along the tangent. That rotation preserves the angle between the normal and the tangent, so the normal remains perpendicular after projection. Because the minimal rotation introduces no rotation about the tangent, the accumulated twist is zero. Repeating the step propagates an orthonormal right-handed frame along the whole curve.",
        complexityRationale:
            "Every sample is visited once and each vector operation is constant time, so building the frame is O(n). Storing one frame per sample is O(n) space.",
        uses: [
            "Sweeping a profile along a 3D path to build tubes and ribbons",
            "Camera paths that should not roll unexpectedly",
            "Hair and fiber animation",
            "Robot end-effector orientation along a trajectory",
        ],
        references: [
            "Hanson and Ma, Parallel Transport Approach to Curve Framing, Indiana University technical report (1995)",
            "Bishop, There is more than one way to frame a curve, American Mathematical Monthly 82 (1975)",
        ],
        workedExample:
            "On a flat circle the tangent turns steadily while staying in the plane. The minimal rotation keeps the normal in the same plane, so the binormal never moves. On a helix the tangent tilts up and down, but the normal still turns by exactly the same angle as the tangent at each step, which is what distinguishes this frame from the torsion-driven Frenet frame.",
    },
    id: "parallel-transport-frame",
    name: "Parallel Transport Frame",
    category: "geometry",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { points: HELIX },
    visualType: "graph",
    run,
    pseudocode: [
        "start with the first tangent and an initial normal",
        "for each later sample, take the new tangent",
        "rotate the previous normal by the minimal rotation",
        "project it onto the plane perpendicular to the tangent",
        "normalize it to get the new normal",
        "set the binormal to tangent × normal and record the frame",
        "done: the frame has no unnecessary twist",
    ],
};

export default module;
