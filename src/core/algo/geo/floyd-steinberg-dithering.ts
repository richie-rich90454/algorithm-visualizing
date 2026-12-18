/**
 * floyd-steinberg-dithering.ts – Error-diffusion halftoning
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Convert a grayscale image to black and white while preserving its average
 * tone. Pixels are visited in raster order; each one is quantized to 0 or 255,
 * and the quantization error is pushed onto the not-yet-visited neighbors with
 * the classic 7/16, 3/16, 5/16, 1/16 weights. Neighboring pixels therefore
 * absorb the error and trade off against each other, producing a fine dot
 * pattern instead of hard bands.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(rows * cols) – one pass, constant work per pixel
 *   Space: O(rows * cols) for the floating-point error buffer
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The pixel being quantized is YELLOW (active).
 *   - Quantized white pixels are GREEN (sorted); black pixels are BLUE (visited).
 *   - Unprocessed pixels keep their gray value and stay gray.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The output has only two tones, 0 and 255.
 *   - The mean tone of the output tracks the mean of the input.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_IMAGE: number[][] = [
    [20, 40, 60, 80, 100, 120, 140, 160],
    [40, 70, 90, 110, 130, 150, 170, 180],
    [60, 90, 130, 150, 170, 190, 200, 190],
    [80, 110, 150, 200, 220, 210, 190, 170],
    [100, 130, 170, 220, 240, 220, 190, 150],
    [120, 150, 190, 210, 220, 200, 170, 130],
    [140, 170, 200, 190, 170, 150, 120, 90],
    [160, 180, 190, 170, 150, 120, 90, 60],
];

function clamp(value: number): number {
    return Math.max(0, Math.min(255, value));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { image?: number[][]; threshold?: number } | null) ?? {};
    const image = task.image ?? DEFAULT_IMAGE;
    const threshold = task.threshold ?? 128;
    const rows = image.length;
    const cols = image[0]?.length ?? 0;
    const buffer = image.map((row) => row.map((value) => clamp(value)));
    const output: number[][] = Array.from({ length: rows }, () =>
        Array.from({ length: cols }, () => 0),
    );
    const processed: boolean[][] = Array.from({ length: rows }, () =>
        Array.from({ length: cols }, () => false),
    );
    let step = 0;

    const snapshot = (
        current: [number, number] | null,
        description: string,
        codeLineNumber: number,
        meta: Record<string, number | string | string[]> = {},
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
                    label: done
                        ? String(output[r]?.[c] ?? 0)
                        : String(Math.round(buffer[r]?.[c] ?? 0)),
                    value: done ? (output[r]?.[c] ?? 0) : Math.round(buffer[r]?.[c] ?? 0),
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: {
                        row: r,
                        col: c,
                        value: Math.round(buffer[r]?.[c] ?? 0),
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
            meta: { rows, cols, threshold, ...meta },
        };
    };

    yield snapshot(null, `Copy the ${rows}x${cols} grayscale image into an error buffer.`, 0);

    for (let r = 0; r < rows; r += 1) {
        yield snapshot(null, `Scan row ${r} from left to right.`, 1, { row: r });
        let clamped = 0;
        for (let c = 0; c < cols; c += 1) {
            const old = buffer[r]?.[c] ?? 0;
            const quantized = old < threshold ? 0 : 255;
            (output[r] as number[])[c] = quantized === 255 ? 1 : 0;
            (processed[r] as boolean[])[c] = true;
            const error = old - quantized;
            yield snapshot([r, c], `Pixel (${r}, ${c}): ${Math.round(old)} -> ${quantized}.`, 2, {
                row: r,
                col: c,
                old: Math.round(old),
                quantized,
            });

            if (Math.abs(error) > 1e-9) {
                yield snapshot(
                    [r, c],
                    `Quantization error at (${r}, ${c}) is ${error.toFixed(2)}.`,
                    3,
                    {
                        row: r,
                        col: c,
                        error: Number(error.toFixed(4)),
                    },
                );
                const shares: Array<[[number, number], number]> = [
                    [[r, c + 1], (7 / 16) * error],
                    [[r + 1, c - 1], (3 / 16) * error],
                    [[r + 1, c], (5 / 16) * error],
                    [[r + 1, c + 1], (1 / 16) * error],
                ];
                let spread = 0;
                for (const [[nr, nc], share] of shares) {
                    if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
                    const before = buffer[nr]?.[nc] ?? 0;
                    const next = clamp(before + share);
                    if (next !== before + share) clamped += 1;
                    (buffer[nr] as number[])[nc] = next;
                    spread += 1;
                }
                yield snapshot([r, c], `Diffuse the error to ${spread} neighbor(s).`, 4, {
                    row: r,
                    col: c,
                    spread,
                });
            }
        }
        yield snapshot(null, `Row ${r} finished; ${clamped} neighbor value(s) were clamped.`, 4, {
            row: r,
            clamped,
        });
    }

    yield snapshot(null, `Dithering complete: ${rows * cols} pixels reduced to two tones.`, 5, {
        grid: output.map((row) => row.join("")),
    });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Rounding each pixel on its own throws away the fractional tone and creates ugly bands. Error diffusion keeps that fraction alive: whatever a pixel could not represent is handed to its unvisited neighbors, so locally the black and white dots average out to the intended gray. The asymmetric weights push most of the error forward and slightly downward, which is why the dots form a characteristic diagonal texture.",
        invariants: [
            "Every pixel is quantized exactly once, in raster order.",
            "The sum of the buffer plus the not-yet-diffused error stays close to the original tone.",
            "The output contains only the two tones 0 and 255.",
        ],
        correctness:
            "At each step the buffer value equals the original tone plus all error received from earlier pixels. Writing quantized plus error back to the neighbors conserves that quantity locally: the error removed from the current pixel is exactly the error added to its neighbors, apart from clamping at the ends of the range. Hence the total tone is preserved whenever no clamping occurs, and the final binary image approximates the input average. Raster order guarantees that every neighbor is still unvisited when it receives error, so no contribution is lost or applied twice.",
        complexityRationale:
            "Each pixel is read once and writes to at most four neighbors, so the work is proportional to the number of pixels. The floating-point buffer is the same size as the image, giving linear space.",
        uses: [
            "Preparing photographs for one-bit displays and printing",
            "Halftoning textures for retro and embedded graphics",
            "Illustrating error diffusion in image-processing courses",
        ],
        references: [
            "Floyd and Steinberg, An Adaptive Algorithm for Spatial Grayscale, Proc. SID (1976)",
            "Ulichney, Digital Halftoning, MIT Press (1987)",
        ],
        workedExample:
            "A uniform gray of 128 on a two-pixel row with threshold 128: the first pixel becomes 255 with error -127, so the second receives 128 - 7/16*127 ≈ 72 and becomes 0. The two outputs average 127.5, almost exactly the input tone.",
    },
    id: "floyd-steinberg-dithering",
    name: "Floyd-Steinberg Dithering",
    category: "geometry",
    complexity: { time: "O(rows * cols)", space: "O(rows * cols)" },
    defaultInput: { image: DEFAULT_IMAGE, threshold: 128 },
    visualType: "grid",
    run,
    pseudocode: [
        "copy the grayscale image into a floating-point error buffer",
        "for each row top to bottom, for each column left to right",
        "quantize the pixel to 0 or 255 against the midpoint threshold",
        "compute the quantization error: old value minus new value",
        "add 7/16 right, 3/16 down-left, 5/16 down, 1/16 down-right, clamping to [0, 255]",
        "done: the binary image preserves the average tone",
    ],
};

export default module;
