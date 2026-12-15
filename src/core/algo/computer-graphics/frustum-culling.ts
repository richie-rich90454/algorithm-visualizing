/**
 * frustum-culling.ts - View Frustum Culling
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Before drawing an object, a renderer rejects it if it lies entirely outside
 * the camera's view volume. The frustum is the intersection of six half-spaces
 * (near, far, left, right, bottom, top), each stored as an inward plane
 * n · p + d >= 0. For an axis-aligned bounding box and a plane, the corner that
 * maximizes n · p is the "positive vertex": if even it is outside, every corner
 * is outside and the box is culled. If the opposite "negative vertex" is
 * outside while the positive one is inside, the box straddles the plane and is
 * only partially visible.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(B * P) for B boxes and P = 6 planes
 *   Space: O(B * P) for the per-box, per-plane decisions
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One grid cell per (box, plane); rows are boxes, columns are planes.
 *   - The plane being tested is YELLOW (comparing).
 *   - A rejecting plane is RED (error); a straddled plane is PINK (highlight);
 *     a passed plane is BLUE (visited).
 *   - meta carries each box's final classification.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Vec3 {
    x: number;
    y: number;
    z: number;
}

interface Plane {
    name: string;
    n: Vec3;
    d: number;
}

interface Box {
    name: string;
    min: Vec3;
    max: Vec3;
}

const DEFAULT_PARAMS = { fov: 60, aspect: 1, near: 1, far: 5 };

const DEFAULT_BOXES: Box[] = [
    { name: "center", min: { x: -0.5, y: -0.5, z: 2 }, max: { x: 0.5, y: 0.5, z: 3 } },
    { name: "left-out", min: { x: -8, y: -1, z: 2 }, max: { x: -6, y: 1, z: 4 } },
    { name: "straddle", min: { x: 1.5, y: -0.5, z: 2 }, max: { x: 3, y: 0.5, z: 3 } },
    { name: "behind", min: { x: -1, y: -1, z: -4 }, max: { x: 1, y: 1, z: -2 } },
    { name: "far-out", min: { x: -1, y: -1, z: 8 }, max: { x: 1, y: 1, z: 10 } },
];

function normalizeVec(n: Vec3): Vec3 {
    const length = Math.hypot(n.x, n.y, n.z) || 1;
    return { x: n.x / length, y: n.y / length, z: n.z / length };
}

function buildPlanes(fov: number, aspect: number, near: number, far: number): Plane[] {
    const t = Math.tan((fov * Math.PI) / 360);
    const th = t * aspect;
    return [
        { name: "near", n: normalizeVec({ x: 0, y: 0, z: 1 }), d: -near },
        { name: "far", n: normalizeVec({ x: 0, y: 0, z: -1 }), d: far },
        { name: "left", n: normalizeVec({ x: 1, y: 0, z: th }), d: 0 },
        { name: "right", n: normalizeVec({ x: -1, y: 0, z: th }), d: 0 },
        { name: "bottom", n: normalizeVec({ x: 0, y: 1, z: t }), d: 0 },
        { name: "top", n: normalizeVec({ x: 0, y: -1, z: t }), d: 0 },
    ];
}

function normalize(input: unknown): { params: typeof DEFAULT_PARAMS; boxes: Box[] } {
    const task = (input as { params?: unknown; boxes?: unknown } | null) ?? {};
    const rawParams = (task.params as Partial<typeof DEFAULT_PARAMS> | undefined) ?? {};
    const pick = (value: unknown, fallback: number, min: number): number =>
        Number.isFinite(value) ? Math.max(min, Number(value)) : fallback;
    const params = {
        fov: Math.min(179, pick(rawParams.fov, DEFAULT_PARAMS.fov, 1)),
        aspect: pick(rawParams.aspect, DEFAULT_PARAMS.aspect, 0.01),
        near: pick(rawParams.near, DEFAULT_PARAMS.near, 0.01),
        far: pick(rawParams.far, DEFAULT_PARAMS.far, 0.02),
    };
    if (params.far <= params.near) params.far = params.near + 0.01;

    const boxes: Box[] = [];
    if (Array.isArray(task.boxes)) {
        for (const entry of task.boxes) {
            if (!entry || typeof entry !== "object") continue;
            const box = entry as { name?: unknown; min?: Partial<Vec3>; max?: Partial<Vec3> };
            const num = (value: unknown, fallback: number): number => (Number.isFinite(value) ? Number(value) : fallback);
            const min = {
                x: num(box.min?.x, 0),
                y: num(box.min?.y, 0),
                z: num(box.min?.z, 0),
            };
            const max = {
                x: Math.max(min.x, num(box.max?.x, min.x + 1)),
                y: Math.max(min.y, num(box.max?.y, min.y + 1)),
                z: Math.max(min.z, num(box.max?.z, min.z + 1)),
            };
            boxes.push({
                name: typeof box.name === "string" && box.name.length > 0 ? box.name : `box${boxes.length}`,
                min,
                max,
            });
            if (boxes.length >= 8) break;
        }
    }
    return { params, boxes: boxes.length > 0 ? boxes : DEFAULT_BOXES.map((box) => ({ ...box, min: { ...box.min }, max: { ...box.max } })) };
}

function positiveVertex(plane: Plane, box: Box): Vec3 {
    return {
        x: plane.n.x >= 0 ? box.max.x : box.min.x,
        y: plane.n.y >= 0 ? box.max.y : box.min.y,
        z: plane.n.z >= 0 ? box.max.z : box.min.z,
    };
}

function negativeVertex(plane: Plane, box: Box): Vec3 {
    return {
        x: plane.n.x >= 0 ? box.min.x : box.max.x,
        y: plane.n.y >= 0 ? box.min.y : box.max.y,
        z: plane.n.z >= 0 ? box.min.z : box.max.z,
    };
}

const signedDistance = (plane: Plane, point: Vec3): number =>
    plane.n.x * point.x + plane.n.y * point.y + plane.n.z * point.z + plane.d;

const round4 = (value: number): number => Number(value.toFixed(4));

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { params, boxes } = normalize(input);
    const planes: Plane[] = buildPlanes(params.fov, params.aspect, params.near, params.far);
    const classes: string[] = boxes.map(() => "pending");
    const decisions: string[][] = boxes.map(() => planes.map(() => "-"));
    let activeBox = -1;
    let activePlane = -1;
    let step = 0;

    const frame = (description: string, line: number, extra: Record<string, MetaValue> = {}): VisualFrame => {
        const entities: VisualEntity[] = [];
        boxes.forEach((box, row) => {
            planes.forEach((plane, col) => {
                const decision = decisions[row]?.[col] ?? "-";
                let state: EntityState = "idle";
                if (row === activeBox && col === activePlane) state = "comparing";
                else if (decision === "reject") state = "error";
                else if (decision === "straddle") state = "highlight";
                else if (decision === "pass") state = "visited";
                entities.push({
                    id: `cell-${box.name}-${plane.name}`,
                    type: "cell",
                    label: decision,
                    value: decision,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row, col, box: box.name, plane: plane.name },
                });
            });
        });
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                rows: boxes.length,
                cols: planes.length,
                planes: planes.map((plane) => plane.name),
                classes: [...classes],
                culled: classes.filter((value) => value === "outside").length,
                kept: classes.filter((value) => value !== "outside" && value !== "pending").length,
                ...extra,
            },
        };
    };

    yield frame(`Read ${boxes.length} box(es) and a ${params.fov}° frustum with near ${params.near}, far ${params.far}.`, 0);

    yield frame(`Built ${planes.length} inward planes: ${planes.map((plane) => plane.name).join(", ")}.`, 1, {
        planes: planes.map((plane) => plane.name),
    });

    for (let row = 0; row < boxes.length; row += 1) {
        const box = boxes[row] as Box;
        activeBox = row;
        let rejected = false;
        let straddled = false;
        for (let col = 0; col < planes.length; col += 1) {
            const plane = planes[col] as Plane;
            activePlane = col;
            const positive = positiveVertex(plane, box);
            yield frame(
                `${box.name} versus ${plane.name}: positive vertex (${round4(positive.x)}, ${round4(positive.y)}, ${round4(positive.z)}).`,
                2,
                { box: box.name, plane: plane.name, vertex: round4(signedDistance(plane, positive)) },
            );

            const positiveDistance = signedDistance(plane, positive);
            if (positiveDistance < 0) {
                decisions[row]![col] = "reject";
                rejected = true;
                yield frame(
                    `${box.name} is entirely outside the ${plane.name} plane (distance ${round4(positiveDistance)}), so cull it.`,
                    3,
                    { box: box.name, plane: plane.name, distance: round4(positiveDistance) },
                );
                break;
            }

            const negative = negativeVertex(plane, box);
            const negativeDistance = signedDistance(plane, negative);
            if (negativeDistance < 0) {
                decisions[row]![col] = "straddle";
                straddled = true;
                yield frame(
                    `${box.name} straddles ${plane.name}: negative vertex distance ${round4(negativeDistance)} < 0, keep it as partially visible.`,
                    4,
                    { box: box.name, plane: plane.name, distance: round4(negativeDistance) },
                );
            } else {
                decisions[row]![col] = "pass";
                yield frame(`${box.name} is fully inside ${plane.name} (distance ${round4(negativeDistance)}).`, 5, {
                    box: box.name,
                    plane: plane.name,
                    distance: round4(negativeDistance),
                });
            }
        }
        classes[row] = rejected ? "outside" : straddled ? "intersect" : "inside";
        yield frame(`${box.name}: ${classes[row]}.`, rejected ? 3 : straddled ? 4 : 5, { box: box.name, classification: classes[row] });
    }

    activeBox = -1;
    activePlane = -1;
    yield frame(
        `Done: ${classes.filter((value) => value === "outside").length} culled, ${classes.filter((value) => value === "inside").length} fully inside, ${classes.filter((value) => value === "intersect").length} intersecting.`,
        6,
        { classes: [...classes] },
    );
}

const module: AlgorithmModule = {
    id: "frustum-culling",
    name: "View Frustum Culling",
    category: "computer-graphics",
    complexity: { time: "O(B · P)", space: "O(B · P)" },
    defaultInput: { params: DEFAULT_PARAMS, boxes: DEFAULT_BOXES },
    visualType: "grid",
    run,
    pseudocode: [
        "read the frustum parameters and the axis-aligned boxes",
        "build six inward-facing planes: near, far, left, right, bottom, top",
        "for each box, choose the positive vertex for each plane",
        "if the positive vertex is outside a plane, cull the box",
        "else if the negative vertex is outside any plane, the box is partially visible",
        "else the box is fully inside",
        "done: report each box as inside, intersecting, or culled",
    ],
    education: {
        intuition:
            "A camera sees only a wedge of space, and an object entirely outside that wedge can be skipped before any geometry is transformed. Each face of the wedge is a half-space, and a box is easy to test against a half-space: among its eight corners, the one furthest along the plane normal decides. If that best corner is still behind the plane, all eight are, and the box is rejected; if only the worst corner is behind, the box crosses the plane and must be kept.",
        invariants: [
            "The positive vertex maximizes the signed distance among the box corners for that plane.",
            "The negative vertex minimizes it.",
            "A box rejected by any plane is disjoint from the frustum, which is the intersection of all half-spaces.",
            "A box whose positive vertex is inside every plane may still be empty of interest, but it is never wrongly culled.",
        ],
        correctness:
            "For one plane, the signed distance is a linear function on the box, so its maximum over the eight corners is attained at the positive vertex and its minimum at the negative vertex. If the maximum is negative, every corner is outside and the box misses that half-space, hence misses the frustum. If the maximum is nonnegative the box touches or crosses the plane and must not be rejected, which is exactly the conservative rule the algorithm applies. A box is classified fully inside only when the minimum is nonnegative for every plane, meaning all corners satisfy all half-spaces. The test checks each classification against an exhaustive corner-by-corner evaluation, an independent specification of the same predicate.",
        complexityRationale:
            "Each box is tested against at most six planes, and each test is a constant number of dot products, so the work is proportional to the number of boxes times the number of planes. The decision table and the frames each hold one entry per box-plane pair.",
        uses: [
            "Rejecting objects before vertex shading in real-time renderers",
            "Broad-phase pruning in scene graphs and spatial indexes",
            "Terrain and vegetation chunk selection",
            "Collision and picking queries restricted to the view volume",
        ],
        references: [
            "T. Akenine-Möller, E. Haines, N. Hoffman, Real-Time Rendering, Chapter 22",
            "J. Blinn, 'A Trip Down the Graphics Pipeline', IEEE Computer Graphics and Applications, 1990",
            "I. Assarsson and T. Möller, 'Optimized view frustum culling algorithms for bounding boxes', Journal of Graphics Tools, 2000",
        ],
        workedExample:
            "With a 60° frustum, near 1, far 5: the center box spanning z from 2 to 3 passes every plane and is fully inside. The left-out box around x = -7 fails the left plane because its positive vertex is still at x less than the plane boundary, so it is culled by the first rejecting plane. The straddle box at x from 1.5 to 3 has its positive vertex inside the right plane but its negative vertex outside, so it is classified as intersecting and kept.",
    },
};

export default module;
