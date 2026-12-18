/** ledbat-congestion-control.test.ts - Independent window update, bounds, monotone base, frames, termination. */

import { describe, expect, it } from "vitest";
import mod, { simulate } from "./ledbat-congestion-control";
import type { VisualFrame } from "@/types";

interface Input {
    delays: number[];
    target: number;
    gain: number;
    maxWindow: number;
}

/** Independent reference written with an explicit if instead of clamp arithmetic. */
function reference(delays: number[], target: number, gain: number, maxWindow: number): number[] {
    let window = 8;
    let base = delays[0] ?? 0;
    const out: number[] = [];
    for (const delay of delays) {
        if (delay < base) base = delay;
        const queue = delay - base;
        const offset = target - queue;
        window = window + (offset * gain) / window;
        if (window > maxWindow) window = maxWindow;
        if (window < 2) window = 2;
        out.push(window);
    }
    return out;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(1);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(4);
        expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
        expect(frame.entities.every((e) => Number(e.value) >= 0)).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("LEDBAT Congestion Control", () => {
    it("matches an independent window-update reference", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const expected = reference(input.delays, input.target, input.gain, input.maxWindow);
        const actual = frames
            .filter((frame) => frame.codeLineNumber === 4 && frame.meta["done"] !== true)
            .map((frame) => frame.meta["cwnd"]);
        expect(actual).toEqual(expected);
        expect(simulate(input.delays, input.target, input.gain, input.maxWindow).cwnd).toEqual(
            expected,
        );
    });

    it("keeps the base delay monotone, the queue non-negative, and the window bounded", () => {
        const input = mod.defaultInput as Input;
        const trace = simulate(input.delays, input.target, input.gain, input.maxWindow);
        for (let i = 0; i < input.delays.length; i += 1) {
            expect(trace.queue[i]).toBeGreaterThanOrEqual(0);
            expect(trace.cwnd[i]).toBeGreaterThanOrEqual(2);
            expect(trace.cwnd[i]).toBeLessThanOrEqual(input.maxWindow);
            if (i > 0) expect(trace.base[i]).toBeLessThanOrEqual(trace.base[i - 1]!);
        }
        expect(trace.base[trace.base.length - 1]).toBe(Math.min(...input.delays));
    });

    it("grows the window below the target and shrinks it above", () => {
        const trace = simulate([20, 22, 24, 45, 46], 10, 2, 64);
        expect(trace.offset[0]).toBeGreaterThan(0);
        expect(trace.cwnd[0]).toBeGreaterThan(8);
        expect(trace.offset[3]).toBeLessThan(0);
        expect(trace.cwnd[3]).toBeLessThan(trace.cwnd[2]!);
    });

    it("is deterministic and terminates cleanly", () => {
        expect([...mod.run(mod.defaultInput)]).toEqual([...mod.run(mod.defaultInput)]);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
