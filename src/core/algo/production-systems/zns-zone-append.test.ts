/** zns-zone-append.test.ts - Independent pointer replay and capacity checks. */

import { describe, expect, it } from "vitest";
import mod from "./zns-zone-append";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], zones: number, zoneSize: number): void {
    expect(frames.length).toBeGreaterThan(2);
    const seen = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(zones * zoneSize);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        expect(frame.meta["rows"]).toBe(zones);
        expect(frame.meta["cols"]).toBe(zoneSize);
        seen.add(frame.codeLineNumber ?? -1);
    });
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(seen.has(line)).toBe(true);
    }
}

describe("ZNS zone append", () => {
    it("replays the write pointers and append addresses independently", () => {
        const input = mod.defaultInput as { zones: number; zoneSize: number; writes: number[] };
        const frames = [...mod.run(input)];
        checkFrames(frames, input.zones, input.zoneSize);

        const pointers = new Array<number>(input.zones).fill(0);
        const live = new Array<number>(input.zones).fill(0);
        const log: number[] = [];
        let resets = 0;

        for (const frame of frames) {
            const phase = String(frame.meta["phase"]);
            const zone = Number(frame.meta["zone"] ?? -1);
            const size = Number(frame.meta["size"] ?? 0);
            const shown = frame.meta["writePointers"] as number[];

            if (phase === "reset") {
                pointers[zone] = 0;
                live[zone] = 0;
                resets += 1;
            } else if (phase === "advance") {
                pointers[zone] = pointers[zone]! + size;
                live[zone] = live[zone]! + size;
            }
            expect(shown).toEqual([...pointers]);

            if (phase === "append") {
                const address = zone * input.zoneSize + pointers[zone]!;
                expect(Number(frame.meta["address"])).toBe(address);
                expect(pointers[zone]! + size).toBeLessThanOrEqual(input.zoneSize);
                log.push(address);
            } else if (phase === "count") {
                expect(frame.meta["liveBlocks"]).toEqual([...live]);
                expect(Number(frame.meta["resets"])).toBe(resets);
                expect(frame.meta["appendLog"]).toEqual([...log]);
            }
        }

        const last = frames[frames.length - 1]!.meta;
        expect(last["writePointers"]).toEqual([...pointers]);
        expect(last["liveBlocks"]).toEqual([...live]);
        expect(Number(last["resets"])).toBe(resets);
        expect(last["appendLog"]).toEqual([...log]);
    });

    it("never appends outside a zone and never overwrites live data without a reset", () => {
        const input = mod.defaultInput as { zones: number; zoneSize: number; writes: number[] };
        const frames = [...mod.run(input)];
        let lastPointers = new Array<number>(input.zones).fill(0);
        for (const frame of frames) {
            const pointers = frame.meta["writePointers"] as number[];
            pointers.forEach((pointer) => {
                expect(pointer).toBeGreaterThanOrEqual(0);
                expect(pointer).toBeLessThanOrEqual(input.zoneSize);
            });
            const phase = String(frame.meta["phase"]);
            if (phase !== "reset" && phase !== "done" && phase !== "init") {
                pointers.forEach((pointer, zone) => {
                    expect(pointer).toBeGreaterThanOrEqual(lastPointers[zone]!);
                });
            }
            lastPointers = [...pointers];
        }
    });

    it("is deterministic and terminates cleanly", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(2);
        expect(generator.next().done).toBe(true);
    });
});
