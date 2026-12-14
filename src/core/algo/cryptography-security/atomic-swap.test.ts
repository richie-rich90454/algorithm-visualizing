/**
 * atomic-swap.test.ts - Reference state machine, invariants, frame shape, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./atomic-swap";
import type { VisualFrame } from "@/types";

interface Input {
    secret: number;
    timeoutA: number;
    timeoutB: number;
    schedule: string[];
}

interface Outcome {
    aClaimed: boolean;
    bClaimed: boolean;
    aRefunded: boolean;
    bRefunded: boolean;
    revealed: boolean;
}

/** Independent protocol state machine written as a plain record of flags. */
function reference(input: Input): Outcome {
    const a = { locked: false, claimed: false, refunded: false };
    const b = { locked: false, claimed: false, refunded: false };
    let revealed = false;
    input.schedule.forEach((event, index) => {
        const time = index + 1;
        switch (event) {
            case "lock-a":
                a.locked = true;
                break;
            case "lock-b":
                b.locked = true;
                break;
            case "claim-b":
                if (b.locked && !b.claimed && !b.refunded && time < input.timeoutB) {
                    b.claimed = true;
                    revealed = true;
                }
                break;
            case "claim-a":
                if (a.locked && !a.claimed && !a.refunded && time < input.timeoutA && revealed) {
                    a.claimed = true;
                }
                break;
            case "refund-a":
                if (a.locked && !a.claimed && !a.refunded && time >= input.timeoutA) {
                    a.refunded = true;
                }
                break;
            case "refund-b":
                if (b.locked && !b.claimed && !b.refunded && time >= input.timeoutB) {
                    b.refunded = true;
                }
                break;
            default:
                break;
        }
    });
    return {
        aClaimed: a.claimed,
        bClaimed: b.claimed,
        aRefunded: a.refunded,
        bRefunded: b.refunded,
        revealed,
    };
}

function permutations<T>(items: T[]): T[][] {
    if (items.length <= 1) return [items];
    const result: T[][] = [];
    items.forEach((item, index) => {
        const rest = [...items.slice(0, index), ...items.slice(index + 1)];
        for (const tail of permutations(rest)) {
            result.push([item, ...tail]);
        }
    });
    return result;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.meta["rows"]).toBe(3);
        expect(frame.meta["cols"]).toBe(5);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Atomic swap", () => {
    it("matches the reference state machine across every ordering of the core events", () => {
        const base: Input = { secret: 7, timeoutA: 6, timeoutB: 4, schedule: [] };
        for (const schedule of permutations(["lock-a", "lock-b", "claim-b", "claim-a", "refund-b"])) {
            const input = { ...base, schedule };
            const frames = [...mod.run(input)];
            checkFrames(frames);
            const final = frames[frames.length - 1]?.meta;
            const expected = reference(input);
            expect(Boolean(final?.["aClaimed"])).toBe(expected.aClaimed);
            expect(Boolean(final?.["bClaimed"])).toBe(expected.bClaimed);
            expect(Boolean(final?.["aRefunded"])).toBe(expected.aRefunded);
            expect(Boolean(final?.["bRefunded"])).toBe(expected.bRefunded);
            expect(Boolean(final?.["revealed"])).toBe(expected.revealed);
            expect(Number(final?.["claimed"])).toBe(
                (expected.aClaimed ? 1 : 0) + (expected.bClaimed ? 1 : 0),
            );
            expect(expected.aClaimed && expected.aRefunded).toBe(false);
            expect(expected.bClaimed && expected.bRefunded).toBe(false);
            if (expected.aClaimed || expected.bClaimed) {
                expect(expected.revealed).toBe(true);
            }
        }
    });

    it("never accepts a wrong secret", () => {
        const frames = [
            ...mod.run({
                secret: 42,
                timeoutA: 20,
                timeoutB: 10,
                schedule: ["lock-a", "lock-b", "claim-b-wrong", "claim-a"],
            }),
        ];
        checkFrames(frames);
        const final = frames[frames.length - 1]?.meta;
        expect(final?.["bClaimed"]).toBe(0);
        expect(final?.["aClaimed"]).toBe(0);
        expect(final?.["revealed"]).toBe(0);
    });

    it("refunds both legs when the secret is never revealed", () => {
        const frames = [
            ...mod.run({ secret: 9, timeoutA: 3, timeoutB: 2, schedule: ["lock-a", "lock-b", "refund-b", "refund-a"] }),
        ];
        checkFrames(frames);
        const final = frames[frames.length - 1]?.meta;
        expect(final?.["aRefunded"]).toBe(1);
        expect(final?.["bRefunded"]).toBe(1);
        expect(final?.["claimed"]).toBe(0);
    });

    it("references every pseudocode line on the default input", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic and terminates", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
