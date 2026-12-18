/**
 * radon-transform-reconstruction.ts – Radon Transform and Filtered
 * Backprojection
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Radon transform of an image is its set of line integrals: for every
 * angle theta and detector offset s it records the total mass along the line
 *
 *   x·cos(theta) + y·sin(theta) = s
 *
 * That collection of projections is the sinogram. Reconstruction reverses the
 * process: each projection is sharpened with a ramp filter and then smeared
 * back along its own direction, and the contributions of all angles add up:
 *
 *   f(x, y) ≈ (π / K) · Σ_theta q_theta(x·cos(theta) + y·sin(theta))
 *
 * where q_theta is the filtered projection. This is filtered backprojection.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(K·D·L + K·n²) with K angles, D detectors, L samples per ray
 *   Space: O(K·D + n²)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The sinogram is shown while projecting, as an angles-by-detectors grid.
 *   - The reconstruction is shown while backprojecting, as an n-by-n grid.
 *   - The active cell is YELLOW (comparing); finished entries are GREEN.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - A centered disk projects to the same profile at every angle.
 *   - A blob centered at (x0, y0) has projection centroid x0·cos(theta) +
 *     y0·sin(theta).
 *   - Filtered backprojection concentrates mass where the projections agree.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Disk {
    x: number;
    y: number;
    radius: number;
    value: number;
}

interface RadonInput {
    size?: number;
    angles?: number;
    phantom?: Disk[];
}

const DEFAULT_PHANTOM: Disk[] = [
    { x: 0, y: 0, radius: 2.6, value: 1 },
    { x: 2, y: -1.5, radius: 1.2, value: 1 },
];

/** Rasterize a union of disks onto a size-by-size image. */
function buildPhantom(size: number, disks: Disk[]): number[][] {
    const center = (size - 1) / 2;
    const image: number[][] = Array.from({ length: size }, () => new Array<number>(size).fill(0));
    for (let row = 0; row < size; row += 1) {
        for (let col = 0; col < size; col += 1) {
            const x = col - center;
            const y = row - center;
            let value = 0;
            for (const disk of disks) {
                const distance = Math.hypot(x - disk.x, y - disk.y);
                if (distance <= disk.radius) {
                    value = Math.max(value, disk.value);
                }
            }
            image[row]![col] = value;
        }
    }
    return image;
}

/** Bilinear sample with zero outside the image. */
function sample(image: number[][], u: number, v: number): number {
    const size = image.length;
    if (u < 0 || v < 0 || u > size - 1 || v > size - 1) {
        return 0;
    }
    const x0 = Math.floor(u);
    const y0 = Math.floor(v);
    const fx = u - x0;
    const fy = v - y0;
    const at = (x: number, y: number): number => image[y]?.[x] ?? 0;
    return (
        at(x0, y0) * (1 - fx) * (1 - fy) +
        at(x0 + 1, y0) * fx * (1 - fy) +
        at(x0, y0 + 1) * (1 - fx) * fy +
        at(x0 + 1, y0 + 1) * fx * fy
    );
}

/** Ram-Lak ramp kernel for detector spacing 1. */
function rampKernel(n: number): number {
    if (n === 0) {
        return 0.25;
    }
    if (n % 2 === 0) {
        return 0;
    }
    return -1 / (Math.PI * Math.PI * n * n);
}

/** Apply the ramp filter to one projection row. */
function filterProjection(row: number[]): number[] {
    const length = row.length;
    return row.map((_, index) => {
        let sum = 0;
        for (let n = -(length - 1); n <= length - 1; n += 1) {
            const source = index - n;
            if (source >= 0 && source < length) {
                sum += (row[source] ?? 0) * rampKernel(n);
            }
        }
        return sum;
    });
}

/** Linear interpolation into a detector row indexed from -maxS. */
function detectorAt(row: number[], s: number, maxS: number): number {
    const position = s + maxS;
    const left = Math.floor(position);
    const fraction = position - left;
    const a = row[left] ?? 0;
    const b = row[left + 1] ?? 0;
    return a * (1 - fraction) + b * fraction;
}

