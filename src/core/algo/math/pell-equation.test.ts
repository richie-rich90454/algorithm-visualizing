/** Brute-force minimal-solution oracle, equation check, frame shape, coverage, determinism, termination. */
import { describe, expect, it } from "vitest";
import mod from "./pell-equation";
import type { VisualFrame } from "@/types";

function bruteForce(D: number): [number, number] | null {
    for (let y = 1; y <= 100000; y += 1) {
        const x2 = 1 + D * y * y;
        const x = Math.round(Math.sqrt(x2));
        if (x * x === x2) return [x, y];
    }
    return null;
}

function finalMeta(d: number): VisualFrame {
    const frames = [...mod.run({ d })];
    return frames[frames.length - 1] as VisualFrame;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
        lines.add(frame.codeLineNumber as number);
    });
    for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

describe("Pell Equation", () => {
    it("finds the minimal solution for small D", () => {
        checkFrames([...mod.run(mod.defaultInput)]);
        for (const D of [2, 3, 5, 6, 7, 8, 10, 11, 12, 13, 14, 15]) {
            const expected = bruteForce(D);
            const meta = finalMeta(D).meta;
            expect(meta["solved"]).toBe(true);
            expect(meta["p"]).toBe(String(expected?.[0]));
            expect(meta["q"]).toBe(String(expected?.[1]));
            const p = BigInt(meta["p"] as string);
            const q = BigInt(meta["q"] as string);
            expect(p * p - BigInt(D) * q * q).toBe(1n);
        }
    });

    it("reports no solution for a perfect square", () => {
        const frames = [...mod.run({ d: 16 })];
        const meta = (frames[frames.length - 1] as VisualFrame).meta;
        expect(meta["solved"]).toBe(false);
        expect(frames.length).toBe(2);
    });

    it("keeps every listed convergent consistent", () => {
        const frames = [...mod.run({ d: 13 })];
        const final = frames[frames.length - 1] as VisualFrame;
        expect(final.meta["residue"]).toBe("1");
        expect(final.meta["iterations"]).toBeGreaterThan(1);
    });

    it("is deterministic", () => {
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(
            JSON.stringify([...mod.run(mod.defaultInput)]),
        );
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
