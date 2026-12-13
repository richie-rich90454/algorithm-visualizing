/**
 * bridge-single-suit-dp.test.ts - An independent no-memo minimax oracle, plus
 * frame shape, line coverage, termination, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./bridge-single-suit-dp";

const RANKS = "23456789TJQKA";

function parse(text: string): number[] {
    return [...text].map((ch) => RANKS.indexOf(ch) + 2);
}

function frames(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Plain minimax with no memoization, written independently of the module. */
function oracle(hands: number[][], leader: number): number {
    const play = (state: number[][], trickLeader: number, trick: number[]): number => {
        if (trick.length === 0 && state.every((hand) => hand.length === 0)) return 0;
        if (trick.length === 4) {
            let bestRank = -1;
            let winner = trickLeader;
            trick.forEach((rank, index) => {
                if (rank > bestRank) {
                    bestRank = rank;
                    winner = (trickLeader + index) % 4;
                }
            });
            return (winner === 0 || winner === 2 ? 1 : 0) + play(state, winner, []);
        }
        const player = (trickLeader + trick.length) % 4;
        const values = (state[player] ?? []).map((card) => {
            const next = state.map((hand, index) =>
                index === player ? hand.filter((rank) => rank !== card) : [...hand],
            );
            return play(next, trickLeader, [...trick, card]);
        });
        return player === 0 || player === 2 ? Math.max(...values) : Math.min(...values);
    };
    return play(
        hands.map((hand) => [...hand]),
        leader,
        [],
    );
}

describe("Bridge Single-Suit Ending", () => {
    it("matches the independent minimax oracle on several deals", () => {
        const deals = [
            { north: "A73", east: "KJ6", south: "Q95", west: "T84" },
            { north: "AKQ", east: "JT9", south: "876", west: "543" },
            { north: "234", east: "567", south: "89T", west: "JQK" },
            { north: "A2", east: "K3", south: "Q4", west: "J5" },
        ];
        for (const deal of deals) {
            const hands = [parse(deal.north), parse(deal.east), parse(deal.south), parse(deal.west)];
            const last = frames({ hands: deal }).at(-1);
            expect(Number(last?.meta.tricksNS)).toBe(oracle(hands, 0));
        }
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const all = frames();
        const codeLines = mod.pseudocode ?? [];
        expect(codeLines.length).toBeGreaterThanOrEqual(5);
        expect(codeLines.length).toBeLessThanOrEqual(12);
        const used = new Set<number>();
        all.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.meta).toBeTypeOf("object");
            expect(frame.codeLineNumber).toBeDefined();
            if (frame.codeLineNumber !== undefined) {
                expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
                expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
                expect(frame.codeLineNumber).toBeLessThan(codeLines.length);
                used.add(frame.codeLineNumber);
            }
        });
        expect(used.size).toBe(codeLines.length);
    });

    it("terminates and is deterministic", () => {
        const first = frames();
        const second = frames();
        expect(first.length).toBeLessThan(500);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
