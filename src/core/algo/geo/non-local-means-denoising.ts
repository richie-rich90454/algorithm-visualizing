/**
 * non-local-means-denoising.ts – Patch-similarity denoising.
 * Every pixel is rebuilt as a weighted average of all pixels whose surrounding
 * patch looks alike, weighted by exp(-patchDistance / h^2). Time
 * O(rows*cols*searchArea*patchArea), Space O(rows*cols).
 */
import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

function clamp(value: number, low: number, high: number): number {
    return Math.min(high, Math.max(low, value));
}

function defaultImage(): number[][] {
    return Array.from({ length: 7 }, (_, r) =>
        Array.from({ length: 7 }, (_, c) => {
            const clean = c < 3 ? 50 : 190;
            const noise = ((r * 13 + c * 7) % 9) - 4;
            return clean + noise;
        }),
    );
}

function patchDistance(
    image: number[][],
    r1: number,
    c1: number,
    r2: number,
    c2: number,
    patchRadius: number,
    rows: number,
    cols: number,
): number {
    let sum = 0;
    let count = 0;
    for (let dr = -patchRadius; dr <= patchRadius; dr += 1) {
        for (let dc = -patchRadius; dc <= patchRadius; dc += 1) {
            const a = image[clamp(r1 + dr, 0, rows - 1)]?.[clamp(c1 + dc, 0, cols - 1)] ?? 0;
            const b = image[clamp(r2 + dr, 0, rows - 1)]?.[clamp(c2 + dc, 0, cols - 1)] ?? 0;
            sum += (a - b) * (a - b);
            count += 1;
        }
    }
    return count > 0 ? sum / count : 0;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            image?: number[][];
            patchRadius?: number;
            searchRadius?: number;
            h?: number;
        } | null) ?? {};
    const image = task.image ?? defaultImage();
    const patchRadius = clamp(Math.floor(task.patchRadius ?? 1), 1, 2);
    const searchRadius = clamp(Math.floor(task.searchRadius ?? 2), 1, 3);
    const h = Math.max(task.h ?? 12, 0.1);
    const rows = image.length;
    const cols = image[0]?.length ?? 0;
    const output = image.map((row) => row.slice());
    const done = Array.from({ length: rows }, () =>
        Array.from({ length: cols }, () => false),
    );
    let step = 0;

    const snapshot = (
        current: [number, number] | null,
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let r = 0; r < rows; r += 1) {
            for (let c = 0; c < cols; c += 1) {
                const finished = done[r]?.[c] ?? false;
                const isCurrent = current !== null && current[0] === r && current[1] === c;
                const state: EntityState = isCurrent ? "active" : finished ? "sorted" : "unvisited";
                const value = finished ? (output[r]?.[c] ?? 0) : (image[r]?.[c] ?? 0);
                entities.push({
                    id: `cell-${r}-${c}`,
                    type: "cell" as const,
                    label: String(Math.round(value)),
                    value: Math.round(value),
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: r, col: c, value: Number(value.toFixed(6)), done: finished },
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
            meta: { rows, cols, patchRadius, searchRadius, h, ...meta },
        };
    };

    yield snapshot(null, `Copy the ${rows}x${cols} image into the output buffer.`, 0);

    const hSquared = h * h;
    for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
            yield snapshot([r, c], `Denoise pixel (${r}, ${c}).`, 1, { row: r, col: c });

            const r0 = Math.max(0, r - searchRadius);
            const r1 = Math.min(rows - 1, r + searchRadius);
            const c0 = Math.max(0, c - searchRadius);
            const c1 = Math.min(cols - 1, c + searchRadius);
            const candidates = (r1 - r0 + 1) * (c1 - c0 + 1);
            yield snapshot([r, c], `Scan ${candidates} candidate(s) in the search window.`, 2, {
                row: r,
                col: c,
                candidates,
            });

            let weightSum = 0;
            let valueSum = 0;
            let bestDistance = Infinity;
            let bestR = r;
            let bestC = c;
            for (let qr = r0; qr <= r1; qr += 1) {
                for (let qc = c0; qc <= c1; qc += 1) {
                    const distance = patchDistance(image, r, c, qr, qc, patchRadius, rows, cols);
                    const weight = Math.exp(-distance / hSquared);
                    weightSum += weight;
                    valueSum += weight * (image[qr]?.[qc] ?? 0);
                    if (distance < bestDistance) {
                        bestDistance = distance;
                        bestR = qr;
                        bestC = qc;
                    }
                }
            }
            yield snapshot([r, c], `Weight each candidate by exp(-d / h^2).`, 3, {
                row: r,
                col: c,
                weightSum: Number(weightSum.toFixed(4)),
                bestDistance: Number(bestDistance.toFixed(4)),
                bestR,
                bestC,
            });

            const filtered = weightSum > 0 ? valueSum / weightSum : (image[r]?.[c] ?? 0);
            (output[r] as number[])[c] = filtered;
            (done[r] as boolean[])[c] = true;
            yield snapshot([r, c], `Write the normalized average ${filtered.toFixed(2)} at (${r}, ${c}).`, 4, {
                row: r,
                col: c,
                filtered: Number(filtered.toFixed(4)),
            });
        }
    }

    yield snapshot(null, `Non-local means complete: patches vote on every pixel.`, 5, {
        grid: output.map((row) => row.map((value) => value.toFixed(3)).join(",")),
    });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A pixel can be denoised by averaging other pixels that look like it, even when they are far away. Non-local means compares the small patch around each pixel with the patches around every candidate in a search window; candidates whose patch matches well get a large weight, and the final value is their weighted average. Because the comparison uses whole patches, texture and repeated structure are preserved better than a local blur would preserve them.",
        invariants: [
            "Every weight is positive, so the output is a convex combination of pixel values.",
            "The weight of a candidate decreases as its patch distance grows.",
            "The center pixel is always among the candidates and has distance zero.",
        ],
        correctness:
            "The output is a normalized weighted average, so it cannot leave the range of the candidate values. The weight exp(-d/h^2) is largest when the patch distance d is small, so similar neighborhoods dominate the average and dissimilar ones contribute almost nothing. With a constant image every patch distance is zero, all weights are equal, and the average returns the same constant. Increasing h flattens the weights toward a plain local mean, while a small h keeps only near-identical patches.",
        complexityRationale:
            "For each of rows*cols pixels the algorithm visits a (2*searchRadius+1)^2 search window and compares (2*patchRadius+1)^2 values per candidate, so time is O(rows*cols*searchArea*patchArea). Only the output image and the done flags are stored, giving O(rows*cols) space.",
        uses: [
            "Denoising photographs while keeping fine texture",
            "MRI and ultrasound despeckling",
            "Preprocessing for segmentation and optical flow",
        ],
        references: [
            "Buades, Coll and Morel, A Non-Local Algorithm for Image Denoising, CVPR (2005)",
            "Buades, Coll and Morel, Non-Local Means Denoising, Image Processing On Line (2011)",
        ],
        workedExample:
            "On a noisy edge from 50 to 190 with h = 12: a candidate on the same side has patch distance around 10, weight exp(-10/144) ≈ 0.93, while a candidate across the edge has distance around 12000, weight exp(-83) ≈ 0. The average is therefore dominated by same-side pixels and the edge survives.",
    },
    id: "non-local-means-denoising",
    name: "Non-Local Means Denoising",
    category: "geometry",
    complexity: {
        time: "O(rows * cols * searchArea * patchArea)",
        space: "O(rows * cols)",
    },
    defaultInput: { image: defaultImage(), patchRadius: 1, searchRadius: 2, h: 12 },
    visualType: "grid",
    run,
    pseudocode: [
        "copy the image into an output buffer",
        "for every pixel p",
        "scan every candidate q in its search window",
        "measure the patch distance and weight it by exp(-d / h^2)",
        "write the normalized weighted average at p",
        "done: the denoised image",
    ],
};

export default module;
