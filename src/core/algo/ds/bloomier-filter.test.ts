/** bloomier-filter.test.ts - association oracle, frame shape, determinism, termination. */

import { describe, expect, it } from "vitest";
import mod from "./bloomier-filter";
import type { VisualFrame } from "@/types";

const framesOf = (input: unknown): VisualFrame[] => [...mod.run(input)];

const checkFrames = (frames: VisualFrame[], requireAllLines = false): void => {
    expect(frames.length).toBeGreaterThan(0);
    const lines = mod.pseudocode?.length ?? 0;
    const referenced = new Set<number>();
    frames.forEach((frame, i) => {
        expect(frame.stepNumber).toBe(i);
        expect(["grid"].includes(frame.layout)).toBe(true);
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(lines);
        referenced.add(frame.codeLineNumber as number);
    });
    if (requireAllLines) {
        expect([...referenced].sort((a, b) => a - b)).toEqual(Array.from({ length: lines }, (_, i) => i));
    }
};

const defaultEntries: Array<[string, number]> = [
    ["red", 1],
    ["green", 2],
    ["blue", 3],
    ["cyan", 4],
    ["magenta", 5],
];

describe("Bloomier Filter", () => {
    it("recovers the associated value for the queried key", () => {
        const frames = framesOf({ entries: defaultEntries, query: "green" });
        checkFrames(frames, true);
        const last = frames[frames.length - 1];
        expect(last?.meta["accepted"]).toBe(true);
        expect(last?.meta["payload"]).toBe(2);
    });

    it("recovers every stored association against a Map oracle", () => {
        for (const [key, value] of defaultEntries) {
            const frames = framesOf({ entries: defaultEntries, query: key });
            const last = frames[frames.length - 1];
            expect(last?.meta["accepted"]).toBe(true);
            expect(last?.meta["payload"]).toBe(value);
        }
    });

    it("works on randomized entries and is deterministic", () => {
        let seed = 24681357;
        const rand = (): number => {
            seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
            return seed / 0x100000000;
        };
        for (let trial = 0; trial < 8; trial += 1) {
            const oracle = new Map<string, number>();
            while (oracle.size < 3 + Math.floor(rand() * 8)) {
                const key = `key${Math.floor(rand() * 1000)}`;
                oracle.set(key, Math.floor(rand() * 200));
            }
            const entries = [...oracle.entries()];
            for (const [key, value] of entries) {
                const frames = framesOf({ entries, query: key });
                checkFrames(frames);
                const last = frames[frames.length - 1];
                expect(last?.meta["accepted"]).toBe(true);
                expect(last?.meta["payload"]).toBe(value);
            }
        }
        expect(JSON.stringify(framesOf(mod.defaultInput))).toBe(JSON.stringify(framesOf(mod.defaultInput)));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
