/**
 * rainbow-table.test.ts – Rainbow Table tests.
 *
 * The oracle ignores the table and lookup logic entirely: it enumerates every
 * plaintext of every chain and asks whether the target is in that union.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./rainbow-table";

const input = mod.defaultInput as { starts: number[]; target: number };
const SPACE = 1000;
const LENGTH = 4;

function hash(value: number): number {
    return (value * 61 + 7) % SPACE;
}

function reduce(position: number, value: number): number {
    return (value + 13 * position + 3) % SPACE;
}

function chainOf(start: number): number[] {
    const chain = [start];
    let value = start;
    for (let position = 0; position < LENGTH; position += 1) {
        value = reduce(position, hash(value));
        chain.push(value);
    }
    return chain;
}

function drain(): VisualFrame[] {
    return [...mod.run(mod.defaultInput)];
}

describe("Rainbow Table", () => {
    it("recovers the target exactly when brute force says it is in a chain", () => {
        const all = new Set<number>();
        for (const start of input.starts) {
            for (const value of chainOf(start)) {
                all.add(value);
            }
        }
        const expected = all.has(input.target) ? input.target : null;
        const frames = drain();
        const final = frames[frames.length - 1];
        expect(final?.meta.matched).toBe(expected);
        expect(expected).toBe(input.target);
    });

    it("builds chains that obey the hash and reduction rules", () => {
        const frames = drain();
        const last = frames[frames.length - 1];
        const chains = new Map<number, number[]>();
        for (const entity of last?.entities ?? []) {
            if (entity.metadata.kind !== "chain") {
                continue;
            }
            const row = Number(entity.metadata.row);
            const col = Number(entity.metadata.col);
            const chain = chains.get(row) ?? [];
            chain[col] = Number(entity.value);
            chains.set(row, chain);
        }
        expect(chains.size).toBe(input.starts.length);
        for (const [row, chain] of chains) {
            expect(chain[0]).toBe(input.starts[row]);
            for (let position = 0; position < LENGTH; position += 1) {
                expect(chain[position + 1]).toBe(reduce(position, hash(chain[position] ?? 0)));
            }
        }
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = drain();
        const lines = mod.pseudocode ?? [];
        const seen = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            seen.add(frame.codeLineNumber ?? -1);
            for (const entity of frame.entities) {
                expect(["node", "edge", "cell", "bar", "character"]).toContain(entity.type);
                expect(typeof entity.metadata.row).toBe("number");
                expect(typeof entity.metadata.col).toBe("number");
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
