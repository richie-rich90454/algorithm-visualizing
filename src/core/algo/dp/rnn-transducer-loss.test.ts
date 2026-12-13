/** rnn-transducer-loss.test.ts - Exhaustive alignment oracle for the lattice. */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./rnn-transducer-loss";

type Input = { targets: number[]; blank: number[][]; label: number[][] };

function frames(input: unknown): VisualFrame[] {
    return Array.from(mod.run(input));
}

function final(input: unknown): VisualFrame {
    const fs = frames(input);
    return fs[fs.length - 1] as VisualFrame;
}

/** Enumerate every blank/label path by recursion; no lattice is reused. */
function brute(input: Input): number {
    const U = input.targets.length;
    const T = input.blank.length;
    const walk = (t: number, u: number): number => {
        if (t === T && u === U) return 1;
        if (t > T || u > U) return 0;
        let total = 0;
        if (t < T) total += (input.blank[t]?.[u] ?? 0) * walk(t + 1, u);
        if (u < U) total += (input.label[t]?.[u] ?? 0) * walk(t, u + 1);
        return total;
    };
    return walk(0, 0);
}

function shapes(fs: VisualFrame[], rows: number, cols: number): void {
    const pc = mod.pseudocode ?? [];
    expect(pc.length).toBeGreaterThanOrEqual(5);
    expect(pc.length).toBeLessThanOrEqual(12);
    const seen = new Set<number>();
    fs.forEach((f, i) => {
        expect(f.stepNumber).toBe(i);
        expect(f.layout).toBe("grid");
        expect(f.description.length).toBeGreaterThanOrEqual(10);
        expect(f.codeLineNumber ?? 0).toBeLessThan(pc.length);
        expect(f.entities.length).toBe(rows * cols);
        expect(f.entities.every((e) => e.type === "cell")).toBe(true);
        seen.add(f.codeLineNumber ?? 0);
    });
    for (let line = 0; line < pc.length; line += 1) {
        expect(seen.has(line)).toBe(true);
    }
}

describe("RNN Transducer Loss", () => {
    it("matches exhaustive path enumeration on several lattices", () => {
        const cases: Input[] = [
            {
                targets: [1],
                blank: [[0.5, 0.4], [0.3, 0.6]],
                label: [[0.4, 0], [0.5, 0], [0.3, 0]],
            },
            {
                targets: [1, 2],
                blank: [[0.6, 0.5, 0.4], [0.5, 0.4, 0.6], [0.4, 0.5, 0.5]],
                label: [[0.3, 0.4, 0], [0.4, 0.5, 0], [0.5, 0.4, 0], [0.3, 0.5, 0]],
            },
            {
                targets: [0, 0, 1],
                blank: [[0.7, 0.5, 0.4, 0.2], [0.6, 0.3, 0.5, 0.3]],
                label: [[0.2, 0.4, 0.3, 0], [0.3, 0.5, 0.4, 0], [0.2, 0.3, 0.5, 0]],
            },
        ];
        for (const c of cases) {
            const fs = frames(c);
            shapes(fs, c.blank.length + 1, c.targets.length + 1);
            const f = final(c);
            const expected = brute(c);
            expect(Number(f.meta["probability"])).toBeCloseTo(expected, 12);
            expect(Number(f.meta["loss"])).toBeCloseTo(-Math.log(expected), 10);
        }
    });

    it("reports an infinite loss when the target is impossible", () => {
        const input: Input = {
            targets: [1],
            blank: [[0, 0], [0, 0]],
            label: [[0, 0], [0, 0]],
        };
        const f = final(input);
        expect(Number(f.meta["probability"])).toBe(0);
        expect(f.meta["loss"]).toBe(Infinity);
    });

    it("is deterministic and terminates", () => {
        const first = frames(mod.defaultInput);
        const second = frames(mod.defaultInput);
        expect(first.map((f) => f.description)).toEqual(second.map((f) => f.description));
        const g = mod.run(mod.defaultInput);
        let count = 0;
        for (const _f of g) count += 1;
        expect(g.next().done).toBe(true);
        expect(count).toBe(first.length);
    });
});
