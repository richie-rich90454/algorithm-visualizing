/**
 * sznajd-opinion-dynamics.test.ts - Independent synchronous simulation,
 * consensus property, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./sznajd-opinion-dynamics";

function reference(opinions: number[], closed: boolean, rounds: number): number[] {
    let current = opinions.map((value) => (value >= 0 ? 1 : -1));
    const n = current.length;
    for (let round = 0; round < rounds; round += 1) {
        const next = [...current];
        for (let i = 0; i < n; i += 1) {
            const j = (i + 1) % n;
            if (!closed && i + 1 >= n) break;
            if (current[i] !== current[j]) continue;
            const left = closed ? (i - 1 + n) % n : i - 1;
            const right = closed ? (i + 2) % n : i + 2;
            if (left >= 0 && left < n) next[left] = current[i];
            if (right >= 0 && right < n) next[right] = current[i];
        }
        const stable = next.every((value, i) => value === current[i]);
        current = next;
        if (stable) break;
    }
    return current;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBeGreaterThan(0);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

const CONFIGURATIONS: Array<{ opinions: number[]; closed: boolean; rounds: number }> = [
    { opinions: [1, 1, -1, -1, 1, 1, -1, -1], closed: true, rounds: 10 },
    { opinions: [1, 1, 1, 1], closed: true, rounds: 5 },
    { opinions: [1, -1, 1, -1], closed: true, rounds: 6 },
    { opinions: [1, 1, -1, 1, -1, -1, 1], closed: false, rounds: 8 },
    { opinions: [-1, -1, 1, 1, 1, -1], closed: true, rounds: 12 },
];

describe("Sznajd Opinion Dynamics", () => {
    it("matches an independent synchronous simulation", () => {
        for (const { opinions, closed, rounds } of CONFIGURATIONS) {
            const frames = [...mod.run({ opinions, closed, rounds })];
            checkFrames(frames);
            const final = frames[frames.length - 1]?.meta;
            expect(final?.["opinions"]).toEqual(reference(opinions, closed, rounds));
        }
    });

    it("reports consensus only when all opinions agree", () => {
        const frames = [...mod.run({ opinions: [1, 1, 1, 1, 1], closed: true, rounds: 4 })];
        const final = frames[frames.length - 1]?.meta;
        expect(final?.["consensus"]).toBe(true);
        expect(final?.["opinions"]).toEqual([1, 1, 1, 1, 1]);
        const mixed = [...mod.run({ opinions: [1, -1], closed: false, rounds: 4 })];
        expect(mixed[mixed.length - 1]?.meta["consensus"]).toBe(false);
    });

    it("references every pseudocode line on the default input", () => {
        const used = new Set([...mod.run(mod.defaultInput)].map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1)
            expect(used.has(line)).toBe(true);
    });

    it("is deterministic and terminates cleanly", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(second.map((frame) => frame.description)).toEqual(
            first.map((frame) => frame.description),
        );
        expect(second[second.length - 1]?.meta).toEqual(first[first.length - 1]?.meta);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
