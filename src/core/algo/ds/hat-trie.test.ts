/** hat-trie.test.ts - membership oracle, sorted storage, frame shape, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./hat-trie";
import type { VisualFrame } from "@/types";

const framesOf = (input: unknown): VisualFrame[] => [...mod.run(input)];

const storedOf = (frames: VisualFrame[]): string[] =>
    ((frames[frames.length - 1]?.meta["storedKeys"] as string[] | undefined) ?? []).slice();

const checkFrames = (frames: VisualFrame[], requireAllLines = false): void => {
    expect(frames.length).toBeGreaterThan(0);
    const lines = mod.pseudocode?.length ?? 0;
    const referenced = new Set<number>();
    frames.forEach((frame, i) => {
        expect(frame.stepNumber).toBe(i);
        expect(frame.layout).toBe("tree");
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

describe("HAT-trie", () => {
    it("stores every word once in sorted order and answers the query", () => {
        const input = { words: ["car", "cat", "dog", "dot", "cow"], query: "cat" };
        const frames = framesOf(input);
        checkFrames(frames, true);
        expect(storedOf(frames)).toEqual([...input.words].sort());
        const last = frames[frames.length - 1];
        expect(last?.meta["found"]).toBe(true);
        expect((last?.meta["storedKeys"] as string[]).length).toBe(input.words.length);
    });

    it("matches a Set oracle across duplicate, prefix, and empty-branch inputs", () => {
        const cases: Array<{ words: string[]; query: string }> = [
            { words: ["a", "ab", "abc", "b", "ba"], query: "ab" },
            { words: ["x", "x", "y"], query: "z" },
            { words: ["hello", "help", "helm", "helium", "he"], query: "he" },
            { words: [], query: "none" },
        ];
        for (const input of cases) {
            const frames = framesOf(input);
            checkFrames(frames);
            const stored = storedOf(frames);
            expect(stored).toEqual([...new Set(input.words)].sort());
            expect(frames[frames.length - 1]?.meta["found"]).toBe(new Set(input.words).has(input.query));
        }
    });

    it("is deterministic and terminates cleanly", () => {
        expect(JSON.stringify(framesOf(mod.defaultInput))).toBe(JSON.stringify(framesOf(mod.defaultInput)));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
