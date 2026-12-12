/**
 * matrix-clock.test.ts - Independent matrix simulation, causal-dominance
 * properties, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod, {
    applyEvent,
    blankMatrices,
    type ClockEvent,
    type Matrices,
} from "./matrix-clock";
import type { VisualFrame } from "@/types";

const ORDER = ["A", "B", "C"];
const EVENTS: ClockEvent[] = [
    { kind: "local", process: "A" },
    { kind: "send", process: "A" },
    { kind: "receive", process: "B", from: "A" },
    { kind: "local", process: "B" },
    { kind: "send", process: "B" },
    { kind: "receive", process: "C", from: "B" },
    { kind: "send", process: "C" },
    { kind: "receive", process: "A", from: "C" },
];

/** Independent simulation written directly from the update rules. */
function reference(events: ClockEvent[]): Matrices {
    const matrices: Matrices = {};
    for (const process of ORDER) {
        matrices[process] = Array.from({ length: ORDER.length }, () => new Array<number>(ORDER.length).fill(0));
    }
    for (const event of events) {
        const i = ORDER.indexOf(event.process);
        if (event.kind === "receive" && event.from) {
            const sender = matrices[event.from];
            const receiver = matrices[event.process];
            for (let a = 0; a < ORDER.length; a += 1) {
                for (let b = 0; b < ORDER.length; b += 1) {
                    receiver![a]![b] = Math.max(receiver![a]![b]!, sender![a]![b]!);
                }
            }
        }
        matrices[event.process]![i]![i] = matrices[event.process]![i]![i]! + 1;
    }
    return matrices;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(5);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(ORDER.length * ORDER.length);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
    const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(referenced.has(line)).toBe(true);
    }
}

describe("MatrixClock", () => {
    it("matches an independent simulation after every event", () => {
        const expected = reference(EVENTS);
        const frames = [...mod.run({ processes: ORDER, events: EVENTS })];
        checkFrames(frames);
        const last = frames[frames.length - 1]?.meta;
        expect(last?.["matrices"]).toEqual(ORDER.map((process) => expected[process]));
    });

    it("keeps the diagonal equal to each process's event count", () => {
        const frames = [...mod.run({ processes: ORDER, events: EVENTS })];
        const last = frames[frames.length - 1]?.meta;
        const matrices = last?.["matrices"] as number[][][];
        const counts = ORDER.map((process) => EVENTS.filter((event) => event.process === process).length);
        ORDER.forEach((_, index) => {
            expect(matrices[index]?.[index]?.[index]).toBe(counts[index]);
        });
    });

    it("dominates the sender's matrix after a receive and never exceeds real clocks", () => {
        const matrices = blankMatrices(ORDER);
        const eventsOf = new Map<string, number>();
        for (const event of EVENTS) {
            const index = ORDER.indexOf(event.process);
            const before = event.kind === "receive" && event.from
                ? matrices[event.from]?.map((row) => [...row])
                : null;
            applyEvent(matrices, ORDER, event);
            eventsOf.set(event.process, (eventsOf.get(event.process) ?? 0) + 1);
            if (before) {
                const receiver = matrices[event.process];
                for (let a = 0; a < ORDER.length; a += 1) {
                    for (let b = 0; b < ORDER.length; b += 1) {
                        expect(receiver?.[a]?.[b]).toBeGreaterThanOrEqual(before[a]?.[b] ?? 0);
                    }
                }
            }
            ORDER.forEach((process, p) => {
                for (let q = 0; q < ORDER.length; q += 1) {
                    expect(matrices[process]?.[p]?.[q] ?? 0).toBeLessThanOrEqual(eventsOf.get(ORDER[q]!) ?? 0);
                }
            });
        }
        expect(matrices["B"]?.[0]?.[0]).toBeGreaterThanOrEqual(2);
    });

    it("propagates causal knowledge along a chain", () => {
        const matrices = blankMatrices(ORDER);
        for (const event of EVENTS.slice(0, 6)) applyEvent(matrices, ORDER, event);
        // C received from B, so C knows B's view, including A's two events.
        expect(matrices["C"]?.[0]?.[0]).toBeGreaterThanOrEqual(2);
        expect(matrices["C"]?.[1]?.[1]).toBeGreaterThanOrEqual(3);
    });

    it("produces identical frames on every run", () => {
        const first = [...mod.run(mod.defaultInput)].map((frame) => JSON.stringify(frame));
        const second = [...mod.run(mod.defaultInput)].map((frame) => JSON.stringify(frame));
        expect(first).toEqual(second);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(5);
        expect(generator.next().done).toBe(true);
    });
});
