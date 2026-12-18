/**
 * perona-malik-anisotropic-diffusion.ts – Edge-preserving diffusion
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Smooths an image like heat diffusion, but scales the flow at each pixel by
 * a conductance g(|gradient|) that shrinks as the local contrast grows. Flat
 * and noisy regions diffuse freely, while strong edges conduct almost
 * nothing, so they survive. This is Perona and Malik's anisotropic diffusion
 * with the exponential conductance g(d) = exp(-(d/K)^2).
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations * rows * cols)
 *   Space: O(rows * cols) for two image buffers
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Cells are YELLOW while their gradients are measured (comparing).
 *   - Conductance frames mark edge pixels RED (pivot) and flat pixels BLUE.
 *   - Updated cells are GREEN (active); the final image is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - A constant image is unchanged.
 *   - The mean intensity is preserved with Neumann boundaries.
 *   - Values stay within the input range for lambda <= 1/4.
 */
import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_IMAGE: number[][] = [
    [10, 12, 11, 10, 78, 80, 79, 82],
    [11, 10, 12, 9, 80, 82, 81, 78],
    [12, 11, 10, 12, 79, 81, 83, 80],
    [10, 12, 11, 11, 81, 79, 80, 82],
    [13, 11, 10, 12, 80, 82, 78, 81],
    [11, 13, 12, 10, 82, 80, 81, 79],
    [10, 11, 13, 12, 79, 83, 80, 82],
    [12, 10, 11, 13, 81, 79, 82, 80],
];

const NEIGHBORS: Array<[number, number]> = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
];

