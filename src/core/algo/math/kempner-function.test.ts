/**
 * kempner-function.test.ts - BigInt factorial oracle, frame shape, determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./kempner-function";

function collect(generator: Generator<VisualFrame, void, unknown>): VisualFrame[] {
    const frames: VisualFrame[] = [];
    for (const frame of generator) {
        frames.push(frame);
        if (frames.length > 20000) throw new Error("generator did not terminate");
    }
    return frames;
}

/** Independent oracle: multiply factorials until n divides the product. */
function oracle(n: number): number {
    if (n === 1) return 1;
    const target = BigInt(n);
    let factorial = 1n;
    for (let m = 1; m <= n; m += 1) {
        factorial *= BigInt(m);
        if (factorial % target === 0n) return m;
    }
    return n;
}

describe("KempnerFunction", () => {
    it("matches the factorial oracle", () => {
        for (const n of [2, 4, 8, 9, 10, 12, 16, 25, 72, 97, 100]) {
            const frames = collect(mod.run({ n }));
            expect(Number(frames.at(-1)?.meta["k"]), `n ${n}`).toBe(oracle(n));
        }
    });

    it("handles n = 1", () => {
        const frames = collect(mod.run({ n: 1 }));
        expect(Number(frames.at(-1)?.meta["k"])).toBe(1);
    });

    it("produces well-formed frames using every pseudocode line", () => {
        const frames = collect(mod.run(mod.defaultInput));
        const lineCount = mod.pseudocode?.length ?? 0;
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.edges).toEqual([]);
            expect(typeof frame.meta).toBe("object");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lineCount);
        });
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < lineCount; line += 1) expect(used.has(line)).toBe(true);
    });

    it("terminates cleanly and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        const first = collect(generator);
        expect(generator.next().done).toBe(true);
        const second = collect(mod.run(mod.defaultInput));
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
