/** Known values, frame shape, coverage, determinism, and termination for Ai and Bi. */
import { describe, expect, it } from "vitest";
import mod from "./airy-function";
import type { VisualFrame } from "@/types";

function collect(generator: Generator<VisualFrame, void, unknown>): VisualFrame[] {
    const frames: VisualFrame[] = [];
    for (const frame of generator) {
        frames.push(frame);
        if (frames.length > 20000) throw new Error("generator did not terminate");
    }
    return frames;
}

function values(x: number): { ai: number; bi: number } {
    const frames = collect(mod.run({ x }));
    const meta = frames[frames.length - 1]?.meta ?? {};
    return { ai: Number(meta["ai"]), bi: Number(meta["bi"]) };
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

describe("Airy Functions", () => {
    it("matches tabulated values", () => {
        const cases: Array<[number, number, number]> = [
            [0, 0.3550280538878172, 0.6149266274460007],
            [1, 0.1352924163128814, 1.207423594952871],
            [2, 0.0349241304232724, 3.298094999978214],
        ];
        for (const [x, ai, bi] of cases) {
            const got = values(x);
            expect(Math.abs(got.ai - ai)).toBeLessThan(1e-10);
            expect(Math.abs(got.bi - bi)).toBeLessThan(1e-10);
        }
    });

    it("satisfies Bi(0) = sqrt(3) * Ai(0)", () => {
        const got = values(0);
        expect(Math.abs(got.bi - Math.sqrt(3) * got.ai)).toBeLessThan(1e-12);
    });

    it("solves the Airy equation approximately at x = 1", () => {
        const h = 1e-4;
        const second = (values(1 + h).ai - 2 * values(1).ai + values(1 - h).ai) / (h * h);
        expect(Math.abs(second - 1 * values(1).ai)).toBeLessThan(1e-5);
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
