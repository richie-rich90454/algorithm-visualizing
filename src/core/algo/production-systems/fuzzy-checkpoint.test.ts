/**
 * fuzzy-checkpoint.test.ts - Independent table simulation, flush ordering,
 * frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./fuzzy-checkpoint";
import type { VisualFrame } from "@/types";

type Event = { type: "write"; page: number; lsn: number } | { type: "flush" };

interface FuzzyInput {
    checkpointLsn: number;
    activeTransactions: number[];
    dirty: Array<{ page: number; recLsn: number }>;
    events: Event[];
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.edges).toEqual([]);
        expect(frame.meta["rows"]).toBe(3);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        const pages = frame.meta["dptPages"] as number[];
        const lsns = frame.meta["dptLsn"] as number[];
        expect(pages.length).toBe(lsns.length);
    });
}

/** Straightforward array-based simulation, independent of the module. */
function oracle(input: FuzzyInput) {
    const table = new Map<number, number>();
    for (const entry of input.dirty) table.set(entry.page, entry.recLsn);
    const flushLsns: number[] = [];
    for (const event of input.events) {
        if (event.type === "write") {
            if (!table.has(event.page)) table.set(event.page, event.lsn);
        } else {
            const ordered = [...table.entries()].sort((a, b) => a[1] - b[1] || a[0] - b[0]);
            const next = ordered[0];
            if (next) {
                table.delete(next[0]);
                flushLsns.push(next[1]);
            }
        }
    }
    const pages = [...table.keys()].sort((a, b) => a - b);
    return {
        dptPages: pages,
        dptLsn: pages.map((page) => table.get(page) ?? 0),
        redoStart:
            pages.length > 0
                ? Math.min(...pages.map((page) => table.get(page) ?? 0))
                : input.checkpointLsn,
        flushLsns,
    };
}

function finalMeta(frames: VisualFrame[]): Record<string, unknown> {
    return frames[frames.length - 1]?.meta as Record<string, unknown>;
}

describe("FuzzyCheckpoint", () => {
    it("matches the independent table simulation", () => {
        const input = mod.defaultInput as FuzzyInput;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const expected = oracle(input);
        const meta = finalMeta(frames);
        expect(meta["dptPages"]).toEqual(expected.dptPages);
        expect(meta["dptLsn"]).toEqual(expected.dptLsn);
        expect(meta["redoStart"]).toBe(expected.redoStart);
        const flushLsns = frames
            .filter((frame) => frame.codeLineNumber === 4)
            .map((frame) => Number(frame.meta["flushedLsn"]));
        expect(flushLsns).toEqual(expected.flushLsns);
    });

    it("flushes pages in nondecreasing recovery LSN order", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const flushLsns = frames
            .filter((frame) => frame.codeLineNumber === 4)
            .map((frame) => Number(frame.meta["flushedLsn"]));
        for (let i = 1; i < flushLsns.length; i += 1) {
            expect(flushLsns[i]!).toBeGreaterThanOrEqual(flushLsns[i - 1]!);
        }
    });

    it("falls back to the checkpoint LSN when nothing stays dirty", () => {
        const input: FuzzyInput = {
            checkpointLsn: 55,
            activeTransactions: [1],
            dirty: [{ page: 3, recLsn: 20 }],
            events: [{ type: "flush" }],
        };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const meta = finalMeta(frames);
        expect(meta["dptPages"]).toEqual([]);
        expect(meta["redoStart"]).toBe(55);
    });

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)].map((frame) => JSON.stringify(frame));
        const second = [...mod.run(mod.defaultInput)].map((frame) => JSON.stringify(frame));
        expect(first).toEqual(second);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(2);
        expect(generator.next().done).toBe(true);
    });
});
