/** Analytic-signal oracle (cosine maps to sine), frame shape, determinism, and termination. */
import { describe, expect, it } from "vitest";
import mod from "./hilbert-transform";
import type { VisualFrame } from "@/types";

function frames(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function output(input: unknown): number[] {
    const final = frames(input).at(-1) as VisualFrame;
    return final.meta["output"] as number[];
}

function cosine(length: number, k: number): number[] {
    return Array.from({ length }, (_, n) => Math.cos((2 * Math.PI * k * n) / length));
}

describe("Hilbert Transform", () => {
    it("turns a cosine into the matching sine", () => {
        const length = 8;
        const result = output({ signal: cosine(length, 1) });
        for (let n = 0; n < length; n += 1) {
            expect(result[n] ?? 0).toBeCloseTo(Math.sin((2 * Math.PI * n) / length), 9);
        }
    });

    it("maps a constant signal to zero", () => {
        for (const value of output({ signal: [5, 5, 5, 5] })) expect(Math.abs(value)).toBeLessThan(1e-9);
    });

    it("pads to a power of two and keeps the frame length", () => {
        const list = frames({ signal: [1, 2, 3] });
        const first = list[0] as VisualFrame;
        expect(first.meta["length"]).toBe(4);
        expect(first.entities.length).toBe(4);
    });

    it("has well-shaped frames covering every pseudocode line", () => {
        const list = frames();
        expect(list.length).toBeGreaterThan(0);
        const lines = new Set<number>();
        list.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("array");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber as number).toBeLessThan(mod.pseudocode?.length ?? 0);
            const ids = new Set<string>();
            frame.entities.forEach((entity) => {
                expect(ids.has(entity.id)).toBe(false);
                ids.add(entity.id);
            });
            lines.add(frame.codeLineNumber as number);
        });
        (mod.pseudocode ?? []).forEach((_, index) => expect(lines.has(index)).toBe(true));
    });

    it("terminates and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(1);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify(frames())).toBe(JSON.stringify(frames()));
    });
});
