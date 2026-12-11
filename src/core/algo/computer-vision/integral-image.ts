/**
 * integral-image.ts – Summed-Area Table (Integral Image)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The summed-area table S stores, at every pixel, the sum of all intensities
 * in the rectangle from the top-left corner to that pixel:
 *
 *   S[r][c] = I[r][c] + S[r-1][c] + S[r][c-1] - S[r-1][c-1]
 *
 * The two neighbor sums double-count the diagonal block, so it is subtracted
 * once. After this O(W·H) pass, the sum over any rectangle costs four lookups:
 *
 *   sum(r1..r2, c1..c2) = S[r2][c2] - S[r1-1][c2] - S[r2][c1-1] + S[r1-1][c1-1]
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(W · H) to build, O(1) per rectangle query
 *   Space: O(W · H) for the table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The pixel being processed is YELLOW (comparing).
 *   - The three contributors (up, left, diagonal) are PINK (highlight).
 *   - Stored entries are BLUE (visited).
 *   - The queried rectangle is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - S[r][c] equals the sum of I[0..r][0..c].
 *   - The table is monotone when every intensity is non-negative.
 *   - Any axis-aligned rectangle sum needs exactly four table lookups.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Image = number[][];

const DEFAULT_IMAGE: Image = [
    [1, 2, 3, 0, 1],
    [0, 1, 2, 3, 2],
    [2, 0, 1, 1, 0],
    [1, 3, 2, 0, 2],
    [0, 1, 1, 2, 3],
];

const QUERY = { r1: 1, c1: 1, r2: 3, c2: 4 };

/**
 * Build the grid cells for one frame.
 *
 * @param image The source image.
 * @param table The summed-area table.
 * @param states `row,col` → state overrides.
 * @param showTable Label cells with table entries instead of intensities.
 * @returns Cell entities with row and column metadata.
 */
function makeCells(
    image: Image,
    table: number[][],
    states: Map<string, EntityState>,
    showTable: boolean,
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < image.length; row += 1) {
        const imageRow = image[row];
        if (!imageRow) {
            continue;
        }
        for (let col = 0; col < imageRow.length; col += 1) {
            const intensity = imageRow[col] ?? 0;
            const value = table[row]?.[col] ?? 0;
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: showTable ? String(value) : String(intensity),
                value: showTable ? value : intensity,
                state: states.get(`${row},${col}`) ?? "unvisited",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col, intensity, table: value },
            });
        }
    }
    return cells;
}

