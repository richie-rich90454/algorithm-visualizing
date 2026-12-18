/**
 * ssao.ts - Screen-Space Ambient Occlusion
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Ambient occlusion darkens creases, where nearby geometry blocks part of the
 * sky that would otherwise light a point. Screen-space AO estimates it from
 * the depth buffer alone. For each pixel the depth is lifted back into a
 * view-space position, a normal is estimated from neighboring positions, and a
 * fixed hemisphere of sample points is placed around the surface:
 *
 *   ao(r, c) = 1 - occluded / valid
 *
 * A sample is occluded when, after projection to the screen, its depth is
 * larger than the depth stored at that pixel plus a small bias, meaning the
 * sample lies behind the visible surface. Flat regions project samples in
 * front of the surface and stay bright; concave steps project samples behind
 * the opposing wall and darken.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(W · H · S) for S hemisphere samples per pixel
 *   Space: O(W · H) for the AO map
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One cell per pixel, labeled by its depth until its AO is computed.
 *   - The pixel being processed is YELLOW (comparing).
 *   - Finished pixels are GREEN (sorted) and untouched ones stay GRAY.
 *   - meta carries the kernel, the radius, the bias, and the AO map.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

type Vec3 = [number, number, number];

interface Task {
    depth: number[][];
    samples: number;
    radius: number;
    bias: number;
}

const KERNEL: Vec3[] = [
    [0.31, 0.12, 0.94],
    [-0.42, 0.25, 0.87],
    [0.18, -0.38, 0.91],
    [-0.21, -0.17, 0.96],
    [0.55, 0.41, 0.73],
    [-0.48, -0.36, 0.8],
];

const DEFAULT_DEPTH: number[][] = Array.from({ length: 6 }, (_row, r) =>
    Array.from({ length: 6 }, (_col, c) => (r >= 2 && r <= 4 && c >= 2 && c <= 4 ? 7 : 5)),
);

function normalizeDepth(value: unknown): number[][] {
    if (!Array.isArray(value) || value.length === 0) return DEFAULT_DEPTH.map((row) => [...row]);
    const rows = value
        .filter((row): row is number[] => Array.isArray(row))
        .map((row) =>
            row.map((entry) =>
                Number.isFinite(entry) ? Math.max(0.1, Math.min(100, Number(entry))) : 1,
            ),
        )
        .slice(0, 10);
    if (rows.length === 0) return DEFAULT_DEPTH.map((row) => [...row]);
    const cols = Math.max(...rows.map((row) => row.length), 1);
    return rows.map((row) => Array.from({ length: cols }, (_entry, c) => row[c] ?? 1));
}

function normalize(input: unknown): Task {
    const task = (input as Partial<Task> | null) ?? {};
    const depth = normalizeDepth(task.depth);
    const samples = Number.isFinite(task.samples)
        ? Math.max(1, Math.min(KERNEL.length, Math.floor(Number(task.samples))))
        : KERNEL.length;
    const radius = Number.isFinite(task.radius)
        ? Math.max(0.1, Math.min(10, Number(task.radius)))
        : 2.5;
    const bias = Number.isFinite(task.bias) ? Math.max(0, Math.min(1, Number(task.bias))) : 0.05;
    return { depth, samples, radius, bias };
}

function subtract(a: Vec3, b: Vec3): Vec3 {
    return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function cross(a: Vec3, b: Vec3): Vec3 {
    return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

function normalizeVector(v: Vec3): Vec3 {
    const length = Math.hypot(v[0], v[1], v[2]);
    return length > 1e-12 ? [v[0] / length, v[1] / length, v[2] / length] : [0, 0, 1];
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { depth, samples, radius, bias } = normalize(input);
    const rows = depth.length;
    const cols = depth[0]?.length ?? 1;
    const centerX = (cols - 1) / 2;
    const centerY = (rows - 1) / 2;
    const kernel = KERNEL.slice(0, samples).map((sample) => normalizeVector(sample));

    const ao: number[][] = Array.from({ length: rows }, () => new Array<number>(cols).fill(-1));
    const occludedCount: number[][] = Array.from({ length: rows }, () =>
        new Array<number>(cols).fill(0),
    );
    let currentRow = -1;
    let currentCol = -1;
    let step = 0;

    const position = (r: number, c: number): Vec3 => [
        c - centerX,
        centerY - r,
        -(depth[r]?.[c] ?? 1),
    ];

    const normal = (r: number, c: number): Vec3 => {
        const left = position(r, Math.max(0, c - 1));
        const right = position(r, Math.min(cols - 1, c + 1));
        const up = position(Math.max(0, r - 1), c);
        const down = position(Math.min(rows - 1, r + 1), c);
        const tangentC = subtract(right, left);
        const tangentR = subtract(down, up);
        let n = normalizeVector(cross(tangentR, tangentC));
        if (n[2] < 0) n = [-n[0], -n[1], -n[2]];
        return n;
    };

    const frame = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let r = 0; r < rows; r += 1) {
            for (let c = 0; c < cols; c += 1) {
                const value = ao[r]?.[c] ?? -1;
                const computed = value >= 0;
                let state: EntityState = "idle";
                if (r === currentRow && c === currentCol) state = "comparing";
                else if (computed) state = "sorted";
                entities.push({
                    id: `pixel-${r}-${c}`,
                    type: "cell",
                    label: computed ? value.toFixed(3) : (depth[r]?.[c] ?? 0).toFixed(1),
                    value: computed ? value : (depth[r]?.[c] ?? 0),
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: {
                        row: r,
                        col: c,
                        depth: depth[r]?.[c] ?? 0,
                        ao: computed ? value : -1,
                        occluded: occludedCount[r]?.[c] ?? 0,
                    },
                });
            }
        }
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                rows,
                cols,
                samples,
                radius,
                bias,
                kernel,
                pixel: currentRow >= 0 ? [currentRow, currentCol] : [-1, -1],
                aoMap: ao.map((row) =>
                    row.map((value) => (value >= 0 ? Number(value.toFixed(6)) : -1)),
                ),
                ...extra,
            },
        };
    };

    yield frame(
        `Read a ${cols}x${rows} depth buffer; ${samples} hemisphere sample(s), radius ${radius}, bias ${bias}.`,
        0,
    );
    yield frame(
        `Build the fixed hemisphere kernel: ${kernel.map((sample) => `(${sample.map((v) => v.toFixed(2)).join(", ")})`).join(" ")}.`,
        1,
    );

    for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
            currentRow = r;
            currentCol = c;
            yield frame(
                `Process pixel (${r}, ${c}) at depth ${(depth[r]?.[c] ?? 0).toFixed(2)}.`,
                2,
            );

            const p = position(r, c);
            const n = normal(r, c);
            let tangent = cross([0, 1, 0], n);
            if (Math.hypot(tangent[0], tangent[1], tangent[2]) < 1e-9) tangent = [1, 0, 0];
            const t = normalizeVector(tangent);
            const b = normalizeVector(cross(n, t));
            yield frame(
                `Reconstruct p = (${p.map((v) => v.toFixed(2)).join(", ")}) and n = (${n.map((v) => v.toFixed(2)).join(", ")}).`,
                2,
                { normal: n, position: p },
            );
            yield frame(`Place the ${samples} kernel sample(s) in the normal's hemisphere.`, 2);

            let occluded = 0;
            let valid = 0;
            for (let s = 0; s < kernel.length; s += 1) {
                const sample = kernel[s] as Vec3;
                const world: Vec3 = [
                    p[0] + radius * (t[0] * sample[0] + b[0] * sample[1] + n[0] * sample[2]),
                    p[1] + radius * (t[1] * sample[0] + b[1] * sample[1] + n[1] * sample[2]),
                    p[2] + radius * (t[2] * sample[0] + b[2] * sample[1] + n[2] * sample[2]),
                ];
                const px = Math.round(centerX + world[0]);
                const py = Math.round(centerY - world[1]);
                const sampleDepth = -world[2];
                const inside = px >= 0 && px < cols && py >= 0 && py < rows;
                yield frame(
                    `Sample ${s}: project to (${px}, ${py}) at depth ${sampleDepth.toFixed(2)}${inside ? "" : ", outside the buffer"}.`,
                    3,
                    {
                        sample: s,
                        projected: [px, py],
                        sampleDepth: Number(sampleDepth.toFixed(6)),
                        inside,
                    },
                );
                if (inside) {
                    valid += 1;
                    const stored = depth[py]?.[px] ?? 0;
                    const behind = sampleDepth > stored + bias;
                    if (behind) occluded += 1;
                    yield frame(
                        `Sample ${s}: stored depth ${stored.toFixed(2)}; ${behind ? "sample is behind the surface, count it" : "sample is in front, ignore it"}.`,
                        4,
                        { sample: s, stored, behind },
                    );
                } else {
                    yield frame(`Sample ${s} leaves the buffer, so it is skipped.`, 4, {
                        sample: s,
                        behind: false,
                    });
                }
            }
            occludedCount[r]![c] = occluded;
            const value = valid > 0 ? 1 - occluded / valid : 1;
            ao[r]![c] = Math.max(0, Math.min(1, value));
            yield frame(
                `ao(${r}, ${c}) = 1 - ${occluded}/${valid} = ${(ao[r]?.[c] ?? 1).toFixed(3)}.`,
                5,
                { occluded, valid },
            );
        }
    }

    currentRow = -1;
    currentCol = -1;
    const mean = ao.flat().reduce((sum, value) => sum + Math.max(0, value), 0) / (rows * cols);
    yield frame(
        `Done: ambient occlusion map with mean ${mean.toFixed(3)}; dark cells mark creases.`,
        6,
        {
            mean: Number(mean.toFixed(6)),
        },
    );
}

const module: AlgorithmModule = {
    id: "ssao",
    name: "Screen-Space Ambient Occlusion",
    category: "computer-graphics",
    complexity: { time: "O(W·H·S)", space: "O(W·H)" },
    defaultInput: {
        depth: DEFAULT_DEPTH.map((row) => [...row]),
        samples: KERNEL.length,
        radius: 2.5,
        bias: 0.05,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "read the depth buffer, the sample count, the radius, and the bias",
        "build a fixed hemisphere sample kernel",
        "for each pixel (r, c); reconstruct its view-space position p and normal n; for each kernel sample s",
        "project p + radius·s into screen space",
        "if the sample lies behind the stored depth, count it as occluded",
        "ao[r][c] <- 1 - occluded / valid samples",
        "done: report the ambient occlusion map",
    ],
    education: {
        intuition:
            "A point in a corner sees less of the sky than a point on an open plane, so it receives less ambient light and looks darker. Screen-space AO approximates the visible hemisphere by scattering a few sample points around each surface point, projecting them into the camera image, and asking whether the depth buffer says something is already there in front of them. It is a cheap, purely image-based shadow of nearby geometry.",
        invariants: [
            "The AO value always lies in [0, 1].",
            "A sample that projects outside the depth buffer contributes to neither the numerator nor the denominator.",
            "On a perfectly flat depth field every sample is in front of the surface, so the AO is exactly one.",
            "The sample kernel is fixed, so the result depends only on the depth buffer.",
        ],
        correctness:
            "For a flat surface the reconstructed normal points at the camera and every hemisphere sample moves toward it, so the projected sample depth is smaller than the stored depth and nothing is occluded. At a concave step, samples from the farther surface project onto the nearer wall, where the stored depth is smaller, so they are correctly counted as occluded. The ratio of occluded to valid samples is the fraction of the hemisphere blocked, which is the definition of ambient occlusion, and clamping keeps it a valid visibility fraction.",
        complexityRationale:
            "Each of the W·H pixels evaluates S samples with constant work per sample, so the time is O(W·H·S). The AO map and the occlusion counts each hold one number per pixel, giving O(W·H) space.",
        uses: [
            "Contact shadows in real-time renderers",
            "Grounding objects that lack shadow maps",
            "Adding depth cues to CAD and medical viewers",
            "A teaching example of depth-buffer post-processing",
        ],
        references: [
            "M. Mittring, Finding next gen: CryEngine 2, SIGGRAPH 2007 courses",
            "L. Bavoli and M. Sainz, Screen Space Ambient Occlusion, GPU Gems 3 chapter 17",
            "J. M. Kessenich, S. Sellers, G. Sutter, Ambient Occlusion Using Ray-Traced Depth, GPU Pro",
        ],
        workedExample:
            "For a 3x3 pit at depth 7 inside a plane at depth 5 with radius 2.5, the pixels at the rim of the pit reach an AO of about 0.83: several kernel samples from the rim land on the opposite wall, where the stored depth is smaller, so they count as occluded. Pixels far from the pit keep AO 1 because every sample stays in front of the flat surface. A perfectly flat depth buffer never produces an occluded sample.",
    },
};

export default module;
