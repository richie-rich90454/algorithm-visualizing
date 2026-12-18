/**
 * p3p-pose-estimation.ts – Recover a camera pose from three point rays.
 *
 * Each world point lies somewhere along its camera ray, at an unknown depth.
 * The three pairwise distances of the world triangle are known, so the law of
 * cosines gives three quadratic equations in the three depths. Solving them
 * yields up to four candidate triangles; aligning each candidate to the world
 * triangle gives a pose, and the pose whose reprojection matches the rays is
 * the answer. Three points are the minimum needed for a finite pose.
 *
 * Time O(seeds · iterations + n²), Space O(1) beyond the small system.
 */
import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Vec3 = [number, number, number];
type Mat3 = [Vec3, Vec3, Vec3];

interface DepthSolution {
    depths: Vec3;
    residual: number;
}

interface PoseSolution extends DepthSolution {
    rotation: Mat3;
    translation: Vec3;
    reprojection: number;
}

const WORLD: Vec3[] = [
    [-2, 0, 0],
    [2, 0, 1],
    [0, 1.5, -1],
];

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

function norm(a: Vec3): number {
    return Math.hypot(a[0], a[1], a[2]);
}

function normalize(a: Vec3): Vec3 {
    const n = norm(a);
    return n < 1e-12 ? [0, 0, 0] : scale(a, 1 / n);
}

function matVec(m: Mat3, v: Vec3): Vec3 {
    return [dot(m[0], v), dot(m[1], v), dot(m[2], v)];
}

function matMul(a: Mat3, b: Mat3): Mat3 {
    const bt: Mat3 = [
        [b[0][0], b[1][0], b[2][0]],
        [b[0][1], b[1][1], b[2][1]],
        [b[0][2], b[1][2], b[2][2]],
    ];
    return [
        [dot(a[0], bt[0]), dot(a[0], bt[1]), dot(a[0], bt[2])],
        [dot(a[1], bt[0]), dot(a[1], bt[1]), dot(a[1], bt[2])],
        [dot(a[2], bt[0]), dot(a[2], bt[1]), dot(a[2], bt[2])],
    ];
}

function rotX(t: number): Mat3 {
    const c = Math.cos(t);
    const s = Math.sin(t);
    return [
        [1, 0, 0],
        [0, c, -s],
        [0, s, c],
    ];
}

function rotY(t: number): Mat3 {
    const c = Math.cos(t);
    const s = Math.sin(t);
    return [
        [c, 0, s],
        [0, 1, 0],
        [-s, 0, c],
    ];
}

function rotZ(t: number): Mat3 {
    const c = Math.cos(t);
    const s = Math.sin(t);
    return [
        [c, -s, 0],
        [s, c, 0],
        [0, 0, 1],
    ];
}

const DEG = Math.PI / 180;
const DEFAULT_ROTATION: Mat3 = matMul(matMul(rotZ(20 * DEG), rotY(-10 * DEG)), rotX(5 * DEG));
const DEFAULT_TRANSLATION: Vec3 = [0.3, -0.2, 6];

const DEFAULT_BEARINGS: Vec3[] = WORLD.map((p) =>
    normalize(add(matVec(DEFAULT_ROTATION, p), DEFAULT_TRANSLATION)),
);

function solve3(m: number[][], rhs: number[]): number[] | null {
    const a = m.map((row, i) => [...row, rhs[i] as number]);
    for (let col = 0; col < 3; col += 1) {
        let pivot = col;
        for (let row = col + 1; row < 3; row += 1) {
            if (Math.abs(a[row]?.[col] ?? 0) > Math.abs(a[pivot]?.[col] ?? 0)) pivot = row;
        }
        if (Math.abs(a[pivot]?.[col] ?? 0) < 1e-14) return null;
        [a[col], a[pivot]] = [a[pivot] as number[], a[col] as number[]];
        const pv = a[col]?.[col] as number;
        for (let j = col; j < 4; j += 1) a[col]![j] = (a[col]?.[j] as number) / pv;
        for (let row = 0; row < 3; row += 1) {
            if (row === col) continue;
            const f = a[row]?.[col] as number;
            for (let j = col; j < 4; j += 1) {
                a[row]![j] = (a[row]?.[j] as number) - f * (a[col]?.[j] as number);
            }
        }
    }
    return [a[0]?.[3] as number, a[1]?.[3] as number, a[2]?.[3] as number];
}

function equations(
    s: Vec3,
    cosA: number,
    cosB: number,
    cosC: number,
    a2: number,
    b2: number,
    c2: number,
): Vec3 {
    return [
        s[1] * s[1] + s[2] * s[2] - 2 * s[1] * s[2] * cosA - a2,
        s[0] * s[0] + s[2] * s[2] - 2 * s[0] * s[2] * cosB - b2,
        s[0] * s[0] + s[1] * s[1] - 2 * s[0] * s[1] * cosC - c2,
    ];
}

