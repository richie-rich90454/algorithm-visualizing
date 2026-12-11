/** Direct generator-search oracle, frame shape, coverage, determinism, and termination. */
import { describe, expect, it } from "vitest";
import mod from "./self-numbers-sieve";
import type { VisualFrame } from "@/types";

function digitSum(value: number): number {
    let total = 0;
    let n = value;
    while (n > 0) {
        total += n % 10;
        n = Math.floor(n / 10);
    }
    return total;
}

/** Independent oracle: test each m by searching for a generator instead of sieving. */
function oracleSelfNumbers(limit: number): number[] {
    const found: number[] = [];
    for (let m = 1; m <= limit; m += 1) {
        let hasGenerator = false;
        for (let n = 1; n <= m && !hasGenerator; n += 1) {
            if (n + digitSum(n) === m) hasGenerator = true;
        }
        if (!hasGenerator) found.push(m);
    }
    return found;
}

function checkFrames(frames: VisualFrame[], limit: number): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(limit);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(new Set(frame.entities.map((entity) => entity.id)).size).toBe(limit);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        lines.add(frame.codeLineNumber as number);
    });
    for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) {
        expect(lines.has(i)).toBe(true);
    }
}

describe("Self Numbers (Generator Sieve)", () => {
    it("matches the direct-search oracle at several limits", () => {
        for (const limit of [50, 100, 200]) {
            const frames = [...mod.run({ limit })];
            checkFrames(frames, limit);
            const final = frames[frames.length - 1]?.meta;
            expect(final?.["selfNumbers"]).toEqual(oracleSelfNumbers(limit));
            expect(final?.["selfCount"]).toBe(oracleSelfNumbers(limit).length);
        }
    });

    it("matches the known self numbers below 100", () => {
        const frames = [...mod.run({ limit: 100 })];
        expect(frames[frames.length - 1]?.meta["selfNumbers"]).toEqual([
            1, 3, 5, 7, 9, 20, 31, 42, 53, 64, 75, 86, 97,
        ]);
    });

    it("never marks a number that actually has a generator", () => {
        const frames = [...mod.run({ limit: 80 })];
        const final = frames[frames.length - 1];
        const selfNumbers = new Set(final?.meta["selfNumbers"] as number[]);
        for (let m = 1; m <= 80; m += 1) {
            for (let n = 1; n <= m; n += 1) {
                if (n + digitSum(n) === m) expect(selfNumbers.has(m)).toBe(false);
            }
        }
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
        expect(count).toBeGreaterThan(50);
        expect(generator.next().done).toBe(true);
    });
});
