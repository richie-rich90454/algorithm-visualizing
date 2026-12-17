/** hazard-pointers.test.ts - Independent replay, protection safety, frame shape, termination. */

import { describe, expect, it } from "vitest";
import mod from "./hazard-pointers";
import type { VisualFrame } from "@/types";

interface Event {
    thread?: number;
    op?: string;
    object?: number;
}

interface Input {
    threads: number;
    objects: number;
    events: Event[];
}

function reference(input: Input): { counts: number[]; reclaimed: number[] } {
    const slots = new Array<number>(input.threads).fill(-1);
    const retired: { id: number; reclaimed: boolean }[] = [];
    const counts: number[] = [];
    counts.push(0);
    for (const event of input.events) {
        const thread = Math.floor(Number(event.thread));
        const object = Math.floor(Number(event.object));
        if (thread < 0 || thread >= input.threads) continue;
        if (event.op === "hazard" && object >= 0 && object < input.objects) slots[thread] = object;
        else if (event.op === "clear") slots[thread] = -1;
        else if (event.op === "retire" && object >= 0 && object < input.objects)
            retired.push({ id: object, reclaimed: false });
        else if (event.op === "scan") {
            for (const item of retired) {
                if (!item.reclaimed && !slots.includes(item.id)) item.reclaimed = true;
            }
        }
        counts.push(retired.filter((item) => item.reclaimed).length);
    }
    counts.push(retired.filter((item) => item.reclaimed).length);
    return { counts, reclaimed: retired.filter((item) => item.reclaimed).map((item) => item.id) };
}

function checkFrames(frames: VisualFrame[], objectCount: number): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(objectCount);
        expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect((frame.meta["slots"] as number[]).length).toBe(2);
    });
}

describe("Hazard Pointer Reclamation", () => {
    it("matches an independent replay", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames, input.objects);
        const expected = reference(input);
        expect(frames.map((frame) => frame.meta["reclaimed"])).toEqual(expected.counts);
        const final = frames[frames.length - 1]?.meta["retired"] as {
            id: number;
            reclaimed: boolean;
        }[];
        expect(final.filter((item) => item.reclaimed).map((item) => item.id)).toEqual(
            expected.reclaimed,
        );
    });

    it("never reclaims an object while a hazard slot still protects it", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        const previously = new Set<number>();
        for (const frame of frames) {
            const hazardCounts = frame.meta["hazardCounts"] as number[];
            const retired = frame.meta["retired"] as { id: number; reclaimed: boolean }[];
            for (const item of retired) {
                if (item.reclaimed && !previously.has(item.id)) {
                    expect(hazardCounts[item.id]).toBe(0);
                }
                if (item.reclaimed) previously.add(item.id);
            }
        }
    });

    it("a scan frees nothing while both objects stay hazarded, then frees them one by one", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const counts = frames.map((frame) => frame.meta["reclaimed"]);
        expect(counts[5]).toBe(0);
        expect(counts[7]).toBe(1);
        expect(counts[counts.length - 1]).toBe(2);
    });

    it("is deterministic and terminates cleanly", () => {
        expect([...mod.run(mod.defaultInput)]).toEqual([...mod.run(mod.defaultInput)]);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