function jacobian(s: Vec3, cosA: number, cosB: number, cosC: number): number[][] {
    return [
        [0, 2 * s[1] - 2 * s[2] * cosA, 2 * s[2] - 2 * s[1] * cosA],
        [2 * s[0] - 2 * s[2] * cosB, 0, 2 * s[2] - 2 * s[0] * cosB],
        [2 * s[0] - 2 * s[1] * cosC, 2 * s[1] - 2 * s[0] * cosC, 0],
    ];
}

function basis(p0: Vec3, p1: Vec3, p2: Vec3): Mat3 {
    const e1 = normalize(sub(p1, p0));
    const e2raw = sub(sub(p2, p0), scale(e1, dot(sub(p2, p0), e1)));
    const e2 = normalize(e2raw);
    const e3 = cross(e1, e2);
    return [
        [e1[0], e2[0], e3[0]],
        [e1[1], e2[1], e3[1]],
        [e1[2], e2[2], e3[2]],
    ];
}

function align(from: Vec3[], to: Vec3[]): { rotation: Mat3; translation: Vec3 } {
    const f = basis(from[0] as Vec3, from[1] as Vec3, from[2] as Vec3);
    const e = basis(to[0] as Vec3, to[1] as Vec3, to[2] as Vec3);
    const ft: Mat3 = [
        [f[0][0], f[1][0], f[2][0]],
        [f[0][1], f[1][1], f[2][1]],
        [f[0][2], f[1][2], f[2][2]],
    ];
    const rotation = matMul(e, ft);
    const cf = scale(add(add(from[0] as Vec3, from[1] as Vec3), from[2] as Vec3), 1 / 3);
    const ce = scale(add(add(to[0] as Vec3, to[1] as Vec3), to[2] as Vec3), 1 / 3);
    return { rotation, translation: sub(ce, matVec(rotation, cf)) };
}

function project(p: Vec3): [number, number] {
    return [(p[0] + 0.45 * p[2]) * 18, (p[1] + 0.35 * p[2]) * 18];
}

