/** queue-reconstruction-by-height.test.ts - Brute-force correctness, frame shape, termination, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./queue-reconstruction-by-height";

interface Person {
    height: number;
    k: number;
}

function collect(input: unknown) {
    return [...mod.run(input)];
}

function finalPeople(frames: ReturnType<typeof collect>): Person[] {
    return frames[frames.length - 1]!.entities.map((e) => e.value as Person);
}

function seeded(seed: number): () => number {
    let s = seed >>> 0;
    return () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 0x100000000;
    };
}

function shuffle<T>(values: T[], rnd: () => number): T[] {
    const out = [...values];
    for (let i = out.length - 1; i > 0; i -= 1) {
        const j = Math.floor(rnd() * (i + 1));
        const t = out[i] as T;
        out[i] = out[j] as T;
        out[j] = t;
    }
    return out;
}

describe("QueueReconstructionByHeight", () => {
    it("recovers the original queue on random distinct-height instances", () => {
        const rnd = seeded(2468);
        for (let t = 0; t < 80; t += 1) {
            const n = Math.floor(rnd() * 8);
            const heights = shuffle(
                Array.from({ length: n }, (_, i) => i),
                rnd,
            );
            const expected: Person[] = [];
            for (const height of heights) {
                const k = expected.filter((p) => p.height >= height).length;
                expected.push({ height, k });
            }
            const input = shuffle(
                expected.map((p) => [p.height, p.k]),
                rnd,
            );
            expect(finalPeople(collect(input))).toEqual(expected);
        }
    });

    it("satisfies every k constraint on the default input with duplicate heights", () => {
        const input = mod.defaultInput as number[][];
        const output = finalPeople(collect(input));
        expect([...output].sort((a, b) => a.height - b.height || a.k - b.k)).toEqual(
            [...input.map(([height, k]) => ({ height: height as number, k: k as number }))].sort(
                (a, b) => a.height - b.height || a.k - b.k,
            ),
        );
        output.forEach((person, index) => {
            expect(output.slice(0, index).filter((p) => p.height >= person.height).length).toBe(
                person.k,
            );
        });
    });

    it("emits well-formed frames and terminates", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(2);
        frames.forEach((f, index) => {
            expect(f.stepNumber).toBe(index);
            expect(f.description.length).toBeGreaterThanOrEqual(10);
            expect(f.layout).toBe("array");
            expect(f.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(f.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            expect(f.meta).toBeDefined();
            expect(Array.isArray(f.edges)).toBe(true);
            expect(f.entities.length).toBeGreaterThan(0);
            for (const e of f.entities) {
                expect(e.type).toBe("bar");
                expect(e.id).toMatch(/^bar-/);
                expect(typeof e.value).toBe("object");
            }
        });
    });

    it("is deterministic for the same input", () => {
        const project = (input: unknown) =>
            collect(input).map((f) => ({
                step: f.stepNumber,
                description: f.description,
                line: f.codeLineNumber,
                labels: f.entities.map((e) => e.label),
                states: f.entities.map((e) => e.state),
            }));
        expect(project(mod.defaultInput)).toEqual(project(mod.defaultInput));
    });

    it("references every pseudocode line on the default input", () => {
        const used = new Set(collect(mod.defaultInput).map((f) => f.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });
});
