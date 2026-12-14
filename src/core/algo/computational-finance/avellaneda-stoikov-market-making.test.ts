/**
 * avellaneda-stoikov-market-making.test.ts - Independent quoting and inventory
 * oracle, quotation invariants, frame shape, line coverage, determinism, and
 * termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./avellaneda-stoikov-market-making";
import type { VisualFrame } from "@/types";

interface Input {
    mids: number[];
    sigma: number;
    horizon: number;
    gamma: number;
    kappa: number;
    initialInventory: number;
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Independent reimplementation with a different loop structure. */
function oracle(input: Input): {
    bid: number[];
    ask: number[];
    inventory: number;
    cash: number;
    pnl: number;
} {
    const { mids, sigma, horizon, gamma, kappa } = input;
    const steps = mids.length - 1;
    let q = input.initialInventory;
    let cash = 0;
    const bid: number[] = [];
    const ask: number[] = [];
    for (let t = 0; t < steps; t += 1) {
        const remaining = horizon * ((steps - t) / steps);
        const variance = gamma * sigma * sigma * remaining;
        const center = (mids[t] as number) - q * variance;
        const half = 0.5 * (variance + (2 / gamma) * Math.log1p(gamma / kappa));
        const b = center - half;
        const a = center + half;
        bid.push(b);
        ask.push(a);
        const next = mids[t + 1] as number;
        if (next >= a) {
            q -= 1;
            cash += a;
        } else if (next <= b) {
            q += 1;
            cash -= b;
        }
    }
    return { bid, ask, inventory: q, cash, pnl: cash + q * (mids[mids.length - 1] as number) };
}

describe("Avellaneda-Stoikov Market Making", () => {
    const input = mod.defaultInput as Input;

    it("matches the independent quoting and inventory oracle", () => {
        const expected = oracle(input);
        const last = collect(input).at(-1)!;
        const bids = last.meta["bid"] as number[];
        const asks = last.meta["ask"] as number[];
        expected.bid.forEach((value, index) => expect(bids[index]).toBeCloseTo(value, 6));
        expected.ask.forEach((value, index) => expect(asks[index]).toBeCloseTo(value, 6));
        expect(last.meta["finalInventory"]).toBe(expected.inventory);
        expect(last.meta["pnl"] as number).toBeCloseTo(expected.pnl, 6);
        expect(last.meta["cash"] as number).toBeCloseTo(expected.cash, 6);
    });

    it("keeps the bid below the reservation price below the ask", () => {
        const last = collect(input).at(-1)!;
        const bids = last.meta["bid"] as number[];
        const asks = last.meta["ask"] as number[];
        const reservations = last.meta["reservation"] as number[];
        const spreads = last.meta["spread"] as number[];
        reservations.forEach((r, index) => {
            expect(bids[index]!).toBeLessThan(r);
            expect(r).toBeLessThan(asks[index]!);
            expect(spreads[index]!).toBeGreaterThan(0);
            expect(spreads[index]!).toBeCloseTo(asks[index]! - bids[index]!, 6);
        });
    });

    it("tilts the reservation price against the inventory", () => {
        const long = collect({ ...input, initialInventory: 3 }).at(-1)!;
        const reservations = long.meta["reservation"] as number[];
        expect(reservations[0]!).toBeLessThan(input.mids[0]!);
        const short = collect({ ...input, initialInventory: -3 }).at(-1)!;
        expect((short.meta["reservation"] as number[])[0]!).toBeGreaterThan(input.mids[0]!);
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const frames = collect(input);
        const lines = mod.pseudocode ?? [];
        const seen = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("array");
            expect(frame.entities).toHaveLength(input.mids.length - 1);
            expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
            expect(frame.edges).toEqual([]);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            seen.add(frame.codeLineNumber ?? -1);
        });
        expect([...seen].sort((a, b) => a - b)).toEqual([...Array(lines.length).keys()]);
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(collect(input))).toBe(JSON.stringify(collect(input)));
        const generator = mod.run(input);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
