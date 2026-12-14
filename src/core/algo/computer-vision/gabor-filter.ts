/**
 * gabor-filter.ts - Gabor Filter Bank
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A Gabor filter is a sinusoid windowed by a Gaussian. It responds strongly to
 * texture at one orientation and one spatial frequency, which is why banks of
 * them are a classic feature extractor. With the rotated coordinates
 *
 *   x' =  x cos(theta) + y sin(theta)
 *   y' = -x sin(theta) + y cos(theta)
 *
 * the kernel is
 *
 *   g(x, y) = exp(-(x'^2 + gamma^2 y'^2) / (2 sigma^2)) · cos(2 pi x' / lambda + psi)
 *
 * The kernel is made zero-mean so a flat region produces no response, then the
 * image is convolved with it (zero padded) for each orientation. The energy of
 * each response measures how much of that orientation the image contains.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(O · W · H · K^2) for O orientations, a W×H image, and a K×K kernel
 *   Space: O(W · H) for the response grid
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One grid cell per image pixel, colored by its response value.
 *   - The pixel being convolved is YELLOW (comparing).
 *   - Negative responses are PINK (highlight); positive ones BLUE (visited).
 *   - meta carries the kernel, the response, and the energy per orientation.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

type Image = number[][];

interface Task {
    image?: Image;
    orientations?: number[];
    sigma?: number;
    lambda?: number;
    gamma?: number;
    psi?: number;
    size?: number;
}

const DEFAULT_IMAGE: Image = [
    [0, 0, 1, 1, 0, 0],
    [0, 1, 1, 1, 1, 0],
    [1, 1, 0, 0, 1, 1],
    [1, 1, 0, 0, 1, 1],
    [0, 1, 1, 1, 1, 0],
    [0, 0, 1, 1, 0, 0],
];

const DEFAULTS = {
    orientations: [0, 45, 90, 135],
    sigma: 2,
    lambda: 4,
    gamma: 0.5,
    psi: 0,
    size: 5,
};

function clampNumber(value: unknown, fallback: number, min: number, max: number): number {
    return typeof value === "number" && Number.isFinite(value)
        ? Math.max(min, Math.min(max, value))
        : fallback;
}

const round6 = (value: number): number => Number(value.toFixed(6));

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const raw = Array.isArray(task.image) && task.image.length > 0 ? task.image : DEFAULT_IMAGE;
    const cols = Math.max(1, raw[0]?.length ?? 1);
    const image: Image = raw.map((row) =>
        Array.from({ length: cols }, (_, col) => Number(row?.[col] ?? 0)),
    );
    const rows = image.length;
    const orientations = Array.isArray(task.orientations) && task.orientations.length > 0
        ? task.orientations.map(Number).filter((v) => Number.isFinite(v)).slice(0, 8)
        : [...DEFAULTS.orientations];
    const sigma = clampNumber(task.sigma, DEFAULTS.sigma, 0.1, 20);
    const lambda = clampNumber(task.lambda, DEFAULTS.lambda, 0.1, 20);
    const gamma = clampNumber(task.gamma, DEFAULTS.gamma, 0.05, 5);
    const psi = clampNumber(task.psi, DEFAULTS.psi, -Math.PI, Math.PI);
    const size = Math.max(3, Math.min(9, Math.round(clampNumber(task.size, DEFAULTS.size, 3, 9)) | 1));
    const radius = Math.floor(size / 2);

    const responses = new Map<number, number[][]>();
    const energies = new Map<number, number>();
    let kernel: number[][] = [];
    let response: number[][] = image.map((row) => row.map(() => 0));
    let active: [number, number] = [-1, -1];
    let step = 0;

    const frame = (description: string, line: number, extra: Record<string, MetaValue> = {}): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let r = 0; r < rows; r += 1) {
            for (let c = 0; c < cols; c += 1) {
                const value = response[r]?.[c] ?? 0;
                let state: EntityState = value === 0 ? "idle" : value > 0 ? "visited" : "highlight";
                if (r === active[0] && c === active[1]) state = "comparing";
                entities.push({
                    id: `cell-${r}-${c}`,
                    type: "cell" as const,
                    label: value.toFixed(2),
                    value: round6(value),
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: r, col: c },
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
                kernel: kernel.map((row) => row.map(round6)),
                response: response.map((row) => row.map(round6)),
                energies: Object.fromEntries([...energies].map(([theta, energy]) => [String(theta), round6(energy)])),
                ...extra,
            },
        };
    };

    yield frame(`Read a ${cols}×${rows} image and ${orientations.length} orientation(s).`, 0);

    for (const theta of orientations) {
        const radians = (theta * Math.PI) / 180;
        yield frame(`Orientation ${theta}°: rotate the kernel window by theta.`, 1);

        const cos = Math.cos(radians);
        const sin = Math.sin(radians);
        const rowsK: number[][] = [];
        for (let ky = -radius; ky <= radius; ky += 1) {
            const line: number[] = [];
            for (let kx = -radius; kx <= radius; kx += 1) {
                const xPrime = kx * cos + ky * sin;
                const yPrime = -kx * sin + ky * cos;
                line.push(xPrime * xPrime + gamma * gamma * yPrime * yPrime);
            }
            rowsK.push(line);
        }
        yield frame(`Orientation ${theta}°: for each offset compute x'^2 + gamma^2 y'^2.`, 2);

        kernel = rowsK.map((line, ky) =>
            line.map((quadratic, kx) => {
                const xPrime = (kx - radius) * cos + (ky - radius) * sin;
                return Math.exp(-quadratic / (2 * sigma * sigma)) * Math.cos((2 * Math.PI * xPrime) / lambda + psi);
            }),
        );
        yield frame(`Orientation ${theta}°: kernel <- Gaussian window times the sinusoid.`, 3);

        const mean = kernel.flat().reduce((sum, v) => sum + v, 0) / Math.max(1, kernel.flat().length);
        kernel = kernel.map((line) => line.map((v) => v - mean));
        yield frame(`Orientation ${theta}°: subtract the mean ${mean.toFixed(4)} so flat regions give zero.`, 4);

        response = image.map((line) => line.map(() => 0));
        let energy = 0;
        for (let r = 0; r < rows; r += 1) {
            for (let c = 0; c < cols; c += 1) {
                let sum = 0;
                for (let ky = 0; ky < size; ky += 1) {
                    for (let kx = 0; kx < size; kx += 1) {
                        const ir = r + ky - radius;
                        const ic = c + kx - radius;
                        if (ir < 0 || ic < 0 || ir >= rows || ic >= cols) continue;
                        sum += (image[ir]?.[ic] ?? 0) * (kernel[ky]?.[kx] ?? 0);
                    }
                }
                response[r]![c] = sum;
                energy += sum * sum;
                active = [r, c];
            }
        }
        active = [-1, -1];
        yield frame(`Orientation ${theta}°: convolve the image with the zero-mean kernel (zero padded).`, 5);

        responses.set(theta, response.map((line) => line.slice()));
        energies.set(theta, energy);
        yield frame(`Orientation ${theta}°: store the response; energy is ${energy.toFixed(4)}.`, 6, {
            orientation: theta,
            energy: round6(energy),
        });
    }

    response = image.map((line) => line.map(() => 0));
    const best = [...energies.entries()].sort((a, b) => b[1] - a[1])[0];
    yield frame(
        best
            ? `Done: orientation ${best[0]}° has the largest energy ${best[1].toFixed(4)} over ${orientations.length} filter(s).`
            : "Done: no orientations were filtered.",
        7,
        { bestOrientation: best?.[0] ?? -1, bestEnergy: best ? round6(best[1]) : 0 },
    );
}

const module: AlgorithmModule = {
    id: "gabor-filter",
    name: "Gabor Filter Bank",
    category: "computer-vision",
    complexity: { time: "O(O·W·H·K²)", space: "O(W·H)" },
    defaultInput: {
        image: DEFAULT_IMAGE,
        orientations: [...DEFAULTS.orientations],
        sigma: DEFAULTS.sigma,
        lambda: DEFAULTS.lambda,
        gamma: DEFAULTS.gamma,
        psi: DEFAULTS.psi,
        size: DEFAULTS.size,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "read the image, the orientations, and the kernel parameters",
        "for each orientation theta",
        "for each offset (x, y), rotate it into (x', y')",
        "kernel[x, y] <- exp(-(x'^2 + gamma^2 y'^2) / (2 sigma^2)) · cos(2 pi x' / lambda + psi)",
        "subtract the kernel mean so a flat region gives zero response",
        "convolve the image with the kernel (zero padded)",
        "store the response and its energy for this orientation",
        "done: report the energy per orientation",
    ],
    education: {
        intuition:
            "A plain edge detector says where something changes, but a Gabor filter also says in which direction and at what scale. The Gaussian limits attention to a neighborhood, and the sinusoid inside it is tuned to one frequency, so the response peaks where the texture matches that orientation. Running several orientations at once turns the image into a set of directional energy maps.",
        invariants: [
            "Each kernel is zero-mean, so a constant region gives a zero response away from the zero-padded border.",
            "The response is a linear function of the image for a fixed kernel.",
            "The energy of an orientation is the sum of squared responses.",
            "Convolution with a symmetric window preserves the image size under zero padding.",
        ],
        correctness:
            "For each pixel the convolution accumulates image values weighted by the kernel, which is exactly the discrete cross-correlation defining the Gabor response. Subtracting the mean removes the DC component, so the kernel's coefficients sum to zero and a flat image yields zero by linearity. Because every pixel is visited with the full kernel window, the stored response equals the direct two-dimensional convolution up to floating-point rounding.",
        complexityRationale:
            "Each of the O orientations convolves a W×H image with a K×K kernel, costing W·H·K² multiplications, for O(O·W·H·K²) total. Only the current response grid and the kernels are kept, which is O(W·H) apart from the small kernel.",
        uses: [
            "Texture classification and fingerprint enhancement",
            "Iris and face feature extraction",
            "Document analysis and barcode reading",
            "Teaching oriented, band-pass filtering in vision",
        ],
        references: [
            "D. Gabor, Theory of communication, Journal of the Institution of Electrical Engineers, 1946",
            "J. Daugman, Uncertainty relation for resolution in space, spatial frequency, and orientation, JOSA A, 1985",
            "R. Szeliski, Computer Vision: Algorithms and Applications, Springer, 2010",
        ],
        workedExample:
            "With sigma 2, lambda 4, gamma 0.5 and a 5×5 window at theta 0, the center coefficient is the largest positive value and the first neighbors along x are negative, so a vertical stripe of bright pixels yields a strong positive response. Rotating theta to 90° swaps the roles of x and y, so the same image gives a weak response, and the energy map separates the two orientations cleanly.",
    },
};

export default module;
