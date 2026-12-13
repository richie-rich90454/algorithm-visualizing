/**
 * bitcask.test.ts - Map-based reference replay, read results, compaction
 * reclamation, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./bitcask";
import type { VisualFrame } from "@/types";

interface Operation {
    op: "put" | "get" | "delete" | "compact";
    key?: string;
    value?: string;
}

/** Replay the operations on a plain map, tracking appended records. */
function reference(operations: Operation[]) {
    const store = new Map<string, string>();
    const reads: Array<{ key: string; found: boolean; value: string }> = [];
    let logLength = 0;
    let reclaimed = 0;
    for (const operation of operations) {
        if (operation.op === "put") {
            store.set(String(operation.key), String(operation.value));
            logLength += 1;
        } else if (operation.op === "delete") {
            store.delete(String(operation.key));
            logLength += 1;
        } else if (operation.op === "get") {
            const key = String(operation.key);
            reads.push({ key, found: store.has(key), value: store.get(key) ?? "" });
        } else {
            reclaimed += logLength - store.size;
            logLength = store.size;
        }
    }
    return { liveKeys: [...store.keys()].sort(), reads, reclaimed, finalLength: logLength };
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.meta["rows"]).toBe(2);
        const cols = Number(frame.meta["cols"]);
        expect(cols).toBeGreaterThanOrEqual(1);
        expect(frame.entities.length).toBe(2 * cols);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Bitcask", () => {
    it("returns exactly what a map returns for every read", () => {
        const input = mod.defaultInput as { operations: Operation[] };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const expected = reference(input.operations);
        const reads = frames
            .filter((frame) => frame.meta["phase"] === "get")
            .map((frame) => ({
                key: String(frame.meta["key"]),
                found: Boolean(frame.meta["found"]),
                value: String(frame.meta["value"]),
            }));
        expect(reads).toEqual(expected.reads);
    });

    it("compacts without losing live data and reclaims dead records", () => {
        const input = mod.defaultInput as { operations: Operation[] };
        const frames = [...mod.run(input)];
        const expected = reference(input.operations);
        const final = (frames[frames.length - 1] as VisualFrame).meta;
        expect(final["liveKeys"]).toEqual(expected.liveKeys);
        expect(Number(final["reclaimed"])).toBe(expected.reclaimed);
        expect(Number(final["records"])).toBe(expected.finalLength);
        expect(Number(final["liveRecords"])).toBe(expected.liveKeys.length);
        expect(Number(final["deadRecords"])).toBe(0);
    });

    it("never points the keydir at a tombstone after a delete", () => {
        const input = mod.defaultInput as { operations: Operation[] };
        const frames = [...mod.run(input)];
        for (const frame of frames) {
            if (frame.meta["phase"] !== "delete") continue;
            const key = String(frame.meta["key"]);
            expect((frame.meta["liveKeys"] as string[]).includes(key)).toBe(false);
        }
    });

    it("produces identical frames on repeated runs", () => {
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(
            JSON.stringify([...mod.run(mod.defaultInput)]),
        );
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
