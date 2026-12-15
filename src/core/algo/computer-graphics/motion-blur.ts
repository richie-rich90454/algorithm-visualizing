/**
 * motion-blur.ts - Motion Blur by Shutter Accumulation
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A camera exposes the sensor for a finite shutter interval while the scene
 * moves, so each pixel records the average of everything that crossed it. For
 * a disk of radius r sweeping from `start` to `end` along a scanline, sample
 * the shutter at S evenly spaced times t_s = (s + 1/2) / S, compute the disk
 * center at each time, and add one to every pixel whose center lies inside the
 * disk. Dividing by S turns the counts into the fraction of the shutter each
 * pixel was covered, which is exactly the blurred intensity of a bright disk.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(S · W) for S shutter samples and W pixels
 *   Space: O(W) for the accumulation buffer
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Grid row 0 is the coverage of the current shutter sample (1 or 0).
 *   - Grid row 1 is the accumulated intensity, normalized at the end.
 *   - Covered pixels are YELLOW (comparing); accumulated pixels are GREEN.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Task {
    start?: unknown;
    end?: unknown;
    radius?: unknown;
    samples?: unknown;
    width?: unknown;
}

const DEFAULT_START = 4;
const DEFAULT_END = 10;
const DEFAULT_RADIUS = 2;
const DEFAULT_SAMPLES = 8;
const DEFAULT_WIDTH = 16;

function finite(value: unknown, fallback: number): number {
    const number = Number(value);
    return Number.isFinite(number) ? number : fallback;
}

function clamp(value: number, low: number, high: number): number {
    return Math.max(low, Math.min(high, value));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const start = finite(task.start, DEFAULT_START);
    const end = finite(task.end, DEFAULT_END);
    const radius = clamp(finite(task.radius, DEFAULT_RADIUS), 0.25, 6);
    const samples = Math.round(clamp(finite(task.samples, DEFAULT_SAMPLES), 1, 16));
    const width = Math.round(clamp(finite(task.width, DEFAULT_WIDTH), 4, 24));
    const buffer = new Array<number>(width).fill(0);
    const currentCoverage = new Array<boolean>(width).fill(false);
    const normalized = new Array<number>(width).fill(0);
    const centers: number[] = [];
    let center = start;
    let sample = -1;
    let step = 0;

    const frame = (description: string, line: number, extra: Record<string, MetaValue> = {}): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let row = 0; row < 2; row += 1) {
            for (let x = 0; x < width; x += 1) {
                const covered = currentCoverage[x]!;
                const value = row === 0 ? (covered ? 1 : 0) : normalized[x]!;
                const state: EntityState =
                    row === 0 ? (covered ? "comparing" : "idle") : value > 0 ? "sorted" : "idle";
                entities.push({
                    id: `pixel-${row}-${x}`,
                    type: "cell",
                    label: row === 0 ? (covered ? "1" : "0") : value.toFixed(2),
                    value,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: row === 1 ? value : covered ? 1 : 0,
                    metadata: { row, col: x, center: x + 0.5 },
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
                start,
                end,
                radius,
                samples,
                width,
                sample,
                center: Number(center.toFixed(6)),
                buffer: [...buffer],
                normalized: [...normalized],
                centers: [...centers],
                ...extra,
            },
        };
    };

    yield frame(`Read a disk of radius ${radius} sweeping from ${start} to ${end}, ${samples} shutter sample(s) over ${width} pixel(s).`, 0);

    buffer.fill(0);
    currentCoverage.fill(false);
    normalized.fill(0);
    yield frame("Clear the accumulation buffer.", 1);

    for (let s = 0; s < samples; s += 1) {
        sample = s;
        yield frame(`Shutter sample ${s + 1} of ${samples}.`, 2);

        const t = (s + 0.5) / samples;
        center = start + (end - start) * t;
        centers.push(center);
        yield frame(`t = ${t.toFixed(4)}; disk center = ${start} + (${end} - ${start})·t = ${center.toFixed(4)}.`, 3);

        for (let x = 0; x < width; x += 1) currentCoverage[x] = Math.abs(x + 0.5 - center) <= radius;
        yield frame(`Compare each pixel center x + 1/2 with the disk of radius ${radius}.`, 4);

        for (let x = 0; x < width; x += 1) {
            if (currentCoverage[x]) buffer[x] = (buffer[x] ?? 0) + 1;
        }
        const hit = currentCoverage.reduce((count, covered) => count + (covered ? 1 : 0), 0);
        yield frame(`Add one to ${hit} covered pixel(s); the buffer now sums to ${buffer.reduce((sum, value) => sum + value, 0)}.`, 5);
    }

    for (let x = 0; x < width; x += 1) normalized[x] = (buffer[x] ?? 0) / samples;
    yield frame(`Normalize: divide every buffer entry by ${samples}.`, 6);

    const total = normalized.reduce((sum, value) => sum + value, 0);
    yield frame(`Done: the blurred profile covers ${total.toFixed(3)} pixel-samples, close to the disk width ${(2 * radius).toFixed(3)}.`, 7);
}

const module: AlgorithmModule = {
    id: "motion-blur",
    name: "Motion Blur (Shutter Accumulation)",
    category: "computer-graphics",
    complexity: { time: "O(S·W)", space: "O(W)" },
    defaultInput: { start: DEFAULT_START, end: DEFAULT_END, radius: DEFAULT_RADIUS, samples: DEFAULT_SAMPLES, width: DEFAULT_WIDTH },
    visualType: "grid",
    run,
    pseudocode: [
        "read start, end, radius, sample count S, and width W",
        "clear the accumulation buffer A[x] <- 0",
        "for s = 0 to S - 1",
        "  t <- (s + 1/2) / S; center <- start + (end - start)·t",
        "  for each pixel x, compare its center x + 1/2 with the disk",
        "  if |x + 1/2 - center| <= radius then A[x] <- A[x] + 1",
        "normalize A[x] <- A[x] / S",
        "done: report the blurred profile",
    ],
    education: {
        intuition:
            "A photograph is an integral over time, not an instant. While the shutter is open a bright object paints a streak, and each pixel's brightness is the fraction of the exposure it spent covered. Sampling the shutter and averaging the samples is the midpoint rule for that integral, so more samples converge to the true streak.",
        invariants: [
            "Every buffer entry lies between 0 and S.",
            "Every normalized entry lies in [0, 1] and is nonincreasing in S for a fixed profile shape.",
            "The sum of the normalized entries equals the average number of covered pixels per sample.",
            "The disk center at sample s is monotone in s when start < end.",
        ],
        correctness:
            "At sample s the indicator of the disk is exactly one for the pixels whose centers are within radius, so the buffer counts how many samples covered each pixel. Dividing by S gives the sample mean of the indicator, which is an unbiased midpoint estimate of the shutter-time fraction. For a disk of radius r moving at constant speed the covered set at every time has 2r pixels on average, so the sum of the estimates concentrates around 2r as S grows, which the test checks against the exact interval-length oracle.",
        complexityRationale:
            "There are S samples and each touches W pixels twice, once to test coverage and once to accumulate, so the time is O(S·W). Only the buffer, the coverage row, and the normalized row of W entries are kept, so the space is O(W).",
        uses: [
            "Rendering camera motion blur in real-time engines",
            "Accumulating temporal antialiasing buffers",
            "Simulating rolling-shutter streaks for animation",
            "Teaching numerical integration with a visual midpoint rule",
        ],
        references: [
            "J. D. Foley, A. van Dam, S. K. Feiner, J. F. Hughes, Computer Graphics: Principles and Practice, Chapter 14",
            "M. Potmesil and I. Chakravarty, A Lens and Aperture Camera Model for Synthetic Image Generation, SIGGRAPH 1981",
            "T. Akenine-Möller, E. Haines, N. Hoffman, Real-Time Rendering, Chapter 12",
        ],
        workedExample:
            "With start 4, end 10, radius 2, and 8 samples, the centers are 4.375, 5.125, ..., 9.625. A pixel at 7.5 is covered whenever the center is within 2, which happens for about two thirds of the shutter, so its normalized value is near 0.67. Pixels at the ends of the sweep are covered for a shorter time and come out dimmer.",
    },
};

export default module;
