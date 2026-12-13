/**
 * bracha-reliable-broadcast.test.ts - Independent message-passing oracle, agreement, frame shape.
 */

import { describe, expect, it } from "vitest";
import mod from "./bracha-reliable-broadcast";
import type { VisualFrame } from "@/types";

/** Independent round-based Bracha simulation written with plain arrays. */
function oracle(n: number, f: number, sender: number, value: string, delayed?: { from: number; to: number; rounds: number }): Array<string | null> {
    interface Message {
        round: number;
        type: number;
        from: number;
        to: number;
    }
    const messages: Message[] = [];
    const echoSent = Array.from({ length: n }, () => false);
    const readySent = Array.from({ length: n }, () => false);
    const delivered = Array.from({ length: n }, () => null as string | null);
    const echoes = Array.from({ length: n }, () => new Map<string, Set<number>>());
    const readys = Array.from({ length: n }, () => new Map<string, Set<number>>());
    const send = (from: number, type: number, round: number): void => {
        for (let to = 0; to < n; to += 1) {
            if (to === from) continue;
            const extra = type === 1 && delayed && from === delayed.from && to === delayed.to ? delayed.rounds : 0;
            messages.push({ round: round + 1 + extra, type, from, to });
        }
    };
    send(sender, 0, 0);
    echoSent[sender] = true;
    send(sender, 1, 0);
    for (let round = 1; round <= n * 4 + 6; round += 1) {
        const batch = messages.filter((message) => message.round === round).sort((a, b) => a.type - b.type || a.from - b.from || a.to - b.to);
        for (const message of batch) {
            const add = (map: Map<string, Set<number>>): number => {
                const set = map.get(value) ?? new Set<number>();
                set.add(message.from);
                map.set(value, set);
                return set.size;
            };
            if (message.type === 0) {
                if (!echoSent[message.to]) {
                    echoSent[message.to] = true;
                    send(message.to, 1, round);
                }
            } else if (message.type === 1) {
                if (add(echoes[message.to]!) >= n - f && !readySent[message.to]) {
                    readySent[message.to] = true;
                    send(message.to, 2, round);
                }
            } else {
                const count = add(readys[message.to]!);
                if (count >= f + 1 && !readySent[message.to]) {
                    readySent[message.to] = true;
                    send(message.to, 2, round);
                }
                if (count >= 2 * f + 1 && delivered[message.to] === null) {
                    delivered[message.to] = value;
                }
            }
        }
    }
    return delivered;
}

function checkFrames(frames: VisualFrame[], n: number): void {
    expect(frames.length).toBeGreaterThan(4);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.length).toBe(n);
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
        const delivered = frame.meta["deliveredValues"] as Array<string | null>;
        expect(new Set(delivered.filter((entry) => entry !== null)).size).toBeLessThanOrEqual(1);
    });
}

describe("Bracha reliable broadcast", () => {
    it("matches an independent oracle and reaches agreement and totality", () => {
        const cases = [
            { n: 4, f: 1, sender: 0, delayed: { from: 3, to: 1, rounds: 2 } },
            { n: 4, f: 1, sender: 0, delayed: undefined },
            { n: 6, f: 1, sender: 2, delayed: { from: 4, to: 0, rounds: 1 } },
        ];
        const value = "V";
        for (const testCase of cases) {
            const expected = oracle(testCase.n, testCase.f, testCase.sender, value, testCase.delayed);
            const frames = [...mod.run({ processes: testCase.n, faulty: testCase.f, sender: testCase.sender, value, delayed: testCase.delayed })];
            checkFrames(frames, testCase.n);
            const finalDelivered = frames[frames.length - 1]!.meta["deliveredValues"] as Array<string | null>;
            expect(finalDelivered).toEqual(expected);
            expect(finalDelivered.every((entry) => entry === value)).toBe(true);
        }
    });

    it("never delivers a value without a 2f+1 READY quorum", () => {
        const frames = [...mod.run(mod.defaultInput)];
        for (const frame of frames) {
            const delivered = (frame.meta["deliveredValues"] as Array<string | null>).filter((entry) => entry !== null).length;
            const readyCounts = frame.meta["readyCounts"] as number[];
            expect(delivered).toBeLessThanOrEqual(readyCounts.filter((count) => count >= 3).length);
        }
    });

    it("emits well-formed frames covering every pseudocode line and terminates", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames, 4);
        const lines = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(lines.has(line)).toBe(true);
        }
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });

    it("is deterministic across runs", () => {
        const first = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        const second = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        expect(first).toEqual(second);
    });
});
