/** SemVer 2.0.0 precedence chain, build-metadata rule, frame shape, determinism, termination. */
import { describe, expect, it } from "vitest";
import mod from "./semver-version-parsing";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], requireCoverage: boolean): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
        lines.add(frame.codeLineNumber as number);
    });
    if (requireCoverage)
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

function compare(a: string, b: string): number {
    const frames = [...mod.run({ a, b })];
    checkFrames(frames, false);
    return Number(frames[frames.length - 1]?.meta["result"] ?? 0);
}

describe("Semantic Version Parsing", () => {
    const chain = [
        "1.0.0-alpha",
        "1.0.0-alpha.1",
        "1.0.0-alpha.beta",
        "1.0.0-beta",
        "1.0.0-beta.2",
        "1.0.0-beta.11",
        "1.0.0-rc.1",
        "1.0.0",
    ];

    it("follows the specification's precedence chain", () => {
        for (let i = 0; i + 1 < chain.length; i += 1) {
            expect(compare(chain[i] ?? "", chain[i + 1] ?? "")).toBe(-1);
            expect(compare(chain[i + 1] ?? "", chain[i] ?? "")).toBe(1);
        }
        for (let i = 0; i < chain.length; i += 1) {
            for (let j = 0; j < chain.length; j += 1) {
                expect(Math.sign(compare(chain[i] ?? "", chain[j] ?? ""))).toBe(Math.sign(i - j));
            }
        }
    });

    it("compares the three core numbers numerically", () => {
        expect(compare("1.10.0", "1.9.0")).toBe(1);
        expect(compare("2.0.0", "1.99.99")).toBe(1);
        expect(compare("1.2.10", "1.2.9")).toBe(1);
    });

    it("ignores build metadata", () => {
        expect(compare("1.0.0+build.1", "1.0.0+build.2")).toBe(0);
        expect(compare("1.0.0-rc.1+sha.1", "1.0.0-rc.1+sha.9")).toBe(0);
    });

    it("treats numeric identifiers below text identifiers", () => {
        expect(compare("1.0.0-1", "1.0.0-alpha")).toBe(-1);
        expect(compare("1.0.0-2", "1.0.0-10")).toBe(-1);
        // Beyond 2^53, exact decimal comparison still orders them correctly.
        expect(compare("1.0.0-9007199254740993", "1.0.0-9007199254740992")).toBe(1);
    });

    it("never throws on malformed input", () => {
        for (const [a, b] of [
            ["", ""],
            ["not-a-version", "1.0.0"],
            ["1.0", "1.0.0.0"],
        ]) {
            const frames = [...mod.run({ a, b })];
            checkFrames(frames, false);
        }
    });

    it("is deterministic and terminates", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        checkFrames(first, true);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
