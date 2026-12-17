/** Specification checks, pole geometry, frame shape, coverage, determinism, termination. */
import { describe, expect, it } from "vitest";
import mod from "./butterworth-filter-design";
import type { VisualFrame } from "@/types";

function collect(generator: Generator<VisualFrame, void, unknown>): VisualFrame[] {
    const frames: VisualFrame[] = [];
    for (const frame of generator) {
        frames.push(frame);
        if (frames.length > 20000) throw new Error("generator did not terminate");
    }
    return frames;
}

function design(wp: number, ws: number, ap: number, as: number): Record<string, unknown> {
    const frames = collect(mod.run({ wp, ws, ap, as }));
    return (frames[frames.length - 1]?.meta ?? {}) as Record<string, unknown>;
}

function bruteOrder(wp: number, ws: number, ap: number, as: number): number {
    const epsilon = Math.sqrt(Math.pow(10, ap / 10) - 1);
    const target = Math.pow(10, as / 10) - 1;
    for (let n = 1; n <= 40; n += 1) {
        const wc = wp / Math.pow(epsilon, 1 / n);
        if (Math.pow(ws / wc, 2 * n) >= target) return n;
    }
    return 40;
}

function checkFrames(frames: VisualFrame[], requireCoverage: boolean): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(new Set(frame.entities.map((e) => e.id)).size).toBe(frame.entities.length);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        lines.add(frame.codeLineNumber as number);
    });
    if (requireCoverage) {
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
    }
}

describe("Butterworth Filter Design", () => {
    it("finds the minimal order that meets the stopband", () => {
        const cases = [
            [1, 2, 1, 20],
            [0.5, 2, 0.5, 40],
            [1, 1.5, 3, 30],
            [2, 8, 0.1, 60],
        ];
        for (const [wp, ws, ap, as] of cases) {
            const meta = design(wp, ws, ap, as);
            expect(meta["N"]).toBe(bruteOrder(wp, ws, ap, as));
        }
    });

    it("places the cutoff at the 3 dB point and the passband edge at Ap dB", () => {
        for (const [wp, ws, ap, as] of [
            [1, 2, 1, 20],
            [0.5, 2, 0.5, 40],
            [1, 1.5, 3, 30],
        ]) {
            const meta = design(wp, ws, ap, as);
            const n = Number(meta["N"]);
            const wc = Number(meta["omegaC"]);
            const atCutoff = 1 / Math.sqrt(1 + Math.pow(wc / wc, 2 * n));
            expect(Math.abs(atCutoff - 1 / Math.sqrt(2))).toBeLessThan(1e-12);
            const atPass = 1 / Math.sqrt(1 + Math.pow(wp / wc, 2 * n));
            expect(Math.abs(20 * Math.log10(atPass) + ap)).toBeLessThan(1e-9);
            const atStop = 1 / Math.sqrt(1 + Math.pow(ws / wc, 2 * n));
            expect(20 * Math.log10(atStop)).toBeLessThanOrEqual(-as + 1e-9);
        }
    });

    it("keeps every pole in the left half-plane on the cutoff circle", () => {
        const meta = design(1, 2, 1, 20);
        const wc = Number(meta["omegaC"]);
        const poles = meta["poles"] as number[][];
        expect(poles.length).toBe(Number(meta["N"]));
        for (const [re, im] of poles) {
            expect(re as number).toBeLessThan(0);
            expect(Math.abs(Math.hypot(re as number, im as number) - wc)).toBeLessThan(1e-9);
        }
    });

    it("reports a monotone magnitude response", () => {
        const meta = design(1, 2, 1, 20);
        const magnitudes = meta["magnitudes"] as number[];
        expect(magnitudes.length).toBeGreaterThan(2);
        for (let i = 1; i < magnitudes.length; i += 1) {
            expect(magnitudes[i] as number).toBeLessThan(magnitudes[i - 1] as number);
        }
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        checkFrames(collect(mod.run(mod.defaultInput)), true);
    });

    it("terminates for extreme specifications", () => {
        const frames = collect(mod.run({ wp: 1, ws: 1.000001, ap: 1, as: 100000 }));
        expect(frames.length).toBeGreaterThan(0);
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