function solveDepths(
    bearings: Vec3[],
    world: Vec3[],
    recordPath: Array<{ depths: Vec3; residual: number }>,
): DepthSolution[] {
    const a = norm(sub(world[1] as Vec3, world[2] as Vec3));
    const b = norm(sub(world[0] as Vec3, world[2] as Vec3));
    const c = norm(sub(world[0] as Vec3, world[1] as Vec3));
    const cosA = dot(bearings[1] as Vec3, bearings[2] as Vec3);
    const cosB = dot(bearings[0] as Vec3, bearings[2] as Vec3);
    const cosC = dot(bearings[0] as Vec3, bearings[1] as Vec3);
    const a2 = a * a;
    const b2 = b * b;
    const c2 = c * c;
    const d = Math.max(a, b, c);
    const solutions: DepthSolution[] = [];
    let pathRecorded = false;
    for (const sa of [0.5, 1, 1.5]) {
        for (const sb of [0.5, 1, 1.5]) {
            for (const sc of [0.5, 1, 1.5]) {
                let s: Vec3 = [sa * d, sb * d, sc * d];
                const path: Array<{ depths: Vec3; residual: number }> = [];
                for (let iter = 0; iter < 80; iter += 1) {
                    const f = equations(s, cosA, cosB, cosC, a2, b2, c2);
                    const residual = norm(f);
                    path.push({ depths: [s[0], s[1], s[2]], residual });
                    if (residual < 1e-14) break;
                    const delta = solve3(jacobian(s, cosA, cosB, cosC), [-f[0], -f[1], -f[2]]);
                    if (delta === null) break;
                    s = [
                        s[0] + (delta[0] as number),
                        s[1] + (delta[1] as number),
                        s[2] + (delta[2] as number),
                    ];
                }
                const finalResidual = norm(equations(s, cosA, cosB, cosC, a2, b2, c2));
                if (finalResidual < 1e-10 && s.every((v) => v > 1e-9)) {
                    if (!solutions.some((o) => norm(sub(o.depths, s)) < 1e-6)) {
                        solutions.push({ depths: [s[0], s[1], s[2]], residual: finalResidual });
                    }
                    if (!pathRecorded) {
                        recordPath.push(...path);
                        pathRecorded = true;
                    }
                }
            }
        }
    }
    return solutions;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { world?: Vec3[]; bearings?: Vec3[] } | null) ?? {};
    const world: Vec3[] = (task.world ?? WORLD).map((p) => [p[0], p[1], p[2]] as Vec3);
    const bearings: Vec3[] = (task.bearings ?? DEFAULT_BEARINGS).map((p) =>
        normalize([p[0], p[1], p[2]] as Vec3),
    );
    if (world.length < 3 || bearings.length < 3) {
        yield {
            stepNumber: 0,
            entities: [],
            edges: [],
            description: "Need three world points and three bearings – not enough data.",
            codeLineNumber: 0,
            layout: "point",
            meta: { world: world.length, bearings: bearings.length },
        };
        return;
    }
    const path: Array<{ depths: Vec3; residual: number }> = [];
    const depthSolutions = solveDepths(bearings, world, path);
    const accepted: PoseSolution[] = [];
    for (const sol of depthSolutions) {
        const cameraPoints = bearings.map((u, i) => scale(u, sol.depths[i] as number));
        const { rotation, translation } = align(world, cameraPoints);
        let reprojection = 0;
        for (let i = 0; i < 3; i += 1) {
            const q = add(matVec(rotation, world[i] as Vec3), translation);
            const expected = normalize(q);
            reprojection = Math.max(reprojection, norm(sub(expected, bearings[i] as Vec3)));
        }
        if (reprojection < 1e-6) accepted.push({ ...sol, rotation, translation, reprojection });
    }
    accepted.sort((x, y) => x.reprojection - y.reprojection);
    const best = accepted[0];
    let step = 0;

    const frame = (
        description: string,
        line: number,
        options: {
            pose?: PoseSolution;
            depths?: Vec3;
            pair?: [number, number];
            pathIndex?: number;
        } = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        const edges: VisualEdge[] = [];
        const origin: Vec3 = [0, 0, 0];
        const [ox, oy] = project(origin);
        entities.push({
            id: "origin",
            type: "node",
            label: "O",
            value: origin,
            state: "pivot",
            x: ox,
            y: oy,
            width: 0,
            height: 0,
            metadata: { x: 0, y: 0, z: 0 },
        });
        world.forEach((p, i) => {
            const [x, y] = project(p);
            entities.push({
                id: `w-${i}`,
                type: "node",
                label: `P${i}`,
                value: p,
                state: options.pair?.includes(i) ? "active" : "idle",
                x,
                y,
                width: 0,
                height: 0,
                metadata: { x: p[0], y: p[1], z: p[2] },
            });
            edges.push({
                id: `ray-${i}`,
                sourceId: "origin",
                targetId: `w-${i}`,
                label: "",
                state: "idle",
                directed: true,
            });
        });
        if (options.pair) {
            edges.push({
                id: `pair-${options.pair[0]}-${options.pair[1]}`,
                sourceId: `w-${options.pair[0]}`,
                targetId: `w-${options.pair[1]}`,
                label: "",
                state: "highlight",
                directed: false,
            });
        }
        const shownDepths = options.depths ?? options.pose?.depths;
        if (shownDepths) {
            const cameraPoints = bearings.map((u, i) => scale(u, shownDepths[i] as number));
            cameraPoints.forEach((q, i) => {
                const [x, y] = project(q);
                entities.push({
                    id: `c-${i}`,
                    type: "node",
                    label: `Q${i}`,
                    value: q,
                    state: "sorted",
                    x,
                    y,
                    width: 0,
                    height: 0,
                    metadata: { x: q[0], y: q[1], z: q[2], depth: shownDepths[i] as number },
                });
            });
            for (let i = 0; i < 3; i += 1) {
                edges.push({
                    id: `tri-${i}`,
                    sourceId: `c-${i}`,
                    targetId: `c-${(i + 1) % 3}`,
                    label: "",
                    state: "path",
                    directed: false,
                });
            }
        }
        if (options.pathIndex !== undefined) {
            path.slice(0, options.pathIndex + 1).forEach((entry, k) => {
                entry.depths.forEach((d, i) => {
                    entities.push({
                        id: `bar-${k}-${i}`,
                        type: "bar",
                        label: d.toFixed(1),
                        value: d,
                        state: k === options.pathIndex ? "active" : "idle",
                        x: i * 18,
                        y: -40,
                        width: 12,
                        height: Math.max(1, d * 8),
                        metadata: { iteration: k, depth: i, value: d },
                    });
                });
            });
        }
        const rotation = options.pose?.rotation;
        const translation = options.pose?.translation;
        return {
            stepNumber: step++,
            entities,
            edges,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                solutions: depthSolutions.length,
                accepted: accepted.length,
                bestReprojection: best ? best.reprojection : -1,
                bestRotation: rotation
                    ? [
                          rotation[0][0],
                          rotation[0][1],
                          rotation[0][2],
                          rotation[1][0],
                          rotation[1][1],
                          rotation[1][2],
                          rotation[2][0],
                          rotation[2][1],
                          rotation[2][2],
                      ]
                    : [],
                bestTranslation: translation
                    ? [translation[0], translation[1], translation[2]]
                    : [],
                bestDepths: best ? [best.depths[0], best.depths[1], best.depths[2]] : [],
            },
        };
    };

    yield frame("Start with three 3D points and three camera rays.", 0);
    for (const pair of [
        [0, 1],
        [1, 2],
        [0, 2],
    ] as Array<[number, number]>) {
        const d = norm(sub(world[pair[0]] as Vec3, world[pair[1]] as Vec3));
        yield frame(
            `Squared distance |P${pair[0]}P${pair[1]}|² = ${(d * d).toFixed(3)} becomes one equation.`,
            1,
            { pair },
        );
    }
    const stride = Math.max(1, Math.ceil(path.length / 5));
    for (let k = 0; k < path.length; k += stride) {
        const entry = path[k] as { depths: Vec3; residual: number };
        yield frame(`Newton step ${k}: residual ${entry.residual.toExponential(2)}.`, 2, {
            pathIndex: k,
        });
    }
    if (path.length === 0) yield frame("Newton did not converge from any seed.", 2);
    for (let i = 0; i < depthSolutions.length; i += 1) {
        const sol = depthSolutions[i] as DepthSolution;
        yield frame(
            `Positive depth solution ${i + 1}: (${sol.depths.map((d) => d.toFixed(2)).join(", ")}).`,
            3,
            { depths: sol.depths },
        );
    }
    for (let i = 0; i < accepted.length; i += 1) {
        const sol = accepted[i] as PoseSolution;
        yield frame(
            `Align candidate ${i + 1} to the world triangle: rotation trace ${(sol.rotation[0][0] + sol.rotation[1][1] + sol.rotation[2][2]).toFixed(3)}.`,
            4,
            { pose: sol },
        );
    }
    if (best) {
        yield frame(
            `Reprojection error ${best.reprojection.toExponential(2)}: every world point lands on its ray.`,
            5,
            { pose: best },
        );
    } else {
        yield frame("No candidate pose reproduces the three rays.", 5);
    }
    yield frame(
        "Done: the pose reprojects the points onto their bearings.",
        6,
        best ? { pose: best } : {},
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A camera sees a 3D point somewhere along a ray. With three points you know the shape of their triangle, so you only need to slide the three points along their rays until the triangle has the right side lengths. Each way of doing that is a possible pose; checking which one lines the points up with the rays picks the right one.",
        invariants: [
            "Every depth is positive, so points stay in front of the camera.",
            "The camera triangle is congruent to the world triangle.",
            "The recovered rotation is orthonormal with determinant +1.",
            "The reprojection of each world point is parallel to its bearing.",
        ],
        correctness:
            "The law of cosines is exactly the statement that the camera triangle has the same side lengths as the world triangle. Newton's method finds every positive root of that system from a grid of seeds. For each root the two triangles are congruent, so a rigid alignment exists; constructing orthonormal bases on both triangles gives the rotation, and the centroids give the translation. A candidate is accepted only if transforming the world points and normalizing reproduces the measured bearings, which rules out mirrored or spurious roots.",
        complexityRationale:
            "There are a constant number of seeds and iterations, each solving a fixed 3×3 system, so the depth search is constant time. Aligning and checking each candidate is also constant time. The frames store a fixed amount of data, so the extra space is constant.",
        uses: [
            "Camera pose initialization for structure from motion",
            "Augmented reality tracking from three landmarks",
            "Robot localization from known beacons",
            "Teaching the minimal pose problem in computer vision",
        ],
        references: [
            "Grunert, Das Kreiselproblem: Lösung und Anwendungen, 1841 (Grunert's quartic formulation)",
            "Haralick et al., Review and Analysis of Solutions of the Three Point Perspective Pose Estimation Problem, IJCV 13 (1994)",
            "Fischler and Bolles, Random Sample Consensus, Communications of the ACM 24 (1981)",
        ],
        workedExample:
            "Put three world points in a plane and a camera six units away looking at them. The pairwise distances are fixed. Trying a small depth for all three points makes the camera triangle too small; trying a large depth makes it too large. Newton adjusts the depths until the triangle matches, and the alignment step then reports the camera pose that sends each point back along its measured ray.",
    },
    id: "p3p-pose-estimation",
    name: "P3P Pose Estimation",
    category: "geometry",
    complexity: { time: "O(1)", space: "O(1)" },
    defaultInput: { world: WORLD, bearings: DEFAULT_BEARINGS },
    visualType: "graph",
    run,
    pseudocode: [
        "start with three 3D points and three camera rays",
        "write the squared-distance equations for the three point pairs",
        "solve for the three depths with Newton's method",
        "keep only positive depth solutions",
        "align the camera triangle to the world triangle",
        "check that each world point projects onto its ray",
        "done: the pose reprojects the points onto their bearings",
    ],
};

export default module;
