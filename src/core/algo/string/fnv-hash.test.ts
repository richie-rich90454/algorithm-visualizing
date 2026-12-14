/**
 * fnv-hash.test.ts - BigInt oracle, published vectors, frame shape,
 * pseudocode coverage, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod, { FNV_OFFSET_BASIS, fnv1a, fnvHex } from "./fnv-hash";

/** Independent FNV-1a using arbitrary-precision arithmetic instead of Math.imul. */
function oracle(bytes: number[]): number {
    let hash = 2166136261n;
    const prime = 16777619n;
    const mask = (1n << 32n) - 1n;
    for (const byte of bytes) {
        hash = (hash ^ BigInt(byte & 0xff)) & mask;
        hash = (hash * prime) & mask;
    }
    return Number(hash);
}

function bytesOf(text: string): number[] {
    return [...new TextEncoder().encode(text)];
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

describe("FNV-1a hash", () => {
    it("matches the BigInt oracle and the published 32-bit vectors", () => {
        for (const text of ["", "a", "b", "foo", "foobar", "Hello, world!", "Zażółć gęślą jaźń"]) {
            const bytes = bytesOf(text);
            expect(fnv1a(bytes)).toBe(oracle(bytes));
        }
        expect(fnv1a([])).toBe(FNV_OFFSET_BASIS);
        expect(fnvHex(fnv1a(bytesOf("a")))).toBe("e40c292c");
        expect(fnvHex(fnv1a(bytesOf("foobar")))).toBe("bf9cf968");
    });

    it("reports the same hash in the final frame", () => {
        for (const text of ["", "a", "Hello, world!", "algorithm"]) {
            const frames = collect({ text });
            const last = frames.at(-1)!;
            expect(last.meta["hash"]).toBe(oracle(bytesOf(text)));
            expect(last.meta["hashHex"]).toBe(fnvHex(oracle(bytesOf(text))));
        }
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const frames = collect();
        const lines = mod.pseudocode ?? [];
        const seen = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("text");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.entities.every((e) => e.type === "character")).toBe(true);
            expect(frame.edges).toEqual([]);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            seen.add(frame.codeLineNumber ?? -1);
        });
        expect([...seen].sort((a, b) => a - b)).toEqual([...Array(lines.length).keys()]);
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
