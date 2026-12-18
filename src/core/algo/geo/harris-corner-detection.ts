/**
 * harris-corner-detection.ts – Harris Corner Detector
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A corner is a pixel where the image changes strongly in two directions. The
 * structure tensor over a small window summarizes those directions:
 *
 *   S = [ Σ Ix²   Σ Ix·Iy ]
 *       [ Σ Ix·Iy  Σ Iy²  ]
 *
 * Its eigenvalues are the change in the strongest and weakest directions. The
 * Harris response avoids computing them directly:
 *
 *   R = det(S) - k · trace(S)² = Sxx·Syy - Sxy² - k·(Sxx + Syy)²
 *
 * R is large and positive at corners, negative along edges (one eigenvalue is
 * near zero), and small in flat regions. Gradients use central differences and
 * the sums run over a 3×3 window.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(W · H) for a W×H image and a fixed window
 *   Space: O(W · H) for the response map
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The pixel being processed is YELLOW (comparing).
 *   - The 3×3 window being accumulated is PINK (highlight).
 *   - Pixels accepted as corners are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - R is rotation invariant because it depends only on the eigenvalues.
 *   - R is unchanged by adding a constant to the image (gradients ignore it).
 *   - A corner is a positive local maximum of R above a threshold.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Image = number[][];

const DEFAULT_IMAGE: Image = [
    [0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0],
    [0, 0, 9, 9, 9, 0, 0],
    [0, 0, 9, 9, 9, 0, 0],
    [0, 0, 9, 9, 9, 0, 0],
    [0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0],
];

/**
 * Build the image cells for one frame.
 *
 * @param image The grayscale image.
 * @param response The Harris response map.
 * @param states `row,col` → state overrides.
 * @param showResponse Label cells with the response instead of intensity.
 * @returns Cell entities with row/col metadata (grid layout).
 */
function makeCells(
    image: Image,
    response: number[][],
    states: Map<string, EntityState>,
    showResponse: boolean,
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < image.length; row += 1) {
        const imageRow = image[row];
        if (!imageRow) {
            continue;
        }
        for (let col = 0; col < imageRow.length; col += 1) {
            const intensity = imageRow[col] ?? 0;
            const value = response[row]?.[col] ?? 0;
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: showResponse ? value.toFixed(1) : String(intensity),
                value: showResponse ? value : intensity,
                state: states.get(`${row},${col}`) ?? "unvisited",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col, intensity, response: value },
            });
        }
    }
    return cells;
}

