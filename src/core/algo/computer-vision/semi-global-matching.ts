/**
 * semi-global-matching.ts - Semi-Global Matching for Stereo
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Stereo matching pairs each pixel of the left image with a pixel in the right
 * image, and the horizontal offset is the disparity, which is inversely
 * proportional to depth. Matching one pixel alone is ambiguous, so SGM
 * aggregates a matching cost along many one-dimensional paths and takes the
 * winner of the sum.
 *
 * The pixel cost is the absolute intensity difference,
 *
 *   C(x, y, d) = | I_left(x, y) - I_right(x - d, y) |,
 *
 * and is set to a large constant when x - d falls outside the image. Along a
 * path with direction r the aggregated cost is
 *
 *   L_r(p, d) = C(p, d) + min( L_r(p-r, d),
 *                              L_r(p-r, d-1) + P1,
 *                              L_r(p-r, d+1) + P1,
 *                              min_k L_r(p-r, k) + P2 ) - min_k L_r(p-r, k).
 *
 * P1 is the small penalty for a one-step disparity change and P2 the larger
 * one for any jump, so smooth regions prefer a constant disparity while a
 * strong edge can still switch. The final cost is S(p, d) = sum_r L_r(p, d)
 * and the disparity is the smallest d that minimizes S.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(R * 8 * W * H * D) for W by H pixels and D disparities
 *   Space: O(W * H * D) for the accumulated costs
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One cell per pixel, labeled with its current winning disparity.
 *   - The pixel being aggregated is YELLOW (comparing); pixels already scanned
 *     on this path are BLUE (visited).
 *   - The final disparity map is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Every disparity lies in [0, maxDisparity - 1].
 *   - Aggregation is monotone in the sense that adding a path never decreases
 *     the relative preference of a perfect match.
 *   - Ties are broken toward the smaller disparity, so the result is unique.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

type Image = number[][];

interface Task {
    left: Image;
    right: Image;
    maxDisparity: number;
    p1: number;
    p2: number;
}

const DIRECTIONS: Array<[number, number]> = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
];

const DEFAULT_LEFT: Image = [
    [12, 47, 83, 21, 64, 39],
    [55, 18, 92, 33, 71, 26],
    [44, 78, 15, 61, 29, 87],
    [67, 31, 52, 96, 11, 43],
    [23, 58, 74, 17, 85, 36],
];

function shiftRight(image: Image, shift: number): Image {
    return image.map((row) => row.map((_, col) => row[Math.min(row.length - 1, col + shift)] ?? 0));
}

const DEFAULT_RIGHT: Image = shiftRight(DEFAULT_LEFT, 1);

function normalizeImage(value: unknown, fallback: Image, rows: number, cols: number): Image {
    const source = Array.isArray(value) ? value : fallback;
    return Array.from({ length: rows }, (_, row) =>
        Array.from({ length: cols }, (_, col) => {
            const entry = (source[row] as unknown[] | undefined)?.[col];
            return Math.max(0, Math.min(255, Math.round(Number(entry ?? 0))));
        }),
    );
}

function normalize(input: unknown): Task {
    const raw = (input as Partial<Task> | null) ?? {};
    const leftSource = Array.isArray(raw.left) && raw.left.length > 0 ? raw.left : DEFAULT_LEFT;
    const rows = Math.max(2, Math.min(10, leftSource.length));
    const cols = Math.max(2, Math.min(12, leftSource[0]?.length ?? 6));
    const left = normalizeImage(raw.left, DEFAULT_LEFT, rows, cols);
    const right = normalizeImage(raw.right, shiftRight(left, 1), rows, cols);
    return {
        left,
        right,
        maxDisparity: Math.max(2, Math.min(8, Math.floor(Number(raw.maxDisparity ?? 4)))),
        p1: Math.max(0, Number(raw.p1 ?? 1)),
        p2: Math.max(0, Number(raw.p2 ?? 4)),
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = normalize(input);
    const { left, right, maxDisparity, p1, p2 } = task;
    const rows = left.length;
    const cols = left[0]?.length ?? 0;
    const disparities = maxDisparity;
    const invalidCost = 255;

    const cost = (x: number, y: number, d: number): number => {
        const source = left[y]?.[x] ?? 0;
        if (x - d < 0) return invalidCost;
        const target = right[y]?.[x - d] ?? 0;
        return Math.abs(source - target);
    };

    const accumulated: number[][][] = Array.from({ length: rows }, () =>
        Array.from({ length: cols }, () => new Array<number>(disparities).fill(0)),
    );
    const disparityAt = (x: number, y: number): number => {
        const slice = accumulated[y]?.[x] ?? [];
        let best = 0;
        for (let d = 1; d < slice.length; d += 1) {
            if ((slice[d] as number) < (slice[best] as number)) best = d;
        }
        return best;
    };
    const disparityMap = (): number[][] =>
        Array.from({ length: rows }, (_, y) =>
            Array.from({ length: cols }, (_, x) => disparityAt(x, y)),
        );

    let active: [number, number] = [0, 0];
    let directionIndex = -1;
    let message = 0;
    let costs: number[] = [];
    let step = 0;

    const frame = (
        line: number,
        description: string,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let y = 0; y < rows; y += 1) {
            for (let x = 0; x < cols; x += 1) {
                const isActive = x === active[0] && y === active[1];
                const slice = accumulated[y]?.[x] ?? [];
                const state: EntityState = isActive
                    ? "comparing"
                    : slice.some((value) => value > 0)
                      ? "visited"
                      : "unvisited";
                entities.push({
                    id: `pixel-${y}-${x}`,
                    type: "cell",
                    label: String(disparityAt(x, y)),
                    value: disparityAt(x, y),
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: y, col: x, disparity: disparityAt(x, y) },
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
                rows,
                cols,
                disparities,
                p1,
                p2,
                active: [active[0], active[1]],
                direction: directionIndex >= 0 ? (DIRECTIONS[directionIndex] ?? [0, 0]) : [0, 0],
                message,
                costs: [...costs],
                disparityMap: disparityMap(),
                ...extra,
            },
        };
    };

    yield frame(
        0,
        `Build the cost volume for a ${cols}×${rows} stereo pair with ${disparities} disparit(ies).`,
    );

    for (directionIndex = 0; directionIndex < DIRECTIONS.length; directionIndex += 1) {
        const [dx, dy] = DIRECTIONS[directionIndex] as [number, number];
        active = [0, 0];
        yield frame(1, `Aggregate along direction (${dx}, ${dy}).`);

        const path: number[][][] = Array.from({ length: rows }, () =>
            Array.from({ length: cols }, () => new Array<number>(disparities).fill(0)),
        );
        const xs = Array.from({ length: cols }, (_, index) => (dx < 0 ? cols - 1 - index : index));
        const ys = Array.from({ length: rows }, (_, index) => (dy < 0 ? rows - 1 - index : index));
        let first = true;

        for (const y of ys) {
            for (const x of xs) {
                active = [x, y];
                if (first) {
                    yield frame(
                        2,
                        `Scan order starts at pixel (${x}, ${y}) and follows (${dx}, ${dy}).`,
                    );
                    first = false;
                }
                const px = x - dx;
                const py = y - dy;
                const inBounds = px >= 0 && px < cols && py >= 0 && py < rows;
                const previous = inBounds ? (path[py]?.[px] ?? []) : [];
                let minimum = 0;
                if (inBounds) {
                    minimum = Math.min(...previous);
                    message = minimum;
                    yield frame(3, `Message m = min over d of L(prev, d) = ${minimum}.`);
                } else {
                    message = 0;
                }
                const values = new Array<number>(disparities).fill(0);
                for (let d = 0; d < disparities; d += 1) {
                    const candidates: number[] = [(previous[d] as number | undefined) ?? 0];
                    if (d > 0) candidates.push(((previous[d - 1] as number | undefined) ?? 0) + p1);
                    if (d + 1 < disparities)
                        candidates.push(((previous[d + 1] as number | undefined) ?? 0) + p1);
                    candidates.push(minimum + p2);
                    values[d] = cost(x, y, d) + Math.min(...candidates) - minimum;
                }
                path[y]![x] = values;
                costs = values;
                for (let d = 0; d < disparities; d += 1) {
                    accumulated[y]![x]![d] =
                        (accumulated[y]![x]![d] as number) + (values[d] as number);
                }
                yield frame(
                    4,
                    `L(${x}, ${y}) = [${values.join(", ")}] from C = [${Array.from({ length: disparities }, (_, d) => cost(x, y, d)).join(", ")}] and m = ${minimum}.`,
                    { x, y },
                );
            }
        }

        active = [0, 0];
        yield frame(
            4,
            `Direction (${dx}, ${dy}) added to S; current disparity map [${disparityMap().flat().join("")}].`,
        );
    }

    directionIndex = -1;
    yield frame(
        5,
        `Winner takes all: disparity(x, y) = argmin over d of S(x, y, d) with ties to the smaller d.`,
    );
    yield frame(
        6,
        `Done: ${
            disparityMap()
                .flat()
                .filter((value) => value > 0).length
        } pixel(s) with a nonzero disparity.`,
        {
            finalDisparity: disparityMap(),
        },
    );
}

const module: AlgorithmModule = {
    id: "semi-global-matching",
    name: "Semi-Global Matching",
    category: "computer-vision",
    complexity: { time: "O(R·W·H·D)", space: "O(W·H·D)" },
    defaultInput: { left: DEFAULT_LEFT, right: DEFAULT_RIGHT, maxDisparity: 4, p1: 1, p2: 4 },
    visualType: "grid",
    run,
    pseudocode: [
        "build the cost volume C(x, y, d) = |left(x, y) - right(x - d, y)|",
        "for each of the eight aggregation directions",
        "   for each pixel in scan order along the direction",
        "      m = min over d of L(previous pixel, d)",
        "      L(p, d) = C(p, d) + min(L(prev, d), L(prev, d-1) + P1, L(prev, d+1) + P1, m + P2) - m;       S(p, d) += L(p, d)",
        "disparity(p) = argmin over d of S(p, d), ties to the smaller d",
        "done: return the disparity map",
    ],
    education: {
        intuition:
            "A single pixel is a terrible witness: many disparities can match its intensity. A whole row is better, and a whole image better still, because the true disparity surface is usually smooth except at object boundaries. SGM bridges the two by solving a chain of exact 1D problems, one per direction, and summing them. The P1 and P2 penalties encode how much a discontinuity must pay, so flat regions agree on one disparity while edges can still break.",
        invariants: [
            "Every L value is nonnegative because the message minimum is subtracted.",
            "A pixel with x - d < 0 pays the invalid cost for that disparity.",
            "S is the sum of one L per direction.",
            "The reported disparity minimizes S with ties broken toward zero.",
        ],
        correctness:
            "For a fixed direction, the recurrence is the dynamic program that minimizes the pixel costs plus the smoothness penalties along that one path, which is exactly what the min over the four predecessor options encodes. Summing the optimal path costs of several directions is a relaxation of the 2D problem, not an exact solution, but each term is a valid lower bound on the path cost, so the sum is a principled score. The final step takes the exact minimizer of that score, and the tie rule makes it unique. The algorithm is therefore an approximation of the stereo matching objective whose per-direction subproblems are solved exactly.",
        complexityRationale:
            "Each direction visits every pixel once, and each visit scans D disparities with a constant number of comparisons, so one direction is O(W·H·D) and eight directions keep the same order. The accumulated cost volume holds W·H·D numbers, and the per-direction path buffer is the same size.",
        uses: [
            "Dense depth maps for autonomous driving and robotics",
            "Structure from motion and 3D reconstruction",
            "Real-time stereo on embedded vision hardware",
            "Benchmarking stereo against global optimization methods",
        ],
        references: [
            'H. Hirschmuller, "Accurate and Efficient Stereo Processing by Semi-Global Matching and Mutual Information", CVPR 2005',
            'D. Scharstein and R. Szeliski, "A Taxonomy and Evaluation of Dense Two-Frame Stereo Correspondence Algorithms", IJCV 2002',
            "R. Szeliski, Computer Vision: Algorithms and Applications, Chapter 11",
        ],
        workedExample:
            "With maxDisparity 4 and a right image shifted one pixel from the left, a pixel with x >= 1 matches exactly at d = 1, so C(x, y, 1) = 0 while the other disparities usually cost more. Aggregating in all eight directions keeps the zero-cost path coherent and S is smallest at d = 1, so the disparity map is 1 almost everywhere. At x = 0 the d = 1 match is out of range and pays the invalid cost, so the border pixel may prefer d = 0.",
    },
};

export default module;
