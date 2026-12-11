/** Brute-force Lyndon/balance checks, Euclidean cross-check, frame shape, determinism, termination. */
import { describe, expect, it } from "vitest";
import mod from "./christoffel-word-generation";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], requireCoverage: boolean): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("text");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
        lines.add(frame.codeLineNumber as number);
    });
    if (requireCoverage) for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

function wordOf(p: number, q: number): string {
    const frames = [...mod.run({ p, q })];
    checkFrames(frames, true);
    return String(frames[frames.length - 1]?.meta["word"] ?? "");
}

function minRotation(text: string): string {
    let best = text;
    for (let i = 1; i < text.length; i += 1) {
        const rotated = text.slice(i) + text.slice(0, i);
        if (rotated < best) best = rotated;
    }
    return best;
}

function euclidWord(p: number, q: number): string {
    let u = "a";
    let v = "b";
    let x = p;
    let y = q;
    while (x !== y) {
        if (x > y) {
            u = u + v;
            x -= y;
        } else {
            v = v + u;
            y -= x;
        }
    }
    return u + v;
}

function isPrimitive(text: string): boolean {
    return (text + text).indexOf(text, 1) === text.length;
}

describe("Christoffel Word Generation", () => {
    const cases: Array<[number, number]> = [[1, 1], [1, 2], [2, 3], [3, 5], [4, 7], [5, 3]];

    for (const [p, q] of cases) {
        it(`builds the Christoffel word for ${p}/${q}`, () => {
            const word = wordOf(p, q);
            expect(word.length).toBe(p + q);
            expect([...word].filter((ch) => ch === "a").length).toBe(q);
            expect([...word].filter((ch) => ch === "b").length).toBe(p);
            expect(isPrimitive(word)).toBe(true);
            expect(word).toBe(minRotation(word));
            for (let i = 1; i < word.length; i += 1) {
                expect(word < word.slice(i) + word.slice(0, i)).toBe(true);
            }
            expect(word).toBe(minRotation(euclidWord(p, q)));
        });
    }

    it("is balanced: equal-length factors have b-counts within one", () => {
        const word = wordOf(4, 7);
        for (let len = 1; len <= word.length; len += 1) {
            const counts: number[] = [];
            for (let start = 0; start + len <= word.length; start += 1) {
                counts.push([...word.slice(start, start + len)].filter((ch) => ch === "b").length);
            }
            expect(Math.max(...counts) - Math.min(...counts)).toBeLessThanOrEqual(1);
        }
    });

    it("reduces non-coprime slopes", () => {
        expect(wordOf(6, 10)).toBe(wordOf(3, 5));
        expect(wordOf(2, 4)).toBe(wordOf(1, 2));
    });

    it("is deterministic and terminates", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