/**
 * The Harris corner detector generator.
 *
 * @param input `{ image, k, threshold }` – grayscale image and tuning knobs.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { image?: Image; k?: number; threshold?: number } | null) ?? {};
    const rawImage =
        Array.isArray(task.image) && task.image.length > 0 ? task.image : DEFAULT_IMAGE;
    const cols = Math.max(1, rawImage[0]?.length ?? 1);
    const image: Image = rawImage.map((row) =>
        Array.from({ length: cols }, (_, col) => Number(row?.[col] ?? 0)),
    );
    const rows = image.length;
    const k = Number.isFinite(task.k) ? Number(task.k) : 0.05;
    const threshold = Number.isFinite(task.threshold) ? Number(task.threshold) : 0;

    const intensity = (r: number, c: number): number =>
        image[Math.max(0, Math.min(rows - 1, r))]?.[Math.max(0, Math.min(cols - 1, c))] ?? 0;
    const gradient = (r: number, c: number): [number, number] => [
        (intensity(r, c + 1) - intensity(r, c - 1)) / 2,
        (intensity(r + 1, c) - intensity(r - 1, c)) / 2,
    ];

    const response: number[][] = Array.from({ length: rows }, () =>
        new Array<number>(cols).fill(0),
    );
    const corners: Array<[number, number]> = [];
    let maxResponse = 0;
    let step = 0;

    const emit = (
        line: number,
        description: string,
        states: Map<string, EntityState> = new Map(),
        showResponse = true,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(image, response, states, showResponse),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: {
            rows,
            cols,
            k,
            threshold,
            corners: corners.length,
            maxResponse,
            ...extra,
        },
    });

    yield emit(
        0,
        `Harris corner detection on a ${cols}×${rows} image with k = ${k}.`,
        new Map(),
        false,
    );

    for (let r = 1; r + 1 < rows; r += 1) {
        for (let c = 1; c + 1 < cols; c += 1) {
            const key = `${r},${c}`;
            const active = new Map<string, EntityState>([[key, "comparing"]]);
            yield emit(1, `Process pixel (${r}, ${c}).`, active);

            const [gx, gy] = gradient(r, c);
            yield emit(1, `Central differences: Ix = ${gx}, Iy = ${gy}.`, active, true, {
                row: r,
                col: c,
                ix: gx,
                iy: gy,
            });

            let sxx = 0;
            let syy = 0;
            let sxy = 0;
            const window = new Map<string, EntityState>();
            for (let dr = -1; dr <= 1; dr += 1) {
                for (let dc = -1; dc <= 1; dc += 1) {
                    const [wx, wy] = gradient(r + dr, c + dc);
                    sxx += wx * wx;
                    syy += wy * wy;
                    sxy += wx * wy;
                    window.set(`${r + dr},${c + dc}`, "highlight");
                }
            }
            window.set(key, "comparing");
            yield emit(
                2,
                `Accumulate the 3×3 window: Sxx = ${sxx.toFixed(2)}, Syy = ${syy.toFixed(2)}, Sxy = ${sxy.toFixed(2)}.`,
                window,
                true,
                { row: r, col: c, sxx, syy, sxy },
            );

            const det = sxx * syy - sxy * sxy;
            const trace = sxx + syy;
            yield emit(3, `det = ${det.toFixed(2)}, trace = ${trace.toFixed(2)}.`, active, true, {
                row: r,
                col: c,
                det,
                trace,
            });

            const value = det - k * trace * trace;
            response[r]![c] = value;
            maxResponse = Math.max(maxResponse, value);
            yield emit(
                4,
                `R(${r}, ${c}) = det - k·trace² = ${value.toFixed(3)}.`,
                new Map([[key, "visited"]]),
                true,
                { row: r, col: c, response: value },
            );
        }
    }

    for (let r = 1; r + 1 < rows; r += 1) {
        for (let c = 1; c + 1 < cols; c += 1) {
            const value = response[r]?.[c] ?? 0;
            if (value <= threshold || value <= 0) {
                continue;
            }
            let isMaximum = true;
            for (let dr = -1; dr <= 1 && isMaximum; dr += 1) {
                for (let dc = -1; dc <= 1; dc += 1) {
                    if (dr === 0 && dc === 0) {
                        continue;
                    }
                    if ((response[r + dr]?.[c + dc] ?? 0) >= value) {
                        isMaximum = false;
                        break;
                    }
                }
            }
            if (isMaximum) {
                corners.push([r, c]);
            }
        }
    }

    const cornerStates = new Map<string, EntityState>(
        corners.map(([r, c]) => [`${r},${c}`, "sorted"] as [string, EntityState]),
    );
    yield emit(
        5,
        `Non-maximum suppression keeps ${corners.length} corner(s) with R > ${threshold} and a positive local maximum.`,
        cornerStates,
    );

    yield emit(
        6,
        `Answer: ${corners.length} corner(s) at ${corners.map(([r, c]) => `(${r},${c})`).join(", ") || "(none)"}.`,
        cornerStates,
        true,
        { answer: corners.length, maxResponse },
    );
}

/** The Harris corner detector module, registered with the engine. */
const module: AlgorithmModule = {
    id: "harris-corner-detection",
    name: "Harris Corner Detection",
    category: "geometry",
    complexity: { time: "O(W·H)", space: "O(W·H)" },
    defaultInput: { image: DEFAULT_IMAGE, k: 0.05, threshold: 0 },
    visualType: "grid",
    run,
    pseudocode: [
        "set up image I and response map R <- 0",
        "for each pixel (r, c) with a full neighborhood, compute Ix and Iy by central differences",
        "accumulate Sxx, Syy, Sxy over the 3×3 window",
        "det <- Sxx*Syy - Sxy², trace <- Sxx + Syy",
        "R[r,c] <- det - k*trace²",
        "mark (r,c) a corner when R is a positive local maximum above threshold",
        "answer <- the set of corner pixels",
    ],
    education: {
        intuition:
            "Slide a small window over the image. If shifting it in every direction changes the content, you are at a corner; if only one direction changes, you are on an edge; if nothing changes, the region is flat. The structure tensor captures exactly that: its two eigenvalues are the changes in the strongest and weakest directions, and the Harris response combines them into one number.",
        invariants: [
            "Sxx, Syy, and Sxy are sums of squared or mixed gradient products over the same window.",
            "S is positive semidefinite, so det(S) is at least 0 and both eigenvalues are non-negative.",
            "R depends only on the eigenvalues of S, so it is rotation invariant.",
        ],
        correctness:
            "For a small translation, the summed squared difference between the window and its shifted copy is approximately dᵀ S d. A corner must have that quantity large for every nonzero shift d, which happens exactly when both eigenvalues of S are large. R = λ1λ2 - k(λ1+λ2)² is positive only in that case and negative when one eigenvalue is near zero, so thresholding R separates corners from edges and flats. Local-maximum suppression then removes the multiple responses around a single corner.",
        complexityRationale:
            "Each pixel touches a constant-size 3×3 window with O(1) work per neighbor, so the response pass is linear in the number of pixels. The non-maximum pass is another linear scan, and the response map uses one number per pixel.",
        uses: [
            "Feature tracking and image stitching",
            "Camera calibration and 3D reconstruction front ends",
            "Interest-point detection before descriptor matching",
        ],
        references: [
            "Harris, C. and Stephens, M., 'A combined corner and edge detector', Alvey Vision Conference, 1988",
            "Szeliski, R., Computer Vision: Algorithms and Applications, Springer",
            "Shi, J. and Tomasi, C., 'Good features to track', CVPR 1994",
        ],
        workedExample:
            "For the bright 3×3 square inside a 7×7 dark image, the pixel at its top-left inner corner sees strong horizontal change below it and strong vertical change to its right. Both structure-tensor eigenvalues are large, so R is positive and is the local maximum. A pixel along the middle of an edge has one large eigenvalue and one near zero, making R negative, and a pixel in the dark background has both near zero, making R near zero.",
    },
};

export default module;
