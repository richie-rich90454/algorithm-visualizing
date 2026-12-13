/**
 * phase-correlation.ts - Sub-pixel-free translation estimation
 *
 * For images A and B related by a circular shift d, the Fourier shift theorem
 * says F_B(u) = e^{-2*pi*i*(u.d)} F_A(u). The normalized cross-power
 * spectrum conj(F_A) * F_B / |conj(F_A) * F_B| therefore has an inverse
 * transform that is a spike at d. Phase correlation finds that spike, which
 * makes it robust to brightness changes and exact for integer shifts.
 *
 * Time O((N*M)^2), Space O(N*M).
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Complex = [number, number];

type Input = { imageA?: number[][]; imageB?: number[][] };

function cMul(a: Complex, b: Complex): Complex {
    return [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
}

function cConj(a: Complex): Complex {
    return [a[0], -a[1]];
}

function shiftImage(image: number[][], dx: number, dy: number): number[][] {
    const rows = image.length;
    const cols = image[0]?.length ?? 0;
    return Array.from({ length: rows }, (_, y) =>
        Array.from({ length: cols }, (_, x) => image[(y - dy + rows) % rows]?.[(x - dx + cols) % cols] ?? 0),
    );
}

const DEFAULT_A: number[][] = [
    [0, 0, 1, 0, 0],
    [0, 1, 1, 1, 0],
    [1, 1, 0, 1, 1],
    [0, 1, 1, 1, 0],
    [0, 0, 1, 0, 0],
];
const DEFAULT_SHIFT: [number, number] = [1, 2];
const DEFAULT_B = shiftImage(DEFAULT_A, DEFAULT_SHIFT[0], DEFAULT_SHIFT[1]);

function dft2(image: number[][]): Complex[][] {
    const rows = image.length;
    const cols = image[0]?.length ?? 0;
    const out: Complex[][] = Array.from({ length: rows }, () =>
        Array.from({ length: cols }, () => [0, 0] as Complex),
    );
    for (let v = 0; v < rows; v += 1) {
        for (let u = 0; u < cols; u += 1) {
            let re = 0;
            let im = 0;
            for (let y = 0; y < rows; y += 1) {
                for (let x = 0; x < cols; x += 1) {
                    const angle = -2 * Math.PI * ((u * x) / cols + (v * y) / rows);
                    const value = image[y]?.[x] ?? 0;
                    re += value * Math.cos(angle);
                    im += value * Math.sin(angle);
                }
            }
            out[v]![u] = [re, im];
        }
    }
    return out;
}

/** Inverse DFT of a complex spectrum; only the real part is needed here. */
function idft2(spectrum: Complex[][]): number[][] {
    const rows = spectrum.length;
    const cols = spectrum[0]?.length ?? 0;
    const out: number[][] = Array.from({ length: rows }, () => new Array<number>(cols).fill(0));
    for (let y = 0; y < rows; y += 1) {
        for (let x = 0; x < cols; x += 1) {
            let re = 0;
            for (let v = 0; v < rows; v += 1) {
                for (let u = 0; u < cols; u += 1) {
                    const angle = 2 * Math.PI * ((u * x) / cols + (v * y) / rows);
                    const value = spectrum[v]?.[u] ?? [0, 0];
                    re += value[0] * Math.cos(angle) - value[1] * Math.sin(angle);
                }
            }
            out[y]![x] = re / (rows * cols);
        }
    }
    return out;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Input | null) ?? {};
    const imageA = task.imageA ?? DEFAULT_A;
    const imageB = task.imageB ?? DEFAULT_B;
    const rows = Math.min(imageA.length, imageB.length);
    const cols = Math.min(imageA[0]?.length ?? 0, imageB[0]?.length ?? 0);

    const crop = (image: number[][]): number[][] =>
        Array.from({ length: rows }, (_, y) => Array.from({ length: cols }, (_, x) => image[y]?.[x] ?? 0));

    const a = crop(imageA);
    const b = crop(imageB);

    const surface: number[][] = Array.from({ length: rows }, () => new Array<number>(cols).fill(0));
    let peak: [number, number] = [0, 0];
    let peakValue = -Infinity;
    let step = 0;

    const frame = (
        line: number,
        description: string,
        scanRow = -1,
        extra: Record<string, number> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let y = 0; y < rows; y += 1) {
            for (let x = 0; x < cols; x += 1) {
                const value = surface[y]?.[x] ?? 0;
                let state: EntityState = "idle";
                if (y === peak[1] && x === peak[0]) state = "sorted";
                if (y === scanRow) state = "comparing";
                entities.push({
                    id: `cell-${y}-${x}`,
                    type: "cell" as const,
                    label: value.toFixed(2),
                    value,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: y, col: x },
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
                shiftX: peak[0],
                shiftY: peak[1],
                peak: Number.isFinite(peakValue) ? peakValue : 0,
                ...extra,
            },
        };
    };

    yield frame(0, `Phase correlation on ${rows} by ${cols} images.`);

    if (rows === 0 || cols === 0) {
        yield frame(6, "Empty image: there is no shift to estimate.", -1, { shiftX: 0, shiftY: 0 });
        return;
    }

    yield frame(1, "Compute the discrete Fourier transform of A.");
    const fa = dft2(a);
    yield frame(1, "Compute the discrete Fourier transform of B.");
    const fb = dft2(b);

    yield frame(2, "Form the cross-power spectrum conj(F_A) * F_B.");
    const cross: Complex[][] = Array.from({ length: rows }, (_, v) =>
        Array.from({ length: cols }, (_, u) => cMul(cConj(fa[v]?.[u] ?? [0, 0]), fb[v]?.[u] ?? [0, 0])),
    );

    yield frame(3, "Normalize every frequency to unit magnitude.");
    const normalized: Complex[][] = cross.map((row) =>
        row.map((value) => {
            const mag = Math.hypot(value[0], value[1]);
            return mag > 1e-12 ? ([value[0] / mag, value[1] / mag] as Complex) : ([0, 0] as Complex);
        }),
    );

    yield frame(4, "Inverse transform the normalized spectrum into the correlation surface.");
    const inverse = idft2(normalized);
    for (let y = 0; y < rows; y += 1) {
        for (let x = 0; x < cols; x += 1) {
            const value = inverse[y]?.[x] ?? 0;
            const row = surface[y];
            if (row) row[x] = value;
        }
    }

    for (let y = 0; y < rows; y += 1) {
        for (let x = 0; x < cols; x += 1) {
            const value = surface[y]?.[x] ?? 0;
            if (value > peakValue) {
                peakValue = value;
                peak = [x, y];
            }
        }
        yield frame(5, `Scan row ${y} for the correlation peak.`, y);
    }

    const signedX = peak[0] > cols / 2 ? peak[0] - cols : peak[0];
    const signedY = peak[1] > rows / 2 ? peak[1] - rows : peak[1];
    yield frame(
        6,
        `Peak at (${peak[0]}, ${peak[1]}), so the signed shift is (${signedX}, ${signedY}).`,
        -1,
        { shiftX: signedX, shiftY: signedY },
    );
}

