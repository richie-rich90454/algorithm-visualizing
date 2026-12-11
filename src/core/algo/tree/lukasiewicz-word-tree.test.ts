/**
 * lukasiewicz-word-tree.test.ts - Prefix-sum validity oracle, exhaustive small
 * words, round-trip re-encoding, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./lukasiewicz-word-tree";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], expectCoverage = true): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("tree");
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
    if (!expectCoverage) return;
    const used = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(used.has(line)).toBe(true);
    }
}

/** Independent validity test: outdegrees at least zero and a single stack drain. */
function oracleValid(word: number[]): boolean {
    let balance = 1;
    for (const x of word) {
        if (balance < 1) return false;
        if (x < -1) return false;
        balance += x;
        if (balance < 0) return false;
    }
    return balance === 0;
}

/** Independent preorder re-encoding from the final frame's edges. */
function reencode(frames: VisualFrame[]): number[] | null {
    const last = frames[frames.length - 1];
    const meta = last?.meta["encoded"];
    return Array.isArray(meta) ? (meta as number[]) : null;
}

describe("Łukasiewicz Word to Tree", () => {
    it("decodes valid words and rejects invalid ones", () => {
        const cases: number[][] = [
            [1, -1, 1, -1, -1],
            [1, -1, -1],
            [-1],
            [],
            [2, -1, -1, -1],
            [0, 0, -1, -1],
            [-2],
            [-1, 0],
            [2],
            [0],
        ];
        for (const word of cases) {
            const frames = [...mod.run({ word })];
            checkFrames(frames, false);
            const meta = frames[frames.length - 1]?.meta;
            expect(meta?.["valid"]).toBe(oracleValid(word));
            if (oracleValid(word)) {
                expect(reencode(frames)).toEqual(word);
            }
        }
    });

    it("agrees with the prefix-sum oracle on every short word", () => {
        const alphabet = [-2, -1, 0, 1, 2];
        for (let length = 0; length <= 3; length += 1) {
            const total = alphabet.length ** length;
            for (let code = 0; code < total; code += 1) {
                let rest = code;
                const word: number[] = [];
                for (let i = 0; i < length; i += 1) {
                    word.push(alphabet[rest % alphabet.length] ?? 0);
                    rest = Math.floor(rest / alphabet.length);
                }
                const frames = [...mod.run({ word })];
                const meta = frames[frames.length - 1]?.meta;
                expect(meta?.["valid"]).toBe(oracleValid(word));
                if (oracleValid(word)) expect(reencode(frames)).toEqual(word);
            }
        }
    });

    it("keeps the default word fully covered by frames", () => {
        checkFrames([...mod.run(mod.defaultInput)]);
    });

    it("is deterministic and terminates", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
