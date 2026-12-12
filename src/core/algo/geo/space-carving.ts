/**
 * space-carving.ts - Visual Hull by Space Carving.
 *
 * A voxel volume starts fully occupied. For every camera view, any voxel whose
 * projection falls outside the object's silhouette is removed, because no
 * point of the real object could project there. What survives all views is the
 * visual hull, the largest shape consistent with every silhouette.
 *
 * The object here is a union of spheres, so a ray hits it exactly when its
 * distance to some sphere center is at most that sphere's radius.
 *
 * Time O(V * views * spheres), space O(N^3).
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Vec = [number, number, number];
type Sphere = { center: Vec; radius: number };

const DEFAULT_SIZE = 5;
const DEFAULT_VIEWS = [0, 45, 90, 135];
const DEFAULT_SPHERES: Sphere[] = [
    { center: [-0.7, 0, 0], radius: 1.5 },
    { center: [0.8, 0.2, 0], radius: 1.1 },
];

function clampInt(value: unknown, fallback: number, lo: number, hi: number): number {
    const n = Number(value);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(lo, Math.min(hi, Math.floor(n)));
}

function dot(a: Vec, b: Vec): number {
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

/** True when the infinite line through origin along dir meets a sphere. */
function hitsObject(origin: Vec, dir: Vec, spheres: Sphere[]): boolean {
    for (const sphere of spheres) {
        const rel: Vec = [
            sphere.center[0] - origin[0],
            sphere.center[1] - origin[1],
            sphere.center[2] - origin[2],
        ];
        const along = dot(rel, dir);
        const perp: Vec = [rel[0] - along * dir[0], rel[1] - along * dir[1], rel[2] - along * dir[2]];
        if (Math.hypot(perp[0], perp[1], perp[2]) <= sphere.radius) return true;
    }
    return false;
}

function viewBasis(angleDegrees: number): { dir: Vec; u: Vec; w: Vec } {
    const angle = (angleDegrees * Math.PI) / 180;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    return { dir: [cos, sin, 0], u: [-sin, cos, 0], w: [0, 0, 1] };
}

function makeSlice(
    kept: boolean[][][],
    size: number,
    z: number,
    states: Map<string, EntityState>,
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    const half = (size - 1) / 2;
    for (let y = 0; y < size; y += 1) {
        for (let x = 0; x < size; x += 1) {
            const alive = kept[z]?.[y]?.[x] ?? false;
            cells.push({
                id: `cell-${x}-${y}`,
                type: "cell" as const,
                label: alive ? "#" : ".",
                value: alive ? 1 : 0,
                state: states.get(`${x},${y}`) ?? (alive ? "idle" : "error"),
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: size - 1 - y, col: x, x: x - half, y: y - half, z: z - half, kept: alive },
            });
        }
    }
    return cells;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { size?: unknown; views?: unknown } | null) ?? {};
    const size = clampInt(task.size, DEFAULT_SIZE, 3, 7);
    const viewCount = clampInt(Array.isArray(task.views) ? task.views.length : DEFAULT_VIEWS.length, 4, 1, 6);
    const angles: number[] = [];
    for (let i = 0; i < viewCount; i += 1) {
        const raw = Array.isArray(task.views) ? task.views[i] : DEFAULT_VIEWS[i];
        angles.push(clampInt(raw, DEFAULT_VIEWS[i] ?? 0, 0, 180));
    }
    const spheres = DEFAULT_SPHERES;
    const half = (size - 1) / 2;

    const kept: boolean[][][] = Array.from({ length: size }, () =>
        Array.from({ length: size }, () => new Array<boolean>(size).fill(true)),
    );

    const countKept = (): number => {
        let count = 0;
        for (let z = 0; z < size; z += 1) {
            for (let y = 0; y < size; y += 1) {
                for (let x = 0; x < size; x += 1) if (kept[z]?.[y]?.[x]) count += 1;
            }
        }
        return count;
    };

    let step = 0;
    const emit = (
        description: string,
        line: number,
        entities: VisualEntity[],
        meta: Record<string, number | string | boolean | number[]>,
    ): VisualFrame => ({
        stepNumber: step++,
        entities,
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: { rows: size, cols: size, size, ...meta },
    });

    yield emit(
        `Start with a full ${size}x${size}x${size} voxel volume; carve it with ${angles.length} views.`,
        0,
        makeSlice(kept, size, 0, new Map()),
        { view: -1, slice: 0, kept: countKept() },
    );

    for (let v = 0; v < angles.length; v += 1) {
        const angle = angles[v] ?? 0;
        const { dir, u, w } = viewBasis(angle);
        yield emit(
            `View ${v}: look along (${dir[0].toFixed(2)}, ${dir[1].toFixed(2)}, 0) at ${angle} degrees.`,
            1,
            makeSlice(kept, size, 0, new Map()),
            { view: v, angle, kept: countKept() },
        );

        const silhouette: VisualEntity[] = [];
        for (let row = 0; row < size; row += 1) {
            for (let col = 0; col < size; col += 1) {
                const cu = col - half;
                const cw = row - half;
                const origin: Vec = [
                    u[0] * cu + w[0] * cw,
                    u[1] * cu + w[1] * cw,
                    u[2] * cu + w[2] * cw,
                ];
                const inside = hitsObject(origin, dir, spheres);
                silhouette.push({
                    id: `cell-${col}-${row}`,
                    type: "cell" as const,
                    label: inside ? "in" : "out",
                    value: inside ? 1 : 0,
                    state: inside ? "comparing" : "idle",
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row, col, u: cu, w: cw, inside },
                });
            }
        }
        yield emit(
            `Silhouette for view ${v}: ${silhouette.filter((cell) => cell.value === 1).length} of ${size * size} projected cells are inside the object.`,
            2,
            silhouette,
            { view: v, angle, kept: countKept() },
        );

        for (let z = 0; z < size; z += 1) {
            yield emit(
                `View ${v}, depth slice z = ${z - half}: carve voxels outside the silhouette.`,
                3,
                makeSlice(kept, size, z, new Map()),
                { view: v, slice: z, kept: countKept() },
            );
            yield emit(
                `Scan every voxel still kept in slice ${z}.`,
                4,
                makeSlice(kept, size, z, new Map()),
                { view: v, slice: z, kept: countKept() },
            );
            for (let y = 0; y < size; y += 1) {
                for (let x = 0; x < size; x += 1) {
                    if (!kept[z]?.[y]?.[x]) continue;
                    const p: Vec = [x - half, y - half, z - half];
                    if (hitsObject(p, dir, spheres)) continue;
                    yield emit(
                        `Voxel (${p[0]}, ${p[1]}, ${p[2]}) projects outside view ${v}.`,
                        5,
                        makeSlice(kept, size, z, new Map([[`${x},${y}`, "active"]])),
                        { view: v, slice: z, voxel: [x, y, z], kept: countKept() },
                    );
                    kept[z]![y]![x] = false;
                    yield emit(
                        `Carve (${p[0]}, ${p[1]}, ${p[2]}); ${countKept()} voxels remain.`,
                        6,
                        makeSlice(kept, size, z, new Map([[`${x},${y}`, "error"]])),
                        { view: v, slice: z, voxel: [x, y, z], kept: countKept() },
                    );
                }
            }
        }
    }

    const volume = countKept();
    const summary: VisualEntity[] = [];
    for (let z = 0; z < size; z += 1) {
        for (let x = 0; x < size; x += 1) {
            let count = 0;
            for (let y = 0; y < size; y += 1) if (kept[z]?.[y]?.[x]) count += 1;
            summary.push({
                id: `cell-${x}-${z}`,
                type: "cell" as const,
                label: String(count),
                value: count,
                state: count > 0 ? "sorted" : "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: size - 1 - z, col: x, keptAlongRay: count },
            });
        }
    }
    yield emit(
        `Done: the visual hull keeps ${volume} voxel(s); the summary counts survivors along each y column.`,
        7,
        summary,
        { view: angles.length, hullVolume: volume },
    );
}

