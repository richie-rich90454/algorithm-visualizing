/**
 * tsdf-fusion.ts - Truncated Signed Distance Field Fusion
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Depth cameras see only the front surface, and every frame is noisy. TSDF
 * fusion stores, for each voxel, the signed distance to the nearest observed
 * surface, truncated to a band of width tau around it, together with a
 * confidence weight. A new depth frame projects each voxel into the image,
 * compares the measured depth with the voxel depth, and folds the result in
 * with a running average:
 *
 *   sdf  = D[u, v] - z(p)
 *   tsdf = clamp(sdf / tau, -1, 1), only when sdf >= -tau
 *   TSDF <- (TSDF·W + tsdf·w) / (W + w),  W <- W + w
 *
 * Voxels behind the surface are ignored because they may simply be occluded.
 * The zero crossing of the field is the reconstructed surface.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(F · V) for F depth frames and V voxels
 *   Space: O(V) for the field and weights
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Grid rows are depth layers z, columns are lateral positions x.
 *   - Cells in front of the surface are GREEN, behind it RED, and near it
 *     YELLOW; never-observed voxels are dim (unvisited).
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Task {
    depthFrames?: unknown;
    tau?: unknown;
}

const ROWS = 10;
const COLS = 12;
const Z_NEAR = 0.6;
const VOXEL_SIZE = 0.1;
const FOCAL = 6;
const PRINCIPAL = 6;
const IMAGE_WIDTH = 12;
const DEFAULT_FRAMES: number[][] = [
    new Array<number>(IMAGE_WIDTH).fill(1.0),
    new Array<number>(IMAGE_WIDTH).fill(1.2),
];
const DEFAULT_TAU = 0.2;

function normalize(input: unknown): { depthFrames: number[][]; tau: number } {
    const task = (input as Task | null) ?? {};
    const depthFrames: number[][] = [];
    if (Array.isArray(task.depthFrames)) {
        for (const raw of task.depthFrames) {
            if (!Array.isArray(raw)) continue;
            const row = raw.map(Number).filter((value) => Number.isFinite(value) && value > 0);
            if (row.length === IMAGE_WIDTH) depthFrames.push(row);
        }
    }
    const tau = Number.isFinite(Number(task.tau)) && Number(task.tau) > 0 ? Number(task.tau) : DEFAULT_TAU;
    return { depthFrames: depthFrames.length > 0 ? depthFrames.slice(0, 4) : DEFAULT_FRAMES.map((row) => [...row]), tau };
}

function clamp(value: number, low: number, high: number): number {
    return Math.max(low, Math.min(high, value));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { depthFrames, tau } = normalize(input);
    const tsdf = new Array<number>(ROWS * COLS).fill(0);
    const weight = new Array<number>(ROWS * COLS).fill(0);
    const surface = new Array<number>(COLS).fill(-1);
    let frameIndex = -1;
    let updated = 0;
    let skipped = 0;
    let step = 0;

    const depthOf = (row: number): number => Z_NEAR + row * VOXEL_SIZE;
    const lateralOf = (col: number): number => (col - (COLS - 1) / 2) * VOXEL_SIZE;

    const frame = (description: string, line: number, extra: Record<string, MetaValue> = {}): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let row = 0; row < ROWS; row += 1) {
            for (let col = 0; col < COLS; col += 1) {
                const index = row * COLS + col;
                const value = tsdf[index]!;
                const w = weight[index]!;
                let state: EntityState = "unvisited";
                if (w > 0) {
                    if (Math.abs(value) < 0.15) state = "comparing";
                    else state = value > 0 ? "sorted" : "error";
                }
                entities.push({
                    id: `voxel-${row}-${col}`,
                    type: "cell",
                    label: w > 0 ? value.toFixed(2) : "-",
                    value,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row, col, tsdf: value, weight: w, depth: depthOf(row), lateral: lateralOf(col) },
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
                tsdf: Array.from({ length: ROWS }, (_unused, row) => tsdf.slice(row * COLS, (row + 1) * COLS)),
                weights: Array.from({ length: ROWS }, (_unused, row) => weight.slice(row * COLS, (row + 1) * COLS)),
                surface: [...surface],
                tau,
                frameIndex,
                updated,
                skipped,
                rows: ROWS,
                cols: COLS,
                focal: FOCAL,
                principal: PRINCIPAL,
                imageWidth: IMAGE_WIDTH,
                ...extra,
            },
        };
    };

    yield frame(`Read ${depthFrames.length} depth frame(s) of width ${IMAGE_WIDTH}, a ${ROWS}x${COLS} voxel slice, and tau = ${tau}.`, 0);

    for (let f = 0; f < depthFrames.length; f += 1) {
        frameIndex = f;
        updated = 0;
        skipped = 0;
        yield frame(`Fuse depth frame ${f + 1} of ${depthFrames.length}.`, 1);

        const depth = depthFrames[f]!;
        const inFov = new Array<boolean>(ROWS * COLS).fill(false);
        updated = 0;
        skipped = 0;
        for (let row = 0; row < ROWS; row += 1) {
            const pz = depthOf(row);
            for (let col = 0; col < COLS; col += 1) {
                const px = lateralOf(col);
                const u = Math.round((FOCAL * px) / pz + PRINCIPAL);
                if (u >= 0 && u < IMAGE_WIDTH) {
                    inFov[row * COLS + col] = true;
                    updated += 1;
                } else {
                    skipped += 1;
                }
            }
        }
        yield frame(`Project every voxel center (x, z) to a pixel u = round(f·x/z + c); ${updated} land inside the image.`, 2);

        const raw = new Array<number>(ROWS * COLS).fill(Number.NaN);
        for (let row = 0; row < ROWS; row += 1) {
            const pz = depthOf(row);
            for (let col = 0; col < COLS; col += 1) {
                const index = row * COLS + col;
                if (!inFov[index]) continue;
                const u = Math.round((FOCAL * lateralOf(col)) / pz + PRINCIPAL);
                raw[index] = depth[u]! - pz;
            }
        }
        yield frame("For each projected voxel the raw sdf is the measured depth minus the voxel depth.", 3);

        const trunc = new Array<number>(ROWS * COLS).fill(Number.NaN);
        let kept = 0;
        for (let index = 0; index < raw.length; index += 1) {
            const value = raw[index]!;
            if (Number.isNaN(value) || value < -tau) continue;
            trunc[index] = clamp(value / tau, -1, 1);
            kept += 1;
        }
        yield frame(`Keep ${kept} voxel(s) with sdf >= -tau and truncate each to [-1, 1].`, 4, {
            rawSdf: Array.from({ length: ROWS }, (_unused, row) => raw.slice(row * COLS, (row + 1) * COLS).map((value) => (Number.isNaN(value) ? null : Number(value.toFixed(4))))),
        });

        for (let index = 0; index < trunc.length; index += 1) {
            const value = trunc[index]!;
            if (Number.isNaN(value)) continue;
            const w = weight[index]!;
            tsdf[index] = (tsdf[index]! * w + value) / (w + 1);
            weight[index] = w + 1;
        }
        yield frame(`Average each truncated value into TSDF with weight w = 1; the maximum weight is now ${Math.max(...weight)}.`, 5);
    }

    for (let col = 0; col < COLS; col += 1) {
        for (let row = 0; row + 1 < ROWS; row += 1) {
            const here = tsdf[row * COLS + col]!;
            const next = tsdf[(row + 1) * COLS + col]!;
            if (weight[row * COLS + col]! > 0 && weight[(row + 1) * COLS + col]! > 0 && here >= 0 && next < 0) {
                const t = here / (here - next);
                surface[col] = depthOf(row) + t * VOXEL_SIZE;
                break;
            }
        }
    }
    yield frame(`Extract the surface where the field changes sign along z; ${surface.filter((value) => value >= 0).length} column(s) cross.`, 6);

    const mean = surface.filter((value) => value >= 0);
    const average = mean.length > 0 ? mean.reduce((sum, value) => sum + value, 0) / mean.length : -1;
    yield frame(`Done: the fused surface sits at mean depth ${average >= 0 ? average.toFixed(3) : "none"}.`, 7);
}

const module: AlgorithmModule = {
    id: "tsdf-fusion",
    name: "TSDF Fusion",
    category: "computer-vision",
    complexity: { time: "O(F·V)", space: "O(V)" },
    defaultInput: { depthFrames: DEFAULT_FRAMES.map((row) => [...row]), tau: DEFAULT_TAU },
    visualType: "grid",
    run,
    pseudocode: [
        "read the voxel grid, the truncation tau, and the depth frames",
        "for each depth frame D",
        "  for each voxel p: project p to a pixel (u, v)",
        "    sdf <- D[u, v] - depth(p)",
        "    if sdf >= -tau then tsdf <- clamp(sdf / tau, -1, 1)",
        "    running average: TSDF <- (TSDF·W + tsdf·w) / (W + w); W <- W + w",
        "extract the surface where TSDF changes sign along a ray",
        "done: report the fused surface depth per column",
    ],
    education: {
        intuition:
            "A depth frame says how far the first surface is along each ray, not where the surface is in space. Fusing many frames into a voxel grid turns those measurements into a consistent field: each voxel learns whether it sits in front of or behind the observed surface, and how confident that answer is. Averaging with weights lets noisy frames reinforce one another instead of overwriting the estimate.",
        invariants: [
            "A voxel's TSDF lies in [-1, 1] whenever it has positive weight.",
            "Voxels never observed keep weight zero and TSDF zero.",
            "The weight never decreases and equals the number of frames that updated the voxel.",
            "The zero crossing of the field along a ray lies between the last positive and first negative voxel.",
        ],
        correctness:
            "For a single frame, the truncated SDF is a monotone function of the voxel depth along each ray, positive in front of the measured surface and negative behind it, so its unique zero is the observed depth. The running average with equal weights is the sample mean, which preserves the sign pattern in expectation and reduces noise variance by the number of frames. Because voxels behind the surface are dropped rather than assigned a large negative distance, occlusion does not drag the surface backward. The interpolated zero crossing of the averaged field therefore estimates the fused surface.",
        complexityRationale:
            "Every frame projects each of the V voxels once and does constant work per voxel, so F frames cost O(F·V). The field and the weight grid each hold V numbers, and the per-column surface array holds the number of columns, so the space is O(V).",
        uses: [
            "Dense 3D reconstruction from RGB-D cameras",
            "Robot mapping and manipulation scene models",
            "Volumetric SLAM such as KinectFusion",
            "Medical surface reconstruction from depth-like scans",
        ],
        references: [
            "B. Curless and M. Levoy, A Volumetric Method for Building Complex Models from Range Images, SIGGRAPH 1996",
            "R. A. Newcombe et al., KinectFusion: Real-Time Dense Surface Mapping and Tracking, ISMAR 2011",
            "S. Izadi et al., KinectFusion: Real-Time 3D Reconstruction and Interaction Using a Moving Depth Camera, UIST 2011",
        ],
        workedExample:
            "With a flat wall measured at depth 1.0 m, a voxel at 0.8 m projects to the wall and gets sdf = 0.2, which truncates to 1.0; a voxel at 1.1 m gets sdf = -0.1, which is -0.5; a voxel at 1.5 m is more than tau behind and is skipped. Fusing a second frame at 1.2 m averages the two truncated values with equal weights, and the zero crossing moves to about 1.1 m.",
    },
};

export default module;
