/**
 * bloom-clock.test.ts – Bloom Clock tests.
 *
 * The oracle tracks exact event sets and recomputes the expected bits from the
 * documented hash, so membership answers and the merged filter are checked
 * without trusting the generator's internal bookkeeping.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./bloom-clock";

const input = mod.defaultInput as { nodes: Record<string, string[]> };
const BIT_COUNT = 8;

function hashPair(event: string): [number, number] {
    let sum = 0;
    for (const ch of event) {
        sum += ch.charCodeAt(0);
    }
    return [sum % BIT_COUNT, (sum * 3 + 7) % BIT_COUNT];
}

function drain(): VisualFrame[] {
    return [...mod.run(mod.defaultInput)];
}

function bitsOf(frames: VisualFrame[], node: string): boolean[] {
    const last = frames[frames.length - 1];
    const bits = new Array<boolean>(BIT_COUNT).fill(false);
    for (const entity of last?.entities ?? []) {
        if (entity.metadata.node === node) {
            bits[Number(entity.metadata.bit)] = entity.value === 1;
        }
    }
    return bits;
}

describe("Bloom Clock", () => {
    it("answers membership like the exact event sets", () => {
        const sets = new Map<string, Set<string>>();
        for (const [node, events] of Object.entries(input.nodes)) {
            sets.set(node, new Set(events));
        }
        const sources = Object.keys(input.nodes).slice(0, 2);
        sets.set(
            "C",
            new Set(sources.flatMap((node) => [...(sets.get(node) ?? [])])),
        );
        const answers = drain().filter((frame) => frame.meta.present !== undefined);
        expect(answers.length).toBeGreaterThan(0);
        for (const frame of answers) {
            const node = String(frame.meta.node);
            const event = String(frame.meta.event);
            expect(frame.meta.present).toBe(sets.get(node)?.has(event));
        }
    });

    it("never reports a false negative for an observed event", () => {
        const frames = drain();
        for (const [node, events] of Object.entries(input.nodes)) {
            const bits = bitsOf(frames, node);
            for (const event of events) {
                const [h1, h2] = hashPair(event);
                expect(bits[h1]).toBe(true);
                expect(bits[h2]).toBe(true);
            }
        }
    });

    it("merges by bitwise OR", () => {
        const frames = drain();
        const a = bitsOf(frames, "A");
        const b = bitsOf(frames, "B");
        const c = bitsOf(frames, "C");
        expect(c).toEqual(a.map((bit, index) => bit || b[index]));
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = drain();
        const lines = mod.pseudocode ?? [];
        const seen = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            seen.add(frame.codeLineNumber ?? -1);
            for (const entity of frame.entities) {
                expect(["node", "edge", "cell", "bar", "character"]).toContain(entity.type);
                expect(typeof entity.metadata.node).toBe("string");
                expect(typeof entity.metadata.bit).toBe("number");
            }
        });
        expect([...seen].sort((a, b) => a - b)).toEqual([...Array(lines.length).keys()]);
    });

    it("is deterministic", () => {
        expect(JSON.stringify(drain())).toBe(JSON.stringify(drain()));
    });

    it("terminates after a finite number of frames", () => {
        const generator = mod.run(mod.defaultInput);
        let steps = 0;
        for (const frame of generator) {
            expect(frame.stepNumber).toBe(steps);
            steps += 1;
        }
        expect(steps).toBeGreaterThan(0);
    });
});
