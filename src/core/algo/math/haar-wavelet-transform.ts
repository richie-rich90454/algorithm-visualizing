/**
 * haar-wavelet-transform.ts – The Haar Wavelet Transform
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Haar transform rewrites a signal as a coarse average plus details at
 * every scale. At each level it pairs the first half of every block with the
 * second half and replaces the pair by (a + b)/√2 and (a - b)/√2. Halving the
 * block size and repeating leaves the coarsest average in position zero and
 * the detail coefficients ordered from coarse to fine. The 1/√2 scaling makes
 * the transform orthogonal, so it preserves energy and is exactly invertible.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) – log n levels, each touching every element once
 *   Space: O(n) for the working array
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The pair being combined is YELLOW (comparing).
 *   - Coefficients already fixed for this level are GREEN (sorted).
 *   - Untouched positions are gray (idle).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Orthogonal: the inverse is the transpose of the same butterflies.
 *   - Energy preserving: the sum of squares is unchanged.
 *   - A long constant stretch collapses to a single nonzero average.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** The reciprocal of the square root of two. */
const INV_SQRT2 = 1 / Math.SQRT2;

/**
 * One row of coefficient cells.
 *
 * @param values The current array.
 * @param states Optional index → state overrides.
 * @returns Cell entities for the grid layout.
 */
function cells(values: number[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return values.map((value, index) => ({
        id: `cell-${index}`,
        type: "cell" as const,
        label: value.toFixed(2),
        value,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: 0, col: index, value },
    }));
}

