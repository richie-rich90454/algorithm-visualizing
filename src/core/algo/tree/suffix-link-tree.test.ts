/**
 * suffix-link-tree.test.ts - Naive substring-count oracle, link-tree shape,
 * pseudocode coverage, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./suffix-link-tree";
import type { VisualFrame } from "@/types";

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

/** Independent oracle: count each prefix by scanning the text. */
function naiveCount(text: string, pattern: string): number {
    let count = 0;
    for (let start = 0; start + pattern.length <= text.length; start += 1) {
        if (text.slice(start, start + pattern.length) === pattern) count += 1;
    }
    return count;
}

const DEFAULT_TEXT = "banana";

describe("SuffixLinkTree", () => {
    it("matches the naive occurrence counts for every prefix", () => {
        const frames = collect({ text: DEFAULT_TEXT });
        const last = frames.at(-1) as VisualFrame;
        const reported = String(last.meta["prefixCounts"])
            .split(" ")
            .map((entry) => entry.split("=") as [string, string]);
        expect(reported.length).toBe(DEFAULT_TEXT.length);
        for (const [prefix, value] of reported) {
            expect(Number(value)).toBe(naiveCount(DEFAULT_TEXT, prefix));
        }
    });

    it("keeps every suffix link shorter than the state it points from", () => {
        const frames = collect({ text: "ababa" });
        const last = frames.at(-1) as VisualFrame;
        const lengths = new Map<string, number>();
        for (const entity of last.entities) {
            const match = /^s(\d+):(\d+)$/.exec(entity.label);
            expect(match).not.toBeNull();
            lengths.set(`node-${match![1]}`, Number(match![2]));
        }
        for (const entity of last.entities) {
            const parentId = String(entity.metadata["parentId"]);
            if (parentId === "root") continue;
            expect(lengths.get(parentId)).toBeLessThan(lengths.get(entity.id) as number);
        }
    });

    it("emits well-formed tree frames covering every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        const lines = new Set<number>();
        for (const frame of frames) {
            expect(frame.layout).toBe("tree");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        }
        expect([...lines].sort((a, b) => a - b)).toEqual(mod.pseudocode!.map((_, index) => index));
    });

    it("terminates and is deterministic", () => {
        const first = collect(mod.defaultInput);
        expect(first.length).toBeGreaterThan(0);
        expect(first).toEqual(collect(mod.defaultInput));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
