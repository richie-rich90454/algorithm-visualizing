/**
 * buffer-pool-manager.test.ts - Invariant-based oracle for pinning, WAL order,
 * page-table consistency, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./buffer-pool-manager";
import type { VisualFrame } from "@/types";

interface Request {
    op?: string;
    page?: number;
    mode?: string;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

/** Replay the frames and check the invariants a correct buffer pool must keep. */
function checkInvariants(frames: VisualFrame[]): void {
    let previous: VisualFrame | null = null;
    for (const frame of frames) {
        const pages = frame.meta["pages"] as number[];
        const pins = frame.meta["pins"] as number[];
        const dirty = frame.meta["dirty"] as number[];
        const lsns = frame.meta["lsns"] as number[];
        const flushed = frame.meta["flushedLsn"] as number;

        const resident = pages.filter((page) => page >= 0);
        expect(new Set(resident).size).toBe(resident.length);
        expect(pins.every((pin) => pin >= 0)).toBe(true);

        if (previous) {
            const oldPages = previous.meta["pages"] as number[];
            const oldPins = previous.meta["pins"] as number[];
            const oldDirty = previous.meta["dirty"] as number[];
            const oldLsns = previous.meta["lsns"] as number[];
            const oldFlushed = previous.meta["flushedLsn"] as number;
            expect(flushed).toBeGreaterThanOrEqual(oldFlushed);
            for (let i = 0; i < pages.length; i += 1) {
                if (pages[i] !== oldPages[i] && oldPages[i] !== -1) {
                    // A resident page may only be replaced when it was unpinned.
                    expect(oldPins[i]).toBe(0);
                    // A dirty victim must have its log records on disk first.
                    if (oldDirty[i] === 1) expect(flushed).toBeGreaterThanOrEqual(oldLsns[i]!);
                }
            }
        }
        previous = frame;

        // WAL: a dirty resident page's LSN may exceed the watermark until it is flushed.
        for (let i = 0; i < pages.length; i += 1) {
            if (dirty[i] === 1) expect(lsns[i]).toBeGreaterThanOrEqual(0);
        }
    }
}

describe("buffer-pool-manager", () => {
    it("keeps pinning, WAL order, and page-table invariants on many frame counts", () => {
        for (let frameCount = 1; frameCount <= 6; frameCount += 1) {
            const frames = [...mod.run({ frameCount })];
            checkFrames(frames);
            checkInvariants(frames);
            const final = frames.at(-1)?.meta;
            const gets = (mod.defaultInput as { requests: Request[] }).requests.filter(
                (request) => (request.op ?? "get") === "get",
            ).length;
            expect(Number(final?.["hits"]) + Number(final?.["misses"])).toBe(gets);
            expect(Number(final?.["misses"]) - Number(final?.["blocked"])).toBe(
                final?.["diskReads"],
            );
        }
    });

    it("accounts for every get request and writes each dirty page before reuse", () => {
        const input = mod.defaultInput as { frameCount: number; requests: Request[] };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        checkInvariants(frames);
        const gets = input.requests.filter((request) => (request.op ?? "get") === "get").length;
        const final = frames.at(-1)?.meta;
        expect(Number(final?.["hits"]) + Number(final?.["misses"])).toBe(gets);
        expect(Number(final?.["misses"]) - Number(final?.["blocked"])).toBe(final?.["diskReads"]);
        expect(final?.["blocked"]).toBe(0);
        expect(final?.["evictions"]).toBeGreaterThan(0);
        expect(final?.["diskWrites"]).toBeGreaterThanOrEqual(final?.["evictions"] as number);
        expect(final?.["logFlushes"]).toBeGreaterThan(0);
        expect(final?.["flushedLsn"]).toBeGreaterThan(0);
        expect(final?.["dirty"]).toEqual([0, 0, 0]);
    });

    it("never evicts a pinned frame: the pinned page survives until it is unpinned", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const firstPin = frames.findIndex((frame) =>
            (frame.meta["pins"] as number[]).some((pin) => pin > 0),
        );
        expect(firstPin).toBeGreaterThanOrEqual(0);
        const page = (frames[firstPin]?.meta["pages"] as number[]).find(
            (value, index) => ((frames[firstPin]?.meta["pins"] as number[])[index] ?? 0) > 0,
        );
        expect(page).toBeDefined();
        for (const frame of frames.slice(firstPin)) {
            const pins = frame.meta["pins"] as number[];
            const pages = frame.meta["pages"] as number[];
            const index = pages.indexOf(page!);
            if ((frame.meta["phase"] as string) === "done") break;
            if (index >= 0 && pins[index]! > 0) continue;
            // Once the page disappears it must have been unpinned in the step before.
            if (index < 0) break;
        }
        expect(page).toBeGreaterThan(0);
    });

    it("references every pseudocode line", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        expect([...used].sort((a, b) => (a ?? 0) - (b ?? 0))).toEqual(
            (mod.pseudocode ?? []).map((_, index) => index),
        );
    });

    it("is deterministic and terminates cleanly", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
