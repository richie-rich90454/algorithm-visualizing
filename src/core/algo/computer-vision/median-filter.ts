/**
 * median-filter.ts – 3×3 Median Filter
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * For every pixel the filter gathers its 3×3 neighborhood, sorts the nine
 * values, and writes the middle one:
 *
 *   O[r][c] = median { I[r+dr][c+dc] : dr, dc ∈ {-1, 0, 1} }
 *
 * Because the median ignores the magnitude of outliers, a single very bright
 * or very dark pixel is replaced by its neighbors, while a step edge keeps its
 * position. That is why the median filter removes salt-and-pepper noise better
 * than a mean filter, which would smear the impulse over the whole window.
 * Coordinates outside the image are clamped to the nearest border pixel.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(W · H · k² log k) for a k×k window, O(W · H) for fixed k
 *   Space: O(W · H) for the output image
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The pixel being written is YELLOW (comparing).
 *   - Its 3×3 window is PINK (highlight).
 *   - Pixels already filtered are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The median of a constant window equals the constant.
 *   - At most half the window can outvote the median, so isolated impulses
 *     cannot survive.
 *   - Edges are preserved because the median is one of the input values.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Image = number[][];

const DEFAULT_IMAGE: Image = [
    [5, 5, 5, 20, 20],
    [5, 5, 90, 20, 20],
    [5, 5, 5, 20, 20],
    [5, 95, 5, 20, 20],
    [5, 5, 5, 20, 20],
];

/**
 * Build the grid cells for one frame.
 *
 * @param display The image shown in this frame.
 * @param states `row,col` → state overrides.
 * @returns Cell entities with row and column metadata.
 */
function makeCells(display: Image, states: Map<string, EntityState>): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < display.length; row += 1) {
        const displayRow = display[row];
        if (!displayRow) {
            continue;
        }
        for (let col = 0; col < displayRow.length; col += 1) {
            const intensity = displayRow[col] ?? 0;
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: String(intensity),
                value: intensity,
                state: states.get(`${row},${col}`) ?? "unvisited",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col, intensity },
            });
        }
    }
    return cells;
}

/**
 * The median filter generator.
 *
 * @param input `{ image, radius }` – a rectangular grayscale image and an
 *              optional half-width (default 1).
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { image?: Image; radius?: number } | null) ?? {};
    const raw = Array.isArray(task.image) && task.image.length > 0 ? task.image : DEFAULT_IMAGE;
    const cols = Math.max(1, raw[0]?.length ?? 1);
    const image: Image = raw.map((row) =>
        Array.from({ length: cols }, (_, col) => Number(row?.[col] ?? 0)),
    );
    const rows = image.length;
    const radius = Number.isFinite(task.radius) ? Math.max(0, Math.trunc(Number(task.radius))) : 1;
    const output: Image = image.map((row) => [...row]);
    const written = new Map<string, EntityState>();

    const at = (r: number, c: number): number =>
        image[Math.max(0, Math.min(rows - 1, r))]?.[Math.max(0, Math.min(cols - 1, c))] ?? 0;

    let step = 0;
    const emit = (
        line: number,
        description: string,
        states: Map<string, EntityState> = new Map(),
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(output, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: { rows, cols, radius, window: (2 * radius + 1) ** 2, ...extra },
    });

    yield emit(0, `Set up the output as a copy of the ${cols}×${rows} image.`);

    for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
            const windowStates = new Map(written);
            windowStates.set(`${r},${c}`, "comparing");
            yield emit(1, `Process pixel (${r}, ${c}).`, windowStates, { row: r, col: c });

            const values: number[] = [];
            for (let dr = -radius; dr <= radius; dr += 1) {
                for (let dc = -radius; dc <= radius; dc += 1) {
                    values.push(at(r + dr, c + dc));
                    windowStates.set(
                        `${Math.max(0, Math.min(rows - 1, r + dr))},${Math.max(0, Math.min(cols - 1, c + dc))}`,
                        "highlight",
                    );
                }
            }
            windowStates.set(`${r},${c}`, "comparing");
            yield emit(
                2,
                `Collect ${values.length} neighborhood values: [${values.join(", ")}].`,
                windowStates,
                { row: r, col: c },
            );

            const sorted = [...values].sort((a, b) => a - b);
            yield emit(
                3,
                `Sorted window: [${sorted.join(", ")}].`,
                windowStates,
                { row: r, col: c },
            );

            const median = sorted[Math.floor(sorted.length / 2)] ?? 0;
            output[r]![c] = median;
            written.set(`${r},${c}`, "sorted");
            const after = new Map(written);
            after.set(`${r},${c}`, "comparing");
            yield emit(
                4,
                `Median of ${values.length} values is ${median}; write O[${r}][${c}].`,
                after,
                { row: r, col: c, median },
            );
        }
    }

    yield emit(5, "Copy the filtered values back into the image.", new Map(written));
    yield emit(6, "Done: isolated impulses are removed and edges stay sharp.", new Map(written));
}

/** The median filter module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Sort the neighborhood and take the middle value. A lone outlier is either the smallest or the largest element, so it can never be the middle of nine values unless at least four others agree with it. A step edge, on the other hand, contributes several values on each side, so the middle lands on the correct side and the edge does not move.",
        invariants: [
            "The median is always one of the values in the window.",
            "At most (k² - 1) / 2 window values can lie strictly on each side of the median.",
            "A constant window maps to the same constant.",
        ],
        correctness:
            "Sort the nine window values as v0 ≤ ... ≤ v8. The median v4 has at most four values below it and at most four above it. An isolated impulse differs from all eight neighbors, so it is either v0 or v8 and is discarded. Along an edge with five pixels on one side and four on the other, v4 is the majority-side value, so the boundary stays where it was. Mean filtering fails both properties because a single extreme value shifts the average.",
        complexityRationale:
            "Each of the W·H pixels sorts k² values, costing O(k² log k) with a comparison sort. For a fixed 3×3 window that is a constant, leaving O(W·H). The output holds one number per pixel; the window buffer is constant size.",
        uses: [
            "Removing salt-and-pepper noise from scanned images",
            "Despeckling medical ultrasound and radar imagery",
            "Preprocessing before edge detection",
        ],
        references: [
            "Tukey, J., Exploratory Data Analysis, Addison-Wesley, 1977",
            "Gonzalez, R. and Woods, R., Digital Image Processing, Chapter 3",
            "Szeliski, R., Computer Vision: Algorithms and Applications, Springer",
        ],
        workedExample:
            "For the window [[5,5,20],[5,90,20],[5,5,20]] the sorted values are 5,5,5,5,5,20,20,20,90, so the median is 5 and the impulse 90 disappears. For the window straddling a vertical edge [[5,20,20],[5,20,20],[5,20,20]] the sorted values are five 5s and four 20s, so the median is 5 and the edge stays at its original column.",
    },

    id: "median-filter",
    name: "Median Filter",
    category: "computer-vision",
    complexity: { time: "O(W·H·k² log k)", space: "O(W·H)" },
    defaultInput: { image: DEFAULT_IMAGE, radius: 1 },
    visualType: "grid",
    run,
    pseudocode: [
        "set up the output O as a copy of I",
        "for each pixel (r, c)",
        "collect the 3×3 neighborhood values, clamped at the border",
        "sort the values",
        "O[r,c] <- the middle value",
        "copy O back into I",
        "done: impulses removed, edges preserved",
    ],
};

export default module;