const module: AlgorithmModule = {
    id: "phase-correlation",
    name: "Phase Correlation",
    category: "geometry",
    complexity: { time: "O((N·M)²)", space: "O(N·M)" },
    defaultInput: { imageA: DEFAULT_A, imageB: DEFAULT_B },
    visualType: "grid",
    run,
    pseudocode: [
        "set up images A and B on the same N by M grid",
        "compute the discrete Fourier transforms F_A and F_B",
        "form the cross-power spectrum conj(F_A) * F_B",
        "normalize each frequency to unit magnitude",
        "inverse transform to get the phase-correlation surface",
        "find the peak of the surface; its coordinates are the shift",
        "answer <- (shiftX, shiftY), wrapped to the signed range",
    ],
    education: {
        intuition:
            "A translation of an image changes only the phases of its Fourier transform, not the magnitudes. Dividing the cross-power spectrum by its magnitude throws the magnitudes away and leaves a pure phase ramp. The inverse transform of a pure ramp is a single spike located at the translation. That is why phase correlation can find a shift even when one image is brighter or darker than the other.",
        invariants: [
            "The normalized cross-power spectrum has unit magnitude at every informative frequency.",
            "For an exact circular shift, the inverse transform is a delta at the shift vector.",
            "The peak location is reported modulo the image size and then wrapped to a signed range.",
        ],
        correctness:
            "Let B(x) = A(x - d) on the torus. The shift theorem gives F_B(u) = exp(-2*pi*i*(u.d)) F_A(u). Multiplying by conj(F_A) gives |F_A|^2 exp(-2*pi*i*(u.d)). Dividing by the magnitude removes |F_A|^2 and leaves the pure exponential exp(-2*pi*i*(u.d)). Its inverse Fourier transform is the delta at x = d, so the maximum of the surface is exactly the shift. Noise perturbs the phases but the peak remains the dominant feature.",
        complexityRationale:
            "The direct two-dimensional DFT evaluates N*M output frequencies, each summing over N*M pixels, for O((N*M)^2) time per transform; an FFT would reduce this to O(N*M log(N*M)). The images, spectra, and correlation surface each hold N*M values, so space is O(N*M).",
        uses: [
            "Image registration and motion estimation",
            "Video stabilization and panorama alignment",
            "Displacement measurement in experimental mechanics",
            "A building block for sub-pixel registration after peak fitting",
        ],
        references: [
            "Kuglin and Hines, 'The Phase Correlation Image Alignment Method', IEEE Systems, Man and Cybernetics 1975",
            "Foroosh, Zerubia, and Berthod, 'Extension of Phase Correlation to Subpixel Registration', IEEE Transactions on Image Processing 2002",
        ],
        workedExample:
            "On a 5 by 5 image, shifting A right by 1 and down by 2 makes B. The cross-power spectrum is a phase ramp with slopes 1 in x and 2 in y. Its inverse transform peaks at cell (1, 2) with value near 1, while every other cell is near 0. Wrapping (1, 2) to the signed range leaves (1, 2) because both are below half the size.",
    },
};

export default module;
