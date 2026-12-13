/** Oracle identities, frame shape, coverage, determinism, and termination for the dilogarithm. */
import { describe, expect, it } from "vitest";
import mod from "./dilogarithm";
import type { VisualFrame } from "@/types";

function collect(generator: Generator<VisualFrame, void, unknown>): VisualFrame[] {
    const frames: VisualFrame[] = [];
    for (const frame of generator) {
        frames.push(frame);
        if (frames.length > 20000) throw new Error("generator did not terminate");
    }
    return frames;
}

function value(x: number): number {
    const frames = collect(mod.run({ x }));
    return Number(frames[frames.length - 1]?.meta["li2"]);
}

function checkFrames(frames: VisualFrame[], requireCoverage: boolean): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(new Set(frame.entities.map((e) => e.id)).size).toBe(frame.entities.length);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        lines.add(frame.codeLineNumber as number);
    });
    if (requireCoverage) {
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
    }
}

describe("Dilogarithm", () => {
    it("matches closed forms at special arguments", () => {
        const pi = Math.PI;
        expect(Math.abs(value(0))).toBeLessThan(1e-12);
        expect(Math.abs(value(1) - (pi * pi) / 6)).toBeLessThan(1e-9);
        expect(Math.abs(value(-1) + (pi * pi) / 12)).toBeLessThan(1e-9);
        expect(Math.abs(value(0.5) - ((pi * pi) / 12 - Math.log(2) ** 2 / 2))).toBeLessThan(1e-9);
    });

    it("satisfies the Spence identity Li2(x) + Li2(1-x) = pi^2/6 - ln(x)ln(1-x)", () => {
        for (const x of [0.1, 0.25, 0.4, 0.6, 0.75, 0.9]) {
            const lhs = value(x) + value(1 - x);
            const rhs = (Math.PI * Math.PI) / 6 - Math.log(x) * Math.log(1 - x);
            expect(Math.abs(lhs - rhs)).toBeLessThan(1e-9);
        }
    });

    it("matches a brute-force partial sum in the direct region", () => {
        for (const x of [-0.5, -0.25, 0.125, 0.3]) {
            let term = 1;
            let expected = 0;
            for (let k = 1; k <= 200; k += 1) {
                term *= x;
                expected += term / (k * k);
            }
            expect(Math.abs(value(x) - expected)).toBeLessThan(1e-12);
        }
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        checkFrames(collect(mod.run(mod.defaultInput)), true);
    });

    it("is deterministic and terminates", () => {
        const first = collect(mod.run(mod.defaultInput));
        const second = collect(mod.run(mod.defaultInput));
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
