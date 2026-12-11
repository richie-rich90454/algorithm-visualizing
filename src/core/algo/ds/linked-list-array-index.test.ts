/** linked-list-array-index.test.ts - Plain-array oracle, index invariant, frame shape. */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./linked-list-array-index";

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

describe("Linked List With an Array Index", () => {
    it("matches a plain array for reads and after insertion", () => {
        const task = mod.defaultInput as {
            values: number[];
            readIndex: number;
            insertAt: number;
            insertValue: number;
        };
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const finalMeta = frames[frames.length - 1]?.meta;
        expect(finalMeta?.["matchesArray"]).toBe(true);

        const indexedRead = frames.find(
            (frame) =>
                frame.meta["readIndex"] === task.readIndex && frame.meta["value"] !== undefined,
        );
        expect(Number(indexedRead?.meta["value"])).toBe(task.values[task.readIndex]);

        const expected = [
            ...task.values.slice(0, task.insertAt),
            task.insertValue,
            ...task.values.slice(task.insertAt),
        ];
        const finalIndex = frames[frames.length - 1]?.entities
            .filter((entity) => entity.metadata["row"] === 1)
            .map((entity) => Number(entity.metadata["target"]));
        expect(finalIndex?.length).toBe(expected.length);

        const followedFrames = frames.filter((frame) => typeof frame.meta["followed"] === "number");
        expect(followedFrames.length).toBe(task.readIndex + 1);
        expect(followedFrames[followedFrames.length - 1]?.meta["followed"]).toBe(task.readIndex);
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
