/** Independent greedy oracle, ternary characterization, progression-freeness, and determinism. */
import { describe, expect, it } from "vitest";
import mod from "./stanley-sequence";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], coverage = true): void {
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
        expect(frame.meta).toBeDefined();
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage) for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

function greedy(terms: number): number[] {
    const sequence = [0, 1];
    while (sequence.length < terms) {
        let candidate = (sequence[sequence.length - 1] as number) + 1;
        for (;;) {
            let extendsProgression = false;
            for (let i = 0; i < sequence.length && !extendsProgression; i += 1) {
                for (let j = i + 1; j < sequence.length; j += 1) {
                    if (2 * (sequence[j] as number) - (sequence[i] as number) === candidate) {
                        extendsProgression = true;
                        break;
                    }
                }
            }
            if (!extendsProgression) break;
            candidate += 1;
        }
        sequence.push(candidate);
    }
    return sequence;
}

function hasOnlyTernaryDigits01(value: number): boolean {
    let n = value;
    while (n > 0) {
        if (n % 3 === 2) return false;
        n = Math.floor(n / 3);
    }
    return true;
}

function ternaryTerms(terms: number): number[] {
    const out: number[] = [];
    for (let n = 0; out.length < terms; n += 1) if (hasOnlyTernaryDigits01(n)) out.push(n);
    return out;
}

describe("Stanley Sequence", () => {
    for (const terms of [5, 8, 12]) {
        it(`matches the greedy oracle for ${terms} terms`, () => {
            const frames = [...mod.run({ terms })];
            checkFrames(frames);
            const sequence = frames[frames.length - 1]?.meta["sequence"] as number[];
            expect(sequence).toEqual(greedy(terms));
            expect(sequence).toEqual(ternaryTerms(terms));
        });
    }

    it("contains no three-term arithmetic progression", () => {
        const frames = [...mod.run({ terms: 14 })];
        const sequence = frames[frames.length - 1]?.meta["sequence"] as number[];
        const set = new Set(sequence);
        for (let i = 0; i < sequence.length; i += 1) {
            for (let j = i + 1; j < sequence.length; j += 1) {
                const next = 2 * (sequence[j] as number) - (sequence[i] as number);
                expect(set.has(next)).toBe(false);
            }
        }
    });

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(second.length).toBe(first.length);
        expect(second.map((frame) => frame.meta)).toEqual(first.map((frame) => frame.meta));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
