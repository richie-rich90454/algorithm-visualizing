/**
 * mental-poker.test.ts - BigInt oracle, commutativity properties, frame shape,
 * determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./mental-poker";
import type { VisualFrame } from "@/types";

interface Input {
    modulus: number;
    phi: number;
    players: { e: number }[];
    deck: number[];
    shuffles: number[][];
    deal: number;
}

function pow(base: number, exponent: number, modulus: number): number {
    let result = 1n;
    let factor = BigInt(base) % BigInt(modulus);
    let power = BigInt(exponent);
    const mod = BigInt(modulus);
    while (power > 0n) {
        if (power % 2n === 1n) result = (result * factor) % mod;
        factor = (factor * factor) % mod;
        power /= 2n;
    }
    return Number(result);
}

function inverse(a: number, m: number): number {
    for (let candidate = 1; candidate < m; candidate += 1) {
        if ((a * candidate) % m === 1) return candidate;
    }
    return -1;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(typeof frame.meta["modulus"]).toBe("number");
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

describe("MentalPoker", () => {
    it("deals a card from the deck and peels in any order", () => {
        const cases: Input[] = [
            {
                modulus: 3233,
                phi: 3120,
                players: [{ e: 17 }, { e: 7 }],
                deck: [2, 3, 4, 5, 6, 7, 8, 9],
                shuffles: [
                    [3, 0, 5, 1, 7, 2, 6, 4],
                    [2, 5, 0, 6, 1, 7, 3, 4],
                ],
                deal: 1,
            },
            { modulus: 3233, phi: 3120, players: [{ e: 17 }], deck: [5], shuffles: [[0]], deal: 1 },
            {
                modulus: 3233,
                phi: 3120,
                players: [{ e: 17 }, { e: 7 }, { e: 19 }],
                deck: [3, 11, 21, 30],
                shuffles: [
                    [2, 0, 3, 1],
                    [1, 3, 0, 2],
                    [3, 2, 1, 0],
                ],
                deal: 1,
            },
        ];
        for (const input of cases) {
            const frames = [...mod.run(input)];
            checkFrames(frames);
            const finalMeta = frames[frames.length - 1]?.meta;
            const table = finalMeta?.["table"] as number;
            expect(input.deck).toContain(table);
            expect(finalMeta?.["valid"]).toBe(true);

            const encrypted = finalMeta?.["encrypted"] as number[];
            const card = encrypted[0] ?? 0;
            const forwards = input.players.reduce(
                (value, player) => pow(value, inverse(player.e, input.phi), input.modulus),
                card,
            );
            const backwards = [...input.players].reverse().reduce(
                (value, player) => pow(value, inverse(player.e, input.phi), input.modulus),
                card,
            );
            expect(forwards).toBe(table);
            expect(backwards).toBe(table);
            expect(table).not.toBe(card);
        }
    });

    it("keeps the deck a permutation of the encrypted originals", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const finalMeta = frames[frames.length - 1]?.meta;
        const encrypted = [...((finalMeta?.["encrypted"] as number[]) ?? [])].sort((a, b) => a - b);
        const deck = (finalMeta?.["deck"] as number[]) ?? [];
        const modulus = finalMeta?.["modulus"] as number;
        const phi = finalMeta?.["phi"] as number;
        const expected = deck
            .map((card) => {
                let value = card;
                for (const player of [{ e: 17 }, { e: 7 }]) {
                    value = pow(value, player.e, modulus);
                }
                return value;
            })
            .sort((a, b) => a - b);
        expect(encrypted).toEqual(expected);
        expect(phi).toBe(3120);
    });

    it("is deterministic across repeated runs", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(first.length).toBe(second.length);
        expect(first.map((frame) => frame.description)).toEqual(second.map((frame) => frame.description));
        expect(first[first.length - 1]?.meta["table"]).toBe(second[second.length - 1]?.meta["table"]);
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
