/**
 * visibility-timeout.test.ts - Independent event simulation, delivery bounds,
 * frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./visibility-timeout";
import type { VisualFrame } from "@/types";

interface Receive {
    message: number;
    at: number;
    ackAt: number | null;
}

interface Record {
    deliveries: number;
    state: string;
    visibleAt: number;
}

/** Independent simulation with a plain sorted event list. */
function reference(
    count: number,
    visibility: number,
    maxReceives: number,
    receives: Receive[],
): Record[] {
    const records: Record[] = Array.from({ length: count }, () => ({
        deliveries: 0,
        state: "visible",
        visibleAt: 0,
    }));
    type RefEvent = { time: number; rank: number; kind: string; message: number; token: number };
    const events: RefEvent[] = [];
    let sequence = 0;
    for (const receive of receives) {
        events.push({
            time: receive.at,
            rank: 2,
            kind: "receive",
            message: receive.message,
            token: sequence++,
        });
        if (receive.ackAt !== null) {
            events.push({
                time: receive.ackAt,
                rank: 0,
                kind: "ack",
                message: receive.message,
                token: sequence++,
            });
        }
    }
    events.sort((a, b) => a.time - b.time || a.rank - b.rank || a.token - b.token);
    while (events.length > 0) {
        const event = events.shift()!;
        const record = records[event.message]!;
        if (event.kind === "ack") {
            if (record.state === "in-flight") {
                record.state = "acked";
            }
        } else if (event.kind === "expiry") {
            if (
                record.state === "in-flight" &&
                record.deliveries === event.token &&
                record.visibleAt === event.time
            ) {
                record.state = "visible";
            }
        } else if (record.state === "in-flight") {
            continue;
        } else if (record.state === "acked" || record.state === "dead") {
            continue;
        } else if (record.deliveries >= maxReceives) {
            record.state = "dead";
        } else {
            record.deliveries += 1;
            record.state = "in-flight";
            record.visibleAt = event.time + visibility;
            events.push({
                time: record.visibleAt,
                rank: 1,
                kind: "expiry",
                message: event.message,
                token: record.deliveries,
            });
            events.sort((a, b) => a.time - b.time || a.rank - b.rank || a.token - b.token);
        }
    }
    return records;
}

function checkFrames(frames: VisualFrame[], rows: number): void {
    expect(frames.length).toBeGreaterThan(3);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.meta["rows"]).toBe(rows);
        expect(frame.meta["cols"]).toBe(4);
        expect(frame.entities.length).toBe(rows * 4);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("VisibilityTimeout", () => {
    it("matches an independent event simulation", () => {
        const cases = [
            mod.defaultInput as {
                messages: number;
                visibility: number;
                maxReceives: number;
                receives: Receive[];
            },
            {
                messages: 2,
                visibility: 5,
                maxReceives: 2,
                receives: [
                    { message: 0, at: 0, ackAt: 10 },
                    { message: 1, at: 1, ackAt: null },
                    { message: 0, at: 6, ackAt: null },
                    { message: 1, at: 20, ackAt: null },
                ],
            },
            {
                messages: 1,
                visibility: 3,
                maxReceives: 1,
                receives: [
                    { message: 0, at: 0, ackAt: null },
                    { message: 0, at: 3, ackAt: null },
                ],
            },
        ];
        for (const testCase of cases) {
            const frames = [...mod.run(testCase)];
            checkFrames(frames, testCase.messages);
            const expected = reference(
                testCase.messages,
                testCase.visibility,
                testCase.maxReceives,
                testCase.receives,
            );
            const final = frames[frames.length - 1]!;
            const deliveries = final.meta["deliveries"] as number[];
            const states = final.meta["states"] as string[];
            deliveries.forEach((value, index) => expect(value).toBe(expected[index]!.deliveries));
            states.forEach((value, index) => expect(value).toBe(expected[index]!.state));
            expect(Number(final.meta["acked"])).toBe(
                expected.filter((record) => record.state === "acked").length,
            );
            expect(Number(final.meta["dead"])).toBe(
                expected.filter((record) => record.state === "dead").length,
            );
        }
    });

    it("never exceeds the delivery limit and keeps acknowledged messages finished", () => {
        const input = mod.defaultInput as { maxReceives: number; messages: number };
        const frames = [...mod.run(mod.defaultInput)];
        for (const frame of frames) {
            const deliveries = frame.meta["deliveries"] as number[];
            const states = frame.meta["states"] as string[];
            deliveries.forEach((value, index) => {
                expect(value).toBeLessThanOrEqual(input.maxReceives);
                if (states[index] === "acked") {
                    expect(value).toBeGreaterThanOrEqual(1);
                }
            });
        }
    });

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(3);
        expect(generator.next().done).toBe(true);
    });
});
