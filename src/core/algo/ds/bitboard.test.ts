/**
 * bitboard.test.ts – Oracle checks for the bitboard.
 *
 * The oracle is a plain nested loop over the 8x8 grid. It knows nothing about
 * bit tricks, so agreement between the two implementations is meaningful.
 */

import { describe, expect, it } from "vitest";
import bitboard from "./bitboard";
import type { VisualFrame } from "@/types";

const SIZE = 8;

const toIndex = (name: string): number => {
    const file = name.charCodeAt(0) - 97;
    const rank = Number(name.slice(1)) - 1;
    return rank * SIZE + file;
};

const toName = (index: number): string =>
    `${String.fromCharCode(97 + (index % SIZE))}${Math.floor(index / SIZE) + 1}`;

const frames = (input: unknown = bitboard.defaultInput): VisualFrame[] => [
    ...bitboard.run(input),
];

const frameWith = (list: VisualFrame[], operation: string): VisualFrame => {
    const found = list.find((frame) => frame.meta.operation === operation);
    expect(found, `missing frame for ${operation}`).toBeDefined();
    return found as VisualFrame;
};

describe("Bitboard", () => {
    it("yields well-formed frames for the default input", () => {
        const list = frames();
        expect(list.length).toBeGreaterThan(0);
        for (const frame of list) {
            expect(typeof frame.stepNumber).toBe("number");
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(typeof frame.description).toBe("string");
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.entities.length).toBe(64);
            expect(frame.layout).toBe("grid");
            expect(typeof frame.meta).toBe("object");
            expect(typeof frame.codeLineNumber).toBe("number");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(bitboard.pseudocode?.length ?? 0);
        }
    });

    it("references every pseudocode line from at least one frame", () => {
        const used = new Set(frames().map((frame) => frame.codeLineNumber));
        const total = bitboard.pseudocode?.length ?? 0;
        expect(total).toBeGreaterThanOrEqual(5);
        expect(total).toBeLessThanOrEqual(12);
        for (let line = 0; line < total; line += 1) {
            expect(used.has(line), `pseudocode line ${line} is never referenced`).toBe(true);
        }
    });

    it("agrees with the brute-force knight oracle", () => {
        const frame = frameWith(frames(), "knight-attacks");
        const origin = toIndex(String(frame.meta.from));
        const row = Math.floor(origin / SIZE);
        const col = origin % SIZE;
        const expected: string[] = [];
        for (let r = 0; r < SIZE; r += 1) {
            for (let c = 0; c < SIZE; c += 1) {
                const dr = Math.abs(r - row);
                const dc = Math.abs(c - col);
                if ((dr === 1 && dc === 2) || (dr === 2 && dc === 1)) {
                    expected.push(toName(r * SIZE + c));
                }
            }
        }
        expect([...(frame.meta.attacks as string[])].sort()).toEqual(expected.sort());
    });

    it("agrees with the brute-force king oracle", () => {
        const frame = frameWith(frames(), "king-attacks");
        const origin = toIndex(String(frame.meta.from));
        const row = Math.floor(origin / SIZE);
        const col = origin % SIZE;
        const expected: string[] = [];
        for (let r = row - 1; r <= row + 1; r += 1) {
            for (let c = col - 1; c <= col + 1; c += 1) {
                if (r >= 0 && r < SIZE && c >= 0 && c < SIZE && !(r === row && c === col)) {
                    expected.push(toName(r * SIZE + c));
                }
            }
        }
        expect([...(frame.meta.attacks as string[])].sort()).toEqual(expected.sort());
    });

    it("agrees with the brute-force rook oracle, including the blocker", () => {
        const frame = frameWith(frames(), "rook-attacks");
        const origin = toIndex(String(frame.meta.from));
        const blockers = new Set((frame.meta.blockers as string[]).map(toIndex));
        const row = Math.floor(origin / SIZE);
        const col = origin % SIZE;
        const expected: string[] = [];
        for (let r = 0; r < SIZE; r += 1) {
            for (let c = 0; c < SIZE; c += 1) {
                if (r !== row && c !== col) {
                    continue;
                }
                const target = r * SIZE + c;
                if (target === origin) {
                    continue;
                }
                let clear = true;
                const dRow = Math.sign(r - row);
                const dCol = Math.sign(c - col);
                let rr = row + dRow;
                let cc = col + dCol;
                while (rr !== r || cc !== c) {
                    if (blockers.has(rr * SIZE + cc)) {
                        clear = false;
                        break;
                    }
                    rr += dRow;
                    cc += dCol;
                }
                if (clear) {
                    expected.push(toName(target));
                }
            }
        }
        expect([...(frame.meta.attacks as string[])].sort()).toEqual(expected.sort());
    });

    it("shifts every occupied square one rank north without wrapping", () => {
        const frame = frameWith(frames(), "shift-north");
        const pieces = (bitboard.defaultInput as { pieces: Record<string, string> }).pieces;
        const expected = Object.keys(pieces)
            .map(toIndex)
            .filter((index) => Math.floor(index / SIZE) + 1 < SIZE)
            .map((index) => toName(index + SIZE))
            .sort();
        expect([...(frame.meta.moved as string[])].sort()).toEqual(expected);
    });

    it("counts occupied squares the same way a loop does", () => {
        const frame = frameWith(frames(), "popcount");
        const expected = Object.keys(
            (bitboard.defaultInput as { pieces: Record<string, string> }).pieces,
        ).length;
        expect(frame.meta.occupied).toBe(expected);
    });

    it("is deterministic: two runs produce identical frames", () => {
        const first = JSON.stringify(frames());
        const second = JSON.stringify(frames());
        expect(first).toBe(second);
    });

    it("terminates for an empty board", () => {
        const list = frames({ pieces: {}, blockers: [], origin: "a1" });
        expect(list.length).toBeGreaterThan(0);
        const summary = frameWith(list, "summary");
        expect(summary.meta.occupied).toBe(0);
    });
});
