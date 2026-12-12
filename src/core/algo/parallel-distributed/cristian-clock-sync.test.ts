/**
 * cristian-clock-sync.test.ts - Independent offset arithmetic, error-bound
 * property, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./cristian-clock-sync";
import type { VisualFrame } from "@/types";

interface Exchange {
    t0: number;
    server: number;
    t1: number;
}

function checkFrames(frames: VisualFrame[], rows: number): void {
    expect(frames.length).toBeGreaterThan(3);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.meta["rows"]).toBe(rows);
        expect(frame.meta["cols"]).toBe(7);
        expect(frame.entities.length).toBe(rows * 7);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("CristianClockSync", () => {
    it("matches an independent midpoint computation and stays inside the delay window", () => {
        const cases: Array<{ clock?: number; exchanges: Exchange[] }> = [
            mod.defaultInput as { clock: number; exchanges: Exchange[] },
            { exchanges: [{ t0: 0, server: 100, t1: 40 }] },
            {
                exchanges: [
                    { t0: 10, server: 50, t1: 11 },
                    { t0: 20, server: 80, t1: 40 },
                ],
            },
        ];
        for (const testCase of cases) {
            const frames = [...mod.run(testCase)];
            checkFrames(frames, testCase.exchanges.length);
            const last = testCase.exchanges[testCase.exchanges.length - 1]!;
            const rtt = last.t1 - last.t0;
            const estimate = last.server + rtt / 2;
            const offset = estimate - last.t1;
            const final = frames[frames.length - 1]!;
            expect(Number(final.meta["clock"])).toBeCloseTo(last.t1 + offset, 9);
            expect(Number(final.meta["bound"])).toBeCloseTo(rtt / 2, 9);
            expect(estimate).toBeGreaterThanOrEqual(last.server);
            expect(estimate).toBeLessThanOrEqual(last.server + rtt);
        }
    });

    it("never reports a negative round trip and keeps the estimate inside the delay window", () => {
        const frames = [...mod.run(mod.defaultInput)];
        for (const frame of frames) {
            const rtt = Number(frame.meta["rtt"]);
            const bound = Number(frame.meta["bound"]);
            const estimate = Number(frame.meta["estimate"]);
            const server = Number(frame.meta["server"] ?? 0);
            expect(rtt).toBeGreaterThanOrEqual(0);
            expect(bound).toBeCloseTo(rtt / 2, 12);
            if (rtt > 0) {
                expect(estimate).toBeGreaterThanOrEqual(server);
                expect(estimate).toBeLessThanOrEqual(server + rtt);
            }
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