/**
 * The integral image generator.
 *
 * @param input `{ image, query }` – a rectangular grayscale image and an
 *              optional query rectangle.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { image?: Image; query?: { r1: number; c1: number; r2: number; c2: number } } | null) ??
        {};
    const raw = Array.isArray(task.image) && task.image.length > 0 ? task.image : DEFAULT_IMAGE;
    const cols = Math.max(1, raw[0]?.length ?? 1);
    const image: Image = raw.map((row) =>
        Array.from({ length: cols }, (_, col) => Math.round(Number(row?.[col] ?? 0))),
    );
    const rows = image.length;
    const query = task.query ?? QUERY;
    const r1 = Math.max(0, Math.min(rows - 1, Math.trunc(query.r1)));
    const r2 = Math.max(r1, Math.min(rows - 1, Math.trunc(query.r2)));
    const c1 = Math.max(0, Math.min(cols - 1, Math.trunc(query.c1)));
    const c2 = Math.max(c1, Math.min(cols - 1, Math.trunc(query.c2)));

    const table: number[][] = Array.from({ length: rows }, () => new Array<number>(cols).fill(0));
    const at = (r: number, c: number): number =>
        r < 0 || c < 0 || r >= rows || c >= cols ? 0 : (table[r]?.[c] ?? 0);

    let step = 0;
    const emit = (
        line: number,
        description: string,
        states: Map<string, EntityState> = new Map(),
        showTable = true,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(image, table, states, showTable),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: { rows, cols, ...extra },
    });

    yield emit(0, `Set up a zero-filled summed-area table for a ${cols}×${rows} image.`, new Map(), false);

    for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
            const intensity = image[r]?.[c] ?? 0;
            const active = new Map<string, EntityState>([
                [`${r},${c}`, "comparing"],
                [`${r - 1},${c}`, "highlight"],
                [`${r},${c - 1}`, "highlight"],
                [`${r - 1},${c - 1}`, "highlight"],
            ]);
            yield emit(1, `Process pixel (${r}, ${c}).`, active);

            const up = at(r - 1, c);
            const left = at(r, c - 1);
            const diagonal = at(r - 1, c - 1);
            const value = intensity + up + left - diagonal;
            yield emit(
                2,
                `S = I + up + left - diagonal = ${intensity} + ${up} + ${left} - ${diagonal} = ${value}.`,
                active,
                true,
                { row: r, col: c, intensity, up, left, diagonal, value },
            );

            table[r]![c] = value;
            yield emit(
                3,
                `Store S[${r}][${c}] = ${value}.`,
                new Map([[`${r},${c}`, "visited"]]),
                true,
                { row: r, col: c, value },
            );
        }
    }

    const rectangle = new Map<string, EntityState>();
    for (let r = r1; r <= r2; r += 1) {
        for (let c = c1; c <= c2; c += 1) {
            rectangle.set(`${r},${c}`, "sorted");
        }
    }

    yield emit(
        4,
        `Query the rectangle rows ${r1}..${r2}, columns ${c1}..${c2}.`,
        rectangle,
        true,
        { r1, c1, r2, c2 },
    );

    const corners = new Map<string, EntityState>([
        [`${r2},${c2}`, "comparing"],
        [`${r1 - 1},${c2}`, "highlight"],
        [`${r2},${c1 - 1}`, "highlight"],
        [`${r1 - 1},${c1 - 1}`, "highlight"],
    ]);
    const sum = at(r2, c2) - at(r1 - 1, c2) - at(r2, c1 - 1) + at(r1 - 1, c1 - 1);
    yield emit(
        5,
        `Sum = S[${r2}][${c2}] - S[${r1 - 1}][${c2}] - S[${r2}][${c1 - 1}] + S[${r1 - 1}][${c1 - 1}] = ${sum}.`,
        corners,
        true,
        { r1, c1, r2, c2, sum },
    );

    yield emit(
        6,
        `Done: the rectangle sum ${sum} took four lookups after one linear pass.`,
        rectangle,
        true,
        { sum },
    );
}

/** The integral image module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "If every pixel stored the total of everything above and to its left, a rectangle sum would be a corner at the bottom-right minus the strips hanging off the top and left, with the doubly removed top-left block added back. That is exactly what the summed-area table stores, so one pass of addition makes every later rectangle query constant time.",
        invariants: [
            "S[r][c] equals the sum of I[0..r][0..c].",
            "Out-of-range entries are treated as zero, which is why a zero border is implicit.",
            "The four-corner formula counts every pixel inside the rectangle exactly once.",
        ],
        correctness:
            "Induct on the scan order. For the first pixel, up, left, and diagonal are all zero, so S equals I. For any later pixel, the already-correct prefix sums for the top and left regions cover the rectangle above and the rectangle to the left; their intersection is the diagonal block, counted twice, so subtracting it once leaves exactly the sum of everything up to the current pixel. The query formula is inclusion-exclusion over that same prefix: the big rectangle minus the top strip minus the left strip plus their overlap.",
        complexityRationale:
            "Each pixel is visited once with a constant number of additions, so building costs O(W·H). A query reads four entries, so it is O(1). The table holds one number per pixel.",
        uses: [
            "Constant-time box filters and local mean or variance",
            "Face detection cascades, which evaluate thousands of rectangle features",
            "Fast binary image statistics such as connected-component bounding boxes",
        ],
        references: [
            "Viola, P. and Jones, M., 'Rapid object detection using a boosted cascade of simple features', CVPR 2001",
            "Crow, F., 'Summed-area tables for texture mapping', SIGGRAPH 1984",
            "Szeliski, R., Computer Vision: Algorithms and Applications, Springer",
        ],
        workedExample:
            "For the 3×3 image [[1,2,3],[4,5,6],[7,8,9]] the table is [[1,3,6],[5,12,21],[12,27,45]]. The sum of the middle 1×1 block at (1,1) is 12 - 3 - 5 + 1 = 5, and the sum of rows 0..1, columns 1..2 is 21 - 6 = 15, both matching direct addition.",
    },

    id: "integral-image",
    name: "Integral Image (Summed-Area Table)",
    category: "computer-vision",
    complexity: { time: "O(W·H) build, O(1) query", space: "O(W·H)" },
    defaultInput: { image: DEFAULT_IMAGE, query: QUERY },
    visualType: "grid",
    run,
    pseudocode: [
        "set up a zero-filled table S with an implicit zero border",
        "for each pixel (r, c)",
        "S[r,c] <- I[r,c] + S[r-1,c] + S[r,c-1] - S[r-1,c-1]",
        "store S[r,c]",
        "pick a query rectangle [r1..r2] × [c1..c2]",
        "sum <- S[r2,c2] - S[r1-1,c2] - S[r2,c1-1] + S[r1-1,c1-1]",
        "done: any rectangle sum is four lookups",
    ],
};

export default module;
