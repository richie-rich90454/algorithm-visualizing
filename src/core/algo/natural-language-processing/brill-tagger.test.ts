/**
 * brill-tagger.test.ts - Hand-computed final tags, accuracy monotonicity,
 * positive-rule property, frame shape, pseudocode coverage, determinism, and
 * termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./brill-tagger";
import type { VisualFrame } from "@/types";

type TaggedToken = [string, string];

interface Input {
    corpus: TaggedToken[][];
    maxRules: number;
}

function framesOf(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

describe("Brill Tagger", () => {
    const input = mod.defaultInput as Input;
    const tokenCount = input.corpus.reduce((sum, sentence) => sum + sentence.length, 0);

    it("learns the expected rule and reaches the gold tagging", () => {
        const meta = framesOf(input).at(-1)!.meta;
        const gold = meta["gold"] as string[];
        const tags = meta["tags"] as string[];
        expect(tags).toEqual(gold);
        expect(Number(meta["accuracy"])).toBe(1);
    });

    it("only accepts rules with a positive net score", () => {
        const ruleFrames = framesOf(input).filter((frame) => typeof frame.meta["rule"] === "string" && frame.meta["score"] !== undefined);
        expect(ruleFrames.length).toBeGreaterThan(0);
        for (const frame of ruleFrames) {
            expect(Number(frame.meta["score"])).toBeGreaterThan(0);
            expect(String(frame.meta["rule"])).toMatch(/^\w+: \w+ -> \w+$/);
        }
    });

    it("never decreases accuracy from frame to frame", () => {
        let previous = 0;
        for (const frame of framesOf(input)) {
            const value = frame.meta["accuracy"];
            if (typeof value === "number") {
                expect(value).toBeGreaterThanOrEqual(previous - 1e-12);
                previous = value;
            }
        }
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = framesOf(input);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBe(tokenCount);
            expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
            expect(frame.edges).toEqual([]);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        });
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic and terminates cleanly", () => {
        expect(framesOf(input)).toEqual(framesOf(input));
        const generator = mod.run(input);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBe(framesOf(input).length);
        expect(generator.next().done).toBe(true);
    });
});