const module: AlgorithmModule = {
    id: "space-carving",
    name: "Space Carving (Visual Hull)",
    category: "geometry",
    complexity: { time: "O(V·views·spheres)", space: "O(N³)" },
    defaultInput: { size: DEFAULT_SIZE, views: DEFAULT_VIEWS },
    visualType: "grid",
    run,
    pseudocode: [
        "set up an N x N x N volume, every voxel kept, and a list of views",
        "for each view v with a projection direction",
        "  compute the object silhouette under orthographic projection along v",
        "  for each depth slice z",
        "    for each voxel (x, y, z) still kept",
        "      project the voxel center into view v",
        "      if the projection falls outside the silhouette, carve the voxel",
        "done: the surviving voxels form the visual hull",
    ],
    education: {
        intuition:
            "A real object can only appear inside its own shadow in every photograph. Start with a solid block, project it into one view, and delete everything that lands outside the object's outline there. Repeat for the other views: each deletion is certain, and what remains is the largest shape that could have produced all the silhouettes.",
        invariants: [
            "Every kept voxel projects inside the silhouette of every view processed so far.",
            "The real object is always contained in the kept set, so carving never removes a voxel the object occupies.",
            "The kept count only decreases as views are added.",
        ],
        correctness:
            "A voxel survives exactly when its projection lies inside the silhouette for all views. Any point of the true object has that property, so the object is contained in the result. Conversely, any surviving voxel is consistent with every silhouette, so the result is a valid candidate shape. It is the maximal such shape because removing any surviving voxel would contradict a silhouette it already satisfies.",
        complexityRationale:
            "Each of the N³ voxels is tested against every view and every sphere, giving O(V·views·spheres) time. The boolean volume needs O(N³) space, and each frame stores one N x N slice.",
        uses: [
            "3D reconstruction from calibrated silhouette images",
            "Collision proxies and volume estimation in graphics",
            "Teaching the visual hull before full multi-view stereo",
        ],
        references: [
            "Laurentini, The Visual Hull Concept for Silhouette-Based Image Understanding, IEEE TPAMI, 1994",
            "Kutulakos and Seitz, A Theory of Shape by Space Carving, International Journal of Computer Vision, 2000",
            "Szeliski, Computer Vision: Algorithms and Applications, Springer, 2022",
        ],
        workedExample:
            "A sphere observed from four directions gives a disk silhouette in each view; carving leaves a blocky approximation of the sphere. Adding a second, smaller sphere bumps the silhouettes outward, and the hull grows to enclose both, while voxels between the two silhouettes may still survive because silhouettes alone cannot see concavities.",
    },
};

export default module;