/**
 * The Haar transform generator.
 *
 * @param input `{ signal }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { signal?: number[] } | null) ?? {};
    const raw = Array.isArray(task.signal) ? task.signal : [4, 6, 10, 12, 8, 6, 5, 5];
    const finite = raw.filter((value) => Number.isFinite(value)).slice(0, 16);
    let length = 1;
    while (length * 2 <= finite.length) length *= 2;
    const work = (finite.length > 0 ? finite.slice(0, length) : [4, 6, 10, 12, 8, 6, 5, 5]).map(
        (value) => value,
    );
    const n = work.length;

    const energy = work.reduce((total, value) => total + value * value, 0);
    let step = 0;

    yield {
        stepNumber: step,
        entities: cells(work),
        edges: [],
        description: `Transform a signal of ${n} value(s); the length is a power of two.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { n, energy },
    };
    step += 1;

    let size = n;
    yield {
        stepNumber: step,
        entities: cells(work),
        edges: [],
        description: `Start with the block size equal to the whole signal (${size}).`,
        codeLineNumber: 1,
        layout: "grid",
        meta: { n, size },
    };
    step += 1;

    while (size > 1) {
        const half = size / 2;

        yield {
            stepNumber: step,
            entities: cells(work),
            edges: [],
            description: `Block size ${size}: combine each element with its partner ${half} position(s) away.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { n, size, half },
        };
        step += 1;

        const done = new Set<number>();
        for (let i = 0; i < half; i += 1) {
            const left = i;
            const right = i + half;
            const a = work[left] ?? 0;
            const b = work[right] ?? 0;

            const pairing = new Map<number, EntityState>();
            for (const index of done) pairing.set(index, "sorted");
            pairing.set(left, "comparing");
            pairing.set(right, "comparing");

            yield {
                stepNumber: step,
                entities: cells(work, pairing),
                edges: [],
                description: `Pair (${a.toFixed(2)}, ${b.toFixed(2)}) at positions ${left} and ${right}.`,
                codeLineNumber: 3,
                layout: "grid",
                meta: { n, size, left, right, a, b },
            };
            step += 1;

            const sum = (a + b) * INV_SQRT2;
            work[left] = sum;
            const afterSum = new Map<number, EntityState>();
            for (const index of done) afterSum.set(index, "sorted");
            afterSum.set(left, "highlight");
            afterSum.set(right, "comparing");

            yield {
                stepNumber: step,
                entities: cells(work, afterSum),
                edges: [],
                description: `Position ${left} becomes (${a.toFixed(2)} + ${b.toFixed(2)}) / √2 = ${sum.toFixed(2)}.`,
                codeLineNumber: 4,
                layout: "grid",
                meta: { n, size, left, sum },
            };
            step += 1;

            const diff = (a - b) * INV_SQRT2;
            work[right] = diff;
            done.add(left);
            done.add(right);
            const afterDiff = new Map<number, EntityState>();
            for (const index of done) afterDiff.set(index, "sorted");
            afterDiff.set(right, "highlight");

            yield {
                stepNumber: step,
                entities: cells(work, afterDiff),
                edges: [],
                description: `Position ${right} becomes (${a.toFixed(2)} - ${b.toFixed(2)}) / √2 = ${diff.toFixed(2)}.`,
                codeLineNumber: 5,
                layout: "grid",
                meta: { n, size, right, diff },
            };
            step += 1;
        }

        yield {
            stepNumber: step,
            entities: cells(work),
            edges: [],
            description: `Level with block size ${size} is complete; halve it to ${half}.`,
            codeLineNumber: 6,
            layout: "grid",
            meta: { n, size, next: half },
        };
        step += 1;
        size = half;
    }

    const finalEnergy = work.reduce((total, value) => total + value * value, 0);
    yield {
        stepNumber: step,
        entities: cells(work),
        edges: [],
        description: `Done: the coefficients run from coarse to fine; energy ${energy.toFixed(2)} became ${finalEnergy.toFixed(2)}.`,
        codeLineNumber: 7,
        layout: "grid",
        meta: { n, energy, finalEnergy, coefficients: work.slice() },
    };
}

/** The Haar wavelet transform module. */
const module: AlgorithmModule = {
    id: "haar-wavelet-transform",
    name: "Haar Wavelet Transform",
    category: "math",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: { signal: [4, 6, 10, 12, 8, 6, 5, 5] },
    visualType: "grid",
    run,
    pseudocode: [
        "read a signal whose length is a power of two",
        "set the block size to the whole signal",
        "while the block size is greater than one:",
        "pair each element with the one half a block away",
        "replace the first of the pair by their sum over root two",
        "replace the second by their difference over root two",
        "halve the block size and repeat",
        "done: the coefficients run from coarse to fine",
    ],
    education: {
        intuition:
            "Haar is the simplest wavelet: at each scale, average neighboring halves of a block and record their difference. Averages carry the smooth trend forward to coarser levels, while differences capture where the signal changes. After log n levels the first entry is the overall mean and every later entry describes a detail at a particular scale.",
        invariants: [
            "After processing a level, every block holds its average in the first half and its details in the second half.",
            "The transform is orthogonal, so the sum of squares of the array never changes.",
            "Applying the same butterflies in reverse order restores the original signal.",
        ],
        correctness:
            "Each butterfly is a rotation by 45 degrees in the plane of two coordinates, which is orthogonal and invertible. A whole level is a product of disjoint such rotations, and the full transform is a product of levels. Hence the transform is orthogonal, its inverse is the transpose, and because it is a product of invertible maps no information is lost: the details plus the final average reconstruct every original value.",
        complexityRationale:
            "There are log2(n) levels, and each level performs n/2 butterflies, each costing a constant number of arithmetic operations. The total is O(n log n), and the working array is the only storage beyond the output frames.",
        uses: [
            "Multiresolution analysis of signals and images",
            "Sparse representations for compression (JPEG 2000 uses wavelets)",
            "Denoising by thresholding detail coefficients",
        ],
        references: [
            "Haar, Zur Theorie der orthogonalen Funktionensysteme, Mathematische Annalen, 1910",
            "Mallat, A Wavelet Tour of Signal Processing",
        ],
        workedExample:
            "For [1, 1, 1, 1]: the first level gives [√2, √2, 0, 0], and the second gives [2, 0, 0, 0]. The four values have collapsed to an average of 2 and three zero details, and the inverse rebuilds [1, 1, 1, 1].",
    },
};

export default module;
