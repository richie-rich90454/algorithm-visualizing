/**
 * suffix-tree-ukkonen.test.ts – Minimum viable test for the Suffix Tree.
 */

import { describe, expect, it } from "vitest";
import suffixTreeUkkonen from "./suffix-tree-ukkonen";

describe("SuffixTreeUkkonen", () => {
    it("yields at least one frame", () => {
        const generator = suffixTreeUkkonen.run(suffixTreeUkkonen.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("spells every suffix of the text along root-to-node paths (independent oracle)", () => {
        const text = "banana";
        const list = [...suffixTreeUkkonen.run({ text })];
        const last = list[list.length - 1]!;
        const adjacency = new Map<string, Array<{ target: string; label: string }>>();
        for (const edge of last.edges) {
            const out = adjacency.get(edge.sourceId) ?? [];
            out.push({ target: edge.targetId, label: String(edge.label) });
            adjacency.set(edge.sourceId, out);
        }
        const walk = (word: string): boolean => {
            let node = "node-0";
            let i = 0;
            while (i < word.length) {
                const edge = (adjacency.get(node) ?? []).find((candidate) =>
                    word.startsWith(candidate.label, i),
                );
                if (!edge) return false;
                i += edge.label.length;
                node = edge.target;
            }
            return true;
        };
        for (let start = 0; start < text.length; start += 1)
            expect(walk(text.slice(start))).toBe(true);
        expect(walk("bananax")).toBe(false);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = suffixTreeUkkonen.run(suffixTreeUkkonen.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });
});
