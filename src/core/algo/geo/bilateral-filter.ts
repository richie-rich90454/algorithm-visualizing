/**
 * bilateral-filter.ts – Edge-preserving image smoothing
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Average each pixel over a local window, but weight each neighbor by two
 * Gaussians: one over the spatial offset and one over the intensity
 * difference. Nearby pixels of similar brightness contribute almost fully,
 * while a neighbor across a strong edge is nearly ignored. The result is a
 * smoothing filter that blurs flat regions without rounding off edges, unlike
 * a plain Gaussian blur.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(rows * cols * radius^2) – one window per pixel
 *   Space: O(rows * cols) for the output plus O(radius^2) spatial weights
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The pixel being filtered is YELLOW (active).
 *   - Finished pixels are GREEN (sorted); pending pixels keep their input gray.
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - A constant image is reproduced exactly.
 *   - Every output lies between the minimum and maximum of its window.
 */
import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

function defaultImage(): number[][] {
    return Array.from({ length: 7 }, (_, r) =>
        Array.from({ length: 7 }, (_, c) => (c < 3 ? 40 + r * 2 : 200 - r * 2)),
    );
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            image?: number[][];
            radius?: number;
            sigmaSpace?: number;
            sigmaRange?: number;
        } | null) ?? {};
    const image = task.image ?? defaultImage();
    const radius = Math.min(Math.max(Math.floor(task.radius ?? 2), 1), 6);
    const sigmaSpace = Math.max(task.sigmaSpace ?? 1.5, 0.1);
    const sigmaRange = Math.max(task.sigmaRange ?? 30, 0.1);
    const rows = image.length;
    const cols = image[0]?.length ?? 0;
    const output: number[][] = Array.from({ length: rows }, (_, r) =>
        Array.from({ length: cols }, (_, c) => image[r]?.[c] ?? 0),
    );
    const done: boolean[][] = Array.from({ length: rows }, () =>
        Array.from({ length: cols }, () => false),
    );

    const spatial: number[][] = [];
    for (let dr = -radius; dr <= radius; dr += 1) {
        const row: number[] = [];
        for (let dc = -radius; dc <= radius; dc += 1) {
            row.push(Math.exp(-(dr * dr + dc * dc) / (2 * sigmaSpace * sigmaSpace)));
        }
        spatial.push(row);
    }

    let step = 0;
    const snapshot = (
        current: [number, number] | null,
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let r = 0; r < rows; r += 1) {
            for (let c = 0; c < cols; c += 1) {
                const finished = done[r]?.[c] ?? false;
                const isCurrent = current !== null && current[0] === r && current[1] === c;
                const state: EntityState = isCurrent ? "active" : finished ? "sorted" : "unvisited";
                const value = finished ? (output[r]?.[c] ?? 0) : (image[r]?.[c] ?? 0);
                entities.push({
                    id: `cell-${r}-${c}`,
                    type: "cell" as const,
                    label: String(Math.round(value)),
                    value: Math.round(value),
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: r, col: c, value: Number(value.toFixed(6)), done: finished },
                });
            }
        }
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: { rows, cols, radius, sigmaSpace, sigmaRange, ...meta },
        };
    };

    yield snapshot(null, `Copy the ${rows}x${cols} image into the output buffer.`, 0);

    for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
            const center = image[r]?.[c] ?? 0;
            yield snapshot([r, c], `Filter pixel (${r}, ${c}) with value ${center}.`, 1, {
                row: r,
                col: c,
            });

            const neighbors: Array<[number, number, number]> = [];
            for (let dr = -radius; dr <= radius; dr += 1) {
                for (let dc = -radius; dc <= radius; dc += 1) {
                    const nr = r + dr;
                    const nc = c + dc;
                    if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
                    neighbors.push([nr, nc, image[nr]?.[nc] ?? 0]);
                }
            }
            yield snapshot([r, c], `Gathered ${neighbors.length} neighbor(s) in the window.`, 1, {
                row: r,
                col: c,
                neighbors: neighbors.length,
            });

            const spatialWeights = neighbors.map(
                ([nr, nc]) => spatial[nr - r + radius]?.[nc - c + radius] ?? 0,
            );
            yield snapshot([r, c], `Applied spatial Gaussian weights for pixel (${r}, ${c}).`, 2, {
                row: r,
                col: c,
                spatialSum: Number(spatialWeights.reduce((a, b) => a + b, 0).toFixed(4)),
            });

            const weights = neighbors.map(([nr, nc, value], index) => {
                const difference = value - center;
                return (
                    (spatialWeights[index] ?? 0) *
                    Math.exp(-(difference * difference) / (2 * sigmaRange * sigmaRange))
                );
            });
            yield snapshot([r, c], `Multiplied by range Gaussian weights around ${center}.`, 3, {
                row: r,
                col: c,
                rangeSum: Number(weights.reduce((a, b) => a + b, 0).toFixed(4)),
            });

            const weightSum = weights.reduce((a, b) => a + b, 0);
            const weighted = neighbors.reduce(
                (sum, [, , value], index) => sum + (weights[index] ?? 0) * value,
                0,
            );
            const filtered = weightSum > 0 ? weighted / weightSum : center;
            (output[r] as number[])[c] = filtered;
            (done[r] as boolean[])[c] = true;
            yield snapshot([r, c], `Pixel (${r}, ${c}) filtered to ${filtered.toFixed(2)}.`, 4, {
                row: r,
                col: c,
                filtered: Number(filtered.toFixed(4)),
                weightSum: Number(weightSum.toFixed(4)),
            });
        }
    }

    yield snapshot(null, `Bilateral filtering complete: edges kept, flat regions smoothed.`, 5, {
        grid: output.map((row) => row.map((value) => value.toFixed(3)).join(",")),
    });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A Gaussian blur mixes every neighbor regardless of brightness, which is why it softens edges. The bilateral filter adds a second Gaussian that compares brightness: a neighbor on the far side of an edge has a large intensity difference, so its weight collapses to almost zero. Inside a flat region the two Gaussians agree and the filter behaves like an ordinary blur.",
        invariants: [
            "Weights are non-negative and the center pixel always has weight one in the range term.",
            "The output is a convex combination of window values, so it cannot leave their range.",
            "A constant image has zero intensity differences, so the weights normalize back to the same constant.",
        ],
        correctness:
            "The filter is a normalized weighted average over the window. Because every weight is positive, the result lies in the convex hull of the window values, which gives the range guarantee. When the image is constant the range weights are all one, and the spatial weights sum to the same total in numerator and denominator, so the value is reproduced exactly. Across an edge the range term suppresses the contribution of the opposite side, leaving the edge value essentially intact.",
        complexityRationale:
            "Each pixel visits a (2*radius+1)^2 window, so the cost is rows * cols * radius^2. The spatial table is radius^2 and the output is one image.",
        uses: [
            "Noise reduction before edge detection or segmentation",
            "HDR tone mapping where halos must be avoided",
            "Depth-map and mesh denoising that preserves creases",
        ],
        references: [
            "Tomasi and Manduchi, Bilateral Filtering for Gray and Color Images, ICCV (1998)",
            "Paris et al., Bilateral Filtering: Theory and Applications, Foundations and Trends in Computer Graphics (2009)",
        ],
        workedExample:
            "A window straddling an edge from 40 to 200: with sigmaRange = 30 an opposite-side neighbor differs by 160, so its range weight is exp(-160^2/1800) ≈ 7e-7, effectively zero. Same-side neighbors differ by a few units and keep most of their spatial weight, so the edge stays near 40 or near 200 instead of averaging to 120.",
    },
    id: "bilateral-filter",
    name: "Bilateral Filter",
    category: "geometry",
    complexity: { time: "O(rows * cols * radius^2)", space: "O(rows * cols + radius^2)" },
    defaultInput: { image: defaultImage(), radius: 2, sigmaSpace: 1.5, sigmaRange: 30 },
    visualType: "grid",
    run,
    pseudocode: [
        "copy the input image into an output buffer",
        "for every pixel (r, c), gather neighbors inside the radius window",
        "weight each neighbor by a spatial Gaussian of its offset",
        "multiply by a range Gaussian of its intensity difference",
        "normalize the weights and write the weighted average",
        "done: edges stay sharp while flat regions are smoothed",
    ],
};

export default module;
