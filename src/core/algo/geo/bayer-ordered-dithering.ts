/**
 * bayer-ordered-dithering.ts – Ordered dithering with a Bayer threshold matrix
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Converts a grayscale image to two tones without error diffusion. A Bayer
 * matrix assigns every pixel position a fixed threshold; the pixel turns white
 * when its gray value exceeds that threshold. The matrix is built recursively:
 * a 2x2 seed [[0, 2], [3, 1]] is expanded by replacing each entry v with the
 * four values 4v, 4v + 2, 4v + 3, 4v + 1. The result is a regular cross-hatch
 * pattern whose local density tracks the input tone.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(rows * cols) – one comparison per pixel
 *   Space: O(rows * cols) for the threshold and output buffers
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The pixel being quantized is YELLOW (active).
 *   - White output pixels are GREEN (sorted); black output pixels are BLUE.
 *   - Unprocessed pixels keep their gray value and stay gray.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The threshold matrix is a permutation of 0 .. n^2-1.
 *   - The output has only two tones.
 *   - Unlike error diffusion, each pixel decision is independent.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_IMAGE: number[][] = [
    [10, 20, 30, 40, 50, 60, 70, 80],
    [20, 45, 70, 95, 120, 145, 170, 195],
    [30, 70, 110, 150, 190, 230, 240, 220],
    [40, 95, 150, 205, 245, 250, 235, 200],
    [50, 120, 190, 245, 255, 250, 220, 180],
    [60, 145, 230, 250, 250, 235, 195, 160],
    [70, 170, 240, 235, 220, 195, 165, 140],
    [80, 195, 220, 200, 180, 160, 140, 120],
];

/**
 * Build a Bayer threshold matrix of the requested power-of-two order.
 *
 * @param order Side length, a power of two of at least 2.
 * @returns The order x order matrix of ranks.
 */
