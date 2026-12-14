/**
 * structure-tensor.ts - Structure Tensor Orientation Analysis
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The structure tensor summarizes the gradient directions in a neighborhood.
 * For each pixel it forms the outer product of the gradient and averages it
 * over a window:
 *
 *   J = [[ sum Ix^2 , sum Ix Iy ],
 *        [ sum Ix Iy, sum Iy^2  ]]
 *
 * Its eigenvectors are the dominant gradient direction and its orthogonal,
 * and its eigenvalues say how much energy lies along each. A flat region has
 * both eigenvalues near zero, a straight edge has one large and one small
 * eigenvalue, and a corner has both large. The orientation is the eigenvector
 * angle and the coherence (l1 - l2) / (l1 + l2) measures how anisotropic the
 * neighborhood is.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(W * H * k^2) for a k x k window
 *   Space: O(W * H) for the per-pixel tensors
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One grid cell per pixel, labeled with its coherence.
 *   - The pixel being analyzed is YELLOW (comparing).
 *   - Analyzed edge pixels turn GREEN (sorted), corners BLUE (active).
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Image = number[][];

const DEFAULT_IMAGE: Image = [
    [0, 0, 0, 0, 0, 0],
    [0, 0, 0, 5, 5, 5],
    [0, 0, 0, 5, 5, 5],
    [0, 0, 0, 5, 5, 5],
    [0, 0, 0, 5, 5, 5],
    [0, 0, 0, 5, 5, 5],
];

const SOBEL_X = [
    [-1, 0, 1],
    [-2, 0, 2],
    [-1, 0, 1],
];
const SOBEL_Y = [
    [-1, -2, -1],
    [0, 0, 0],
    [1, 2, 1],
];

const WINDOW = 1;

function clamp(value: number, low: number, high: number): number {
    return Math.max(low, Math.min(high, value));
}

function normalizeImage(value: unknown): Image {
    if (!Array.isArray(value) || value.length === 0) return DEFAULT_IMAGE;
    const rows = value as unknown[][];
    const cols = Math.max(1, rows[0]?.length ?? 1);
    return rows.map((line) =>
        Array.from({ length: cols }, (_unused, col) => {
            const number = Number(Array.isArray(line) ? line[col] : 0);
            return Number.isFinite(number) ? number : 0;
        }),
    );
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { image?: unknown } | null) ?? {};
    const image = normalizeImage(task.image);
    const rows = image.length;
    const cols = image[0]?.length ?? 1;

    const gx: number[][] = Array.from({ length: rows }, () => new Array<number>(cols).fill(0));
    const gy: number[][] = Array.from({ length: rows }, () => new Array<number>(cols).fill(0));
    const jxx: number[][] = Array.from({ length: rows }, () => new Array<number>(cols).fill(0));
    const jyy: number[][] = Array.from({ length: rows }, () => new Array<number>(cols).fill(0));
    const jxy: number[][] = Array.from({ length: rows }, () => new Array<number>(cols).fill(0));
    const l1: number[][] = Array.from({ length: rows }, () => new Array<number>(cols).fill(0));
    const l2: number[][] = Array.from({ length: rows }, () => new Array<number>(cols).fill(0));
    const theta: number[][] = Array.from({ length: rows }, () => new Array<number>(cols).fill(0));
    const coherence: number[][] = Array.from({ length: rows }, () => new Array<number>(cols).fill(0));
    const kind: string[][] = Array.from({ length: rows }, () => new Array<string>(cols).fill("pending"));

    const at = (r: number, c: number): number =>
        image[clamp(r, 0, rows - 1)]?.[clamp(c, 0, cols - 1)] ?? 0;

    let activeRow = -1;
    let activeCol = -1;
    let step = 0;

    const frame = (description: string, line: number): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let r = 0; r < rows; r += 1) {
            for (let c = 0; c < cols; c += 1) {
                let state: EntityState = "idle";
                if (r === activeRow && c === activeCol) state = "comparing";
                else if (kind[r]?.[c] === "edge") state = "sorted";
                else if (kind[r]?.[c] === "corner") state = "active";
                else if (kind[r]?.[c] === "flat") state = "visited";
                entities.push({
                    id: `cell-${r}-${c}`,
                    type: "cell" as const,
                    label: (coherence[r]?.[c] ?? 0).toFixed(2),
                    value: l1[r]?.[c] ?? 0,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: {
                        row: r,
                        col: c,
                        gx: gx[r]?.[c] ?? 0,
                        gy: gy[r]?.[c] ?? 0,
                        jxx: jxx[r]?.[c] ?? 0,
                        jyy: jyy[r]?.[c] ?? 0,
                        jxy: jxy[r]?.[c] ?? 0,
                        l1: l1[r]?.[c] ?? 0,
                        l2: l2[r]?.[c] ?? 0,
                        theta: theta[r]?.[c] ?? 0,
                        coherence: coherence[r]?.[c] ?? 0,
                        kind: kind[r]?.[c] ?? "pending",
                    },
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
                gx,
                gy,
                jxx,
                jyy,
                jxy,
                l1,
                l2,
                theta,
                coherence,
                kind,
            },
        };
    };

    yield frame(`Analyze a ${cols}x${rows} image with a ${2 * WINDOW + 1}x${2 * WINDOW + 1} structure-tensor window.`, 0);

    for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
            activeRow = r;
            activeCol = c;
            let sx = 0;
            let sy = 0;
            for (let dr = -1; dr <= 1; dr += 1) {
                for (let dc = -1; dc <= 1; dc += 1) {
                    const pixel = at(r + dr, c + dc);
                    sx += pixel * (SOBEL_X[dr + 1]?.[dc + 1] ?? 0);
                    sy += pixel * (SOBEL_Y[dr + 1]?.[dc + 1] ?? 0);
                }
            }
            gx[r]![c] = sx;
            gy[r]![c] = sy;
            yield frame(`Sobel gradient at (${r}, ${c}) is (${sx}, ${sy}).`, 1);
        }
    }

    for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
            activeRow = r;
            activeCol = c;
            let sumXX = 0;
            let sumYY = 0;
            let sumXY = 0;
            for (let dr = -WINDOW; dr <= WINDOW; dr += 1) {
                for (let dc = -WINDOW; dc <= WINDOW; dc += 1) {
                    const rx = clamp(r + dr, 0, rows - 1);
                    const cx = clamp(c + dc, 0, cols - 1);
                    const localX = gx[rx]?.[cx] ?? 0;
                    const localY = gy[rx]?.[cx] ?? 0;
                    sumXX += localX * localX;
                    sumYY += localY * localY;
                    sumXY += localX * localY;
                }
            }
            jxx[r]![c] = sumXX;
            jyy[r]![c] = sumYY;
            jxy[r]![c] = sumXY;
            yield frame(
                `Window at (${r}, ${c}) accumulates J = [[${sumXX}, ${sumXY}], [${sumXY}, ${sumYY}]].`,
                2,
            );
        }
    }

    for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
            activeRow = r;
            activeCol = c;
            const a = jxx[r]?.[c] ?? 0;
            const b = jyy[r]?.[c] ?? 0;
            const d = jxy[r]?.[c] ?? 0;
            const trace = a + b;
            const gap = Math.sqrt(Math.max(0, (a - b) * (a - b) + 4 * d * d));
            const big = (trace + gap) / 2;
            const small = (trace - gap) / 2;
            l1[r]![c] = big;
            l2[r]![c] = small;
            yield frame(`Eigenvalues of the tensor at (${r}, ${c}) are ${big.toFixed(3)} and ${small.toFixed(3)}.`, 3);
        }
    }

    for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
            activeRow = r;
            activeCol = c;
            const a = jxx[r]?.[c] ?? 0;
            const b = jyy[r]?.[c] ?? 0;
            const d = jxy[r]?.[c] ?? 0;
            const angle = 0.5 * Math.atan2(2 * d, a - b);
            theta[r]![c] = angle;
            const big = l1[r]?.[c] ?? 0;
            const small = l2[r]?.[c] ?? 0;
            coherence[r]![c] = big + small > 1e-12 ? (big - small) / (big + small) : 0;
            yield frame(
                `Orientation at (${r}, ${c}) is ${((angle * 180) / Math.PI).toFixed(1)} degrees, coherence ${(coherence[r]?.[c] ?? 0).toFixed(3)}.`,
                4,
            );
        }
    }

    for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
            activeRow = r;
            activeCol = c;
            const big = l1[r]?.[c] ?? 0;
            const coh = coherence[r]?.[c] ?? 0;
            kind[r]![c] = big < 1e-9 ? "flat" : coh > 0.8 ? "edge" : "corner";
            yield frame(
                `Pixel (${r}, ${c}) is ${kind[r]?.[c]}: dominant eigenvalue ${big.toFixed(3)} and coherence ${coh.toFixed(3)}.`,
                5,
            );
        }
    }

    activeRow = -1;
    activeCol = -1;
    const edges = kind.flat().filter((entry) => entry === "edge").length;
    const corners = kind.flat().filter((entry) => entry === "corner").length;
    yield frame(`Done: ${edges} edge pixel(s), ${corners} corner pixel(s), and the rest flat.`, 6);
}

const module: AlgorithmModule = {
    id: "structure-tensor",
    name: "Structure Tensor",
    category: "computer-vision",
    complexity: { time: "O(W*H*k^2)", space: "O(W*H)" },
    defaultInput: { image: DEFAULT_IMAGE },
    visualType: "grid",
    run,
    pseudocode: [
        "read the image and choose a window radius",
        "compute the Sobel gradient (Ix, Iy) at every pixel",
        "accumulate J = [[Ix^2, Ix Iy], [Ix Iy, Iy^2]] over the window",
        "eigen-decompose J: l1 >= l2 >= 0",
        "orientation <- 0.5 atan2(2 Jxy, Jxx - Jyy); coherence <- (l1 - l2)/(l1 + l2)",
        "classify: flat if l1 is tiny, edge if coherence is high, else corner",
        "done: report the edge and corner counts",
    ],
    education: {
        intuition:
            "A single gradient says which way brightness changes at one pixel, but noise makes it jumpy. The structure tensor averages the outer product of gradients over a neighborhood, so it records how strongly the image varies in every direction. Diagonalizing it separates the main direction from the perpendicular one: a stripe varies in one direction only, a corner varies in both, and a blank wall varies in neither.",
        invariants: [
            "J is symmetric positive semidefinite, so l1 >= l2 >= 0.",
            "The trace l1 + l2 equals Jxx + Jyy, the total gradient energy.",
            "The determinant l1 * l2 equals Jxx * Jyy - Jxy^2.",
            "The coherence lies in [0, 1] and is zero exactly when the eigenvalues match.",
        ],
        correctness:
            "The tensor is the sum of rank-one matrices g g^T over the window, each of which is symmetric positive semidefinite, so J is too and has real nonnegative eigenvalues. The closed form l = (trace ± sqrt(trace^2 - 4 det))/2 is the quadratic formula for the characteristic polynomial, and the eigenvector angle satisfies tan(2 theta) = 2 Jxy / (Jxx - Jyy), which is exactly the atan2 used. The classification thresholds then separate the three geometric cases by the size of the eigenvalues and their ratio.",
        complexityRationale:
            "Each pixel gathers a k x k window, so the tensor costs O(k^2) per pixel and O(W*H*k^2) overall. The gradient pass and the eigen pass are O(W*H). Every per-pixel tensor stores a constant number of values, giving O(W*H) space.",
        uses: [
            "Corner and edge detection for feature tracking",
            "Anisotropic diffusion and edge-preserving smoothing",
            "Optical-flow regularization and orientation estimation",
            "Fingerprint and texture analysis",
        ],
        references: [
            "Bigun, J. and Granlund, G., Optimal Orientation Detection of Linear Symmetry, ICCV 1987",
            "Harris, C. and Stephens, M., A Combined Corner and Edge Detector, Alvey Vision Conference 1988",
            "Weickert, J., Anisotropic Diffusion in Image Processing, Teubner, 1998",
        ],
        workedExample:
            "On a vertical step edge the gradient is horizontal everywhere, so Jyy and Jxy are zero. The eigenvalues are Jxx and 0, the orientation is 0 degrees, and the coherence is exactly 1, marking an edge. At the corner of a bright square the gradient has both horizontal and vertical parts, so both eigenvalues are large and the coherence drops, marking a corner.",
    },
};

export default module;
