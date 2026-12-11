import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import module from "./worley-noise";

type Pt = [number, number];

function framesOf(input: unknown): VisualFrame[] {
    return [...module.run(input)];
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    const covered = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(module.pseudocode!.length);
        covered.add(frame.codeLineNumber!);
        expect(frame.layout).toBe(module.visualType);
        expect(frame.meta).toBeDefined();
    });
    expect([...covered].sort((a, b) => a - b)).toEqual(module.pseudocode!.map((_, i) => i));
}

function bruteDistances(features: Pt[], r: number, c: number): [number, number] {
    const px = c + 0.5;
    const py = r + 0.5;
    const sorted = features
        .map((f) => Math.hypot(f[0] - px, f[1] - py))
        .sort((a, b) => a - b);
    return [sorted[0] ?? 0, sorted[1] ?? 0];
}

describe("Worley Noise", () => {
    it("terminates with well-formed frames covering every pseudocode line", () => {
        checkFrames(framesOf(module.defaultInput));
    });

    it("matches brute-force nearest and second-nearest distances", () => {
        const { features, rows, cols } = module.defaultInput as { features: Pt[]; rows: number; cols: number };
        const frames = framesOf(module.defaultInput);
        const last = frames[frames.length - 1]!;
        const f1 = last.meta.f1 as number[][];
        const f2 = last.meta.f2 as number[][];
        for (let r = 0; r < rows; r += 1) {
            for (let c = 0; c < cols; c += 1) {
                const [a, b] = bruteDistances(features, r, c);
                expect(f1[r]![c]).toBeCloseTo(a, 4);
                expect(f2[r]![c]).toBeCloseTo(b, 4);
                expect(f1[r]![c]!).toBeLessThanOrEqual(f2[r]![c]! + 1e-9);
            }
        }
    });

    it("is deterministic", () => {
        expect(JSON.stringify(framesOf(module.defaultInput))).toBe(
            JSON.stringify(framesOf(module.defaultInput)),
        );
    });
});