function bayerMatrix(order: number): number[][] {
    let matrix: number[][] = [
        [0, 2],
        [3, 1],
    ];
    let size = 2;
    while (size < order) {
        const next: number[][] = Array.from({ length: size * 2 }, () =>
            Array.from({ length: size * 2 }, () => 0),
        );
        for (let r = 0; r < size; r += 1) {
            for (let c = 0; c < size; c += 1) {
                const base = 4 * (matrix[r]?.[c] ?? 0);
                (next[r] as number[])[c] = base;
                (next[r] as number[])[c + size] = base + 2;
                (next[r + size] as number[])[c] = base + 3;
                (next[r + size] as number[])[c + size] = base + 1;
            }
        }
        matrix = next;
        size *= 2;
    }
    return matrix;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { image?: number[][] } | null) ?? {};
    const image = task.image ?? DEFAULT_IMAGE;
    const rows = image.length;
    const cols = image[0]?.length ?? 0;

    let order = 2;
    while (order < Math.max(rows, cols)) order *= 2;
    // A single expansion is always shown so the recursive step stays visible.
    if (order < 4) order = 4;

    const output: number[][] = Array.from({ length: rows }, () => Array.from({ length: cols }, () => 0));
    const processed: boolean[][] = Array.from({ length: rows }, () => Array.from({ length: cols }, () => false));
    let step = 0;

    const snapshot = (
        current: [number, number] | null,
        description: string,
        codeLineNumber: number,
        meta: Record<string, number | string | number[][] | string[]> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let r = 0; r < rows; r += 1) {
            for (let c = 0; c < cols; c += 1) {
                const done = processed[r]?.[c] ?? false;
                const isCurrent = current !== null && current[0] === r && current[1] === c;
                const state: EntityState = isCurrent
                    ? "active"
                    : done
                      ? (output[r]?.[c] ?? 0) === 1
                          ? "sorted"
                          : "visited"
                      : "unvisited";
                entities.push({
                    id: `cell-${r}-${c}`,
                    type: "cell" as const,
                    label: done ? String(output[r]?.[c] ?? 0) : String(Math.round(image[r]?.[c] ?? 0)),
                    value: done ? (output[r]?.[c] ?? 0) : Math.round(image[r]?.[c] ?? 0),
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: {
                        row: r,
                        col: c,
                        value: Math.round(image[r]?.[c] ?? 0),
                        output: output[r]?.[c] ?? 0,
                        processed: done,
                    },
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
            meta: { rows, cols, order, ...meta },
        };
    };

    let matrix: number[][] = [
        [0, 2],
        [3, 1],
    ];
    let size = 2;
    yield snapshot(null, "Start from the 2x2 Bayer seed matrix.", 0, { matrixSize: size });

    while (size < order) {
        matrix = bayerMatrix(size * 2);
        size *= 2;
        yield snapshot(null, `Expand every entry into a 2x2 block – now ${size}x${size}.`, 1, {
            matrixSize: size,
        });
    }

    yield snapshot(null, `The threshold matrix matches the ${order}x${order} tile size.`, 2, {
        matrixSize: size,
    });

    const thresholds: number[][] = Array.from({ length: rows }, (_, r) =>
        Array.from({ length: cols }, (_, c) => {
            const rank = matrix[r % order]?.[c % order] ?? 0;
            return ((rank + 0.5) / (order * order)) * 255;
        }),
    );
    yield snapshot(null, "Normalize every rank to a threshold in [0, 255].", 3, {
        thresholds,
    });

    for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
            const value = image[r]?.[c] ?? 0;
            const threshold = thresholds[r]?.[c] ?? 0;
            const on = value > threshold;
            (output[r] as number[])[c] = on ? 1 : 0;
            (processed[r] as boolean[])[c] = true;
            yield snapshot(
                [r, c],
                `Pixel (${r}, ${c}): ${value} versus threshold ${threshold.toFixed(1)} -> ${on ? 1 : 0}.`,
                4,
                { row: r, col: c, value, threshold: Number(threshold.toFixed(4)), output: on ? 1 : 0 },
            );
        }
    }

    yield snapshot(null, "Every pixel is quantized to black or white.", 5, {
        output: output.map((row) => row.join("")),
    });

    yield snapshot(null, "Done: the ordered pattern reproduces the average tone.", 6, {
        output: output.map((row) => row.join("")),
        thresholds,
    });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Ordered dithering trades randomness for a fixed threshold pattern. A Bayer matrix gives neighboring pixels very different thresholds, so a uniform gray region turns into a regular checkerboard of black and white whose density matches the tone. Because each decision depends only on the pixel and its position, the result is stable and trivially parallel, at the cost of a visible cross-hatch texture.",
        invariants: [
            "The Bayer matrix contains every rank from 0 to n^2 - 1 exactly once.",
            "Each pixel is compared against exactly one threshold derived from its tile position.",
            "A pixel is set to white if and only if its gray value exceeds its threshold.",
        ],
        correctness:
            "Within one n x n tile the thresholds are a permutation of (k + 0.5) / n^2 for k = 0 .. n^2 - 1, so the expected number of white pixels for a constant gray g is the count of thresholds below g, which is proportional to g. Repeating the tile over the image keeps that density locally, so the average tone is preserved in expectation and the pattern contains no directional bias. Since the decision is a pure comparison, the output is always binary.",
        complexityRationale:
            "Building the matrix doubles its side at most log(max(rows, cols)) times, for O(n^2) total entries, and the pixel loop does one comparison each. The threshold and output buffers dominate the space.",
        uses: [
            "One-bit displays and e-ink screens",
            "Retro and embedded graphics with limited palettes",
            "Fast halftoning where parallel, position-independent decisions matter",
        ],
        references: [
            "Bayer, An Optimum Method for Two-Level Rendition of Continuous-Tone Pictures, IEEE ICC (1973)",
            "Ulichney, Digital Halftoning, MIT Press (1987)",
        ],
        workedExample:
            "With the 2x2 matrix [[0, 2], [3, 1]] the thresholds are 32, 160, 224, 96. A constant gray of 128 turns on only the first two positions, so half the pixels are white on average, matching 128/255.",
    },
    id: "bayer-ordered-dithering",
    name: "Bayer Ordered Dithering",
    category: "geometry",
    complexity: { time: "O(rows * cols)", space: "O(rows * cols)" },
    defaultInput: { image: DEFAULT_IMAGE },
    visualType: "grid",
    run,
    pseudocode: [
        "start with the 2x2 Bayer matrix [[0, 2], [3, 1]]",
        "expand each entry v into 4v, 4v+2, 4v+3, 4v+1",
        "repeat the expansion until the matrix covers the image tile",
        "normalize each rank to a threshold in [0, 255]",
        "compare every pixel against its tile threshold",
        "output white when the pixel exceeds the threshold, else black",
        "done: the binary pattern preserves the average tone",
    ],
};

export default module;
