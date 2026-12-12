/**
 * exact-multiple-sequence-alignment.test.ts - Independent alignment enumeration
 * oracle, frame shape, pseudocode coverage, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./exact-multiple-sequence-alignment";

function frames(input: unknown): VisualFrame[] {
    return Array.from(mod.run(input));
}

function shapes(fs: VisualFrame[]): void {
    const pc = mod.pseudocode ?? [];
    expect(pc.length).toBeGreaterThanOrEqual(5);
    expect(pc.length).toBeLessThanOrEqual(12);
    const seen = new Set<number>();
    fs.forEach((f, index) => {
        expect(f.stepNumber).toBe(index);
        expect(f.layout).toBe("grid");
        expect(f.description.length).toBeGreaterThanOrEqual(10);
        expect(f.codeLineNumber ?? -1).toBeGreaterThanOrEqual(0);
        expect(f.codeLineNumber ?? -1).toBeLessThan(pc.length);
        expect(f.entities.length).toBeGreaterThan(0);
        expect(f.entities.every((e) => e.type === "cell")).toBe(true);
        seen.add(f.codeLineNumber ?? -1);
    });
    for (let line = 0; line < pc.length; line += 1) {
        expect(seen.has(line), `line ${line} referenced`).toBe(true);
    }
}

/** All k-subsets of 0..n-1 as sorted index arrays. */
function combinations(n: number, k: number): number[][] {
    const out: number[][] = [];
    const pick = (start: number, acc: number[]): void => {
        if (acc.length === k) {
            out.push([...acc]);
            return;
        }
        for (let value = start; value < n; value += 1) {
            acc.push(value);
            pick(value + 1, acc);
            acc.pop();
        }
    };
    pick(0, []);
    return out;
}

function columnScore(chars: Array<string | null>): number {
    let score = 0;
    for (let a = 0; a < chars.length; a += 1) {
        for (let b = a + 1; b < chars.length; b += 1) {
            const x = chars[a] ?? null;
            const y = chars[b] ?? null;
            if (x === null && y === null) continue;
            if (x === null || y === null) score -= 1;
            else if (x === y) score += 1;
            else score -= 1;
        }
    }
    return score;
}

/** Enumerate every gapped alignment of three sequences and keep the best score. */
function brute(seqs: string[]): number {
    const [s0 = "", s1 = "", s2 = ""] = seqs;
    const lengths = [s0.length, s1.length, s2.length];
    const total = lengths.reduce((sum, value) => sum + value, 0);
    const minimum = Math.max(...lengths);
    let best = Number.NEGATIVE_INFINITY;
    for (let width = minimum; width <= total; width += 1) {
        const slots = [0, 1, 2].map((d) => combinations(width, lengths[d] ?? 0));
        for (const a of slots[0] ?? []) {
            for (const b of slots[1] ?? []) {
                for (const c of slots[2] ?? []) {
                    const occupied = new Set<number>([...a, ...b, ...c]);
                    if (occupied.size !== width) continue;
                    const rows = [s0, s1, s2];
                    const positions = [a, b, c];
                    let score = 0;
                    for (let col = 0; col < width; col += 1) {
                        const chars: Array<string | null> = [null, null, null];
                        for (let d = 0; d < 3; d += 1) {
                            const index = (positions[d] ?? []).indexOf(col);
                            if (index >= 0) chars[d] = rows[d]?.[index] ?? "";
                        }
                        score += columnScore(chars);
                    }
                    if (score > best) best = score;
                }
            }
        }
    }
    return best;
}

function degap(aligned: string): string {
    return aligned.replace(/-/g, "");
}

describe("Exact Multiple Sequence Alignment", () => {
    it("matches exhaustive alignment enumeration on small inputs", () => {
        const cases: string[][] = [
            ["AC", "AC", "A"],
            ["AB", "BA", "A"],
            ["AA", "A", "A"],
            ["ACG", "AG", "A"],
            ["", "AB", "B"],
        ];
        for (const seqs of cases) {
            const fs = frames({ sequences: seqs });
            shapes(fs);
            const last = fs[fs.length - 1]!;
            expect(last.meta.score, seqs.join("|")).toBe(brute(seqs));
        }
    });

    it("returns a valid gapped alignment on the default input", () => {
        const input = mod.defaultInput as { sequences: string[] };
        const fs = frames(input);
        shapes(fs);
        const last = fs[fs.length - 1]!;
        const alignment = last.meta.alignment as string[];
        expect(alignment).toHaveLength(3);
        alignment.forEach((row, index) => {
            expect(degap(row)).toBe(input.sequences[index]);
        });
        const width = alignment[0]!.length;
        expect(alignment.every((row) => row.length === width)).toBe(true);
    });

    it("handles empty sequences without throwing", () => {
        for (const seqs of [["", "", ""], ["", "", "A"], ["AB", "", ""]]) {
            const fs = frames({ sequences: seqs });
            shapes(fs);
            expect(fs.length).toBeGreaterThan(0);
        }
    });

    it("terminates cleanly and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(5);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify(frames(mod.defaultInput))).toBe(JSON.stringify(frames(mod.defaultInput)));
    });
});
