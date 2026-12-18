/**
 * bgp-route-flap-damping.test.ts - Independent decay oracle, threshold
 * hysteresis, cap, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod, { decayPenalty, damp, HALF_LIFE_SECONDS, MAX_PENALTY } from "./bgp-route-flap-damping";
import type { VisualFrame } from "@/types";

interface Event {
    time: number;
    type: "up" | "down";
}

const EVENTS = (mod.defaultInput as { events: Event[] }).events;

/** Independent replay using exp(-ln2 * dt / halfLife) rather than pow(0.5). */
function oracle(events: Event[]): Array<{ penalty: number; suppressed: boolean }> {
    const result: Array<{ penalty: number; suppressed: boolean }> = [];
    let penalty = 0;
    let suppressed = false;
    let clock = 0;
    for (const event of events) {
        const time = Math.max(clock, event.time);
        const elapsed = time - clock;
        clock = time;
        penalty *= Math.exp((-Math.LN2 * elapsed) / 900);
        if (suppressed && penalty < 750) suppressed = false;
        penalty = Math.min(12000, penalty + 1000);
        if (penalty >= 2000) suppressed = true;
        result.push({ penalty, suppressed });
    }
    return result;
}

function checkFrames(frames: VisualFrame[], columns: number): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.meta["rows"]).toBe(3);
        expect(frame.meta["cols"]).toBe(columns);
        expect(frame.entities.length).toBe(3 * columns);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("BGP route flap damping", () => {
    it("matches the independent decay oracle for many histories", () => {
        const histories: Event[][] = [EVENTS];
        let seed = 7;
        const next = () => {
            seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
            return seed / 0x100000000;
        };
        for (let trial = 0; trial < 20; trial += 1) {
            const length = 3 + Math.floor(next() * 8);
            const events: Event[] = [];
            let time = 0;
            for (let i = 0; i < length; i += 1) {
                time += Math.floor(next() * 1200);
                events.push({ time, type: next() < 0.5 ? "up" : "down" });
            }
            histories.push(events);
        }
        for (const events of histories) {
            const expected = oracle(events);
            const actual = damp(events);
            expect(actual.length).toBe(expected.length);
            actual.forEach((record, index) => {
                expect(record.penalty).toBeCloseTo(expected[index]!.penalty, 9);
                expect(record.suppressed).toBe(expected[index]!.suppressed);
            });
        }
    });

    it("halves the penalty after one half-life and caps under rapid flaps", () => {
        expect(decayPenalty(4000, HALF_LIFE_SECONDS)).toBeCloseTo(2000, 9);
        expect(decayPenalty(4000, 2 * HALF_LIFE_SECONDS)).toBeCloseTo(1000, 9);
        expect(decayPenalty(4000, 0)).toBe(4000);
        const rapid: Event[] = Array.from({ length: 40 }, (_, index) => ({
            time: index,
            type: index % 2 ? "down" : "up",
        }));
        const records = damp(rapid);
        expect(Math.max(...records.map((record) => record.penalty))).toBeLessThanOrEqual(
            MAX_PENALTY,
        );
        expect(records[records.length - 1]!.penalty).toBe(MAX_PENALTY);
    });

    it("exhibits hysteresis: suppress and reuse happen at different levels", () => {
        const records = damp(EVENTS);
        const suppressed = records.filter((record) => record.suppressed);
        expect(suppressed.length).toBeGreaterThan(0);
        const firstSuppressed = records.findIndex((record) => record.suppressed);
        const firstReused = records.findIndex(
            (record, index) => index > firstSuppressed && record.action === "reuse",
        );
        expect(firstReused).toBeGreaterThan(firstSuppressed);
        expect(records[firstReused]!.suppressed).toBe(records[firstReused]!.penalty >= 2000);
    });

    it("keeps the record frames consistent and references every pseudocode line", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames, EVENTS.length);
        const recordFrames = frames.filter((frame) => frame.codeLineNumber === 4);
        expect(recordFrames.length).toBe(EVENTS.length);
        const expected = oracle(EVENTS);
        recordFrames.forEach((frame, index) => {
            expect(Number(frame.meta["penalty"])).toBeCloseTo(expected[index]!.penalty, 9);
            expect(Boolean(frame.meta["suppressed"])).toBe(expected[index]!.suppressed);
        });
        const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
        expect([...referenced].sort()).toEqual((mod.pseudocode ?? []).map((_, index) => index));
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(JSON.stringify(frames));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
