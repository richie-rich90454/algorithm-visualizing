/** epoll-event-loop.test.ts - Level/edge reference model, frame shape, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./epoll-event-loop";
import type { VisualFrame } from "@/types";

const READY = [[0, 1], [0, 1, 2], [2], [0, 3], [3, 4]];

function reference(mode: "level" | "edge", ready: number[][], maxEvents: number): number[] {
    let previous = new Set<number>();
    const delivered: number[] = [];
    for (const tick of ready) {
        const now = new Set(tick);
        const candidates =
            mode === "level" ? now : new Set([...now].filter((fd) => !previous.has(fd)));
        delivered.push(...[...candidates].sort((a, b) => a - b).slice(0, maxEvents));
        previous = now;
    }
    return delivered;
}

function checkFrames(frames: VisualFrame[], descriptors: number): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, i) => {
        expect(frame.stepNumber).toBe(i);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBe(descriptors);
        expect(frame.entities.every((e) => e.type === "node")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

describe("epoll-event-loop", () => {
    it("matches an independent level-triggered reference", () => {
        const frames = [
            ...mod.run({ mode: "level", fds: 5, ticks: READY.length, maxEvents: 2, ready: READY }),
        ];
        checkFrames(frames, 5);
        const final = frames[frames.length - 1]!.meta;
        expect(final["deliveredAll"]).toEqual(reference("level", READY, 2));
    });

    it("matches an independent edge-triggered reference", () => {
        const frames = [
            ...mod.run({ mode: "edge", fds: 5, ticks: READY.length, maxEvents: 2, ready: READY }),
        ];
        checkFrames(frames, 5);
        const final = frames[frames.length - 1]!.meta;
        expect(final["deliveredAll"]).toEqual(reference("edge", READY, 2));
    });

    it("delivers at most the event limit per tick", () => {
        const frames = [
            ...mod.run({
                mode: "level",
                fds: 4,
                ticks: 4,
                maxEvents: 2,
                ready: [[0, 1, 2, 3], [0, 1, 2, 3], [], [2]],
            }),
        ];
        const deliveredFrames = frames.filter((f) => f.meta["phase"] === "collect");
        for (const frame of deliveredFrames) {
            expect((frame.meta["delivered"] as number[]).length).toBeLessThanOrEqual(2);
        }
    });

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)].map((f) => JSON.stringify(f.meta));
        const second = [...mod.run(mod.defaultInput)].map((f) => JSON.stringify(f.meta));
        expect(second).toEqual(first);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
