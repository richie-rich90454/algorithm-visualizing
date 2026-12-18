/** epoch-based-reclamation.test.ts - Independent reference, reclaim-limit safety, frame shape, termination. */

import { describe, expect, it } from "vitest";
import mod from "./epoch-based-reclamation";
import type { VisualFrame } from "@/types";

interface Event {
    thread?: number;
    op?: string;
}

interface Input {
    threads: number;
    events: Event[];
}

function reference(input: Input): { counts: number[]; reclaimed: number[] } {
    let global = 0;
    const threadEpoch = new Array<number>(input.threads).fill(-1);
    const objects: { id: number; epoch: number; reclaimed: boolean }[] = [];
    let nextId = 0;
    const counts: number[] = [];
    const limit = (): number => {
        const active = threadEpoch.filter((epoch) => epoch >= 0);
        return active.length > 0 ? Math.min(...active) : global + 1;
    };
    counts.push(objects.filter((o) => o.reclaimed).length);
    for (const event of input.events) {
        const thread = Math.floor(Number(event.thread));
        const op = String(event.op ?? "");
        if (thread < 0 || thread >= input.threads) continue;
        if (op === "begin") threadEpoch[thread] = global;
        else if (op === "end") threadEpoch[thread] = -1;
        else if (op === "retire") {
            objects.push({ id: nextId, epoch: global, reclaimed: false });
            nextId += 1;
        } else if (op === "advance") global += 1;
        const cutoff = limit();
        for (const object of objects) {
            if (!object.reclaimed && object.epoch < cutoff) object.reclaimed = true;
        }
        counts.push(objects.filter((o) => o.reclaimed).length);
    }
    counts.push(objects.filter((o) => o.reclaimed).length);
    return { counts, reclaimed: objects.filter((o) => o.reclaimed).map((o) => o.id) };
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(Array.isArray(frame.meta["threadEpoch"])).toBe(true);
    });
}

describe("Epoch-Based Reclamation", () => {
    it("matches an independent replay of the trace", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const expected = reference(input);
        expect(frames.map((frame) => frame.meta["reclaimedCount"])).toEqual(expected.counts);
        const final = frames[frames.length - 1]?.meta["retired"] as {
            id: number;
            reclaimed: boolean;
        }[];
        expect(final.filter((object) => object.reclaimed).map((object) => object.id)).toEqual(
            expected.reclaimed,
        );
    });

    it("never reclaims an object at or above the limit active when it is freed", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        const previously = new Set<number>();
        for (const frame of frames) {
            const retired = frame.meta["retired"] as {
                id: number;
                epoch: number;
                reclaimed: boolean;
            }[];
            const limit = Number(frame.meta["reclaimLimit"]);
            for (const object of retired) {
                if (object.reclaimed && !previously.has(object.id)) {
                    expect(object.epoch).toBeLessThan(limit);
                }
                if (object.reclaimed) previously.add(object.id);
            }
        }
    });

    it("keeps a pinned thread from blocking forever once it leaves", () => {
        const frames = [
            ...mod.run({
                threads: 1,
                events: [
                    { thread: 0, op: "begin" },
                    { thread: 0, op: "retire" },
                    { thread: 0, op: "advance" },
                    { thread: 0, op: "end" },
                ],
            }),
        ];
        const before = frames[3]?.meta["reclaimedCount"];
        const after = frames[frames.length - 1]?.meta["reclaimedCount"];
        expect(before).toBe(0);
        expect(after).toBe(1);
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
