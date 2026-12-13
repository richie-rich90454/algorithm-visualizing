/** optimal-lz77-parsing.test.ts - Top-down exhaustive parse oracle. */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./optimal-lz77-parsing";

function frames(input: unknown): VisualFrame[] {
    return Array.from(mod.run(input));
}

function final(input: unknown): VisualFrame {
    const fs = frames(input);
    return fs[fs.length - 1] as VisualFrame;
}

/** Independent top-down recurrence over literal and copy tokens. */
function oracle(text: string): number {
    const n = text.length;
    const memo = new Map<number, number>();
    const match = (a: number, b: number): number => {
        let length = 0;
        while (b + length < n && text[a + length] === text[b + length]) {
            length += 1;
        }
        return length;
    };
    const best = (i: number): number => {
        if (i === n) return 0;
        const cached = memo.get(i);
        if (cached !== undefined) return cached;
        let answer = 1 + best(i + 1);
        for (let j = 0; j < i; j += 1) {
            const L = match(j, i);
            for (let l = 3; l <= L; l += 1) {
                answer = Math.min(answer, 2 + best(i + l));
            }
        }
        memo.set(i, answer);
        return answer;
    };
    return best(0);
}

function shapes(fs: VisualFrame[], n: number, cover = false): void {
    const pc = mod.pseudocode ?? [];
    expect(pc.length).toBeGreaterThanOrEqual(5);
    expect(pc.length).toBeLessThanOrEqual(12);
    const seen = new Set<number>();
    fs.forEach((f, i) => {
        expect(f.stepNumber).toBe(i);
        expect(f.layout).toBe("grid");
        expect(f.description.length).toBeGreaterThanOrEqual(10);
        expect(f.codeLineNumber ?? 0).toBeLessThan(pc.length);
        expect(f.entities.length).toBe(n + 1);
        expect(f.entities.every((e) => e.type === "cell")).toBe(true);
        seen.add(f.codeLineNumber ?? 0);
    });
    if (cover) {
        for (let line = 0; line < pc.length; line += 1) {
            expect(seen.has(line)).toBe(true);
        }
    }
}

describe("Optimal LZ77 Parsing", () => {
    it("matches the exhaustive parse oracle on several strings", () => {
        const cases = ["abracadabra", "abcabcabcabc", "aaaaaa", "mississippi", "xyz"];
        for (const text of cases) {
            const fs = frames({ text });
            shapes(fs, text.length);
            expect(Number(final({ text }).meta["cost"])).toBe(oracle(text));
        }
        expect(Number(final({ text: "" }).meta["cost"])).toBe(0);
    });

    it("beats the all-literal cost on repeated text", () => {
        const text = "abcabcabcabc";
        const cost = Number(final({ text }).meta["cost"]);
        expect(cost).toBe(oracle(text));
        expect(cost).toBeLessThan(text.length);
    });

    it("is deterministic and terminates", () => {
        const first = frames(mod.defaultInput);
        const second = frames(mod.defaultInput);
        shapes(first, 11, true);
        expect(first.map((f) => f.description)).toEqual(second.map((f) => f.description));
        const g = mod.run(mod.defaultInput);
        let count = 0;
        for (const _f of g) count += 1;
        expect(g.next().done).toBe(true);
        expect(count).toBe(first.length);
    });
});
