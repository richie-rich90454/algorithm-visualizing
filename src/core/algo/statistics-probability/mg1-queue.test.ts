/** mg1-queue.test.ts - Independent queue recursion and Pollaczek-Khinchine checks. */

import { describe, expect, it } from "vitest";
import mod from "./mg1-queue";
import type { VisualFrame } from "@/types";

interface Input {
    arrivalRate: number;
    serviceMean: number;
    customers: number;
    seed: number;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("M/G/1 Queue", () => {
    it("respects the FIFO recursion for every customer", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const services = frames[0]!.meta["services"] as number[];
        const last = [...frames].reverse().find((f) => f.codeLineNumber === 6)!.meta;
        const arrivals = last["arrivals"] as number[];
        const starts = last["starts"] as number[];
        const waits = last["waits"] as number[];
        const departures = last["departures"] as number[];
        let serverFree = 0;
        for (let i = 0; i < input.customers; i += 1) {
            expect(starts[i]).toBeCloseTo(Math.max(arrivals[i]!, serverFree), 12);
            expect(waits[i]).toBeCloseTo(starts[i]! - arrivals[i]!, 12);
            expect(departures[i]).toBeCloseTo(starts[i]! + services[i]!, 12);
            serverFree = departures[i]!;
        }
    });

    it("matches the Pollaczek-Khinchine prediction from the recorded moments", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        const services = frames[0]!.meta["services"] as number[];
        const meanS = services.reduce((a, b) => a + b, 0) / services.length;
        const meanS2 = services.reduce((a, b) => a + b * b, 0) / services.length;
        const rho = input.arrivalRate * meanS;
        const final = frames[frames.length - 1]!.meta;
        expect(Number(final["rho"])).toBeCloseTo(rho, 12);
        expect(Number(final["theoretical"])).toBeCloseTo((input.arrivalRate * meanS2) / (2 * (1 - rho)), 12);
        const waits = final["waits"] as number[];
        expect(Number(final["empirical"])).toBeCloseTo(waits.reduce((a, b) => a + b, 0) / waits.length, 12);
        expect(Number(final["empirical"])).toBeGreaterThanOrEqual(0);
    });

    it("stops cleanly when the queue is unstable", () => {
        const frames = [...mod.run({ arrivalRate: 5, serviceMean: 0.8, customers: 6, seed: 7 })];
        checkFrames(frames);
        const final = frames[frames.length - 1]!.meta;
        expect(Number(final["rho"])).toBeGreaterThanOrEqual(1);
        expect(final["done"]).toBe(true);
    });

    it("references every pseudocode line", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const seen = new Set(frames.map((f) => f.codeLineNumber));
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(seen.has(i)).toBe(true);
    });

    it("is deterministic for a fixed seed", () => {
        const a = [...mod.run(mod.defaultInput)].map((f) => [f.description, f.meta]);
        const b = [...mod.run(mod.defaultInput)].map((f) => [f.description, f.meta]);
        expect(a).toEqual(b);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
