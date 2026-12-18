/**
 * byte-pair-encoding-tokenization.test.ts – Independent BPE oracle plus frame shape.
 */

import { describe, expect, it } from "vitest";
import mod from "./byte-pair-encoding-tokenization";

/** Independent BPE: two rounds of most-frequent-pair merging, first maximum wins. */
function oracle(text: string): { tokens: string[]; merges: string[] } {
    let tokens = text.split("");
    const merges: string[] = [];
    for (let round = 0; round < 2; round += 1) {
        const counts = new Map<string, number>();
        for (let i = 0; i + 1 < tokens.length; i += 1) {
            const pair = `${tokens[i]}+${tokens[i + 1]}`;
            counts.set(pair, (counts.get(pair) ?? 0) + 1);
        }
        let best = "";
        let bestCount = 0;
        for (const [pair, count] of counts) {
            if (count > bestCount) {
                best = pair;
                bestCount = count;
            }
        }
        if (best === "") break;
        merges.push(best);
        const [left, right] = best.split("+");
        const merged: string[] = [];
        for (let i = 0; i < tokens.length; i += 1) {
            if (tokens[i] === left && tokens[i + 1] === right) {
                merged.push(`${left}${right}`);
                i += 1;
            } else {
                merged.push(tokens[i] as string);
            }
        }
        tokens = merged;
    }
    return { tokens, merges };
}

describe("BPE Tokenization", () => {
    it("yields at least one frame", () => {
        const g = mod.run(mod.defaultInput);
        const f = g.next();
        expect(f.done).toBe(false);
        expect(Array.isArray((f.value as unknown as { entities: unknown }).entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const g = mod.run(mod.defaultInput);
        let n = 0;
        for (const fr of g) {
            expect(fr.entities.length).toBeGreaterThan(0);
            n += 1;
        }
        expect(n).toBeGreaterThan(0);
    });

    it("matches an independent two-round merge on several texts", () => {
        for (const text of ["aaabdaaabac", "ababab", "abcabc", "aaaa"]) {
            const frames = [...mod.run({ text })];
            const last = frames[frames.length - 1]!;
            const expected = oracle(text);
            expect(last.meta["toks"]).toEqual(expected.tokens);
            expect(last.meta["merges"]).toEqual(expected.merges);
            expect((last.meta["toks"] as string[]).join("")).toBe(text);
        }
    });
});
