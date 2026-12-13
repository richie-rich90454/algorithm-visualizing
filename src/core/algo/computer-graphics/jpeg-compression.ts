/**
 * jpeg-compression.ts - Baseline JPEG 8x8 Block Encoding
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * JPEG compresses an image in independent 8x8 blocks. Each block is level
 * shifted, transformed with the 2D discrete cosine transform so the energy
 * concentrates in a few low-frequency coefficients, quantized with a table
 * scaled by the quality setting, and finally serialized in zigzag order with
 * run-length coding of the zeros. Quantization is lossy and is where almost
 * all of the compression comes from; the rest is a reversible pipeline.
 *
 *   F[v][u] = 1/4 C(u) C(v) sum_x sum_y f[y][x] cos((2x+1)u pi/16) cos((2y+1)v pi/16)
 *
 * with C(0) = 1/sqrt(2) and C(k) = 1 otherwise.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(64^2) for the direct DCT of one block, O(64) for the rest
 *   Space: O(64) for the block and its coefficient arrays
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One grid cell per sample, 8 rows by 8 columns.
 *   - The coefficient being scanned is YELLOW (comparing).
 *   - Scanned coefficients are GREEN (sorted); the DC term is PURPLE (pivot).
 *   - meta carries the shifted block, the DCT, the quantizers, the quantized
 *     coefficients in zigzag order, and the token stream.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

const SIZE = 8;

const DEFAULT_BLOCK: number[][] = [
    [52, 55, 61, 66, 70, 61, 64, 73],
    [63, 59, 55, 90, 109, 85, 69, 72],
    [62, 59, 68, 113, 144, 104, 66, 73],
    [63, 58, 71, 122, 154, 106, 70, 77],
    [67, 61, 68, 104, 126, 88, 68, 70],
    [79, 65, 60, 70, 77, 68, 58, 75],
    [85, 71, 64, 59, 55, 61, 65, 83],
    [87, 79, 69, 68, 65, 76, 78, 94],
];

/** Standard luminance quantization table from the JPEG specification. */
const BASE_QUANT: number[][] = [
    [16, 11, 10, 16, 24, 40, 51, 61],
    [12, 12, 14, 19, 26, 58, 60, 55],
    [14, 13, 16, 24, 40, 57, 69, 56],
    [14, 17, 22, 29, 51, 87, 80, 62],
    [18, 22, 37, 56, 68, 109, 103, 77],
    [24, 35, 55, 64, 81, 104, 113, 92],
    [49, 64, 78, 87, 103, 121, 120, 101],
    [72, 92, 95, 98, 112, 100, 103, 99],
];

/** The standard zigzag scan: diagonals alternating direction. */
function zigzagOrder(): Array<[number, number]> {
    const order: Array<[number, number]> = [];
    for (let sum = 0; sum < 2 * SIZE - 1; sum += 1) {
        const diagonal: Array<[number, number]> = [];
        for (let row = 0; row < SIZE; row += 1) {
            const col = sum - row;
            if (col >= 0 && col < SIZE) diagonal.push([row, col]);
        }
        if (sum % 2 === 0) diagonal.reverse();
        order.push(...diagonal);
    }
    return order;
}

const ZIGZAG = zigzagOrder();

