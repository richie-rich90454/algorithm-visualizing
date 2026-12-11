/** Brute-force subset-sum oracle, frame shape, determinism, and termination. */
import { describe, expect, it } from "vitest";
import mod from "./practical-numbers";
import type { VisualFrame } from "@/types";

function divisorsOf(n: number): number[] {
    const out: number[] = [];
    for (let d = 1; d <= n; d += 1) if (n % d === 0) out.push(d);
    return out;
}

/** Every value up to sigma(n) must be a sum of distinct divisors. */
function brutePractical(n: number): boolean {
    const divisors = divisorsOf(n);
    const limit = divisors.reduce((sum, d) => sum + d, 0);
    const reachable = new Array<boolean>(limit + 1).fill(false);
    reachable[0] = true;
    for (const d of divisors) {
        for (let value = limit; value >= d; value -= 1) {
            if (reachable[value - d]) reachable[value] = true;
        }
    }
    return reachable.every(Boolean);
}

function finalMeta(n: number): VisualFrame["meta"] {
    const frames = [...mod.run({ n })];
    return frames[frames.length - 1]?.meta ?? {};
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        lines.add(frame.codeLineNumber as number);
    });
    for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

describe("Practical Numbers", () => {
    it("agrees with the brute-force oracle for 1 through 200", () => {
        for (let n = 1; n <= 200; n += 1) {
            expect(finalMeta(n)["practical"]).toBe(brutePractical(n));
        }
    });

    it("names known practical and non-practical values", () => {
        for (const n of [1, 2, 4, 6, 8, 12, 20, 24, 120]) expect(brutePractical(n)).toBe(true);
        for (const n of [10, 14, 22, 26]) expect(brutePractical(n)).toBe(false);
    });

    it("reports the missing value for a non-practical input", () => {
        const meta = finalMeta(10);
        expect(meta["practical"]).toBe(false);
        expect(meta["gap"]).toBe(4);
    });

    it("keeps frames well shaped", () => {
        checkFrames([...mod.run(mod.defaultInput)]);
    });

    it("is deterministic and terminates", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(
            JSON.stringify([...mod.run(mod.defaultInput)]),
        );
    });
});
