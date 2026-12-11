/**
 * hoeffding-tree.test.ts - Correctness, invariant, and frame contract checks.
 */

import { describe, expect, it } from "vitest";
import mod from "./hoeffding-tree";
import type { VisualFrame } from "@/types";

type Example = [number, number];

/** Independent count of (attribute value, class) pairs in the stream. */
function referenceCounts(examples: Example[]): Map<string, number> {
    const counts = new Map<string, number>();
    for (const [x, y] of examples) {
        const key = `${x}:${y}`;
        counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return counts;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    const seenLines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("tree");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        expect(frame.entities.every((entity) => Number.isFinite(entity.x))).toBe(true);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        if (typeof frame.codeLineNumber === "number") {
            seenLines.add(frame.codeLineNumber);
        }
    });
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(seenLines.has(line)).toBe(true);
    }
}

describe("Hoeffding Tree", () => {
    it("counts every stream example exactly once", () => {
        const input = mod.defaultInput as { examples: Example[] };
        const frames = [...mod.run(input)];
        checkFrames(frames);

        const reference = referenceCounts(input.examples);
        const totals = new Map<string, number>();
        for (const [key, count] of reference) {
            const [, label] = key.split(":");
            totals.set(label ?? "0", (totals.get(label ?? "0") ?? 0) + count);
        }

        const finalMeta = frames[frames.length - 1]?.meta;
        const leafClassCounts = finalMeta?.["leafClassCounts"] as number[];
        expect(leafClassCounts.reduce((a, b) => a + b, 0)).toBe(input.examples.length);
        expect(leafClassCounts[0]).toBe(totals.get("0") ?? 0);
        expect(leafClassCounts[1]).toBe(totals.get("1") ?? 0);

        const leafTotals = finalMeta?.["leafTotals"] as number[];
        expect(leafTotals.reduce((a, b) => a + b, 0)).toBe(input.examples.length);
    });

    it("splits less often under a tighter Hoeffding bound", () => {
        const input = mod.defaultInput as { examples: Example[]; gracePeriod: number };
        const tight = [...mod.run({ ...input, delta: 0.01 })];
        const loose = [...mod.run({ ...input, delta: 0.5 })];
        const tightSplits = Number(tight[tight.length - 1]?.meta["splits"]);
        const looseSplits = Number(loose[loose.length - 1]?.meta["splits"]);
        expect(tightSplits).toBeLessThanOrEqual(looseSplits);
        expect(looseSplits).toBeGreaterThan(0);
    });

    it("is deterministic and terminates cleanly", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(first.map((frame) => frame.description)).toEqual(
            second.map((frame) => frame.description),
        );
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
