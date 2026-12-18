/** partition-labels.test.ts - Brute-force correctness, frame shape, termination, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./partition-labels";

function collect(input: unknown) {
    return [...mod.run(input)];
}

/** Independent oracle: try every set of cut positions and keep the finest valid partition. */
function oracle(text: string): number[] {
    const chars = [...text];
    const n = chars.length;
    if (n === 0) return [];
    let best: number[] = [];
    for (let mask = 0; mask < 1 << (n - 1); mask += 1) {
        const sizes: number[] = [];
        const partOf = new Array<number>(n).fill(0);
        let part = 0;
        let size = 0;
        for (let i = 0; i < n; i += 1) {
            partOf[i] = part;
            size += 1;
            if (i < n - 1 && ((mask >> i) & 1) === 1) {
                sizes.push(size);
                size = 0;
                part += 1;
            }
        }
        sizes.push(size);

        const seen = new Map<string, number>();
        let valid = true;
        for (let i = 0; i < n; i += 1) {
            const character = chars[i] as string;
            const previous = seen.get(character);
            if (previous !== undefined && previous !== partOf[i]) {
                valid = false;
                break;
            }
            seen.set(character, partOf[i] as number);
        }
        if (valid && sizes.length > best.length) best = sizes;
    }
    return best;
}

function finalSizes(frames: ReturnType<typeof collect>): number[] {
    const raw = String(frames[frames.length - 1]!.meta.result ?? "");
    return raw === "" ? [] : raw.split(",").map(Number);
}

function seeded(seed: number): () => number {
    let s = seed >>> 0;
    return () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 0x100000000;
    };
}

describe("PartitionLabels", () => {
    it("matches the exhaustive cut oracle on random strings", () => {
        const rnd = seeded(763);
        for (let t = 0; t < 80; t += 1) {
            const n = Math.floor(rnd() * 11);
            const text = Array.from({ length: n }, () => "abc"[Math.floor(rnd() * 3)]).join("");
            expect(finalSizes(collect(text))).toEqual(oracle(text));
        }
    });

    it("handles empty, single, repeated, and disjoint strings", () => {
        expect(finalSizes(collect(""))).toEqual([]);
        expect(finalSizes(collect("a"))).toEqual([1]);
        expect(finalSizes(collect("aaaa"))).toEqual([4]);
        expect(finalSizes(collect("ab"))).toEqual([1, 1]);
        expect(finalSizes(collect("abba"))).toEqual([4]);
    });

    it("produces parts that never share a character", () => {
        const rnd = seeded(64);
        for (let t = 0; t < 40; t += 1) {
            const text = Array.from(
                { length: 1 + Math.floor(rnd() * 12) },
                () => "abcd"[Math.floor(rnd() * 4)],
            ).join("");
            const sizes = finalSizes(collect(text));
            let offset = 0;
            const owners = new Map<string, number>();
            sizes.forEach((size, part) => {
                for (const character of [...text].slice(offset, offset + size)) {
                    const previous = owners.get(character);
                    expect(previous === undefined || previous === part).toBe(true);
                    owners.set(character, part);
                }
                offset += size;
            });
            expect(offset).toBe([...text].length);
        }
    });

    it("emits well-formed frames and terminates", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(2);
        frames.forEach((f, index) => {
            expect(f.stepNumber).toBe(index);
            expect(f.description.length).toBeGreaterThanOrEqual(10);
            expect(f.layout).toBe("text");
            expect(f.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(f.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            expect(f.meta).toBeDefined();
            expect(Array.isArray(f.edges)).toBe(true);
            expect(f.entities.length).toBeGreaterThan(0);
            for (const e of f.entities) {
                expect(e.type).toBe("character");
                expect(e.id).toMatch(/^char-/);
                expect(typeof e.value).toBe("string");
            }
        });
    });

    it("is deterministic for the same input", () => {
        const project = (input: unknown) =>
            collect(input).map((f) => ({
                step: f.stepNumber,
                description: f.description,
                line: f.codeLineNumber,
                labels: f.entities.map((e) => e.label),
                states: f.entities.map((e) => e.state),
                start: f.meta.start,
                end: f.meta.end,
            }));
        expect(project(mod.defaultInput)).toEqual(project(mod.defaultInput));
    });

    it("references every pseudocode line on the default input", () => {
        const used = new Set(collect(mod.defaultInput).map((f) => f.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });
});
