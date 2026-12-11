/** bbhash.test.ts - MPHF bijection, lookup, frame shape, determinism, termination. */

import { describe, expect, it } from "vitest";
import mod from "./bbhash";
import type { VisualFrame } from "@/types";

const framesOf = (input: unknown): VisualFrame[] => [...mod.run(input)];

const checkFrames = (frames: VisualFrame[]): void => {
    expect(frames.length).toBeGreaterThan(0);
    const lines = mod.pseudocode?.length ?? 0;
    const referenced = new Set<number>();
    frames.forEach((frame, i) => {
        expect(frame.stepNumber).toBe(i);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(lines);
        expect(frame.meta).toBeDefined();
        referenced.add(frame.codeLineNumber as number);
    });
    expect([...referenced].sort((a, b) => a - b)).toEqual(
        Array.from({ length: lines }, (_, i) => i),
    );
};

const mappingOf = (frames: VisualFrame[]): Record<string, number> =>
    (frames[frames.length - 1]?.meta["indices"] as Record<string, number>) ?? {};

describe("BBHash Minimal Perfect Hash", () => {
    it("maps every key to a distinct index that covers 0..n-1", () => {
        const input = { keys: ["alice", "bob", "carol", "dave"], query: "carol" };
        const frames = framesOf(input);
        checkFrames(frames);
        const mapping = mappingOf(frames);
        const values = Object.values(mapping).sort((a, b) => a - b);
        expect(values).toEqual([0, 1, 2, 3]);
        expect(new Set(Object.keys(mapping))).toEqual(new Set(input.keys));
        const last = frames[frames.length - 1];
        expect(last?.meta["index"]).toBe(mapping["carol"]);
        expect(last?.meta["distinct"]).toBe(4);
    });

    it("stays a bijection across larger and colliding key sets", () => {
        const sets = [
            Array.from({ length: 20 }, (_, i) => `k${i}`),
            ["a", "aa", "aaa", "aaaa", "b", "bb", "bbb"],
            ["x"],
        ];
        for (const keys of sets) {
            const frames = framesOf({ keys, query: keys[0] });
            const mapping = mappingOf(frames);
            const values = Object.values(mapping).sort((a, b) => a - b);
            expect(values).toEqual(Array.from({ length: keys.length }, (_, i) => i));
            expect(new Set(Object.keys(mapping)).size).toBe(keys.length);
        }
    });

    it("is deterministic and terminates cleanly", () => {
        const first = JSON.stringify(framesOf(mod.defaultInput));
        const second = JSON.stringify(framesOf(mod.defaultInput));
        expect(first).toBe(second);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
