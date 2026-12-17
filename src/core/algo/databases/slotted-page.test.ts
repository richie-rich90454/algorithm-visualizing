/**
 * slotted-page.test.ts - Independent page simulation, layout invariants,
 * frame shape, pseudocode coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./slotted-page";
import type { VisualFrame } from "@/types";

const PAGE_BYTES = 16;

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
    const used = new Set(frames.map((frame) => frame.codeLineNumber));
    mod.pseudocode?.forEach((_line, index) => expect(used.has(index)).toBe(true));
}

interface Slot {
    offset: number;
    length: number;
}

function parseSlots(meta: Record<string, unknown>): Array<Slot | null> {
    return (meta["slots"] as Array<string | null>).map((entry) => {
        if (entry === null) return null;
        const [offset, length] = entry.split("+").map(Number);
        return { offset, length };
    });
}

function liveRecords(meta: Record<string, unknown>): string[] {
    const page = meta["page"] as string;
    return parseSlots(meta)
        .filter((slot): slot is Slot => slot !== null)
        .map((slot) => page.slice(slot.offset, slot.offset + slot.length));
}

function simulate(operations: string[]): string[] {
    const slots: Array<string | null> = [];
    for (const operation of operations) {
        const [head, tail = ""] = operation.split(":");
        if (head === "insert") slots.push(tail);
        else if (head === "delete") slots[Number(tail)] = null;
        else if (head === "compact") {
            const live = slots.filter((entry): entry is string => entry !== null);
            slots.length = 0;
            slots.push(...live);
        }
    }
    return slots.filter((entry): entry is string => entry !== null);
}

function checkInvariants(meta: Record<string, unknown>): void {
    const slots = parseSlots(meta);
    const freeStart = Number(meta["freeStart"]);
    const used: Array<[number, number]> = [];
    for (const slot of slots) {
        if (slot === null) continue;
        expect(slot.offset).toBeGreaterThanOrEqual(1 + slots.length);
        expect(slot.offset + slot.length).toBeLessThanOrEqual(PAGE_BYTES);
        used.push([slot.offset, slot.offset + slot.length]);
    }
    used.sort((a, b) => a[0] - b[0]);
    for (let index = 1; index < used.length; index += 1) {
        expect(used[index]?.[0]).toBeGreaterThanOrEqual(used[index - 1]?.[1] ?? 0);
    }
    const lowest = used.length > 0 ? (used[0]?.[0] ?? PAGE_BYTES) : PAGE_BYTES;
    expect(freeStart).toBeLessThanOrEqual(lowest);
    expect(freeStart).toBeGreaterThanOrEqual(1 + slots.length);
}

describe("SlottedPage", () => {
    it("matches an independent page simulation on the default operations", () => {
        const input = mod.defaultInput as { operations: string[] };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        expect(liveRecords(frames[frames.length - 1]?.meta ?? {})).toEqual(
            simulate(input.operations),
        );
    });

    it("keeps slots non-overlapping and inside the page on every frame", () => {
        const operations = [
            "insert:hi",
            "insert:xyz",
            "delete:0",
            "insert:uvw",
            "compact",
            "insert:q",
        ];
        const frames = [...mod.run({ operations })];
        checkFrames(frames);
        for (const frame of frames) checkInvariants(frame.meta);
        expect(liveRecords(frames[frames.length - 1]?.meta ?? {})).toEqual(simulate(operations));
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(
            JSON.stringify([...mod.run(mod.defaultInput)]),
        );
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
