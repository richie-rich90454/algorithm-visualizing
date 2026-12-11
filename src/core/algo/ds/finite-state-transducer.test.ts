/**
 * finite-state-transducer.test.ts – FST tests.
 *
 * The oracle keeps the original pair list. It checks that running each key
 * through the pushed machine reproduces the mapping, and that the common
 * prefixes reported for the trie states match an independently computed
 * prefix table.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./finite-state-transducer";

const input = mod.defaultInput as { pairs: Array<[string, string]> };

function lcp(values: string[]): string {
    if (values.length === 0) {
        return "";
    }
    let prefix = values[0] ?? "";
    for (const value of values.slice(1)) {
        while (!value.startsWith(prefix)) {
            prefix = prefix.slice(0, -1);
        }
    }
    return prefix;
}

function drain(): VisualFrame[] {
    return [...mod.run(mod.defaultInput)];
}

describe("Finite-State Transducer", () => {
    it("maps every key to its original output after output pushing", () => {
        const expected = new Map(input.pairs);
        const runs = drain().filter(
            (frame) => typeof frame.meta.input === "string" && typeof frame.meta.output === "string",
        );
        expect(runs.length).toBe(input.pairs.length);
        for (const frame of runs) {
            expect(frame.meta.output).toBe(expected.get(String(frame.meta.input)));
        }
    });

    it("reports the independently computed common prefix of each state", () => {
        const prefixes = new Set<string>([""]);
        const expected: string[] = [];
        for (const [word] of input.pairs) {
            for (let length = 1; length <= word.length; length += 1) {
                prefixes.add(word.slice(0, length));
            }
        }
        for (const prefix of prefixes) {
            const outputs = input.pairs
                .filter(([word]) => word.startsWith(prefix))
                .map(([, output]) => output);
            expected.push(lcp(outputs));
        }
        const reported = drain()
            .filter((frame) => typeof frame.meta.common === "string")
            .map((frame) => String(frame.meta.common));
        expect(reported.sort()).toEqual(expected.sort());
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = drain();
        const lines = mod.pseudocode ?? [];
        const seen = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            seen.add(frame.codeLineNumber ?? -1);
            for (const edge of frame.edges) {
                expect(frame.entities.some((entity) => entity.id === edge.sourceId)).toBe(true);
                expect(frame.entities.some((entity) => entity.id === edge.targetId)).toBe(true);
            }
        });
        expect([...seen].sort((a, b) => a - b)).toEqual([...Array(lines.length).keys()]);
    });

    it("is deterministic", () => {
        expect(JSON.stringify(drain())).toBe(JSON.stringify(drain()));
    });

    it("terminates after a finite number of frames", () => {
        const generator = mod.run(mod.defaultInput);
        let steps = 0;
        for (const frame of generator) {
            expect(frame.stepNumber).toBe(steps);
            steps += 1;
        }
        expect(steps).toBeGreaterThan(0);
    });
});
