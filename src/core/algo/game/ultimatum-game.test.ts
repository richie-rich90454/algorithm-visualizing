/**
 * ultimatum-game.test.ts - Brute-force payoff oracle, equilibrium properties,
 * frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./ultimatum-game";
import type { VisualFrame } from "@/types";

interface Input {
    pot: number;
    threshold: number;
}

function checkFrames(frames: VisualFrame[], pot: number): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(pot + 1);
        expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

describe("UltimatumGame", () => {
    it("matches a brute-force payoff table", () => {
        const cases: Input[] = [
            { pot: 10, threshold: 4 },
            { pot: 7, threshold: 0 },
            { pot: 5, threshold: 9 },
            { pot: 12, threshold: 6 },
        ];
        for (const input of cases) {
            const frames = [...mod.run(input)];
            checkFrames(frames, input.pot);
            const finalMeta = frames[frames.length - 1]?.meta;
            const accepted = Array.from(
                { length: input.pot + 1 },
                (_v, offer) => offer >= input.threshold,
            );
            const proposer = accepted.map((take, offer) => (take ? input.pot - offer : 0));
            const responder = accepted.map((take, offer) => (take ? offer : 0));
            expect(finalMeta?.["accepted"]).toEqual(accepted);
            expect(finalMeta?.["proposer"]).toEqual(proposer);
            expect(finalMeta?.["responder"]).toEqual(responder);

            let bestOffer = -1;
            let bestPayoff = 0;
            for (let offer = 0; offer <= input.pot; offer += 1) {
                if (accepted[offer] && (proposer[offer] ?? 0) > bestPayoff) {
                    bestOffer = offer;
                    bestPayoff = proposer[offer] ?? 0;
                }
            }
            expect(finalMeta?.["bestOffer"]).toBe(bestOffer);
            expect(finalMeta?.["bestPayoff"]).toBe(bestPayoff);
            if (bestOffer >= 0) {
                for (let offer = 0; offer <= input.pot; offer += 1) {
                    if (accepted[offer])
                        expect(proposer[offer] ?? 0).toBeLessThanOrEqual(bestPayoff);
                }
            }
        }
    });

    it("is subgame perfect for the responder's decisions", () => {
        const input: Input = { pot: 9, threshold: 3 };
        const frames = [...mod.run(input)];
        const meta = frames[frames.length - 1]?.meta;
        const accepted = meta?.["accepted"] as boolean[];
        accepted.forEach((take, offer) => {
            expect(take).toBe(offer >= input.threshold);
        });
    });

    it("is deterministic across repeated runs", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(first.length).toBe(second.length);
        expect(first.map((frame) => frame.description)).toEqual(
            second.map((frame) => frame.description),
        );
        expect(first[first.length - 1]?.meta["bestOffer"]).toBe(
            second[second.length - 1]?.meta["bestOffer"],
        );
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
