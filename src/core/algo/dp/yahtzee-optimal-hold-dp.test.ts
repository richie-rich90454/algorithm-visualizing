/** yahtzee-optimal-hold-dp.test.ts - Layer DP against an exhaustive expectimax oracle. */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./yahtzee-optimal-hold-dp";

/** Exhaustive hold and reroll enumeration over distinguishable dice, no memo. */
function brute(dice: number, faces: number, rolls: number, target: number): number {
    const value = (counts: number[], left: number): number => {
        if (left === 0) return Math.max(...counts) >= target ? 1 : 0;
        const expanded: number[] = [];
        counts.forEach((count, face) => {
            for (let i = 0; i < count; i += 1) expanded.push(face);
        });
        let best = -1;
        for (let mask = 0; mask < 1 << dice; mask += 1) {
            const held = counts.slice();
            const rerolled: number[] = [];
            for (let i = 0; i < dice; i += 1) {
                if ((mask >> i) & 1) continue;
                const face = expanded[i] ?? 0;
                rerolled.push(face);
                held[face] = (held[face] ?? 0) - 1;
            }
            const total = faces ** rerolled.length;
            let expected = 0;
            for (let code = 0; code < total; code += 1) {
                let x = code;
                const next = held.slice();
                for (let j = 0; j < rerolled.length; j += 1) {
                    next[x % faces] = (next[x % faces] ?? 0) + 1;
                    x = Math.floor(x / faces);
                }
                expected += value(next, left - 1) / total;
            }
            best = Math.max(best, expected);
        }
        return best;
    };
    const firstOutcomes = faces ** dice;
    let answer = 0;
    for (let code = 0; code < firstOutcomes; code += 1) {
        let x = code;
        const counts = new Array<number>(faces).fill(0);
        for (let i = 0; i < dice; i += 1) {
            counts[x % faces] = (counts[x % faces] ?? 0) + 1;
            x = Math.floor(x / faces);
        }
        answer += value(counts, rolls - 1) / firstOutcomes;
    }
    return answer;
}
function frames(input: unknown): VisualFrame[] {
    return Array.from(mod.run(input));
}

function shapes(fs: VisualFrame[], faces: number): void {
    const pc = mod.pseudocode ?? [];
    expect(pc.length).toBeGreaterThanOrEqual(5);
    expect(pc.length).toBeLessThanOrEqual(12);
    fs.forEach((f, i) => {
        expect(f.stepNumber).toBe(i);
        expect(f.layout).toBe("grid");
        expect(f.description.length).toBeGreaterThanOrEqual(10);
        expect(f.codeLineNumber ?? -1).toBeGreaterThanOrEqual(0);
        expect(f.codeLineNumber ?? 0).toBeLessThan(pc.length);
        expect(f.entities.length).toBe(faces);
        expect(f.entities.every((e) => e.type === "cell")).toBe(true);
        expect(f.meta).toBeDefined();
    });
}

describe("Yahtzee optimal hold DP", () => {
    it("matches the exhaustive expectimax oracle on small games", () => {
        const cases = [
            { dice: 2, faces: 2, rolls: 2, target: 2 },
            { dice: 3, faces: 3, rolls: 2, target: 2 },
            { dice: 3, faces: 4, rolls: 2, target: 3 },
            { dice: 3, faces: 3, rolls: 1, target: 3 },
        ];
        for (const input of cases) {
            const fs = frames(input);
            shapes(fs, input.faces);
            const answer = Number(fs[fs.length - 1]?.meta["answer"] ?? -1);
            const expected = brute(input.dice, input.faces, input.rolls, input.target);
            expect(Math.abs(answer - expected)).toBeLessThan(1e-9);
        }
    });

    it("stays a probability and improves with more rolls", () => {
        const values = [1, 2, 3].map((rolls) => {
            const fs = frames({ dice: 3, faces: 3, rolls, target: 3 });
            return Number(fs[fs.length - 1]?.meta["answer"] ?? -1);
        });
        for (const v of values) {
            expect(v).toBeGreaterThanOrEqual(0);
            expect(v).toBeLessThanOrEqual(1);
        }
        expect(values[1] ?? 0).toBeGreaterThanOrEqual(values[0] ?? 0);
        expect(values[2] ?? 0).toBeGreaterThanOrEqual(values[1] ?? 0);
    });

    it("references every pseudocode line on the default input", () => {
        const lines = new Set(frames(mod.defaultInput).map((f) => f.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode ?? []).length; line += 1) {
            expect(lines.has(line)).toBe(true);
        }
    });

    it("is deterministic and terminates cleanly", () => {
        expect(JSON.stringify(frames(mod.defaultInput))).toBe(JSON.stringify(frames(mod.defaultInput)));
        const g = mod.run(mod.defaultInput);
        for (const _f of g) { /* drain */ }
        expect(g.next().done).toBe(true);
    });
});
