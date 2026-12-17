/**
 * fast-corner-detection.ts – FAST Corner Detector (FAST-9)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * FAST tests a Bresenham circle of radius 3 around a pixel. Each of the 16
 * circle pixels is labeled brighter, darker, or similar relative to the center
 * plus or minus a threshold t. The pixel is a corner when at least 9 circle
 * pixels form one contiguous arc that is all brighter or all darker:
 *
 *   corner(p)  ⇔  maxRun(p) ≥ 9
 *
 * The test is a handful of integer comparisons, which makes FAST one of the
 * fastest interest-point detectors and a common front end for tracking and
 * SLAM.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(W · H) with a constant 16-pixel test per pixel
 *   Space: O(W · H) for the corner mask
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The center pixel is YELLOW (comparing).
 *   - Circle pixels are PINK (highlight).
 *   - Accepted corners are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The test is invariant to a constant offset of the image.
 *   - Only pixels at least three away from the border are examined.
 *   - Contiguity is circular: the arc may wrap around index 15 to 0.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Image = number[][];

const DEFAULT_IMAGE: Image = [
    [0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 9, 9, 9, 0, 0, 0],
    [0, 0, 0, 9, 9, 9, 0, 0, 0],
    [0, 0, 0, 9, 9, 9, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0],
];

/** The Bresenham circle of radius 3, clockwise from the top. */
const CIRCLE: Array<[number, number]> = [
    [-3, 0],
    [-3, 1],
    [-2, 2],
    [-1, 3],
    [0, 3],
    [1, 3],
    [2, 2],
    [3, 1],
    [3, 0],
    [3, -1],
    [2, -2],
    [1, -3],
    [0, -3],
    [-1, -3],
    [-2, -2],
    [-3, -1],
];

/**
 * Longest circular run of a given label in a 16-entry ring.
 *
 * @param labels 1 for brighter, -1 for darker, 0 for similar.
 * @param target The label to measure.
 * @returns The longest number of consecutive entries equal to target.
 */
function longestRun(labels: number[], target: number): number {
    let best = 0;
    let run = 0;
    for (let i = 0; i < 2 * labels.length; i += 1) {
        if (labels[i % labels.length] === target) {
            run += 1;
            best = Math.max(best, run);
        } else {
            run = 0;
        }
    }
    return Math.min(best, labels.length);
}

/**
 * Build the grid cells for one frame.
 *
 * @param image The source image.
 * @param states `row,col` → state overrides.
 * @returns Cell entities with row and column metadata.
 */
function makeCells(image: Image, states: Map<string, EntityState>): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < image.length; row += 1) {
        const imageRow = image[row];
        if (!imageRow) {
            continue;
        }
        for (let col = 0; col < imageRow.length; col += 1) {
            const intensity = imageRow[col] ?? 0;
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
 * The FAST corner generator.
 *
 * @param input `{ image, threshold }` – grayscale image and intensity margin.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { image?: Image; threshold?: number } | null) ?? {};
    const raw = Array.isArray(task.image) && task.image.length > 0 ? task.image : DEFAULT_IMAGE;
    const cols = Math.max(1, raw[0]?.length ?? 1);
    const image: Image = raw.map((row) =>
        Array.from({ length: cols }, (_, col) => Number(row?.[col] ?? 0)),
    );
    const rows = image.length;
    const threshold = Number.isFinite(task.threshold) ? Math.max(0, Number(task.threshold)) : 5;
    const corners: Array<[number, number]> = [];

    let step = 0;
    const emit = (
        line: number,
        description: string,
        states: Map<string, EntityState> = new Map(),
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(image, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: { rows, cols, threshold, corners: corners.length, ...extra },
    });

    yield emit(0, `Set up threshold t = ${threshold} and the 16-pixel circle of radius 3.`);

    for (let r = 3; r + 3 < rows; r += 1) {
        for (let c = 3; c + 3 < cols; c += 1) {
            const center = image[r]?.[c] ?? 0;
            yield emit(
                1,
                `Process pixel (${r}, ${c}) with value ${center}.`,
                new Map([[`${r},${c}`, "comparing"]]),
                {
                    row: r,
                    col: c,
                },
            );

            const circleStates = new Map<string, EntityState>([[`${r},${c}`, "comparing"]]);
            const values: number[] = [];
            for (const [dr, dc] of CIRCLE) {
                const cr = r + dr;
                const cc = c + dc;
                values.push(image[cr]?.[cc] ?? 0);
                circleStates.set(`${cr},${cc}`, "highlight");
            }
            yield emit(2, `Sample the 16 circle pixels around (${r}, ${c}).`, circleStates, {
                row: r,
                col: c,
                center,
            });

            const labels = values.map((value) =>
                value >= center + threshold ? 1 : value <= center - threshold ? -1 : 0,
            );
            const classifyStates = new Map<string, EntityState>([[`${r},${c}`, "comparing"]]);
            CIRCLE.forEach(([dr, dc], index) => {
                const label = labels[index] ?? 0;
                classifyStates.set(
                    `${r + dr},${c + dc}`,
                    label === 1 ? "visited" : label === -1 ? "error" : "unvisited",
                );
            });
            const bright = labels.filter((label) => label === 1).length;
            const dark = labels.filter((label) => label === -1).length;
            yield emit(
                3,
                `Classify the circle: ${bright} brighter, ${dark} darker, ${16 - bright - dark} similar.`,
                classifyStates,
                { row: r, col: c, bright, dark },
            );

            const run = Math.max(longestRun(labels, 1), longestRun(labels, -1));
            yield emit(
                4,
                `Longest contiguous arc: ${run} pixel(s); a corner needs at least 9.`,
                classifyStates,
                {
                    row: r,
                    col: c,
                    run,
                },
            );

            if (run >= 9) {
                corners.push([r, c]);
                yield emit(
                    4,
                    `Arc length ${run} ≥ 9, so (${r}, ${c}) is a corner.`,
                    new Map([[`${r},${c}`, "sorted"]]),
                    {
                        row: r,
                        col: c,
                        run,
                        corner: true,
                    },
                );
            }
        }
    }

    const cornerStates = new Map<string, EntityState>(
        corners.map(([r, c]) => [`${r},${c}`, "sorted"] as [string, EntityState]),
    );
    yield emit(
        5,
        `Done: ${corners.length} corner(s) at ${corners.map(([r, c]) => `(${r},${c})`).join(", ") || "(none)"}.`,
        cornerStates,
        { corners: corners.length },
    );
}

