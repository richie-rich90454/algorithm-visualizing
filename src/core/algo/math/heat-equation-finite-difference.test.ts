import { describe, expect, it } from "vitest";
import mod from "./heat-equation-finite-difference";
import type { VisualFrame } from "@/types";

function frames(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function last(input: unknown = mod.defaultInput): VisualFrame {
    const list = frames(input);
    return list[list.length - 1] as VisualFrame;
}

describe("Heat Equation (Finite Difference)", () => {
    it("tracks the exact solution of the sine mode", () => {
        const final = last();
        const { nx, alpha } = mod.defaultInput as { nx: number; alpha: number };
        const profile = final.meta["profile"] as number[];
        const time = final.meta["time"] as number;
        for (let i = 0; i <= nx; i += 1) {
            const exact = Math.sin((Math.PI * i) / nx) * Math.exp(-Math.PI * Math.PI * alpha * time);
            expect(Math.abs((profile[i] as number) - exact)).toBeLessThan(0.01);
        }
    });

    it("respects the discrete maximum principle", () => {
        const final = last();
        const profile = final.meta["profile"] as number[];
        const maximum = Math.max(...profile.map(Math.abs));
        expect(maximum).toBeLessThanOrEqual(1 + 1e-12);
        expect(final.meta["maximum"] as number).toBeCloseTo(maximum, 12);
    });

    it("clamps an unstable Fourier number", () => {
        const final = last({ nx: 10, steps: 5, alpha: 1, r: 0.9 });
        expect(final.meta["r"] as number).toBeLessThanOrEqual(0.5);
        expect(final.meta["r"] as number).toBeGreaterThan(0);
    });

    it("keeps the boundaries at zero", () => {
        const final = last();
        const profile = final.meta["profile"] as number[];
        expect(profile[0]).toBe(0);
        expect(profile[profile.length - 1]).toBe(0);
    });

    it("has well-shaped frames covering every pseudocode line", () => {
        const list = frames();
        const used = new Set<number>();
        list.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("array");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            used.add(frame.codeLineNumber as number);
        });
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) expect(used.has(line)).toBe(true);
    });

    it("terminates and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify(frames())).toBe(JSON.stringify(frames()));
    });
});
