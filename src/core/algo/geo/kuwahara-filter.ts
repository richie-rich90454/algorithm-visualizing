/**
 * kuwahara-filter.ts – Edge-preserving smoothing from quadrant statistics.
 * Each pixel's window is split into four overlapping quadrants; the mean of
 * the lowest-variance quadrant is written out. Time O(rows*cols*radius^2),
 * Space O(rows*cols).
 */
import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Quadrant {
    mean: number;
    variance: number;
}

function defaultImage(): number[][] {
    return Array.from({ length: 8 }, (_, r) =>
        Array.from({ length: 8 }, (_, c) =>
            c < 4 ? 60 + ((r * 7 + c * 3) % 5) : 180 - ((r * 5 + c * 2) % 6),
        ),
    );
}

function quadrantStats(
    image: number[][],
    r: number,
    c: number,
    radius: number,
    rows: number,
    cols: number,
): Quadrant[] {
    const ranges: Array<[number, number, number, number]> = [
        [r - radius, r, c - radius, c],
        [r - radius, r, c, c + radius],
        [r, r + radius, c - radius, c],
        [r, r + radius, c, c + radius],
    ];
    return ranges.map(([r0, r1, c0, c1]) => {
        const values: number[] = [];
        for (let rr = Math.max(0, r0); rr <= Math.min(rows - 1, r1); rr += 1) {
            for (let cc = Math.max(0, c0); cc <= Math.min(cols - 1, c1); cc += 1) {
                values.push(image[rr]?.[cc] ?? 0);
            }
        }
        if (values.length === 0) return { mean: 0, variance: 0 };
        const mean = values.reduce((a, b) => a + b, 0) / values.length;
        const variance =
            values.reduce((a, b) => a + (b - mean) * (b - mean), 0) / values.length;
        return { mean, variance };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { image?: number[][]; radius?: number } | null) ?? {};
    const image = task.image ?? defaultImage();
    const radius = Math.min(Math.max(Math.floor(task.radius ?? 2), 1), 4);
    const rows = image.length;
    const cols = image[0]?.length ?? 0;
    const output = image.map((row) => row.slice());
    const done = Array.from({ length: rows }, () =>
        Array.from({ length: cols }, () => false),
    );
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
            meta: { rows, cols, radius, ...meta },
        };
    };

    yield snapshot(null, `Copy the ${rows}x${cols} image into the output buffer.`, 0);

    for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
            yield snapshot([r, c], `Filter pixel (${r}, ${c}).`, 1, { row: r, col: c });

            const quadrants = quadrantStats(image, r, c, radius, rows, cols);
            yield snapshot([r, c], `Measure the mean and variance of the four quadrants.`, 2, {
                row: r,
                col: c,
                variances: quadrants.map((q) => Number(q.variance.toFixed(3))),
            });

            let best = 0;
            for (let q = 1; q < quadrants.length; q += 1) {
                if ((quadrants[q]?.variance ?? 0) < (quadrants[best]?.variance ?? 0)) best = q;
            }
            yield snapshot([r, c], `Quadrant ${best} has the smallest variance; select it.`, 3, {
                row: r,
                col: c,
                best,
                bestVariance: Number((quadrants[best]?.variance ?? 0).toFixed(4)),
            });

            const filtered = quadrants[best]?.mean ?? 0;
            (output[r] as number[])[c] = filtered;
            (done[r] as boolean[])[c] = true;
            yield snapshot([r, c], `Write the quadrant mean ${filtered.toFixed(2)} at (${r}, ${c}).`, 4, {
                row: r,
                col: c,
                filtered: Number(filtered.toFixed(4)),
            });
        }
    }

    yield snapshot(null, `Kuwahara filtering complete: flat regions smoothed, edges kept.`, 5, {
        grid: output.map((row) => row.map((value) => value.toFixed(3)).join(",")),
    });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A plain blur averages across an edge and softens it. The Kuwahara filter instead looks at four quadrants of the window around each pixel, measures how uniform each one is, and copies the average of the most uniform quadrant. On a flat area all four quadrants agree; next to an edge the quadrant that stays on one side wins, so the edge is not blended away.",
        invariants: [
            "The four quadrants together cover the whole window, and each contains the center pixel.",
            "The output pixel is the mean of one quadrant, so it lies between that quadrant's minimum and maximum.",
            "The selected quadrant has the smallest estimated variance among the four.",
        ],
        correctness:
            "The variance of a quadrant measures how spread out its intensities are. If a quadrant straddles an edge its variance is large, while a quadrant that lies on one side of the edge is nearly flat and has a small variance. Selecting the minimum-variance quadrant and writing its mean therefore averages only pixels that belong to the same region as the center, which smooths noise without mixing across boundaries. On a constant image every variance is zero and the mean equals the constant, so the filter reproduces it exactly.",
        complexityRationale:
            "Each pixel examines a (2*radius+1)^2 window, split into four quadrants, so the work per pixel is proportional to radius^2. The output buffer is one image and the done flags are another, giving O(rows*cols) space.",
        uses: [
            "Preprocessing noisy medical and satellite imagery while keeping edges",
            "Artistic and painterly image effects",
            "Stereo and depth-map smoothing that must not cross discontinuities",
        ],
        references: [
            "Kuwahara et al., Digital Processing of Biomedical Images, Plenum Press (1976)",
            "Kyprianidis et al., Anisotropic Kuwahara Filtering on the GPU, GPU Pro (2010)",
        ],
        workedExample:
            "Take a window straddling an edge from 40 to 200 with radius 1. The two quadrants on the dark side have values near 40 and tiny variance, while the quadrants spanning the edge have mean near 120 and large variance. The minimum-variance quadrant is one of the dark ones, so the output stays near 40 instead of being pulled toward 120.",
    },
    id: "kuwahara-filter",
    name: "Kuwahara Filter",
    category: "geometry",
    complexity: { time: "O(rows * cols * radius^2)", space: "O(rows * cols)" },
    defaultInput: { image: defaultImage(), radius: 2 },
    visualType: "grid",
    run,
    pseudocode: [
        "copy the image into an output buffer",
        "for every pixel (r, c)",
        "measure the mean and variance of each quadrant in the window",
        "choose the quadrant with the smallest variance",
        "write that quadrant's mean into the output",
        "done: flat regions are smoothed while edges survive",
    ],
};

export default module;
