/**
 * triangle-mesh-voxelization.ts – Solid voxelization of a closed triangle mesh.
 *
 * For each voxel center, cast one ray and count intersections with the mesh.
 * An odd count means the center is inside the solid, so the voxel is filled.
 * Slices are shown one z layer at a time on the visualizer's grid layout.
 *
 * Time O(voxels * triangles), Space O(voxels).
 */
import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

type P3 = [number, number, number];

interface Triangle {
    a: P3;
    b: P3;
    c: P3;
}

const RES = 6;
const LO = 0;
const CUBE_LO = 1;
const CUBE_HI = 5;

const CORNERS: P3[] = [
    [CUBE_LO, CUBE_LO, CUBE_LO],
    [CUBE_HI, CUBE_LO, CUBE_LO],
    [CUBE_HI, CUBE_HI, CUBE_LO],
    [CUBE_LO, CUBE_HI, CUBE_LO],
    [CUBE_LO, CUBE_LO, CUBE_HI],
    [CUBE_HI, CUBE_LO, CUBE_HI],
    [CUBE_HI, CUBE_HI, CUBE_HI],
    [CUBE_LO, CUBE_HI, CUBE_HI],
];

const QUADS: Array<[number, number, number, number]> = [
    [0, 1, 2, 3],
    [4, 5, 6, 7],
    [0, 1, 5, 4],
    [1, 2, 6, 5],
    [2, 3, 7, 6],
    [3, 0, 4, 7],
];

function cubeTriangles(): Triangle[] {
    const out: Triangle[] = [];
    for (const [i, j, k, l] of QUADS) {
        const a = CORNERS[i] as P3;
        const b = CORNERS[j] as P3;
        const c = CORNERS[k] as P3;
        const d = CORNERS[l] as P3;
        out.push({ a, b, c });
        out.push({ a, b: c, c: d });
    }
    return out;
}

