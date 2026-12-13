/** Exact-fraction oracle, frame shape, coverage, determinism, and termination. */
import { describe, expect, it } from "vitest";
import mod from "./repeating-decimal-expansion";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], coverage: boolean): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const ids = new Set<string>();
        frame.entities.forEach((entity) => {
            expect(entity.id).toBeTruthy();
            expect(ids.has(entity.id)).toBe(false);
            ids.add(entity.id);
        });
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage) for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

/** Rebuild the exact fraction from the printed expansion using BigInt. */
function matchesFraction(n: number, d: number, expansion: string): boolean {
    const denominator = Math.abs(d) || 1;
    const negative = expansion.startsWith("-");
    const body = negative ? expansion.slice(1) : expansion;
    const match = body.match(/^(\d+)(?:\.(\d*)(?:\((\d+)\))?)?$/);
    if (!match) return false;
    const whole = BigInt(match[1] ?? "0");
    const prefix = match[2] ?? "";
    const repeat = match[3] ?? "";
    const a = prefix.length;
    const b = repeat.length;
    const repeatFactor = b > 0 ? 10n ** BigInt(b) - 1n : 1n;
    const scale = 10n ** BigInt(a) * repeatFactor;
    let value = whole * scale + BigInt(prefix || "0") * repeatFactor + BigInt(repeat || "0");
    if (negative) value = -value;
    return value * BigInt(denominator) === BigInt(n) * scale;
}

function expansionOf(n: number, d: number): string {
    const frames = [...mod.run({ numerator: n, denominator: d })];
    return String(frames[frames.length - 1]?.meta["expansion"] ?? "");
}

describe("Repeating Decimal Expansion", () => {
    it("prints 1/7 as the classic repetend", () => {
        expect(expansionOf(1, 7)).toBe("0.(142857)");
    });

    it("matches the exact fraction for many cases", () => {
        const cases: Array<[number, number]> = [
            [1, 7],
            [1, 3],
            [1, 2],
            [22, 7],
            [1, 6],
            [5, 12],
            [0, 5],
            [4, 2],
            [1, 13],
            [-1, 3],
        ];
        for (const [n, d] of cases) {
            const expansion = expansionOf(n, d);
            expect(matchesFraction(n, d, expansion), `${n}/${d} -> ${expansion}`).toBe(true);
        }
    });

    it("treats a zero denominator as 1 without throwing", () => {
        expect(() => expansionOf(7, 0)).not.toThrow();
        expect(expansionOf(7, 0)).toBe("7");
    });

    it("has well-shaped frames covering every pseudocode line", () => {
        checkFrames([...mod.run(mod.defaultInput)], true);
    });

    it("terminates and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(1);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(JSON.stringify([...mod.run(mod.defaultInput)]));
    });
});
