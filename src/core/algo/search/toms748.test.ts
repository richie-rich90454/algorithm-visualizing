/**
 * toms748.test.ts – Independent-oracle test for TOMS Algorithm 748.
 *
 * The oracle is the closed-form root Math.sqrt(2) of x² - 2, which is
 * computed without any iteration. The remaining cases pin the frame contract,
 * pseudocode coverage, termination, the no-bracket path and determinism.
 */

import { describe, expect, it } from "vitest";
import toms748 from "./toms748";

function frames(input: unknown = toms748.defaultInput) {
    return [...toms748.run(input)];
}

describe("TOMS Algorithm 748", () => {
    it("emits well-formed frames", () => {
        const all = frames();
        const lineCount = toms748.pseudocode?.length ?? 0;
        expect(all.length).toBeGreaterThan(0);
        all.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("array");
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(typeof frame.description).toBe("string");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lineCount);
            expect(frame.meta).toBeTypeOf("object");
        });
    });

    it("references every pseudocode line", () => {
        const used = new Set(frames().map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (toms748.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("terminates", () => {
        let count = 0;
        for (const _frame of toms748.run(toms748.defaultInput)) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
    });

    it("matches the closed-form oracle for x² - 2", () => {
        const all = frames();
        const last = all[all.length - 1];
        const root = Number(last?.meta["root"]);
        const residual = Number(last?.meta["residual"]);
        expect(root).toBeCloseTo(Math.sqrt(2), 8);
        expect(residual).toBeLessThan(1e-8);
        expect(last?.meta["converged"]).toBe(true);
    });

    it("solves another bracketed function", () => {
        const all = frames({ func: "exp-2", a: 0, b: 2, tol: 1e-12, iterations: 40 });
        const last = all[all.length - 1];
        expect(Number(last?.meta["root"])).toBeCloseTo(Math.log(2), 8);
    });

    it("reports no root when the bracket has no sign change", () => {
        const all = frames({ func: "x2-2", a: 2, b: 3, tol: 1e-12, iterations: 40 });
        const last = all[all.length - 1];
        expect(last?.meta["converged"]).toBe(false);
    });

    it("is deterministic", () => {
        expect(JSON.stringify(frames())).toBe(JSON.stringify(frames()));
    });
});
