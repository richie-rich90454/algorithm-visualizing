/**
 * local-binary-patterns.ts – Local Binary Pattern (LBP) Texture Code
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * LBP summarizes the texture around a pixel by comparing it with the eight
 * neighbors on its 3×3 ring:
 *
 *   code = Σ  b_k · 2^k,   b_k = 1 if neighbor_k ≥ center else 0
 *
 * The ring is read clockwise from the top-left corner, so each pixel becomes
 * an 8-bit number between 0 and 255. The code is invariant to a monotone
 * change of brightness and is the building block of many texture classifiers
 * and face descriptors.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(W · H) with eight comparisons per pixel
 *   Space: O(W · H) for the code image
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The center pixel is YELLOW (comparing).
 *   - The neighbor under test is PINK (highlight).
 *   - Pixels whose code is complete are BLUE (visited).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every code lies in 0..255.
 *   - A uniform offset added to the whole image leaves every code unchanged.
 *   - Rotating the image rotates the bits of the code.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Image = number[][];

const DEFAULT_IMAGE: Image = [
    [1, 2, 2, 1, 0],
    [2, 5, 5, 2, 1],
    [2, 5, 9, 5, 2],
    [1, 2, 5, 5, 2],
    [0, 1, 2, 2, 1],
];

/** The eight ring offsets in clockwise order, starting at the top-left. */
const RING: Array<[number, number]> = [
    [-1, -1],
    [-1, 0],
    [-1, 1],
    [0, 1],
    [1, 1],
    [1, 0],
    [1, -1],
    [0, -1],
];

/**
 * Build the grid cells for one frame.
 *
 * @param image The source image.
 * @param codes The (possibly partial) code image.
 * @param states `row,col` → state overrides.
 * @returns Cell entities with row and column metadata.
 */
function makeCells(
    image: Image,
    codes: number[][],
    states: Map<string, EntityState>,
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < image.length; row += 1) {
        const imageRow = image[row];
        if (!imageRow) {
            continue;
        }
        for (let col = 0; col < imageRow.length; col += 1) {
            const code = codes[row]?.[col] ?? 0;
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: String(code),
                value: code,
                state: states.get(`${row},${col}`) ?? "unvisited",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col, intensity: imageRow[col] ?? 0, code },
            });
        }
    }
    return cells;
}

