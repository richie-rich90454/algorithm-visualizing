/**
 * voxel-traversal-dda.ts – Amanatides-Woo 3D grid traversal.
 * A ray walks from voxel to voxel, always crossing the face with the smallest
 * parametric exit time, so it visits exactly the cells the ray passes through.
 * Time O(voxels visited), Space O(voxels).
 */
import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

function defaultSize(): [number, number, number] {
    return [4, 4, 4];
}

function defaultOrigin(): [number, number, number] {
    return [0.2, 0.3, 0.4];
}

function defaultDirection(): [number, number, number] {
    return [1, 0.7, 0.45];
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            size?: [number, number, number];
            origin?: [number, number, number];
            direction?: [number, number, number];
        } | null) ?? {};
    const size = task.size ?? defaultSize();
    const origin = task.origin ?? defaultOrigin();
    const direction = task.direction ?? defaultDirection();
    const [nx, ny, nz] = size;
    const voxel: [number, number, number] = [
        Math.floor(origin[0]),
        Math.floor(origin[1]),
        Math.floor(origin[2]),
    ];
    const stepDir: [number, number, number] = [
        Math.sign(direction[0]),
        Math.sign(direction[1]),
        Math.sign(direction[2]),
    ];
    const tMax: [number, number, number] = [Infinity, Infinity, Infinity];
    const tDelta: [number, number, number] = [Infinity, Infinity, Infinity];
    for (let axis = 0; axis < 3; axis += 1) {
        const d = direction[axis] ?? 0;
        if (d !== 0) {
            const start = voxel[axis] ?? 0;
            const border = (stepDir[axis] ?? 0) > 0 ? start + 1 : start;
            tMax[axis] = (border - (origin[axis] ?? 0)) / d;
            tDelta[axis] = Math.abs(1 / d);
        }
    }

    const inBounds = (v: [number, number, number]): boolean =>
        v[0] >= 0 && v[0] < nx && v[1] >= 0 && v[1] < ny && v[2] >= 0 && v[2] < nz;

    const visited: Array<[number, number, number]> = [];
    let step = 0;
    const cell = 26;
    const cellSize = 22;

    const snapshot = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const visitedKeys = new Set(visited.map(([x, y, z]) => `${x}-${y}-${z}`));
        const currentKey = inBounds(voxel) ? `${voxel[0]}-${voxel[1]}-${voxel[2]}` : null;
        const entities: VisualEntity[] = [];
        for (let z = 0; z < nz; z += 1) {
            for (let y = 0; y < ny; y += 1) {
                for (let x = 0; x < nx; x += 1) {
                    const key = `${x}-${y}-${z}`;
                    const isCurrent = currentKey === key;
                    const state: EntityState = isCurrent
                        ? "active"
                        : visitedKeys.has(key)
                          ? "visited"
                          : "unvisited";
                    entities.push({
                        id: `voxel-${x}-${y}-${z}`,
                        type: "cell" as const,
                        label: `${x},${y},${z}`,
                        value: key,
                        state,
                        x: x * cell,
                        y: (y + z * (ny + 1)) * cell,
                        width: cellSize,
                        height: cellSize,
                        metadata: { x, y, z, layer: z, visited: visitedKeys.has(key) },
                    });
                }
            }
        }
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "point",
            meta: {
                sizeX: nx,
                sizeY: ny,
                sizeZ: nz,
                origin: origin.map((v) => Number(v.toFixed(6))) as MetaValue[],
                direction: direction.map((v) => Number(v.toFixed(6))) as MetaValue[],
                visitedCount: visited.length,
                ...meta,
            },
        };
    };

    yield snapshot(`Place the ray origin in its starting voxel (${voxel.join(", ")}).`, 0);
    yield snapshot(`Find the next boundary crossing time on each axis.`, 1, {
        tMax: tMax.map((t) => (Number.isFinite(t) ? Number(t.toFixed(4)) : -1)) as MetaValue[],
        tDelta: tDelta.map((t) => (Number.isFinite(t) ? Number(t.toFixed(4)) : -1)) as MetaValue[],
    });

    let guard = 0;
    const allZero = direction.every((d) => d === 0);
    while (inBounds(voxel) && guard < 1000) {
        yield snapshot(`Voxel (${voxel.join(", ")}) is inside the grid.`, 2);

        visited.push([voxel[0], voxel[1], voxel[2]]);
        yield snapshot(`Record voxel (${voxel.join(", ")}).`, 4, {
            voxel: voxel.join(","),
        });

        if (allZero) break;
        let axis = 0;
        if ((tMax[1] ?? Infinity) < (tMax[0] ?? Infinity)) axis = 1;
        if ((tMax[2] ?? Infinity) < (tMax[axis] ?? Infinity)) axis = 2;
        (voxel as number[])[axis] += stepDir[axis] ?? 0;
        (tMax as number[])[axis] += tDelta[axis] ?? Infinity;
        guard += 1;
        yield snapshot(
            inBounds(voxel)
                ? `Cross the ${["x", "y", "z"][axis]} face into (${voxel.join(", ")}).`
                : `Cross the ${["x", "y", "z"][axis]} face and leave the grid.`,
            3,
            { axis, stepNumber: guard },
        );
    }

    yield snapshot(`Traversal complete: ${visited.length} voxels along the ray.`, 5, {
        visited: visited.map((v) => v.join(",")),
    });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A ray through a voxel grid touches a sequence of cells. Instead of sampling the ray at many points, the traversal tracks the parametric time at which the ray crosses the next boundary on each axis. Stepping along the axis with the smallest time visits every cell exactly once, in order, with no repeats and no misses.",
        invariants: [
            "The current voxel always contains the point origin + t*direction for the current time t.",
            "The recorded tMax values are the exit times of the current voxel on each axis.",
            "Each step advances exactly one axis, so the ray never skips a face-adjacent cell.",
        ],
        correctness:
            "Inside a voxel the ray segment is bounded by the three axis-aligned exit planes, and the earliest of those times is the point where it leaves. Advancing that axis moves the ray into the face-adjacent voxel that contains the ray just after the crossing, while the other two exit times remain valid because their planes were not crossed. Induction on the number of steps shows that the visited sequence is exactly the set of voxels intersecting the ray, in order.",
        complexityRationale:
            "Every iteration performs constant work and advances the ray by one voxel, so the cost is proportional to the number of voxels visited. The grid entities are materialized for each frame, which is O(sizeX*sizeY*sizeZ) per frame.",
        uses: [
            "Voxel ray casting and volume rendering",
            "Collision queries in block-based games",
            "Sparse volume data structures and occupancy maps",
        ],
        references: [
            "Amanatides and Woo, A Fast Voxel Traversal Algorithm for Ray Tracing, Eurographics (1987)",
            "Ericson, Real-Time Collision Detection, Chapter 6",
        ],
        workedExample:
            "From origin (0.2, 0.3, 0.4) with direction (1, 0.7, 0.45), the first voxel is (0,0,0). The exit times are about 0.8, 1.0 and 1.33 on x, y and z, so the ray crosses x first into (1,0,0), then y into (1,1,0), then x again, and so on until it leaves the 4x4x4 box.",
    },
    id: "voxel-traversal-dda",
    name: "Voxel Traversal (Amanatides-Woo)",
    category: "geometry",
    complexity: { time: "O(voxels visited)", space: "O(voxels)" },
    defaultInput: { size: defaultSize(), origin: defaultOrigin(), direction: defaultDirection() },
    visualType: "point",
    run,
    pseudocode: [
        "place the ray origin in its starting voxel",
        "find the next boundary crossing time on each axis",
        "while the voxel is inside the grid",
        "step along the axis with the smallest crossing time",
        "record the voxel the ray passes through",
        "done: the ordered voxel list along the ray",
    ],
};

export default module;
