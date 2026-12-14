/** Brute-force solution-set oracle, equation check, frame shape, coverage, determinism, termination. */
import { describe, expect, it } from "vitest";
import mod from "./markov-equation";
import type { VisualFrame } from "@/types";

function bruteForce(limit: number): string[] {
    const found: string[] = [];
    for (let a = 1; a <= limit; a += 1) {
        for (let b = a; b <= limit; b += 1) {
            for (let c = b; c <= limit; c += 1) {
                if (a * a + b * b + c * c === 3 * a * b * c) found.push(`${a},${b},${c}`);
            }
        }
    }
    return found.sort();
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
        lines.add(frame.codeLineNumber as number);
    });
    for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

describe("Markov Equation", () => {
    for (const limit of [10, 50, 100]) {
        it(`matches brute force up to ${limit}`, () => {
            const frames = [...mod.run({ limit })];
            checkFrames(frames);
            const final = frames[frames.length - 1] as VisualFrame;
            const triples = (final.meta["triples"] as number[][]).map((triple) => triple.join(",")).sort();
            expect(triples).toEqual(bruteForce(limit));
            for (const triple of final.meta["triples"] as number[][]) {
                const [a, b, c] = triple as [number, number, number];
                expect(a * a + b * b + c * c).toBe(3 * a * b * c);
                expect(a).toBeLessThanOrEqual(b);
                expect(b).toBeLessThanOrEqual(c);
            }
        });
    }

    it("never repeats a triple", () => {
        const final = [...mod.run(mod.defaultInput)].pop() as VisualFrame;
        const keys = (final.meta["triples"] as number[][]).map((triple) => triple.join(","));
        expect(new Set(keys).size).toBe(keys.length);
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
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
