/** two-generals.test.ts - Independent knowledge-prefix oracle, impossibility gap, frame shape. */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./two-generals";

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

/** Independent model: certified prefix of the initial consecutive delivered run. */
function reference(
    maxMessages: number,
    delivered: number[],
): {
    knowledgeA: number;
    knowledgeB: number;
    lostAt: number;
} {
    let prefix = 0;
    while (prefix + 1 <= maxMessages && delivered.includes(prefix + 1)) prefix += 1;
    const even = prefix - (prefix % 2);
    const odd = prefix % 2 === 1 ? prefix : prefix - 1;
    return {
        knowledgeA: even,
        knowledgeB: Math.max(0, odd),
        lostAt: prefix < maxMessages ? prefix + 1 : 0,
    };
}

describe("Two Generals Problem", () => {
    it("tracks certified prefixes that always differ by one", () => {
        const task = mod.defaultInput as { maxMessages: number; delivered: number[] };
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const expected = reference(task.maxMessages, task.delivered);
        const finalMeta = frames[frames.length - 1]?.meta;
        expect(finalMeta?.["knowledgeA"]).toBe(expected.knowledgeA);
        expect(finalMeta?.["knowledgeB"]).toBe(expected.knowledgeB);
        expect(finalMeta?.["lostAt"]).toBe(expected.lostAt);
        expect(finalMeta?.["gap"]).toBe(1);
        expect(finalMeta?.["agreement"]).toBe(false);

        const afterFirstDelivery = frames.filter((frame) => Number(frame.meta["delivered"]) > 0);
        for (const frame of afterFirstDelivery) {
            expect(frame.meta["gap"]).toBe(1);
            expect(frame.meta["knowledgeA"]).not.toBe(frame.meta["knowledgeB"]);
        }
    });

    it("still disagrees when every message arrives", () => {
        const frames = [...mod.run({ maxMessages: 6, delivered: [1, 2, 3, 4, 5, 6] })];
        checkFrames(frames);
        const finalMeta = frames[frames.length - 1]?.meta;
        expect(finalMeta?.["knowledgeA"]).toBe(6);
        expect(finalMeta?.["knowledgeB"]).toBe(5);
        expect(finalMeta?.["gap"]).toBe(1);
        expect(finalMeta?.["agreement"]).toBe(false);
    });

    it("is deterministic for the same input", () => {
        const first = [...mod.run(mod.defaultInput)].map((frame) => JSON.stringify(frame));
        const second = [...mod.run(mod.defaultInput)].map((frame) => JSON.stringify(frame));
        expect(first).toEqual(second);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
