/**
 * sleeping-barber.test.ts - Independent shop simulation, conservation
 * properties, frame shape, line coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./sleeping-barber";
import type { VisualFrame } from "@/types";

interface Shop {
    chairs: number;
    arrivals: number[];
    cutTicks: number;
}

/** Re-simulate the shop with a plain queue and a countdown timer. */
function reference(shop: Shop): { served: number; turnedAway: number; peak: number } {
    const queue: number[] = [];
    let timer = 0;
    let served = 0;
    let turnedAway = 0;
    let peak = 0;
    for (const customer of shop.arrivals) {
        if (timer > 0) {
            timer -= 1;
            if (timer === 0) {
                served += 1;
            }
        }
        if (queue.length < shop.chairs) {
            queue.push(customer);
        } else {
            turnedAway += 1;
        }
        if (timer === 0 && queue.length > 0) {
            queue.shift();
            timer = shop.cutTicks;
        }
        peak = Math.max(peak, queue.length);
    }
    while (timer > 0 || queue.length > 0) {
        if (timer > 0) {
            timer -= 1;
            if (timer === 0) {
                served += 1;
            }
        }
        if (timer === 0 && queue.length > 0) {
            queue.shift();
            timer = shop.cutTicks;
        }
    }
    return { served, turnedAway, peak };
}

function checkFrames(frames: VisualFrame[], chairs: number): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(chairs + 1);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(5);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta["rows"]).toBe(2);
        expect(frame.meta["cols"]).toBe(chairs + 1);
        expect((frame.meta["waiting"] as number[]).length).toBeLessThanOrEqual(chairs);
    });
}

describe("Sleeping Barber", () => {
    const shops: Shop[] = [
        { chairs: 2, arrivals: [1, 2, 3, 4, 5, 6, 7, 8], cutTicks: 2 },
        { chairs: 1, arrivals: [1, 2, 3, 4, 5], cutTicks: 3 },
        { chairs: 0, arrivals: [1, 2, 3], cutTicks: 1 },
    ];

    it("matches an independent shop simulation", () => {
        for (const shop of shops) {
            const frames = [...mod.run(shop)];
            checkFrames(frames, shop.chairs);
            const final = frames[frames.length - 1]?.meta;
            const expected = reference(shop);
            expect(final?.["served"]).toBe(expected.served);
            expect(final?.["turnedAway"]).toBe(expected.turnedAway);
            expect(final?.["waiting"]).toEqual([]);
            const peak = Math.max(...frames.map((frame) => (frame.meta["waiting"] as number[]).length));
            expect(peak).toBe(expected.peak);
        }
    });

    it("conserves every arrival as served or turned away", () => {
        for (const shop of shops) {
            const frames = [...mod.run(shop)];
            const final = frames[frames.length - 1]?.meta;
            expect(Number(final?.["served"]) + Number(final?.["turnedAway"])).toBe(shop.arrivals.length);
        }
    });

    it("references every pseudocode line at least once", () => {
        const frames = [...mod.run(shops[0])];
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic", () => {
        const first = [...mod.run(shops[1])];
        const second = [...mod.run(shops[1])];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(2);
        expect(generator.next().done).toBe(true);
    });
});
