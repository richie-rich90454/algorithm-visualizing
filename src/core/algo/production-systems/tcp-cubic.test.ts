/**
 * tcp-cubic.test.ts - Independent recurrence, frame shape, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./tcp-cubic";
import type { VisualFrame } from "@/types";

const C = 0.4;
const BETA = 0.7;
const CAP = 48;

/** Independent reference simulation of the CUBIC window recurrence. */
function reference(rounds: number, losses: Set<number>): number[] {
    let window = 10;
    let wMax = 10;
    let k = 0;
    let t = 0;
    const trace: number[] = [];
    for (let rtt = 1; rtt <= rounds; rtt += 1) {
        if (losses.has(rtt)) {
            wMax = window;
            window = BETA * window;
            k = Math.cbrt(((1 - BETA) * wMax) / C);
            t = 0;
        } else {
            t += 1;
            window = C * (t - k) ** 3 + wMax;
        }
        if (window > CAP) window = CAP;
        trace.push(window);
    }
    return trace;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(5);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

describe("TcpCubic", () => {
    it("matches an independent simulation of the cubic recurrence", () => {
        const cases: Array<[number, number[]]> = [
            [40, [12, 30]],
            [20, [5, 6, 7]],
            [30, [15]],
            [12, []],
        ];
        for (const [rounds, losses] of cases) {
            const frames = [...mod.run({ rounds, losses })];
            checkFrames(frames);
            const expected = reference(rounds, new Set(losses));
            const final = frames[frames.length - 1]!;
            const trace = final.meta["trace"] as number[];
            expect(trace.length).toBe(expected.length);
            trace.forEach((value, index) => expect(value).toBeCloseTo(expected[index]!, 9));
        }
    });

    it("drops the window by the decrease factor at each loss", () => {
        const frames = [...mod.run({ rounds: 20, losses: [8] })];
        const lossFrame = frames.find((frame) => frame.meta["loss"] === true)!;
        const before = (lossFrame.meta["wMax"] as number);
        expect(lossFrame.meta["cwnd"]).toBeCloseTo(BETA * before, 9);
    });

    it("is deterministic and covers every pseudocode line", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(second).toEqual(first);
        const covered = new Set(first.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(covered.has(line)).toBe(true);
        }
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
