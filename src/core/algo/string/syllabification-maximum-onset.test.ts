/** Exhaustive longest-legal-onset check, frame shape, determinism, and termination for syllabification. */
import { describe, expect, it } from "vitest";
import mod from "./syllabification-maximum-onset";
import type { VisualFrame } from "@/types";

const TWO = new Set([
    "bl", "br", "ch", "cl", "cr", "dr", "dw", "fl", "fr", "gl", "gr", "kl", "kn",
    "kr", "kw", "ph", "pl", "pr", "qu", "sc", "sh", "sk", "sl", "sm", "sn", "sp",
    "sq", "st", "sw", "th", "tr", "tw", "wh", "wr",
]);
const THREE = new Set(["chr", "phr", "sch", "scr", "shr", "spl", "spr", "squ", "str", "thr"]);

/** Independent legality test written from the English onset lists. */
function legal(cluster: string): boolean {
    if (cluster.length === 0) return true;
    if (cluster.length === 1) return "bcdfghjklmnpqrstvwxyz".includes(cluster);
    if (cluster.length === 2) return TWO.has(cluster);
    if (cluster.length === 3) return THREE.has(cluster);
    return false;
}

function checkFrames(frames: VisualFrame[], coverage = true): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("text");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage) for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

describe("Syllabification (Maximum Onset)", () => {
    const expected: Array<[string, string]> = [
        ["constructor", "con-struc-tor"],
        ["computer", "com-pu-ter"],
        ["banana", "ba-na-na"],
        ["umbrella", "um-brel-la"],
        ["sunflower", "sun-flo-wer"],
        ["happy", "hap-py"],
        ["strength", "strength"],
        ["rhythm", "rhythm"],
    ];

    for (const [word, split] of expected) {
        it(`splits ${word} as ${split}`, () => {
            const frames = [...mod.run({ word })];
            checkFrames(frames, word === "constructor");
            const final = frames[frames.length - 1]?.meta;
            expect(final?.["split"]).toBe(split);
            expect(String(final?.["split"]).replace(/-/g, "")).toBe(word);
        });
    }

    it("chooses the longest legal onset for every gap", () => {
        const word = "constructor";
        const frames = [...mod.run({ word })];
        const assignments = frames.filter((frame) => frame.codeLineNumber === 5);
        expect(assignments.length).toBe(2);
        for (const frame of assignments) {
            const onset = String(frame.meta["onset"]);
            expect(legal(onset)).toBe(true);
            // No longer suffix of the same cluster could have been legal.
            const clusterFrame = [...frames].reverse().find((f) => f.codeLineNumber === 3 && f.stepNumber < frame.stepNumber);
            const cluster = String(clusterFrame?.meta["cluster"] ?? "");
            const suffixIndex = cluster.length - onset.length;
            for (let k = suffixIndex - 1; k >= 0; k -= 1) {
                expect(legal(cluster.slice(k))).toBe(false);
            }
        }
    });

    it("gives every multi-syllable result one written vowel per syllable", () => {
        for (const word of ["constructor", "computer", "banana", "umbrella", "sunflower", "happy"]) {
            const frames = [...mod.run({ word })];
            const split = String(frames[frames.length - 1]?.meta["split"]);
            for (const syllable of split.split("-")) {
                expect(syllable).toMatch(/[aeiouy]/);
            }
        }
    });

    it("handles words without any vowel", () => {
        const frames = [...mod.run({ word: "rhythm" })];
        expect(frames[frames.length - 1]?.meta["syllables"]).toBe(1);
    });

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(second.map((frame) => frame.description)).toEqual(first.map((frame) => frame.description));
        expect(second[second.length - 1]?.meta).toEqual(first[first.length - 1]?.meta);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