function clamp(value: number, low: number, high: number): number {
    return Math.max(low, Math.min(high, value));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { image?: number[][]; iterations?: number; lambda?: number; kappa?: number } | null) ?? {};
    const image = task.image ?? DEFAULT_IMAGE;
    const iterations =
        typeof task.iterations === "number"
            ? Math.max(1, Math.min(50, Math.floor(task.iterations)))
            : 6;
    const lambda = typeof task.lambda === "number" ? task.lambda : 0.2;
    const kappa = typeof task.kappa === "number" && task.kappa > 0 ? task.kappa : 15;

    const rows = image.length;
    const cols = image[0]?.length ?? 0;
    let current: number[][] = image.map((row) => row.map((v) => clamp(v, 0, 255)));
    let step = 0;

    const snapshot = (
        description: string,
        codeLineNumber: number,
        state: EntityState,
        meta: Record<string, MetaValue> = {},
        edgeFlag?: (r: number, c: number) => boolean,
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let r = 0; r < rows; r += 1) {
            for (let c = 0; c < cols; c += 1) {
                const value = current[r]?.[c] ?? 0;
                const cellState: EntityState = edgeFlag ? (edgeFlag(r, c) ? "pivot" : state) : state;
                entities.push({
                    id: `cell-${r}-${c}`,
                    type: "cell" as const,
                    label: value.toFixed(1),
                    value: Number(value.toFixed(4)),
                    state: cellState,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: r, col: c, value: Number(value.toFixed(4)) },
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
            meta: { rows, cols, lambda, kappa, iteration: 0, ...meta },
        };
    };

    yield snapshot("Copy the image and fix lambda, K, and the iteration count.", 0, "unvisited", {
        image: current.map((row) => row.map((v) => Number(v.toFixed(4)))),
    });

    for (let it = 0; it < iterations; it += 1) {
        yield snapshot(`Iteration ${it + 1} begins on the current image.`, 1, "unvisited", {
            iteration: it + 1,
        });
        const gradients: number[][][] = Array.from({ length: rows }, () =>
            Array.from({ length: cols }, () => [0, 0, 0, 0]),
        );
        const conductances: number[][][] = Array.from({ length: rows }, () =>
            Array.from({ length: cols }, () => [0, 0, 0, 0]),
        );

        for (let r = 0; r < rows; r += 1) {
            for (let c = 0; c < cols; c += 1) {
                const center = current[r]?.[c] ?? 0;
                NEIGHBORS.forEach(([dr, dc], k) => {
                    const rr = clamp(r + dr, 0, rows - 1);
                    const cc = clamp(c + dc, 0, cols - 1);
                    const difference = (current[rr]?.[cc] ?? 0) - center;
                    const gradientRow = gradients[r]?.[c] as number[];
                    const conductanceRow = conductances[r]?.[c] as number[];
                    gradientRow[k] = difference;
                    conductanceRow[k] = Math.exp(-((difference / kappa) ** 2));
                });
            }
        }

        yield snapshot(`Iteration ${it + 1}: measure the four neighbor differences.`, 2, "comparing", {
            iteration: it + 1,
            maxGradient: Number(
                Math.max(...gradients.flat(2).map((d) => Math.abs(d))).toFixed(4),
            ),
        });

        yield snapshot(`Iteration ${it + 1}: convert each difference into a conductance.`, 3, "visited", {
            iteration: it + 1,
            minConductance: Number(Math.min(...conductances.flat(2)).toFixed(6)),
        }, (r, c) => Math.abs((current[r]?.[c] ?? 0) - (current[r]?.[Math.max(0, c - 1)] ?? 0)) > kappa);

        const next = current.map((row) => [...row]);
        for (let r = 0; r < rows; r += 1) {
            for (let c = 0; c < cols; c += 1) {
                let flow = 0;
                NEIGHBORS.forEach(([dr, dc], k) => {
                    const rr = clamp(r + dr, 0, rows - 1);
                    const cc = clamp(c + dc, 0, cols - 1);
                    const difference = gradients[r]?.[c]?.[k] ?? 0;
                    const conductance = conductances[r]?.[c]?.[k] ?? 0;
                    if (rr === r + dr && cc === c + dc) flow += conductance * difference;
                });
                (next[r] as number[])[c] = (current[r]?.[c] ?? 0) + lambda * flow;
            }
        }
        current = next;

        yield snapshot(`Iteration ${it + 1}: update every pixel by lambda times the weighted flow.`, 4, "active", {
            iteration: it + 1,
            image: current.map((row) => row.map((v) => Number(v.toFixed(4)))),
        });

        if (it === 0) {
            yield snapshot("Border pixels see a zero difference, so the mean stays fixed.", 5, "sorted", {
                iteration: 1,
            });
        }
    }

    yield snapshot("Done: flat regions are smooth and edges remain sharp.", 6, "sorted", {
        iterations,
        image: current.map((row) => row.map((v) => Number(v.toFixed(4)))),
    });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Heat diffusion blurs everything equally, including the edges you want to keep. Perona-Malik makes the diffusion depend on the local gradient: where the image is flat the conductance is near one and noise averages away, and where there is a strong edge the conductance collapses toward zero so the edge is left alone. The parameter K sets the contrast at which a feature is considered an edge.",
        invariants: [
            "Every conductance lies in (0, 1] because the exponential is positive.",
            "With Neumann boundaries each neighbor difference appears twice with opposite signs, so the total intensity is conserved.",
            "A constant image has zero gradients and therefore never changes.",
        ],
        correctness:
            "The update is an explicit step of a nonlinear diffusion equation, and each term g(d) * d is odd in the difference d, so flow is always from brighter to darker. Summing over the image cancels every interior difference against its mirror term, which proves mean preservation; clamped boundary differences are zero, so borders add nothing. Since g decreases with |d|, strong edges conduct less than flat regions, which is exactly the edge-preserving behavior. With lambda <= 1/4 the scheme is a convex combination of neighboring values and cannot overshoot the input range.",
        complexityRationale:
            "Each iteration visits every pixel and its four neighbors a constant number of times, so the cost is proportional to iterations times pixels. Two full image buffers are needed, one for the current state and one for the update.",
        uses: [
            "Denoising medical and satellite images before segmentation",
            "Preprocessing for edge detectors and active contours",
            "Illustrating nonlinear diffusion in computer-vision courses",
        ],
        references: [
            "Perona and Malik, Scale-Space and Edge Detection Using Anisotropic Diffusion, IEEE TPAMI (1990)",
            "Weickert, Anisotropic Diffusion in Image Processing, Teubner (1998)",
        ],
        workedExample:
            "On a 3x3 patch with values 0 on the left column and 100 on the right, an interior edge pixel has neighbors differing by 0 and 100. With K = 20 the conductance toward the edge is exp(-25) ≈ 0, so almost no flow crosses it, while the small noisy differences inside each column diffuse normally.",
    },
    id: "perona-malik-anisotropic-diffusion",
    name: "Perona-Malik Anisotropic Diffusion",
    category: "geometry",
    complexity: { time: "O(iterations * rows * cols)", space: "O(rows * cols)" },
    defaultInput: { image: DEFAULT_IMAGE, iterations: 6, lambda: 0.2, kappa: 15 },
    visualType: "grid",
    run,
    pseudocode: [
        "copy the image and fix lambda, K, and the iteration count",
        "for each iteration",
        "compute the north, south, east, west differences for every pixel",
        "convert each difference into a conductance g(|d|, K)",
        "update each pixel by lambda times the conductance-weighted flow",
        "keep border pixels fixed as boundary conditions",
        "done: flat regions survive, edges are sharpened",
    ],
};

export default module;
