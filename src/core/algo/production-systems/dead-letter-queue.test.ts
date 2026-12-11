/** dead-letter-queue.test.ts - Independent recursive oracle, counters, frame shape, determinism. */

import { describe, expect, it } from "vitest";
import mod, { simulateDeadLetter, type DlqMessage } from "./dead-letter-queue";
import type { VisualFrame } from "@/types";

/** Independent recursive reference for one message. */
function referenceMessage(
    message: DlqMessage,
    maxAttempts: number,
    base: number,
    cap: number,
    attempt = 1,
): { events: string[]; status: "delivered" | "dead-lettered"; retries: number; delay: number } {
    const outcome = message.results[attempt - 1] === "S" ? "success" : "failure";
    if (outcome === "success") {
        return { events: [`${attempt}:delivered`], status: "delivered", retries: 0, delay: 0 };
    }
    if (attempt >= maxAttempts) {
        return { events: [`${attempt}:dead`], status: "dead-lettered", retries: 0, delay: 0 };
    }
    const delay = Math.min(cap, base * 2 ** (attempt - 1));
    const rest = referenceMessage(message, maxAttempts, base, cap, attempt + 1);
    return {
        events: [`${attempt}:retry@${delay}`, ...rest.events],
        status: rest.status,
        retries: 1 + rest.retries,
        delay: delay + rest.delay,
    };
}

function checkFrames(frames: VisualFrame[], messages: number, pseudocodeLength: number): void {
    expect(frames.length).toBeGreaterThan(3);
    const used = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(2 * messages);
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(pseudocodeLength);
        used.add(frame.codeLineNumber ?? -1);
    });
    expect([...used].sort((a, b) => a - b)).toEqual(
        Array.from({ length: pseudocodeLength }, (_, i) => i),
    );
}

describe("Dead-Letter Queue", () => {
    it("matches an independent recursive reference", () => {
        const messages: DlqMessage[] = [
            { id: "A", results: ["F", "S"] },
            { id: "B", results: ["F", "F", "F"] },
            { id: "C", results: ["S"] },
            { id: "D", results: ["F", "F", "S"] },
        ];
        for (const maxAttempts of [1, 2, 3, 4]) {
            for (const base of [10, 100]) {
                const result = simulateDeadLetter(messages, maxAttempts, base, 800);
                let delivered = 0;
                let dead = 0;
                let retries = 0;
                let delay = 0;
                for (const message of messages) {
                    const expected = referenceMessage(message, maxAttempts, base, 800);
                    if (expected.status === "delivered") delivered += 1;
                    else dead += 1;
                    retries += expected.retries;
                    delay += expected.delay;
                    const own = result.attempts
                        .filter((event) => event.message === message.id)
                        .map((event) =>
                            event.status === "delivered"
                                ? `${event.attempt}:delivered`
                                : event.status === "dead-lettered"
                                    ? `${event.attempt}:dead`
                                    : `${event.attempt}:retry@${event.delay}`,
                        );
                    expect(own).toEqual(expected.events);
                }
                expect(result.delivered).toBe(delivered);
                expect(result.deadLettered).toBe(dead);
                expect(result.retries).toBe(retries);
                expect(result.totalDelay).toBe(delay);
            }
        }
    });

    it("never exceeds the attempt limit and partitions messages", () => {
        const messages: DlqMessage[] = [
            { id: "A", results: [] },
            { id: "B", results: ["F", "F", "F", "F", "F"] },
            { id: "C", results: ["S"] },
        ];
        const result = simulateDeadLetter(messages, 3, 100, 250);
        const perMessage = new Map<string, number>();
        for (const event of result.attempts) {
            perMessage.set(event.message, (perMessage.get(event.message) ?? 0) + 1);
            expect(event.delay).toBeLessThanOrEqual(250);
        }
        for (const count of perMessage.values()) expect(count).toBeLessThanOrEqual(3);
        expect(result.delivered + result.deadLettered).toBe(messages.length);
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const input = mod.defaultInput as { messages: DlqMessage[] };
        const frames = [...mod.run(input)];
        checkFrames(frames, input.messages.length, mod.pseudocode?.length ?? 0);
        const final = frames[frames.length - 1]?.meta;
        expect(final?.["done"]).toBe(true);
        expect(final?.["delivered"]).toBe(3);
        expect(final?.["deadLettered"]).toBe(1);
    });

    it("is deterministic and terminates", () => {
        const first = [...mod.run(mod.defaultInput)].map((frame) => JSON.stringify(frame));
        const second = [...mod.run(mod.defaultInput)].map((frame) => JSON.stringify(frame));
        expect(first).toEqual(second);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
