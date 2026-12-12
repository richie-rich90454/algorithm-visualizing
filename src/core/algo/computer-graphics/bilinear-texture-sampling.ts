/**
 * bilinear-texture-sampling.ts - Bilinear Texture Sampling
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A texture lookup maps a normalized coordinate (u, v) into texel space and
 * blends the four surrounding texels so the result changes smoothly instead
 * of jumping at texel borders. With x = u (W - 1) and y = v (H - 1) the four
 * corners are (x0, y0), (x1, y0), (x0, y1), (x1, y1) where x0 = floor x and
 * x1 = min(x0 + 1, W - 1), and the fractional offsets fx, fy weight them. Two
 * one-dimensional blends along x, then one along y, give the sample:
 *
 *   top    = c00 (1 - fx) + c10 fx
 *   bottom = c01 (1 - fx) + c11 fx
 *   value  = top (1 - fy) + bottom fy
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(1) per sample, O(S) for S samples
 *   Space: O(S) for the sampled values
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One grid cell per texel, labeled with its intensity.
 *   - The four corners of the current sample are PINK (highlight).
 *   - Texels touched by earlier samples are BLUE (visited).
 *   - meta carries the fractions, the row blends, and every result.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The four weights are nonnegative and sum to one.
 *   - At a texel center (u = i/(W-1), v = j/(H-1)) the sample equals the texel.
 *   - A constant texture samples to the same constant everywhere.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Sample {
    u: number;
    v: number;
}

interface Task {
    texture: number[][];
    samples: Sample[];
}

const DEFAULT_TEXTURE: number[][] = [
    [0, 40, 120, 200],
    [20, 80, 160, 220],
    [60, 100, 180, 240],
    [90, 130, 210, 255],
];

const DEFAULT_SAMPLES: Sample[] = [
    { u: 0, v: 0 },
    { u: 0.5, v: 0.5 },
    { u: 0.25, v: 0.75 },
    { u: 1, v: 1 },
    { u: 1 / 3, v: 2 / 3 },
];

function normalize(input: unknown): Task {
    const task = (input as { texture?: unknown; samples?: unknown } | null) ?? {};
    const texture =
        Array.isArray(task.texture) && task.texture.length > 0
            ? (task.texture as unknown[][]).map((row) =>
                  Array.isArray(row) ? row.map((value) => Number(value) || 0) : [],
              )
            : DEFAULT_TEXTURE.map((row) => [...row]);
    const width = Math.max(1, texture[0]?.length ?? 1);
    const samples = Array.isArray(task.samples)
        ? (task.samples as Array<{ u?: unknown; v?: unknown }>)
              .filter((s) => Number.isFinite(s.u) && Number.isFinite(s.v))
              .map((s) => ({ u: Number(s.u), v: Number(s.v) }))
        : DEFAULT_SAMPLES.map((s) => ({ ...s }));
    return {
        texture: texture.map((row) => Array.from({ length: width }, (_, c) => Number(row[c] ?? 0))),
        samples: samples.length > 0 ? samples : DEFAULT_SAMPLES.map((s) => ({ ...s })),
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { texture, samples } = normalize(input);
    const height = texture.length;
    const width = texture[0]?.length ?? 1;
    const results: number[] = [];
    const touched = new Set<string>();
    let corners: Array<[number, number]> = [];
    let step = 0;

    const texel = (row: number, col: number): number => texture[row]?.[col] ?? 0;

    const frame = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let row = 0; row < height; row += 1) {
            for (let col = 0; col < width; col += 1) {
                let state: EntityState = "idle";
                if (corners.some(([r, c]) => r === row && c === col)) state = "highlight";
                else if (touched.has(`${row},${col}`)) state = "visited";
                entities.push({
                    id: `texel-${row}-${col}`,
                    type: "cell" as const,
                    label: String(texel(row, col)),
                    value: texel(row, col),
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row, col },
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
                rows: height,
                cols: width,
                results: [...results],
                ...extra,
            },
        };
    };

    yield frame(`Read a ${width}×${height} texture and ${samples.length} normalized sample(s).`, 0);

    for (let index = 0; index < samples.length; index += 1) {
        const sample = samples[index] as Sample;
        const u = Math.min(1, Math.max(0, sample.u));
        const v = Math.min(1, Math.max(0, sample.v));
        corners = [];
        yield frame(`Sample ${index} at (u, v) = (${u.toFixed(3)}, ${v.toFixed(3)}).`, 1, { index, u, v });

        const x = u * (width - 1);
        const y = v * (height - 1);
        yield frame(`Map to texel space: x = ${x.toFixed(3)}, y = ${y.toFixed(3)}.`, 2, { index, x, y });

        const x0 = Math.floor(x);
        const y0 = Math.floor(y);
        const x1 = Math.min(x0 + 1, width - 1);
        const y1 = Math.min(y0 + 1, height - 1);
        const fx = x - x0;
        const fy = y - y0;
        corners = [
            [y0, x0],
            [y0, x1],
            [y1, x0],
            [y1, x1],
        ];
        yield frame(
            `Corners x0 = ${x0}, x1 = ${x1}, y0 = ${y0}, y1 = ${y1}; fractions fx = ${fx.toFixed(3)}, fy = ${fy.toFixed(3)}.`,
            3,
            { index, x0, x1, y0, y1, fx, fy },
        );

        const c00 = texel(y0, x0);
        const c10 = texel(y0, x1);
        const c01 = texel(y1, x0);
        const c11 = texel(y1, x1);
        for (const [row, col] of corners) touched.add(`${row},${col}`);
        yield frame(
            `Read c00 = ${c00}, c10 = ${c10}, c01 = ${c01}, c11 = ${c11}.`,
            4,
            { index, c00, c10, c01, c11 },
        );

        const top = c00 * (1 - fx) + c10 * fx;
        yield frame(
            `Blend along x on the top row: ${c00}·${(1 - fx).toFixed(3)} + ${c10}·${fx.toFixed(3)} = ${top.toFixed(3)}.`,
            5,
            { index, top },
        );

        const bottom = c01 * (1 - fx) + c11 * fx;
        yield frame(
            `Blend along x on the bottom row: ${c01}·${(1 - fx).toFixed(3)} + ${c11}·${fx.toFixed(3)} = ${bottom.toFixed(3)}.`,
            6,
            { index, bottom },
        );

        const value = top * (1 - fy) + bottom * fy;
        yield frame(
            `Blend along y: ${top.toFixed(3)}·${(1 - fy).toFixed(3)} + ${bottom.toFixed(3)}·${fy.toFixed(3)} = ${value.toFixed(3)}.`,
            7,
            { index, value },
        );

        results.push(Number(value.toFixed(6)));
        yield frame(`Store sample ${index} = ${value.toFixed(3)}.`, 8, {
            index,
            value: Number(value.toFixed(6)),
            weights: [(1 - fx) * (1 - fy), fx * (1 - fy), (1 - fx) * fy, fx * fy],
        });
    }

    corners = [];
    yield frame(`Done: ${results.length} sample(s): ${results.join(", ")}.`, 9, { values: [...results] });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A texel is a constant-colored square, but a sample can land anywhere inside it. Bilinear sampling treats the texture as a grid of points and blends the four nearest ones by how close the sample is to each: exactly one texel when the sample sits on a corner, an even mix when it sits in the middle. It is the cheapest interpolation that removes blocky magnification.",
        invariants: [
            "The four corner weights are nonnegative and sum to one, so the result is a convex combination.",
            "A sample exactly on a texel returns that texel with weight one.",
            "Clamping the coordinate to the border makes edge samples reuse the edge texels.",
        ],
        correctness:
            "Write the sample as (x0 + fx, y0 + fy) with fx, fy in [0, 1). Successive linear interpolation is an affine combination: along x it produces the exact value of the texture on the segment between the two texels, and along y it interpolates those two segment values. Expanding the two blends gives c00(1-fx)(1-fy) + c10 fx(1-fy) + c01(1-fx)fy + c11 fxfy, whose coefficients are the bilinear basis weights; they are nonnegative and sum to (1-fx+fx)(1-fy+fy) = 1. Hence the result lies between the minimum and maximum corner value, equals the corner when the fractions are 0 or 1 (up to the border clamp), and reduces to the constant for a constant texture.",
        complexityRationale:
            "Each sample performs a fixed number of arithmetic operations and four texel reads, independent of the texture size, so S samples cost O(S) time. Only the result list grows, giving O(S) space.",
        uses: [
            "Magnifying textures in rasterizers and image viewers",
            "Resampling images for rotation and scaling",
            "Height-field lookups in terrain and displacement shaders",
        ],
        references: [
            "T. Akenine-Möller, E. Haines, N. Hoffman, Real-Time Rendering, Chapter 6",
            "A. Watt, 3D Computer Graphics, texture mapping chapters",
            "J. Blinn, 'What is a pixel?', IEEE Computer Graphics and Applications, 2005",
        ],
        workedExample:
            "On the 4×4 texture above, the sample (0.5, 0.5) maps to x = 1.5, y = 1.5, so x0 = y0 = 1, x1 = y1 = 2, and fx = fy = 0.5. The corners are 80, 160, 100, 180; the top blend is 120 and the bottom blend is 140, so the result is 130, the average of the four texels.",
    },
    id: "bilinear-texture-sampling",
    name: "Bilinear Texture Sampling",
    category: "computer-graphics",
    complexity: { time: "O(S)", space: "O(S)" },
    defaultInput: { texture: DEFAULT_TEXTURE, samples: DEFAULT_SAMPLES },
    visualType: "grid",
    run,
    pseudocode: [
        "read the texture and the normalized sample coordinates",
        "for each sample (u, v)",
        "map to texel space x = u (W - 1), y = v (H - 1)",
        "x0 = floor x, y0 = floor y; clamp x1 = x0 + 1, y1 = y0 + 1",
        "fx = x - x0, fy = y - y0",
        "read c00, c10, c01, c11 at the four corners",
        "top = c00 (1 - fx) + c10 fx",
        "bottom = c01 (1 - fx) + c11 fx",
        "value = top (1 - fy) + bottom fy",
        "done: report every sampled value",
    ],
};

export default module;
