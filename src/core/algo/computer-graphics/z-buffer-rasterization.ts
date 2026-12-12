/**
 * z-buffer-rasterization.ts – Depth-Buffer (Z-Buffer) Hidden-Surface Removal
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Rasterize a set of triangles onto a pixel grid while resolving which
 * triangle is visible at every pixel. A depth buffer starts at +infinity; for
 * each triangle we walk its screen-space bounding box, test each pixel center
 * against the triangle with barycentric weights, interpolate the triangle's
 * depth there, and keep the fragment only if its depth is nearer than the
 * value already stored. The color buffer records the winning triangle id.
 *
 *   depth(p) = w0·z0 + w1·z1 + w2·z2,   w0 + w1 + w2 = 1
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(T · W · H) for T triangles on a W×H grid
 *   Space: O(W · H) for the depth and color buffers
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One cell is one pixel; its label is the winning triangle ("T0", "T1", …).
 *   - The pixel under test is YELLOW (comparing).
 *   - A pixel that wins the depth test is GREEN (sorted).
 *   - Pixels never covered stay GRAY (unvisited).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Each pixel ends up owned by the triangle with the smallest interpolated
 *     depth, ties going to the triangle processed first (strict `<`).
 *   - Rasterization order never changes the final image.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Vec3 = [number, number, number];

interface SceneInput {
    triangles?: Vec3[][];
    width?: number;
    height?: number;
}

function makeCells(
    rows: number,
    cols: number,
    owner: number[][],
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < rows; row += 1) {
        for (let col = 0; col < cols; col += 1) {
            const id = owner[row]?.[col] ?? -1;
            cells.push({
                id: `px-${row}-${col}`,
                type: "cell",
                label: id >= 0 ? `T${id}` : ".",
                value: id,
                state: states.get(`${row},${col}`) ?? (id >= 0 ? "sorted" : "unvisited"),
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col },
            });
        }
    }
    return cells;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as SceneInput | null) ?? {};
    const triangles: Vec3[][] = (task.triangles ?? [
        [
            [1, 1, 0.9],
            [7, 1, 0.7],
            [4, 5, 0.6],
        ],
        [
            [1, 4, 0.4],
            [7, 4, 0.5],
            [4, 1, 0.3],
        ],
        [
            [2, 3, 0.2],
            [6, 3, 0.15],
            [4, 1, 0.1],
        ],
    ]).map((tri) => tri.map(([x, y, z]) => [Number(x), Number(y), Number(z)] as Vec3));
    const rows = Math.max(1, Math.floor(task.height ?? 6));
    const cols = Math.max(1, Math.floor(task.width ?? 8));
    const depth: number[][] = Array.from({ length: rows }, () => new Array<number>(cols).fill(Infinity));
    const owner: number[][] = Array.from({ length: rows }, () => new Array<number>(cols).fill(-1));
    let step = 0;

    const emit = (
        description: string,
        codeLineNumber: number,
        states: Map<string, EntityState> = new Map(),
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(rows, cols, owner, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: {
            rows,
            cols,
            depth: depth.map((line) => line.map((d) => (Number.isFinite(d) ? Number(d.toFixed(4)) : 999))),
            owner: owner.map((line) => [...line]),
            ...meta,
        },
    });

    yield emit(
        `Initialize a ${cols}×${rows} depth buffer to +infinity and the color buffer to empty.`,
        0,
        new Map(),
        { triangles: triangles.length },
    );

    for (let t = 0; t < triangles.length; t += 1) {
        const tri = triangles[t] as Vec3[];
        if (tri.length !== 3) continue;
        yield emit(`Rasterize triangle T${t}.`, 1, new Map(), { triangle: t });

        const [a, b, c] = tri as [Vec3, Vec3, Vec3];
        const minX = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0])));
        const maxX = Math.min(cols - 1, Math.ceil(Math.max(a[0], b[0], c[0])));
        const minY = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1])));
        const maxY = Math.min(rows - 1, Math.ceil(Math.max(a[1], b[1], c[1])));
        const bboxStates = new Map<string, EntityState>();
        for (let row = minY; row <= maxY; row += 1) {
            for (let col = minX; col <= maxX; col += 1) {
                bboxStates.set(`${row},${col}`, "active");
            }
        }
        yield emit(
            `T${t} bounding box: columns ${minX}..${maxX}, rows ${minY}..${maxY}.`,
            2,
            bboxStates,
            { triangle: t },
        );

        const denom = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]);
        if (Math.abs(denom) < 1e-12) continue;

        for (let row = minY; row <= maxY; row += 1) {
            for (let col = minX; col <= maxX; col += 1) {
                const px = col + 0.5;
                const py = row + 0.5;
                const w0 = ((b[1] - c[1]) * (px - c[0]) + (c[0] - b[0]) * (py - c[1])) / denom;
                const w1 = ((c[1] - a[1]) * (px - c[0]) + (a[0] - c[0]) * (py - c[1])) / denom;
                const w2 = 1 - w0 - w1;
                if (w0 < -1e-9 || w1 < -1e-9 || w2 < -1e-9) continue;

                yield emit(
                    `Pixel (${row}, ${col}) lies inside T${t} with weights (${w0.toFixed(2)}, ${w1.toFixed(2)}, ${w2.toFixed(2)}).`,
                    3,
                    new Map([[`${row},${col}`, "comparing"]]),
                    { triangle: t, pixel: [row, col] },
                );

                const z = w0 * a[2] + w1 * b[2] + w2 * c[2];
                yield emit(
                    `Interpolated depth at (${row}, ${col}) is ${z.toFixed(4)}.`,
                    4,
                    new Map([[`${row},${col}`, "comparing"]]),
                    { triangle: t, pixel: [row, col], candidate: Number(z.toFixed(4)) },
                );

                const stored = depth[row]?.[col] ?? Infinity;
                yield emit(
                    `${z.toFixed(4)} ${z < stored ? "<" : "≥"} stored ${Number.isFinite(stored) ? stored.toFixed(4) : "+inf"} – ${z < stored ? "nearer, keep it" : "farther, reject"}.`,
                    5,
                    new Map([[`${row},${col}`, z < stored ? "comparing" : "idle"]]),
                    { triangle: t, pixel: [row, col], accepted: z < stored },
                );

                if (z < stored) {
                    depth[row]![col] = z;
                    owner[row]![col] = t;
                    yield emit(
                        `Write depth ${z.toFixed(4)} and triangle T${t} at (${row}, ${col}).`,
                        6,
                        new Map([[`${row},${col}`, "sorted"]]),
                        { triangle: t, pixel: [row, col] },
                    );
                }
            }
        }
    }

    const visible = owner.reduce((sum, line) => sum + line.filter((id) => id >= 0).length, 0);
    yield emit(
        `Depth test complete – ${visible} of ${rows * cols} pixels are covered.`,
        7,
        new Map(),
        { visible },
    );
}

const module: AlgorithmModule = {
    id: "z-buffer-rasterization",
    name: "Z-Buffer Rasterization",
    category: "computer-graphics",
    complexity: { time: "O(T · W · H)", space: "O(W · H)" },
    defaultInput: {
        width: 8,
        height: 6,
        triangles: [
            [
                [1, 1, 0.9],
                [7, 1, 0.7],
                [4, 5, 0.6],
            ],
            [
                [1, 4, 0.4],
                [7, 4, 0.5],
                [4, 1, 0.3],
            ],
            [
                [2, 3, 0.2],
                [6, 3, 0.15],
                [4, 1, 0.1],
            ],
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "clear depth to +infinity and the color buffer to background",
        "for each triangle in the scene",
        "compute the triangle's screen-space bounding box",
        "for each pixel center inside the triangle",
        "interpolate depth with barycentric weights",
        "if the depth is nearer than the buffer",
        "write depth and triangle id to the buffer",
        "return the depth-tested image",
    ],
    education: {
        intuition:
            "The z-buffer answers 'what is in front?' one pixel at a time. Every triangle is drawn in arbitrary order, but each fragment carries a depth, so a fragment only survives when it beats whatever was stored there before. No sorting of the geometry is needed, which is why GPUs love the method.",
        invariants: [
            "depth[r][c] always holds the smallest depth written so far at that pixel.",
            "owner[r][c] is the triangle that produced depth[r][c].",
            "Every accepted fragment is strictly nearer than the value it replaced.",
        ],
        correctness:
            "By induction over the processed fragments, the buffer stores the minimum depth among all fragments covering a pixel. At the end no fragment is nearer than the stored one, so the stored triangle is the visible one at that pixel. Because the minimum is unique per pixel (ties keep the first writer), the final image does not depend on triangle order.",
        complexityRationale:
            "Each triangle touches only the pixels in its bounding box, so the work is proportional to the total covered area, bounded by T·W·H. The depth and color buffers are the only state, each of size W·H; the bounding-box scan adds no extra memory.",
        uses: [
            "Real-time GPU rasterization pipelines",
            "Software renderers and emulators",
            "Depth pre-passes for deferred shading",
        ],
        references: [
            "Catmull, 'A Subdivision Algorithm for Computer Display of Curved Surfaces', PhD thesis, 1974",
            "Foley, van Dam, Feiner, and Hughes, Computer Graphics: Principles and Practice",
            "Akenine-Möller, Haines, and Hoffman, Real-Time Rendering",
        ],
        workedExample:
            "On a 2×2 grid, triangle A covers the top-left pixel at depth 0.7 and triangle B covers it at depth 0.4. Processing A then B stores 0.7, then B's 0.4 is nearer and wins. Processing B then A keeps 0.4 because 0.7 is not nearer. Both orders leave B owning the pixel.",
    },
};

export default module;
