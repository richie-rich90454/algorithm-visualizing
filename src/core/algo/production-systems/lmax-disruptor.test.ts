/**
 * lmax-disruptor.test.ts - FIFO oracle, slot consistency, frame shape,
 * determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./lmax-disruptor";
import type { VisualFrame } from "@/types";

interface Input {
    events: number[];
    capacity: number;
    consumers: number;
}

function checkFrames(frames: VisualFrame[], capacity: number): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(capacity);
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

describe("LmaxDisruptor", () => {
    it("delivers every event to every consumer in order", () => {
        const cases: Input[] = [
            { events: [10, 20, 30, 40, 50, 60], capacity: 4, consumers: 2 },
            { events: [1, 2, 3], capacity: 2, consumers: 1 },
            { events: [7, 8, 9, 10, 11, 12, 13, 14, 15], capacity: 2, consumers: 3 },
            { events: [5], capacity: 8, consumers: 2 },
        ];
        for (const input of cases) {
            const frames = [...mod.run(input)];
            checkFrames(frames, Math.max(2, Math.min(8, input.capacity)));
            const finalMeta = frames[frames.length - 1]?.meta;
            const consumed = finalMeta?.["consumed"] as number[][];
            expect(consumed.length).toBe(input.consumers);
            for (const row of consumed) {
                expect(row).toEqual(input.events);
            }
            expect(finalMeta?.["cursor"]).toBe(input.events.length - 1);
        }
    });

    it("never leaves a slot holding a different event than its sequence", () => {
        const input: Input = { events: [10, 20, 30, 40, 50, 60], capacity: 4, consumers: 2 };
        const frames = [...mod.run(input)];
        const last = frames[frames.length - 1];
        for (const entity of last?.entities ?? []) {
            const seq = entity.metadata["sequence"] as number;
            if (seq >= 0) {
                expect(entity.value).toBe(input.events[seq]);
            }
        }
    });

    it("is deterministic across repeated runs", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(first.length).toBe(second.length);
        expect(first.map((frame) => frame.description)).toEqual(
            second.map((frame) => frame.description),
        );
        expect(first[first.length - 1]?.meta["consumed"]).toEqual(
            second[second.length - 1]?.meta["consumed"],
        );
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
