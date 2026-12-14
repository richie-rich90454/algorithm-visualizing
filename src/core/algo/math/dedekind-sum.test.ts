/** Direct sawtooth definition and reciprocity oracles, frame shape, coverage, determinism, termination. */
import { describe, expect, it } from "vitest";
import mod from "./dedekind-sum";
import type { VisualFrame } from "@/types";

function sawtooth(x: number): number {
    const fraction = x - Math.floor(x);
    return fraction === 0 ? 0 : fraction - 0.5;
}

function direct(h: number, k: number): number {
    let total = 0;
    for (let i = 1; i < k; i += 1) total += sawtooth(i / k) * sawtooth((h * i) / k);
    return total;
}

function finalMeta(input: unknown): VisualFrame {
    const frames = [...mod.run(input)];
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

describe("Dedekind Sum", () => {
    it("matches the direct sawtooth definition", () => {
        checkFrames([...mod.run(mod.defaultInput)]);
        for (const [h, k] of [
            [1, 3],
            [2, 5],
            [3, 7],
            [5, 8],
            [1, 4],
            [4, 9],
            [7, 11],
        ]) {
            const meta = finalMeta({ h, k }).meta;
            expect(meta["value"] as number).toBeCloseTo(direct(h, k), 12);
            expect((meta["reducedNumerator"] as number) / (meta["reducedDenominator"] as number)).toBeCloseTo(
                direct(h, k),
                12,
            );
        }
    });

    it("satisfies the reciprocity identity", () => {
        for (const [h, k] of [
            [1, 3],
            [2, 5],
            [3, 7],
            [5, 8],
            [4, 9],
        ]) {
            const left = (finalMeta({ h, k }).meta["value"] as number) + (finalMeta({ h: k, k: h }).meta["value"] as number);
            const right = -1 / 4 + (1 / 12) * (h / k + k / h + 1 / (h * k));
            expect(left).toBeCloseTo(right, 12);
        }
    });

    it("is periodic in h and odd in h", () => {
        expect(finalMeta({ h: 3, k: 7 }).meta["value"]).toBeCloseTo(finalMeta({ h: 10, k: 7 }).meta["value"] as number, 12);
        expect(finalMeta({ h: -3, k: 7 }).meta["value"]).toBeCloseTo(-(finalMeta({ h: 3, k: 7 }).meta["value"] as number), 12);
    });

    it("handles the degenerate modulus", () => {
        const frames = [...mod.run({ h: 5, k: 1 })];
        const meta = (frames[frames.length - 1] as VisualFrame).meta;
        expect(meta["value"]).toBe(0);
        expect(meta["reducedDenominator"]).toBe(1);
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
