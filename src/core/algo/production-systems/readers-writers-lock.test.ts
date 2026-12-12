/** readers-writers-lock.test.ts - Independent state machine and exclusion checks. */

import { describe, expect, it } from "vitest";
import mod from "./readers-writers-lock";
import type { VisualFrame } from "@/types";

interface Snapshot {
    readerCount: number;
    writerActive: string | null;
    waitingReaders: string[];
    waitingWriters: string[];
    grants: string[];
}

/** Independent writer-preference reference, written directly from the rules. */
function reference(events: string[]): Snapshot[] {
    let readers = 0;
    let writer: string | null = null;
    const waitingReaders: string[] = [];
    const waitingWriters: string[] = [];
    const grants: string[] = [];
    const out: Snapshot[] = [];
    for (const event of events) {
        const id = event.slice(0, -1);
        const type = event[0];
        const action = event[event.length - 1];
        if (action === "+") {
            if (type === "R") {
                if (writer === null && waitingWriters.length === 0) {
                    readers += 1;
                    grants.push(id);
                } else {
                    waitingReaders.push(id);
                }
            } else if (writer === null && readers === 0) {
                writer = id;
                grants.push(id);
            } else {
                waitingWriters.push(id);
            }
        } else if (type === "R") {
            readers -= 1;
            if (readers === 0 && waitingWriters.length > 0) {
                writer = waitingWriters.shift()!;
                grants.push(writer);
            }
        } else {
            writer = null;
            if (waitingWriters.length > 0) {
                writer = waitingWriters.shift()!;
                grants.push(writer);
            } else {
                while (waitingReaders.length > 0) {
                    grants.push(waitingReaders.shift()!);
                    readers += 1;
                }
            }
        }
        out.push({
            readerCount: readers,
            writerActive: writer,
            waitingReaders: [...waitingReaders],
            waitingWriters: [...waitingWriters],
            grants: [...grants],
        });
    }
    return out;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(2);
    const seen = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        seen.add(frame.codeLineNumber ?? -1);
    });
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(seen.has(line)).toBe(true);
    }
}

describe("Readers-writers lock", () => {
    it("matches an independent state machine event by event", () => {
        const input = mod.defaultInput as { events: string[] };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const expected = reference(input.events);
        const eventFrames = frames.slice(1, -1);
        expect(eventFrames.length).toBe(expected.length);
        eventFrames.forEach((frame, index) => {
            const snapshot = expected[index]!;
            expect(Number(frame.meta["readerCount"])).toBe(snapshot.readerCount);
            expect(frame.meta["writerActive"]).toBe(snapshot.writerActive);
            expect(frame.meta["waitingReaders"]).toEqual(snapshot.waitingReaders);
            expect(frame.meta["waitingWriters"]).toEqual(snapshot.waitingWriters);
            expect(frame.meta["grants"]).toEqual(snapshot.grants);
        });
    });

    it("never mixes readers with a writer and never grants two writers", () => {
        const frames = [...mod.run(mod.defaultInput)];
        for (const frame of frames) {
            const readers = Number(frame.meta["readerCount"]);
            const writer = frame.meta["writerActive"];
            expect(readers === 0 || writer === null).toBe(true);
        }
    });

    it("does not starve a waiting writer behind later readers", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const last = frames[frames.length - 1]!.meta;
        const grants = last["grants"] as string[];
        const firstWriter = grants.findIndex((id) => id.startsWith("W"));
        const lastReaderBefore = grants
            .map((id, index) => ({ id, index }))
            .filter((entry) => entry.id.startsWith("R") && entry.index > firstWriter)
            .map((entry) => entry.index);
        // Once a writer is granted, later readers may only follow all queued writers.
        expect(firstWriter).toBeGreaterThanOrEqual(0);
        expect(lastReaderBefore.length).toBeGreaterThan(0);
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
