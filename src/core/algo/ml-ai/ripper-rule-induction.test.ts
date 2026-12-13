/**
 * ripper-rule-induction.test.ts - Independent rule evaluation, frames, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./ripper-rule-induction";
import type { VisualFrame } from "@/types";

interface Example {
    features: number[];
    label: number;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

function predict(rules: number[][], example: Example): number {
    for (const rule of rules) {
        if (rule.every((feature) => example.features[feature] === 1)) {
            return 1;
        }
    }
    return -1;
}

describe("RIPPER Rule Induction", () => {
    it("emits precise rules whose ordered list matches the reported accuracy", () => {
        const input = mod.defaultInput as { examples: Example[] };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const final = frames[frames.length - 1]?.meta;
        const rules = final?.["rules"] as number[][];
        expect(rules.length).toBeGreaterThan(0);
        for (const rule of rules) {
            expect(rule.length).toBeGreaterThan(0);
            expect(new Set(rule).size).toBe(rule.length);
            const covered = input.examples.filter((example) =>
                rule.every((feature) => example.features[feature] === 1),
            );
            expect(covered.length).toBeGreaterThan(0);
            const positives = covered.filter((example) => example.label === 1).length;
            expect(positives).toBeGreaterThan(0);
            expect(positives / covered.length).toBeGreaterThanOrEqual(0.5);
        }
        const correct = input.examples.filter(
            (example) => predict(rules, example) === example.label,
        ).length;
        expect(Number(final?.["accuracy"])).toBeCloseTo(correct / input.examples.length, 12);
    });

    it("agrees with the coverage counts reported for each frame", () => {
        const input = mod.defaultInput as { examples: Example[] };
        const frames = [...mod.run(input)];
        for (const frame of frames) {
            const conditions = frame.meta["conditions"] as number[];
            const covered = input.examples.filter((example) =>
                conditions.every((feature) => example.features[feature] === 1),
            );
            const positives = covered.filter((example) => example.label === 1).length;
            expect(Number(frame.meta["positives"])).toBe(positives);
            expect(Number(frame.meta["negatives"])).toBe(covered.length - positives);
        }
    });

    it("is deterministic and terminates", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
