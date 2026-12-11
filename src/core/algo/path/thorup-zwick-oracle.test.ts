import { describe, expect, it } from "vitest";
import mod from "./thorup-zwick-oracle";

type Frame = ReturnType<typeof mod.run> extends Generator<infer F> ? F : never;

function checkFrames(frames: Frame[]): void {
    const lines = mod.pseudocode?.length ?? 0;
    expect(frames.length).toBeGreaterThan(4);
    frames.forEach((frame, i) => {
        expect(frame.stepNumber).toBe(i);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(lines);
        expect(frame.layout).toBe("graph");
        expect(frame.meta).toBeDefined();
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
    });
    const used = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < lines; line += 1) {
        expect(used.has(line)).toBe(true);
    }
}

describe("Thorup-Zwick Distance Oracle", () => {
    it("emits well-formed frames covering every pseudocode line", () => {
        checkFrames([...mod.run(mod.defaultInput)]);
    });

    it("respects the 2k-1 stretch bound for every pair", () => {
        const graph = (mod.defaultInput as { graph: Record<string, string[]> }).graph;
        const vertices = Object.keys(graph).sort();
        const queries = vertices.flatMap((a) => vertices.map((b) => [a, b] as [string, string]));
        for (const k of [1, 2, 3]) {
            const frames = [...mod.run({ graph, k, seed: 7, queries })];
            const answers = frames.filter(
                (frame) => frame.codeLineNumber === 7 && String(frame.meta.query).length > 0,
            );
            expect(answers.length).toBe(queries.length);
            for (const frame of answers) {
                const estimate = Number(frame.meta.estimate);
                const trueDistance = Number(frame.meta.trueDistance);
                expect(estimate).toBeGreaterThanOrEqual(trueDistance - 1e-9);
                expect(estimate).toBeLessThanOrEqual((2 * k - 1) * trueDistance + 1e-9);
                if (k === 1) expect(estimate).toBeCloseTo(trueDistance, 9);
            }
        }
    });

    it("is deterministic for the same input", () => {
        const a = JSON.stringify([...mod.run(mod.defaultInput)]);
        const b = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(a).toBe(b);
    });
});
