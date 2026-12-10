import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import module from "./ellipse-fit-algebraic";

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

describe("Ellipse Fitting (Algebraic Least Squares)", () => {
    it("terminates with well-formed frames covering every pseudocode line", () => {
        checkFrames(framesOf(module.defaultInput));
    });

    it("recovers the generating ellipse", () => {
        const frames = framesOf(module.defaultInput);
        const last = frames[frames.length - 1]!;
        const center = last.meta.center as number[];
        const axes = last.meta.axes as number[];
        expect(center[0]).toBeCloseTo(5, 4);
        expect(center[1]).toBeCloseTo(4, 4);
        expect(axes[0]).toBeCloseTo(4, 4);
        expect(axes[1]).toBeCloseTo(2, 4);
    });

    it("passes through the data points", () => {
        const { points } = module.defaultInput as { points: Pt[] };
        const frames = framesOf(module.defaultInput);
        const last = frames[frames.length - 1]!;
        const [A, B, C, D, E, F] = last.meta.conic as number[];
        for (const [x, y] of points) {
            const value = A! * x * x + B! * x * y + C! * y * y + D! * x + E! * y + F!;
            expect(Math.abs(value)).toBeLessThan(1e-6);
        }
        expect(last.meta.maxResidual as number).toBeLessThan(1e-6);
    });

    it("is deterministic", () => {
        expect(JSON.stringify(framesOf(module.defaultInput))).toBe(
            JSON.stringify(framesOf(module.defaultInput)),
        );
    });
});