function formatValue(value: number): string {
    return Number.isInteger(value) ? String(value) : value.toFixed(2);
}

/** Build cell entities for a matrix. */
function makeCells(
    matrix: number[][],
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < matrix.length; row += 1) {
        const matrixRow = matrix[row];
        if (!matrixRow) {
            continue;
        }
        for (let col = 0; col < matrixRow.length; col += 1) {
            const value = matrixRow[col];
            if (value === undefined) {
                continue;
            }
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: formatValue(value),
                value,
                state: states.get(`${row},${col}`) ?? "unvisited",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col },
            });
        }
    }
    return cells;
}

/** The Radon/backprojection generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as RadonInput | null) ?? {};
    const size = Math.max(3, Math.min(15, Math.floor(task.size ?? 9)));
    const angleCount = Math.max(2, Math.min(16, Math.floor(task.angles ?? 8)));
    const phantom =
        Array.isArray(task.phantom) && task.phantom.length > 0 ? task.phantom : DEFAULT_PHANTOM;
    const center = (size - 1) / 2;
    const maxS = size;
    const detectorCount = 2 * size + 1;
    const image = buildPhantom(size, phantom);
    const sinogram: number[][] = Array.from({ length: angleCount }, () =>
        new Array<number>(detectorCount).fill(0),
    );
    const reconstruction: number[][] = Array.from({ length: size }, () =>
        new Array<number>(size).fill(0),
    );
    let step = 0;

    const emit = (
        line: number,
        description: string,
        matrix: number[][],
        states: Map<string, EntityState> = new Map(),
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(matrix, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: { size, angles: angleCount, detectors: detectorCount, ...extra },
    });

    yield emit(
        0,
        `Phantom: ${phantom.length} disk(s) rasterized on a ${size}x${size} grid.`,
        image,
    );

    for (let angleIndex = 0; angleIndex < angleCount; angleIndex += 1) {
        const theta = (angleIndex * Math.PI) / angleCount;
        const cos = Math.cos(theta);
        const sin = Math.sin(theta);
        yield emit(
            2,
            `Project at angle ${angleIndex}: theta = ${((theta * 180) / Math.PI).toFixed(1)} degrees.`,
            sinogram,
            new Map<string, EntityState>([[`${angleIndex},0`, "active"]]),
        );
        yield emit(1, `Sweep detector offsets s from ${-maxS} to ${maxS}.`, sinogram);

        for (let detector = 0; detector < detectorCount; detector += 1) {
            const s = detector - maxS;
            let sum = 0;
            const dt = 0.2;
            for (let t = -size - 1; t <= size + 1; t += dt) {
                const x = s * cos - t * sin;
                const y = s * sin + t * cos;
                sum += sample(image, x + center, y + center) * dt;
            }
            yield emit(
                3,
                `Ray s = ${s}: line integral accumulates to ${sum.toFixed(3)}.`,
                sinogram,
                new Map<string, EntityState>([[`${angleIndex},${detector}`, "comparing"]]),
            );
            sinogram[angleIndex]![detector] = sum;
            yield emit(
                4,
                `Store sinogram[${angleIndex}][${detector}] = ${sum.toFixed(3)}.`,
                sinogram,
                new Map<string, EntityState>([[`${angleIndex},${detector}`, "sorted"]]),
            );
        }

        const filtered = filterProjection(sinogram[angleIndex] ?? []);
        sinogram[angleIndex] = filtered;
        yield emit(
            6,
            `Ramp-filter projection ${angleIndex}; negative lobes sharpen the profile.`,
            sinogram,
            new Map<string, EntityState>(
                filtered.map((_, detector) => [`${angleIndex},${detector}`, "highlight"]),
            ),
        );

        for (let row = 0; row < size; row += 1) {
            for (let col = 0; col < size; col += 1) {
                const x = col - center;
                const y = row - center;
                const s = x * cos + y * sin;
                reconstruction[row]![col] =
                    (reconstruction[row]?.[col] ?? 0) +
                    detectorAt(filtered, s, maxS) * (Math.PI / angleCount);
            }
        }
        yield emit(
            5,
            `Backproject angle ${angleIndex} across the image.`,
            reconstruction,
            new Map<string, EntityState>([
                [`${Math.floor(center)},${Math.floor(center)}`, "highlight"],
            ]),
        );
    }

    const flat = reconstruction.flat();
    const maxValue = flat.reduce((best, value) => Math.max(best, value), 0);
    const minValue = flat.reduce((best, value) => Math.min(best, value), 0);
    yield emit(
        7,
        `Reconstruction complete over ${angleCount} angles; range ${minValue.toFixed(2)} to ${maxValue.toFixed(2)}.`,
        reconstruction,
        new Map<string, EntityState>(
            reconstruction.flatMap((rowValues, row) =>
                rowValues.map((_, col) => [`${row},${col}`, "sorted"] as [string, EntityState]),
            ),
        ),
        { answer: maxValue },
    );
}

const module: AlgorithmModule = {
    id: "radon-transform-reconstruction",
    name: "Radon Transform Reconstruction",
    category: "geometry",
    complexity: {
        time: "O(K·D·L + K·n²)",
        space: "O(K·D + n²)",
    },
    defaultInput: { size: 9, angles: 8, phantom: DEFAULT_PHANTOM },
    visualType: "grid",
    run,
    pseudocode: [
        "build the phantom image on a size x size grid",
        "for each detector offset s",
        "for each angle theta",
        "sum the image along the line x cos(theta) + y sin(theta) = s",
        "store the sum in sinogram[theta][s]",
        "filter each projection with the ramp kernel",
        "for each pixel, add the filtered value from every angle",
        "normalize by the number of angles and report the image",
    ],
    education: {
        intuition:
            "A projection measures how much material lies along each line in one direction. One direction is not enough to recover an image, but many directions give many equations. The ramp filter compensates for the oversampling of low frequencies that plain backprojection produces, and then each filtered profile is painted back along its direction. Where all the directions agree, the image is sharp.",
        invariants: [
            "The sinogram of angle theta and the one at theta + pi describe the same set of lines in reverse order.",
            "For a blob at (x0, y0), the centroid of each projection is x0·cos(theta) + y0·sin(theta).",
            "Backprojection is linear in the filtered projections, so contributions from angles simply add.",
        ],
        correctness:
            "The Fourier slice theorem says the 1D Fourier transform of a projection equals a radial slice of the 2D Fourier transform of the image. Multiplying each projection by the ramp |omega| and summing the backprojected slices therefore reconstructs the 2D inverse Fourier integral exactly in the continuous limit. The discrete version approximates the same integral with K angles and a sampled detector, so its accuracy improves as both grow.",
        complexityRationale:
            "Forward projection costs K·D·L samples, where L is the number of points along a ray. Filtering is O(K·D²) with the direct kernel, and backprojection touches every pixel for every angle, O(K·n²). The sinogram and image together use O(K·D + n²) space.",
        uses: [
            "Computed tomography (CT) reconstruction",
            "Electron microscopy and cryo-tomography",
            "Teaching the Fourier slice theorem",
        ],
        references: [
            "Kak and Slaney, Principles of Computerized Tomographic Imaging, IEEE Press, 1988",
            "Radon, Über die Bestimmung von Funktionen durch ihre Integralwerte längs gewisser Mannigfaltigkeiten, 1917",
        ],
        workedExample:
            "A single small disk centered at (2, -1) produces a projection whose centroid follows 2·cos(theta) - 1·sin(theta): it moves right at theta = 0 and down-left as theta approaches 90 degrees. Backprojecting those shifted profiles from many angles makes the disk reappear at its true location.",
    },
};

export default module;