function normalize(input: unknown): { block: number[][]; quality: number } {
    const task = (input as { block?: unknown; quality?: unknown } | null) ?? {};
    const raw = Array.isArray(task.block) && task.block.length > 0 ? task.block : DEFAULT_BLOCK;
    const block = Array.from({ length: SIZE }, (_, row) =>
        Array.from({ length: SIZE }, (_, col) => {
            const value = Number((raw as unknown[][])[row]?.[col] ?? 0);
            return Number.isFinite(value) ? Math.max(0, Math.min(255, Math.round(value))) : 0;
        }),
    );
    const quality = Number.isFinite(task.quality)
        ? Math.max(1, Math.min(100, Math.floor(Number(task.quality))))
        : 75;
    return { block, quality };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { block, quality } = normalize(input);

    const scale = quality < 50 ? Math.floor(5000 / quality) : 200 - quality * 2;
    const quant: number[][] = BASE_QUANT.map((line) =>
        line.map((base) => Math.max(1, Math.min(255, Math.floor((base * scale + 50) / 100)))),
    );

    const shifted = block.map((line) => line.map((value) => value - 128));
    const cosine = Array.from({ length: SIZE }, (_, u) =>
        Array.from({ length: SIZE }, (_, x) => Math.cos(((2 * x + 1) * u * Math.PI) / (2 * SIZE))),
    );
    const norm = (u: number): number => (u === 0 ? 1 / Math.sqrt(2) : 1);

    const dct: number[][] = Array.from({ length: SIZE }, () => new Array<number>(SIZE).fill(0));
    for (let v = 0; v < SIZE; v += 1) {
        for (let u = 0; u < SIZE; u += 1) {
            let sum = 0;
            for (let y = 0; y < SIZE; y += 1) {
                for (let x = 0; x < SIZE; x += 1) {
                    sum += shifted[y]![x]! * cosine[u]![x]! * cosine[v]![y]!;
                }
            }
            dct[v]![u] = 0.25 * norm(u) * norm(v) * sum;
        }
    }

    const roundedDct = dct.map((line) => line.map((value) => {
        const rounded = Math.round(value);
        return rounded === 0 ? 0 : rounded;
    }));
    const quantized = dct.map((line, v) => line.map((value, u) => {
        const rounded = Math.round(value / quant[v]![u]!);
        return rounded === 0 ? 0 : rounded;
    }));

    const zigzagValues = ZIGZAG.map(([row, col]) => quantized[row]![col]!);
    const tokens: Array<[number, number]> = [];
    let runLength = 0;
    for (const value of zigzagValues) {
        if (value === 0) {
            runLength += 1;
        } else {
            tokens.push([runLength, value]);
            runLength = 0;
        }
    }
    const eob = runLength > 0;
    if (eob) tokens.push([0, 0]);

    let phase: "pixel" | "shifted" | "dct" | "quant" | "zigzag" = "pixel";
    let current = -1;
    let scanned = 0;
    let tokenCount = 0;
    let step = 0;

    const cellValue = (row: number, col: number): number => {
        if (phase === "shifted") return shifted[row]![col]!;
        if (phase === "dct") return roundedDct[row]![col]!;
        if (phase === "quant") return quantized[row]![col]!;
        if (phase === "zigzag") {
            const index = ZIGZAG.findIndex(([r, c]) => r === row && c === col);
            return index < scanned ? index : -1;
        }
        return block[row]![col]!;
    };

    const frame = (description: string, line: number, extra: Record<string, MetaValue> = {}): VisualFrame => {
        const currentPair = current >= 0 ? ZIGZAG[current] : undefined;
        const entities: VisualEntity[] = [];
        for (let row = 0; row < SIZE; row += 1) {
            for (let col = 0; col < SIZE; col += 1) {
                let state: EntityState = "idle";
                if (currentPair && currentPair[0] === row && currentPair[1] === col) state = "comparing";
                else if (phase === "zigzag") {
                    const index = ZIGZAG.findIndex(([r, c]) => r === row && c === col);
                    if (index < scanned) state = index === 0 ? "pivot" : "sorted";
                } else if (phase === "quant" || phase === "dct") {
                    state = row === 0 && col === 0 ? "pivot" : "idle";
                }
                entities.push({
                    id: `cell-${row}-${col}`,
                    type: "cell",
                    label: String(cellValue(row, col)),
                    value: cellValue(row, col),
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row, col, zigzag: ZIGZAG.findIndex(([r, c]) => r === row && c === col) },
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
                rows: SIZE,
                cols: SIZE,
                phase,
                quality,
                block,
                shifted,
                dct: dct.map((line) => line.map((value) => Number(value.toFixed(6)))),
                quantTable: quant,
                quantized,
                zigzagOrder: ZIGZAG.map(([row, col]) => `${row},${col}`),
                zigzagValues,
                tokens: tokens.map(([run, value]) => `${run}:${value}`),
                tokenCount,
                eob,
                ...extra,
            },
        };
    };

    yield frame(`Read an ${SIZE}x${SIZE} grayscale block and subtract 128 from every sample.`, 0, {
        min: Math.min(...block.flat()),
        max: Math.max(...block.flat()),
    });
    phase = "shifted";
    yield frame(`Level-shifted block: values now lie in [-128, 127] around zero.`, 0);

    phase = "dct";
    yield frame(`Apply the 2D DCT-II: the DC term ${roundedDct[0]![0]} carries the block mean energy.`, 1);

    phase = "quant";
    yield frame(`Scale the base table by quality ${quality}: quantizers run from ${Math.min(...quant.flat())} to ${Math.max(...quant.flat())}.`, 2);
    yield frame(`Divide each coefficient by its quantizer and round to the nearest integer.`, 3);

    phase = "zigzag";
    for (let index = 0; index < ZIGZAG.length; index += 1) {
        current = index;
        scanned = index + 1;
        const [row, col] = ZIGZAG[index]!;
        const value = zigzagValues[index]!;
        yield frame(`Zigzag position ${index}: coefficient (${row}, ${col}) = ${value}.`, 4, { zigzagIndex: index, coefficient: value });
        if (value !== 0) {
            tokenCount += 1;
            yield frame(`Emit token (run ${tokens[tokenCount - 1]?.[0] ?? 0}, value ${value}).`, 5, { token: tokenCount });
        }
    }
    current = -1;
    if (eob) {
        yield frame(`Trailing zeros remain, so append the end-of-block marker (0, 0).`, 6, { eob: true });
    } else {
        yield frame(`The last coefficient is nonzero, so no end-of-block marker is needed.`, 6, { eob: false });
    }
    yield frame(`Done: ${tokens.length} token(s) encode the block at quality ${quality}.`, 7, {
        tokenCount: tokens.length,
    });
}

const module: AlgorithmModule = {
    id: "jpeg-compression",
    name: "JPEG Block Compression",
    category: "computer-graphics",
    complexity: { time: "O(64^2) DCT, O(64) rest", space: "O(64)" },
    defaultInput: { block: DEFAULT_BLOCK, quality: 75 },
    visualType: "grid",
    run,
    pseudocode: [
        "read an 8x8 grayscale block and subtract 128 from every sample",
        "apply the 2D DCT-II to obtain 64 frequency coefficients",
        "divide each coefficient by its quantizer from the scaled table",
        "round to the nearest integer",
        "scan the 64 quantized coefficients in zigzag order",
        "run-length encode zeros, emitting (run, value) pairs",
        "append an end-of-block marker after the last nonzero coefficient",
        "done: the block is a short token stream",
    ],
    education: {
        intuition:
            "A smooth image block is almost a low-frequency wave, so after the cosine transform most of its energy sits in the top-left corner and the rest is near zero. Quantizing coarse enough to zero out those small coefficients costs little visible detail but removes most of the data. The zigzag then groups the zeros together so run-length coding turns a long tail of nothing into a couple of numbers.",
        invariants: [
            "The zigzag scan visits every one of the 64 positions exactly once.",
            "Quantization with all ones reproduces the rounded DCT exactly.",
            "The token stream reconstructs the quantized coefficients, with the tail implied as zeros.",
            "Higher quality means smaller quantizers and a longer token stream.",
        ],
        correctness:
            "The DCT is an orthogonal transform, so its inverse reconstructs the shifted block exactly before quantization. Rounding each coefficient to the nearest multiple of its quantizer is the only lossy step: dequantizing gives back the coefficient up to half a quantizer. The zigzag is a permutation, so it loses no information, and run-length coding is invertible once the end-of-block marker tells the decoder that the remaining coefficients are zero.",
        complexityRationale:
            "The direct DCT evaluates 64 coefficients, each summing 64 products, for O(64^2) work; fast separable implementations reduce this to O(64 log 64) but the definition is what the module shows. Quantization, the zigzag scan, and run-length coding each touch 64 values, so they are linear. Space is constant because the block size is fixed.",
        uses: [
            "Photography and web image delivery",
            "Motion-JPEG video and camera pipelines",
            "A teaching example of transform coding and quantization",
        ],
        references: [
            "G. Wallace, 'The JPEG Still Picture Compression Standard', Communications of the ACM, 1991",
            "ITU-T Recommendation T.81, Digital compression and coding of continuous-tone still images",
            "Szeliski, Computer Vision: Algorithms and Applications, Chapter 2",
        ],
        workedExample:
            "For the classic 8x8 sample block at quality 75, the DC coefficient is about -49 after the level shift of -128 and the DCT, while most high-frequency coefficients quantize to zero. The nonzero tokens are roughly a dozen pairs, and the trailing zeros become a single end-of-block marker, so 64 coefficients shrink to a short list.",
    },
};

export default module;
