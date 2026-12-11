/**
 * aho-corasick-automaton-dp.test.ts - Exhaustive string enumeration oracle,
 * frame shape, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./aho-corasick-automaton-dp";

function countAvoiding(patterns: string[], alphabet: string[], length: number): number {
    const total = alphabet.length ** length;
    let count = 0;
    for (let code = 0; code < total; code += 1) {
        let rest = code;
        let text = "";
        for (let i = 0; i < length; i += 1) {
            text = (alphabet[rest % alphabet.length] ?? "") + text;
            rest = Math.floor(rest / alphabet.length);
        }
        if (!patterns.some((pattern) => text.includes(pattern))) {
            count += 1;
        }
    }
    return count;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = mod.pseudocode ?? [];
    const used = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBeGreaterThan(0);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeDefined();
        if (frame.codeLineNumber !== undefined) {
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            used.add(frame.codeLineNumber);
        }
    });
    expect(used.size).toBe(lines.length);
}

describe("Aho-Corasick Automaton DP", () => {
    it("matches exhaustive string enumeration", () => {
        const cases = [
            { patterns: ["AB", "BC"], length: 4, alphabet: ["A", "B", "C"] },
            { patterns: ["AA"], length: 5, alphabet: ["A", "B"] },
            { patterns: ["ABA", "BAB"], length: 5, alphabet: ["A", "B"] },
            { patterns: [], length: 4, alphabet: ["A", "B", "C"] },
        ];
        for (const input of cases) {
            const frames = [...mod.run(input)];
            const final = frames[frames.length - 1];
            expect(final?.meta["count"]).toBe(
                countAvoiding(input.patterns, input.alphabet, input.length),
            );
        }
    });

    it("emits well-formed deterministic frames", () => {
        const first = [...mod.run(mod.defaultInput)];
        checkFrames(first);
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        expect(first.length).toBeLessThan(2000);
    });
});
