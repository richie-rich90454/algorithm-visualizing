/**
 * polydivisible-numbers.test.ts – Independent enumeration, frame shape,
 * coverage, determinism, and termination for polydivisible numbers.
 */
import { describe, expect, it } from "vitest";
import mod from "./polydivisible-numbers";
import type { VisualFrame } from "@/types";

/** Independent oracle: scan every number and test every prefix. */
function reference(length: number, limit: number): number[] {
    const out: number[] = [];
    const low = 10 ** (length - 1);
    const high = 10 ** length;
    for (let n = low; n < high; n += 1) {
        let ok = true;
        for (let k = 1; k <= length; k += 1) {
            const prefix = Math.floor(n / 10 ** (length - k));
            if (prefix % k !== 0) {
                ok = false;
                break;
            }
        }
        if (ok) {
            out.push(n);
            if (out.length >= limit) break;
        }
    }
    return out;
}

function frames(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function finalMeta(list: VisualFrame[]): Record<string, unknown> {
    return (list[list.length - 1]?.meta ?? {}) as Record<string, unknown>;
}

function checkShape(list: VisualFrame[]): void {
    expect(list.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    list.forEach((frame, i) => {
        expect(frame.stepNumber).toBe(i);
        expect(frame.layout).toBe("text");
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        lines.add(frame.codeLineNumber as number);
    });
    for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

describe("Polydivisible Numbers", () => {
    for (const [length, limit] of [
        [2, 5],
        [3, 8],
        [4, 4],
    ] as const) {
        it(`matches brute force for length ${length}`, () => {
            const meta = finalMeta(frames({ length, maxResults: limit }));
            expect(meta["results"]).toEqual(reference(length, limit));
        });
    }

    it("every recorded number is divisible by each of its prefix lengths", () => {
        const results = finalMeta(frames({ length: 5, maxResults: 10 }))["results"] as number[];
        for (const n of results) {
            const text = String(n);
            for (let k = 1; k <= text.length; k += 1) {
                expect(Number(text.slice(0, k)) % k).toBe(0);
            }
        }
    });

    it("has well-shaped frames covering every pseudocode line", () => {
        checkShape(frames(mod.defaultInput));
    });

    it("terminates and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(1);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify(frames(mod.defaultInput))).toBe(
            JSON.stringify(frames(mod.defaultInput)),
        );
    });
});
