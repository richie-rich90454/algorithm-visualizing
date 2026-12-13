import { describe, expect, it } from "vitest";
import mod from "./cribbage-pegging-dp";

interface OracleState {
    total: number;
    a: number[];
    b: number[];
    turn: 0 | 1;
    history: number[];
    last: number;
}

function oraclePoints(history: number[], total: number, rank: number): number {
    let points = 0;
    if (total === 15 || total === 31) points += 2;
    let same = 1;
    for (let i = history.length - 1; i >= 0 && history[i] === rank; i -= 1) same += 1;
    if (same === 2) points += 2;
    else if (same === 3) points += 6;
    else if (same >= 4) points += 12;
    const seq = [...history, rank];
    for (let len = seq.length; len >= 3; len -= 1) {
        const suffix = seq.slice(seq.length - len);
        if (new Set(suffix).size === len && Math.max(...suffix) - Math.min(...suffix) === len - 1) {
            points += len;
            break;
        }
    }
    return points;
}

function oracle(state: OracleState): number {
    if (state.a.length === 0 && state.b.length === 0) {
        return state.total > 0 && state.last >= 0 ? (state.last === 0 ? 1 : -1) : 0;
    }
    const hand = state.turn === 0 ? state.a : state.b;
    const other = state.turn === 0 ? state.b : state.a;
    const legal = hand.map((_rank, index) => index).filter((index) => state.total + Math.min(hand[index] ?? 0, 10) <= 31);
    let best = state.turn === 0 ? Number.NEGATIVE_INFINITY : Number.POSITIVE_INFINITY;
    if (legal.length > 0) {
        for (const index of legal) {
            const rank = hand[index] ?? 0;
            const newTotal = state.total + Math.min(rank, 10);
            const points = oraclePoints(state.history, newTotal, rank);
            const nextHand = hand.filter((_value, position) => position !== index);
            const next: OracleState = {
                total: newTotal === 31 ? 0 : newTotal,
                a: state.turn === 0 ? nextHand : state.a,
                b: state.turn === 1 ? nextHand : state.b,
                turn: (1 - state.turn) as 0 | 1,
                history: newTotal === 31 ? [] : [...state.history, rank],
                last: newTotal === 31 ? -1 : state.turn,
            };
            const signed = state.turn === 0 ? points : -points;
            const value = signed + oracle(next);
            best = state.turn === 0 ? Math.max(best, value) : Math.min(best, value);
        }
    } else if (other.some((rank) => state.total + Math.min(rank, 10) <= 31)) {
        best = oracle({ ...state, turn: (1 - state.turn) as 0 | 1 });
    } else {
        const points = state.total > 0 && state.last >= 0 ? 1 : 0;
        const signed = state.last === 0 ? points : -points;
        const nextTurn = (state.last >= 0 ? 1 - state.last : state.turn) as 0 | 1;
        best = signed + oracle({ total: 0, a: state.a, b: state.b, turn: nextTurn, history: [], last: -1 });
    }
    return best;
}

function answerFor(hand: number[], opponent: number[]): number {
    const frames = [...mod.run({ hand, opponent })];
    const last = frames[frames.length - 1];
    return Number(last?.meta.answer ?? Number.NaN);
}

describe("CribbagePeggingDp", () => {
    it("matches a brute-force minimax oracle on small hands", () => {
        const cases: Array<[number[], number[]]> = [
            [[5], [5]],
            [[10], [5]],
            [[1], [1]],
            [[2, 9], [10, 1]],
            [[5, 10], [5, 10]],
            [[3, 4], [5, 6]],
            [[6, 6], [6, 6]],
            [[1, 2], [3, 4]],
        ];
        for (const [hand, opponent] of cases) {
            const expected = oracle({ total: 0, a: hand, b: opponent, turn: 0, history: [], last: -1 });
            expect(answerFor(hand, opponent)).toBe(expected);
        }
    });

    it("scores a pair plus the last card for the second player", () => {
        expect(answerFor([5], [5])).toBe(-3);
    });

    it("emits well-formed frames with in-range pseudocode lines", () => {
        const lineCount = mod.pseudocode?.length ?? 0;
        expect(lineCount).toBeGreaterThanOrEqual(5);
        expect(lineCount).toBeLessThanOrEqual(12);
        for (const frame of mod.run(mod.defaultInput)) {
            expect(frame.layout).toBe("grid");
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber ?? -1).toBeLessThan(lineCount);
        }
    });

    it("references every pseudocode line on the default input", () => {
        const seen = new Set<number>();
        for (const frame of mod.run(mod.defaultInput)) {
            seen.add(frame.codeLineNumber ?? -1);
        }
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(seen.has(line)).toBe(true);
        }
    });

    it("is deterministic and terminates", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        expect(first.length).toBeGreaterThan(0);
    });
});
