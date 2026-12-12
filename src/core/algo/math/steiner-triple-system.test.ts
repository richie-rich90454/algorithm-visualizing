/**
 * steiner-triple-system.test.ts
 * The produced triples are verified by brute force: every pair of the nine
 * points must appear in exactly one triple. Frame shape, determinism, and
 * termination are checked separately.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./steiner-triple-system";

function frames(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function finalTriples(input: unknown): number[][] {
    const all = frames(input);
    return all[all.length - 1]!.meta["triplesList"] as number[][];
}

function checkShape(list: VisualFrame[]): void {
    expect(list.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    list.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.edges.length).toBe(0);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
        expect(frame.meta).toBeDefined();
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
        lines.add(frame.codeLineNumber as number);
    });
    for (let i = 0; i < mod.pseudocode!.length; i += 1) expect(lines.has(i)).toBe(true);
}

describe("Steiner Triple System", () => {
    const triples = finalTriples(mod.defaultInput);
    const points = 9;

    it("has the right number of triples", () => {
        expect(triples.length).toBe((points * (points - 1)) / 6);
    });

    it("covers every pair exactly once", () => {
        const counts = new Map<string, number>();
        for (const triple of triples) {
            expect(triple.length).toBe(3);
            expect(new Set(triple).size).toBe(3);
            for (const point of triple) {
                expect(point).toBeGreaterThanOrEqual(0);
                expect(point).toBeLessThan(points);
            }
            for (let i = 0; i < 3; i += 1) {
                for (let j = i + 1; j < 3; j += 1) {
                    const a = triple[i] as number;
                    const b = triple[j] as number;
                    const key = a < b ? `${a}-${b}` : `${b}-${a}`;
                    counts.set(key, (counts.get(key) ?? 0) + 1);
                }
            }
        }
        expect(counts.size).toBe((points * (points - 1)) / 2);
        for (const count of counts.values()) expect(count).toBe(1);
    });

    it("has no duplicate triples", () => {
        const keys = triples.map((triple) => [...triple].sort((a, b) => a - b).join("-"));
        expect(new Set(keys).size).toBe(triples.length);
    });

    it("has well-shaped frames covering every pseudocode line", () => {
        checkShape(frames(mod.defaultInput));
    });

    it("terminates, is deterministic, and tolerates odd inputs", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(2);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify(frames(mod.defaultInput))).toBe(JSON.stringify(frames(mod.defaultInput)));
        for (const odd of [null, undefined, {}, { points: 4 }, { points: "x" }]) {
            expect(() => frames(odd)).not.toThrow();
        }
    });
});
