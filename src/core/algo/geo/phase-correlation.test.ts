/** phase-correlation.test.ts - Recovers known circular translations. */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./phase-correlation";

function shift(image: number[][], dx: number, dy: number): number[][] {
    const rows = image.length;
    const cols = image[0]?.length ?? 0;
    return Array.from({ length: rows }, (_, y) =>
        Array.from({ length: cols }, (_, x) => image[(y - dy + rows) % rows]?.[(x - dx + cols) % cols] ?? 0),
    );
}

const PATTERN: number[][] = [
    [0, 0, 1, 0, 0],
    [0, 1, 1, 1, 0],
    [1, 1, 0, 1, 1],
    [0, 1, 1, 1, 0],
    [0, 0, 1, 0, 0],
];

function frames(input: unknown): VisualFrame[] {
    return Array.from(mod.run(input));
}

function shapes(fs: VisualFrame[]): void {
    const pc = mod.pseudocode ?? [];
    expect(pc.length).toBeGreaterThanOrEqual(5);
    expect(pc.length).toBeLessThanOrEqual(12);
    expect(fs.length).toBeGreaterThan(2);
    fs.forEach((f, i) => {
        expect(f.stepNumber).toBe(i);
        expect(f.layout).toBe("grid");
        expect(f.description.length).toBeGreaterThanOrEqual(10);
        expect(f.codeLineNumber ?? 0).toBeLessThan(pc.length);
        expect(f.entities.length).toBeGreaterThan(0);
        expect(f.entities.every((e) => e.type === "cell")).toBe(true);
        expect(f.meta).toBeDefined();
    });
}

describe("Phase Correlation", () => {
    it("recovers an exact positive shift", () => {
        const fs = frames({ imageA: PATTERN, imageB: shift(PATTERN, 1, 2) });
        shapes(fs);
        const final = fs[fs.length - 1];
        expect(final?.meta["shiftX"]).toBe(1);
        expect(final?.meta["shiftY"]).toBe(2);
        const peak = fs
            .flatMap((f) => f.entities)
            .filter((e) => e.state === "sorted")
            .map((e) => Number(e.value));
        expect(Math.max(...peak)).toBeGreaterThan(0.8);
    });

    it("wraps a large shift into the signed range", () => {
        const fs = frames({ imageA: PATTERN, imageB: shift(PATTERN, 3, 1) });
        shapes(fs);
        const final = fs[fs.length - 1];
        expect(final?.meta["shiftX"]).toBe(-2);
        expect(final?.meta["shiftY"]).toBe(1);
    });

    it("covers every pseudocode line on the default input", () => {
        const seen = new Set(frames(mod.defaultInput).map((f) => f.codeLineNumber ?? 0));
        for (let line = 0; line < (mod.pseudocode ?? []).length; line += 1) {
            expect(seen.has(line)).toBe(true);
        }
    });

    it("terminates cleanly and is deterministic", () => {
        const first = frames(mod.defaultInput);
        const second = frames(mod.defaultInput);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const g = mod.run(mod.defaultInput);
        for (const _f of g) {
            // drain
        }
        expect(g.next().done).toBe(true);
    });
});