/** The FAST corner module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "At a corner the intensity jumps in two directions, so a ring around the point contains a long arc that is uniformly brighter or uniformly darker than the center. FAST checks exactly that: classify the 16 ring pixels, then ask whether nine of them in a row agree. No gradients or matrices are needed, only comparisons.",
        invariants: [
            "Each circle pixel receives exactly one label: brighter, darker, or similar.",
            "The longest-run scan is circular, so arcs that wrap past index 15 are counted once.",
            "Adding a constant to every intensity leaves all labels unchanged.",
        ],
        correctness:
            "A corner is defined here as a point whose surrounding circle is separated from the center on a contiguous arc of at least nine pixels. The doubled scan over the 16 labels finds the longest run of each label, including wrapped runs, and caps it at 16. Accepting exactly when that length reaches nine implements the definition; a straight edge produces at most a short transition arc, while a corner produces a long uniform arc on the outside of the wedge.",
        complexityRationale:
            "Each candidate pixel performs 16 classifications and a constant-length doubled scan, so the cost per pixel is O(1) and the total is O(W·H). The corner mask stores one flag per pixel.",
        uses: [
            "Visual odometry and SLAM front ends",
            "Object tracking and augmented reality",
            "Real-time feature detection on embedded hardware",
        ],
        references: [
            "Rosten, E. and Drummond, T., 'Machine learning for high-speed corner detection', ECCV 2006",
            "Rosten, E., Porter, R., and Drummond, T., 'Faster and better: a machine learning approach to corner detection', IEEE TPAMI 32 (2010)",
            "Szeliski, R., Computer Vision: Algorithms and Applications, Springer",
        ],
        workedExample:
            "At the top-left corner of a bright square on a dark background, the circle around the corner pixel is dark for most of its length and bright only where it crosses the square. With t = 5 the dark arc easily exceeds nine contiguous pixels, so the pixel is accepted. Along the middle of the square's edge the bright and dark arcs are both short, so the run stays below nine and the pixel is rejected.",
    },

    id: "fast-corner-detection",
    name: "FAST Corner Detection",
    category: "computer-vision",
    complexity: { time: "O(W·H)", space: "O(W·H)" },
    defaultInput: { image: DEFAULT_IMAGE, threshold: 5 },
    visualType: "grid",
    run,
    pseudocode: [
        "set up threshold t and the 16-pixel Bresenham circle",
        "for each pixel p with a full circle",
        "sample the 16 circle pixels",
        "label each brighter, darker, or similar than p ± t",
        "find the longest contiguous run of brighter or darker labels; if that run is at least 9, mark p as a corner",
        "done: return the corner set",
    ],
};

export default module;
