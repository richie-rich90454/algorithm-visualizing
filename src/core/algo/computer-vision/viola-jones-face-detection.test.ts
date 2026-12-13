/**
 * viola-jones-face-detection.test.ts - Independent pixel-mean feature oracle,
 * brute-force cascade scan, saved-evaluation accounting, integral image check,
 * frame shape, line coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./viola-jones-face-detection";
import type { VisualFrame } from "@/types";

type FeatureKind = "vertical" | "horizontal" | "center";

interface Classifier {
    feature: FeatureKind;
    weight: number;
    threshold: number;
    polarity: 1 | -1;
}

interface Input {
    image: number[][];
    window: number;
    stride: number;
    stages: Array<{ threshold: number; classifiers: Classifier[] }>;
}

function drain(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

/** Direct mean difference over the two feature regions, pixel by pixel. */
function directFeature(image: number[][], w: number, r0: number, c0: number, kind: FeatureKind): number {
    const mean = (inside: (row: number, col: number) => boolean): number => {
        let sum = 0;
        let count = 0;
        for (let row = r0; row < r0 + w; row += 1) {
            for (let col = c0; col < c0 + w; col += 1) {
                if (inside(row, col)) {
                    sum += image[row]![col]!;
                    count += 1;
                }
            }
        }
        return count > 0 ? sum / count : 0;
    };
    const half = w / 2;
    if (kind === "vertical") {
        return mean((row, col) => col < c0 + half) - mean((row, col) => col >= c0 + half);
    }
    if (kind === "horizontal") {
        return mean((row) => row < r0 + half) - mean((row) => row >= r0 + half);
    }
    const size = w / 2;
    const offset = Math.floor(w / 4);
    const inCenter = (row: number, col: number): boolean =>
        row >= r0 + offset && row < r0 + offset + size && col >= c0 + offset && col < c0 + offset + size;
    return mean(inCenter) - mean((row, col) => !inCenter(row, col));
}

/** Independent full scan with direct pixel sums and no integral image. */
function reference(input: Input): { detections: string[]; evaluations: number } {
    const { image, window, stride, stages } = input;
    const rows = image.length;
    const cols = image[0]?.length ?? 0;
    const detections: string[] = [];
    let evaluations = 0;
    for (let r0 = 0; r0 + window <= rows; r0 += stride) {
        for (let c0 = 0; c0 + window <= cols; c0 += stride) {
            let accepted = true;
            for (const stage of stages) {
                let score = 0;
                for (const classifier of stage.classifiers) {
                    const value = directFeature(image, window, r0, c0, classifier.feature);
                    evaluations += 1;
                    const vote = classifier.polarity * (value - classifier.threshold) > 0 ? 1 : -1;
                    score += classifier.weight * vote;
                }
                if (score < stage.threshold) {
                    accepted = false;
                    break;
                }
            }
            if (accepted) detections.push(`${r0},${c0}`);
        }
    }
    return { detections, evaluations };
}

function checkFrames(frames: VisualFrame[], pixels: number): void {
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities).toHaveLength(pixels);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Viola-Jones face detection", () => {
    const input = mod.defaultInput as Input;

    it("builds the integral image as plain prefix sums", () => {
        const integralFrame = drain(input).find((frame) => frame.codeLineNumber === 1)!;
        const integral = integralFrame.meta["integral"] as number[][];
        const expected = input.image.map((line, row) =>
            line.map((_, col) => {
                let sum = 0;
                for (let r = 0; r <= row; r += 1) for (let c = 0; c <= col; c += 1) sum += input.image[r]![c]!;
                return sum;
            }),
        );
        expect(integral).toEqual(expected);
    });

    it("computes every displayed feature value as a direct mean difference", () => {
        let checked = 0;
        for (const frame of drain(input)) {
            if (frame.meta["featureValue"] === undefined) continue;
            const [r0, c0] = (frame.meta["windowRC"] as string).split(",").map(Number);
            const kind = frame.meta["featureKind"] as FeatureKind;
            const expected = directFeature(input.image, input.window, r0!, c0!, kind);
            expect(Number(frame.meta["featureValue"])).toBeCloseTo(expected, 5);
            checked += 1;
        }
        expect(checked).toBeGreaterThan(0);
    });

    it("matches a brute-force cascade scan and its evaluation count", () => {
        const final = drain(input).at(-1)!.meta;
        const expected = reference(input);
        expect(final["detections"]).toEqual(expected.detections);
        expect(Number(final["evaluations"])).toBe(expected.evaluations);
        expect(Number(final["saved"])).toBe(Number(final["totalFeatures"]) - expected.evaluations);
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = drain(input);
        checkFrames(frames, input.image.length * input.image[0]!.length);
        const seen = new Set(frames.map((frame) => frame.codeLineNumber));
        expect([...seen].sort((a, b) => (a ?? 0) - (b ?? 0))).toEqual((mod.pseudocode ?? []).map((_, i) => i));
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(drain(input))).toBe(JSON.stringify(drain(input)));
        const generator = mod.run(input);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
