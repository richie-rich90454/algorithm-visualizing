import { describe, expect, it } from "vitest";
import mod from "./cardano-cubic-formula";

function frames(input: unknown = mod.defaultInput) {
    return [...mod.run(input)];
}

describe("Cardano's Cubic Formula", () => {
    it("produces well-formed frames in range", () => {
        const list = frames();
        expect(list.length).toBeGreaterThan(0);
        list.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber as number).toBeLessThan(mod.pseudocode?.length ?? 0);
        });
    });

    it("references every pseudocode line on the default input", () => {
        const used = new Set(frames().map((frame) => frame.codeLineNumber));
        (mod.pseudocode ?? []).forEach((_, index) => expect(used.has(index)).toBe(true));
    });

    it("terminates", () => {
        let count = 0;
        for (const frame of mod.run(mod.defaultInput)) {
            expect(frame).toBeDefined();
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
    });

    it("is deterministic", () => {
        expect(JSON.stringify(frames())).toBe(JSON.stringify(frames()));
    });

    it("returns roots that satisfy the cubic", () => {
        const cases = [
            { p: -6, q: 11, r: -6 },
            { p: 0, q: 1, r: 1 },
            { p: 0, q: -3, r: 2 },
            { p: 3, q: 3, r: 1 },
            { p: 1, q: -2, r: -1 },
        ];
        for (const c of cases) {
            const list = frames(c);
            const final = list[list.length - 1];
            const roots = final?.meta.roots as number[];
            expect(roots.length).toBeGreaterThan(0);
            for (const x of roots) {
                const value = x * x * x + c.p * x * x + c.q * x + c.r;
                expect(Math.abs(value)).toBeLessThan(1e-6);
            }
            const branch = final?.meta.branch;
            if (branch === "three") {
                expect(roots.length).toBe(3);
                const sum = roots.reduce((a, b) => a + b, 0);
                const product = roots.reduce((a, b) => a * b, 1);
                expect(sum).toBeCloseTo(-c.p, 6);
                expect(product).toBeCloseTo(-c.r, 6);
            }
            if (branch === "one") expect(roots.length).toBe(1);
            if (branch === "double") expect(roots.length).toBe(2);
        }
    });

    it("solves the default cubic exactly", () => {
        const list = frames();
        const roots = list[list.length - 1]?.meta.roots as number[];
        expect(roots.length).toBe(3);
        [1, 2, 3].forEach((expected, index) => expect(roots[index]).toBeCloseTo(expected, 9));
    });
});
