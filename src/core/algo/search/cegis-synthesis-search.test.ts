import { describe, expect, it } from "vitest";
import mod from "./cegis-synthesis-search";

interface Example {
    x: number;
    y: number;
}

function satisfies(candidate: { a: number; b: number }, examples: Example[]): boolean {
    return examples.every((example) => candidate.a * example.x + candidate.b === example.y);
}

function runAll(input: unknown) {
    const all = [...mod.run(input)];
    return { all, final: all[all.length - 1]! };
}

describe("CEGIS Synthesis Search", () => {
    it("synthesizes the line behind the default examples", () => {
        const { final } = runAll(mod.defaultInput);
        expect(final.meta["solved"]).toBe(true);
        expect(final.meta["solution"]).toEqual({ a: 2, b: 1 });
    });

    it("reports failure when no bounded candidate fits", () => {
        const examples = [
            { x: 0, y: 0 },
            { x: 1, y: 5 },
            { x: 2, y: 10 },
        ];
        const { final } = runAll({ examples, aRange: [-2, 2], bRange: [-3, 3] });
        expect(final.meta["solved"]).toBe(false);
        expect(final.meta["solution"]).toBeNull();
    });

    it("keeps only specification examples and returns a verified candidate", () => {
        const examples = [
            { x: 0, y: 2 },
            { x: 1, y: 4 },
            { x: 2, y: 6 },
            { x: 3, y: 8 },
        ];
        const { all, final } = runAll({ examples, aRange: [-1, 3], bRange: [0, 4] });
        const specKeys = new Set(examples.map((example) => `${example.x},${example.y}`));
        for (const frame of all) {
            const kept = frame.meta["kept"] as unknown as Example[];
            for (const example of kept)
                expect(specKeys.has(`${example.x},${example.y}`)).toBe(true);
        }
        const solution = final.meta["solution"] as { a: number; b: number };
        expect(satisfies(solution, examples)).toBe(true);
    });

    it("emits well-formed grid frames with in-range code lines", () => {
        const { all } = runAll(mod.defaultInput);
        expect(all.length).toBeGreaterThan(3);
        all.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            for (const entity of frame.entities) expect(entity.type).toBe("cell");
        });
        const lines = new Set(all.map((frame) => frame.codeLineNumber));
        mod.pseudocode!.forEach((_, index) => expect(lines.has(index)).toBe(true));
    });

    it("is deterministic and terminates", () => {
        const a = runAll(mod.defaultInput).all.map((frame) => frame.meta);
        const b = runAll(mod.defaultInput).all.map((frame) => frame.meta);
        expect(a).toEqual(b);
        expect(a.length).toBeLessThan(500);
    });
});