function sub(a: P3, b: P3): P3 {
    return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function cross(a: P3, b: P3): P3 {
    return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

function dot(a: P3, b: P3): number {
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function hits(origin: P3, direction: P3, tri: Triangle): boolean {
    const e1 = sub(tri.b, tri.a);
    const e2 = sub(tri.c, tri.a);
    const h = cross(direction, e2);
    const det = dot(e1, h);
    if (Math.abs(det) < 1e-12) return false;
    const inv = 1 / det;
    const s = sub(origin, tri.a);
    const u = inv * dot(s, h);
    if (u < 0 || u > 1) return false;
    const q = cross(s, e1);
    const v = inv * dot(direction, q);
    if (v < 0 || u + v > 1) return false;
    const t = inv * dot(e2, q);
    return t > 1e-9;
}

function inside(origin: P3, triangles: Triangle[]): boolean {
    const direction: P3 = [1, 0.017, 0.011];
    let count = 0;
    for (const tri of triangles) {
        if (hits(origin, direction, tri)) count += 1;
    }
    return count % 2 === 1;
}

function sliceEntities(z: number, filled: boolean[][], res: number): VisualEntity[] {
    const entities: VisualEntity[] = [];
    for (let y = 0; y < res; y += 1) {
        for (let x = 0; x < res; x += 1) {
            const on = filled[y]?.[x] ?? false;
            entities.push({
                id: `v-${x}-${y}-${z}`,
                type: "cell",
                label: on ? "1" : "0",
                value: on ? 1 : 0,
                state: on ? "sorted" : "unvisited",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: y, col: x, z, filled: on },
            });
        }
    }
    return entities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { resolution?: number } | null) ?? {};
    const res = Math.max(2, Math.min(10, Math.round(task.resolution ?? RES)));
    const cell = 6 / res;
    const triangles = cubeTriangles();
    const empty: boolean[][] = Array.from({ length: res }, () => Array.from({ length: res }, () => false));
    let step = 0;
    const frame = (
        entities: VisualEntity[],
        description: string,
        line: number,
        meta: Record<string, number>,
    ): VisualFrame => ({
        stepNumber: step++,
        entities,
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta,
    });

    yield frame(sliceEntities(0, empty, res), "Start with a closed triangle mesh.", 0, { z: 0, filled: 0 });
    yield frame(sliceEntities(0, empty, res), `Choose a ${res}x${res}x${res} voxel grid over the bounding box.`, 1, {
        z: 0,
        resolution: res,
    });

    let total = 0;
    const counts: number[][] = Array.from({ length: res }, () => Array.from({ length: res }, () => 0));
    for (let z = 0; z < res; z += 1) {
        const filled: boolean[][] = Array.from({ length: res }, () => Array.from({ length: res }, () => false));
        for (let y = 0; y < res; y += 1) {
            for (let x = 0; x < res; x += 1) {
                const origin: P3 = [LO + (x + 0.5) * cell, LO + (y + 0.5) * cell, LO + (z + 0.5) * cell];
                const on = inside(origin, triangles);
                (filled[y] as boolean[])[x] = on;
                if (on) {
                    total += 1;
                    (counts[y] as number[])[x] += 1;
                }
            }
        }
        const line = z === 0 ? 2 : z === 1 ? 3 : z === 2 ? 4 : 5;
        yield frame(sliceEntities(z, filled, res), `Slice z=${z}: ray parity marks the solid voxels.`, line, {
            z,
            filled: total,
        });
    }

    const summary: VisualEntity[] = [];
    for (let y = 0; y < res; y += 1) {
        for (let x = 0; x < res; x += 1) {
            const c = counts[y]?.[x] ?? 0;
            summary.push({
                id: `s-${x}-${y}`,
                type: "cell",
                label: String(c),
                value: c,
                state: c > 0 ? "sorted" : "unvisited",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: y, col: x, count: c },
            });
        }
    }
    yield frame(summary, `Done: ${total} voxels fill the solid.`, 6, { filled: total, resolution: res });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A closed surface separates inside from outside. Shooting a ray from a point and counting how many triangles it crosses gives a simple test: an odd count means the ray started inside, an even count means it started outside. Doing this for every voxel center turns the mesh into a solid block of marked cells.",
        invariants: [
            "The ray direction is fixed and never parallel to a mesh face in the generic case.",
            "Each crossing flips the inside/outside parity.",
            "A voxel is filled exactly when its center has odd parity.",
            "The filled set is a subset of the mesh bounding box.",
        ],
        correctness:
            "Along a ray, the parity of the number of crossings with a closed surface changes exactly when the ray passes through the surface. Far away the parity is even because the point is outside. Therefore the parity at the origin equals one precisely when the origin is enclosed by the surface. The mesh is closed, so every crossing is counted once, and summing over all triangles gives the same parity as the true crossing count.",
        complexityRationale:
            "There are R^3 voxel centers and T triangles, and each center tests every triangle in constant time, so the running time is O(R^3 * T). Storing one boolean per voxel and one slice at a time takes O(R^2) working space, or O(R^3) for the full volume.",
        uses: [
            "Collision detection against a voxelized model",
            "Volume estimation and 3D printing preparation",
            "Converting scanned meshes into volumetric grids for simulation",
        ],
        references: [
            "Möller and Trumbore, Fast, Minimum Storage Ray/Triangle Intersection, Journal of Graphics Tools 2 (1997)",
            "Kaufman and Shimony, 3D scan-conversion algorithms for voxel-based graphics, ACM Workshop on Interactive 3D Graphics (1986)",
        ],
        workedExample:
            "Take a unit cube from (1,1,1) to (5,5,5) and the voxel center (2.5, 2.5, 2.5). A ray in the +x direction leaves the cube through the face x = 5 and hits it once, so the parity is odd and the voxel is filled. From the center (0.5, 2.5, 2.5) the ray enters at x = 1 and exits at x = 5, hitting two triangles, so the parity is even and the voxel stays empty.",
    },
    id: "triangle-mesh-voxelization",
    name: "Triangle Mesh Voxelization",
    category: "geometry",
    complexity: { time: "O(R³·T)", space: "O(R³)" },
    defaultInput: { resolution: RES },
    visualType: "grid",
    run,
    pseudocode: [
        "start with a closed triangle mesh",
        "choose a voxel grid over its bounding box",
        "for every voxel center cast a ray",
        "count triangle intersections along the ray",
        "odd count means the center is inside",
        "mark the voxel as filled",
        "done: the filled voxels approximate the solid",
    ],
};

export default module;