/**
 * The local binary pattern generator.
 *
 * @param input `{ image }` – a rectangular grayscale image.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { image?: Image } | null) ?? {};
    const raw = Array.isArray(task.image) && task.image.length > 0 ? task.image : DEFAULT_IMAGE;
    const cols = Math.max(1, raw[0]?.length ?? 1);
    const image: Image = raw.map((row) =>
        Array.from({ length: cols }, (_, col) => Number(row?.[col] ?? 0)),
    );
    const rows = image.length;
    const codes: number[][] = Array.from({ length: rows }, () => new Array<number>(cols).fill(0));
    const done = new Set<string>();

    let step = 0;
    const emit = (
        line: number,
        description: string,
        states: Map<string, EntityState> = new Map(),
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(image, codes, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: { rows, cols, ...extra },
    });

    yield emit(0, `Set up a ${cols}×${rows} code image; only interior pixels have a full ring.`);

    for (let r = 1; r + 1 < rows; r += 1) {
        for (let c = 1; c + 1 < cols; c += 1) {
            const center = image[r]?.[c] ?? 0;
            codes[r]![c] = 0;
            yield emit(
                1,
                `Process pixel (${r}, ${c}) with center value ${center}.`,
                new Map([[`${r},${c}`, "comparing"]]),
                {
                    row: r,
                    col: c,
                    center,
                },
            );
            yield emit(2, `Start the code at 0.`, new Map([[`${r},${c}`, "comparing"]]), {
                row: r,
                col: c,
                code: 0,
            });

            for (let k = 0; k < RING.length; k += 1) {
                const [dr, dc] = RING[k]!;
                const nr = r + dr;
                const nc = c + dc;
                const neighbor = image[nr]?.[nc] ?? 0;
                const states = new Map<string, EntityState>([
                    [`${r},${c}`, "comparing"],
                    [`${nr},${nc}`, "highlight"],
                ]);
                yield emit(3, `Bit ${k}: neighbor ${neighbor} vs center ${center}.`, states, {
                    row: r,
                    col: c,
                    bit: k,
                    neighbor,
                    center,
                });
                if (neighbor >= center) {
                    codes[r]![c] = (codes[r]?.[c] ?? 0) + 2 ** k;
                    yield emit(
                        4,
                        `Neighbor ≥ center, so set bit ${k}: code = ${codes[r]?.[c] ?? 0}.`,
                        states,
                        { row: r, col: c, bit: k, code: codes[r]?.[c] ?? 0 },
                    );
                }
            }

            done.add(`${r},${c}`);
            yield emit(
                4,
                `Store code ${codes[r]?.[c] ?? 0} at (${r}, ${c}).`,
                new Map([[`${r},${c}`, "visited"]]),
                { row: r, col: c, code: codes[r]?.[c] ?? 0 },
            );
        }
    }

    const finalStates = new Map<string, EntityState>(
        [...done].map((key) => [key, "visited"] as [string, EntityState]),
    );
    yield emit(5, "Done: every interior pixel holds its 8-bit local binary pattern.", finalStates);
}

/** The local binary pattern module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Texture is the pattern of how a pixel compares with its neighbors. LBP records exactly that comparison as eight bits: brighter-or-equal neighbors set a bit, darker ones leave it clear. The resulting byte is a compact, brightness-invariant fingerprint of the local neighborhood.",
        invariants: [
            "Each code is a sum of distinct powers of two, so it lies in 0..255.",
            "Border pixels keep code 0 because their ring is incomplete.",
            "Adding a constant to every intensity leaves all comparisons, and therefore all codes, unchanged.",
        ],
        correctness:
            "The loop visits each of the eight ring positions exactly once and adds 2^k precisely when the neighbor is at least the center. Summing distinct powers of two is the binary representation of the comparison vector, so the final integer encodes all eight decisions without collisions. Because only the ordering of neighbor versus center matters, any strictly increasing remapping of intensities preserves every bit.",
        complexityRationale:
            "Every interior pixel performs eight constant-time comparisons and a handful of additions, so the work is linear in the pixel count. The code image stores one byte-sized number per pixel.",
        uses: [
            "Texture classification and material recognition",
            "Face recognition and expression analysis",
            "Background subtraction and visual defect detection",
        ],
        references: [
            "Ojala, T., Pietikäinen, M., and Harwood, D., 'A comparative study of texture measures with classification based on feature distributions', Pattern Recognition 29 (1996)",
            "Ahonen, T., Hadid, A., and Pietikäinen, M., 'Face recognition with local binary patterns', ECCV 2004",
            "Szeliski, R., Computer Vision: Algorithms and Applications, Springer",
        ],
        workedExample:
            "Take a center of 5 with ring values, clockwise from top-left, 1, 2, 2, 1, 0, 2, 5, 2. Only the neighbor equal to 5 at position 6 is ≥ 5, so bit 6 is set and the code is 64. Raising every value by 10 keeps the same comparisons and the same code.",
    },

    id: "local-binary-patterns",
    name: "Local Binary Patterns",
    category: "computer-vision",
    complexity: { time: "O(W·H)", space: "O(W·H)" },
    defaultInput: { image: DEFAULT_IMAGE },
    visualType: "grid",
    run,
    pseudocode: [
        "set up a code image C <- 0",
        "for each interior pixel (r, c)",
        "code <- 0",
        "for k <- 0 to 7 around the 3×3 ring",
        "if neighbor[k] ≥ center then code <- code + 2^k; C[r,c] <- code",
        "done: C holds the local binary pattern of every pixel",
    ],
};

export default module;
