/** Match Rating Approach: independent oracle, published vectors, and frame shape. */
import { describe, expect, it } from "vitest";
import mod from "./match-rating-approach";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], coverage = false): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage) {
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
    }
}

function refEncode(raw: string): string {
    let text = raw.toUpperCase().replace(/[^A-Z]/g, "");
    text = text
        .split("")
        .filter((letter, index) => index === 0 || !"AEIOU".includes(letter))
        .join("");
    text = text.replace(/(.)\1+/g, "$1");
    return text.length > 6 ? text.slice(0, 3) + text.slice(-3) : text;
}

function refCompare(a: string, b: string): { rating: number; min: number; matched: boolean } {
    const x = refEncode(a);
    const y = refEncode(b);
    const sum = x.length + y.length;
    const min = sum < 5 ? 5 : sum < 8 ? 4 : sum < 12 ? 3 : 2;
    if (x === y && x.length > 0) return { rating: 6, min, matched: true };
    if (x.length === 0 || y.length === 0 || Math.abs(x.length - y.length) >= 3) {
        return { rating: 0, min, matched: false };
    }
    let p = x.split("");
    let q = y.split("");
    for (let pass = 0; pass < 2; pass += 1) {
        const nextP: string[] = [];
        const nextQ: string[] = [];
        const shared = Math.min(p.length, q.length);
        for (let i = 0; i < shared; i += 1) {
            if (p[i] !== q[i]) {
                nextP.push(p[i] ?? "");
                nextQ.push(q[i] ?? "");
            }
        }
        p = nextP.concat(p.slice(shared));
        q = nextQ.concat(q.slice(shared));
        p.reverse();
        q.reverse();
    }
    const rating = 6 - Math.max(p.length, q.length);
    return { rating, min, matched: rating >= min };
}

function finalMeta(frames: VisualFrame[]): Record<string, unknown> {
    return (frames[frames.length - 1]?.meta ?? {}) as Record<string, unknown>;
}

describe("Match Rating Approach", () => {
    it("encodes the documented example names", () => {
        const expected: Array<[string, string]> = [
            ["Byrne", "BYRN"],
            ["Boern", "BRN"],
            ["Smith", "SMTH"],
            ["Smyth", "SMYTH"],
            ["Catherine", "CTHRN"],
            ["Kathryn", "KTHRYN"],
            ["Katherine", "KTHRN"],
            ["Katarina", "KTRN"],
        ];
        for (const [name, code] of expected) {
            const frames = [...mod.run({ a: name, b: name })];
            expect(finalMeta(frames)["codeA"]).toBe(code);
            expect(refEncode(name)).toBe(code);
        }
    });

    it("agrees with an independent comparison oracle", () => {
        const pairs: Array<[string, string]> = [
            ["Byrne", "Boern"],
            ["Smith", "Smyth"],
            ["Catherine", "Kathryn"],
            ["Niall", "Neil"],
            ["aluminum", "Catalan"],
            ["ATCG", "TAGC"],
            ["cat", "hat"],
            ["Robert", "Rupert"],
            ["", "Lee"],
            ["Lee", "Lee"],
        ];
        for (const [a, b] of pairs) {
            const frames = [...mod.run({ a, b })];
            checkFrames(frames);
            const meta = finalMeta(frames);
            const reference = refCompare(a, b);
            expect(meta["rating"]).toBe(reference.rating);
            expect(meta["minRating"]).toBe(reference.min);
            expect(meta["matched"]).toBe(reference.matched);
        }
    });

    it("scores the documented comparison ratings", () => {
        const cases: Array<[string, string, number]> = [
            ["Byrne", "Boern", 5],
            ["Smith", "Smyth", 5],
            ["Catherine", "Kathryn", 4],
        ];
        for (const [a, b, rating] of cases) {
            expect(finalMeta([...mod.run({ a, b })])["rating"]).toBe(rating);
        }
    });

    it("is deterministic and covers the pseudocode", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        checkFrames(first, true);
        expect(second.map((frame) => frame.meta)).toEqual(first.map((frame) => frame.meta));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
