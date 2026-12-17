import { describe, expect, it } from "vitest";
import mod from "./blast-seed-and-extend-search";

const MATCH = 2;
const MISMATCH = -1;

function oracleBest(query: string, database: string, k: number): number {
    let best = 0;
    if (k <= 0) return best;
    for (let qi = 0; qi + k <= query.length; qi += 1) {
        for (let dj = 0; dj + k <= database.length; dj += 1) {
            if (query.slice(qi, qi + k) !== database.slice(dj, dj + k)) continue;
            for (let left = 0; left <= qi; left += 1) {
                for (let right = qi + k - 1; right < query.length; right += 1) {
                    const dStart = left + dj - qi;
                    const dEnd = right + dj - qi;
                    if (dStart < 0 || dEnd >= database.length) continue;
                    let score = 0;
                    for (let p = left; p <= right; p += 1) {
                        score += query[p] === database[p + dj - qi] ? MATCH : MISMATCH;
                    }
                    if (score > best) best = score;
                }
            }
        }
    }
    return best;
}

function directScore(
    query: string,
    database: string,
    hsp: { qStart: number; qEnd: number; dStart: number },
): number {
    let score = 0;
    for (let p = hsp.qStart; p <= hsp.qEnd; p += 1) {
        score += query[p] === database[hsp.dStart + (p - hsp.qStart)] ? MATCH : MISMATCH;
    }
    return score;
}

function runAll(query: string, database: string, k: number, threshold: number) {
    const all = [...mod.run({ query, database, k, threshold })];
    return { all, final: all[all.length - 1]! };
}

describe("BLAST Seed-and-Extend Search", () => {
    it("matches an independent exhaustive seed-and-extend oracle", () => {
        const cases: Array<[string, string, number]> = [
            ["GATTACA", "GATCGATTACAG", 2],
            ["ACGT", "ACGTACGT", 2],
            ["AAAA", "AAAAAA", 2],
            ["ACGT", "TGCATGCA", 2],
            ["ABC", "ABCABC", 1],
            ["GATTACA", "GATCGATTACAG", 3],
        ];
        for (const [query, database, k] of cases) {
            const { final } = runAll(query, database, k, -1000);
            expect(final.meta["bestScore"]).toBe(oracleBest(query, database, k));
        }
    });

    it("reports HSPs whose stored score recomputes exactly", () => {
        const query = "GATTACA";
        const database = "GATCGATTACAG";
        const { final } = runAll(query, database, 2, 0);
        const hsps = final.meta["hsps"] as Array<{
            qStart: number;
            qEnd: number;
            dStart: number;
            dEnd: number;
            score: number;
        }>;
        expect(hsps.length).toBeGreaterThan(0);
        for (const hsp of hsps) {
            expect(hsp.dEnd - hsp.dStart).toBe(hsp.qEnd - hsp.qStart);
            expect(hsp.score).toBe(directScore(query, database, hsp));
        }
        const scores = hsps.map((hsp) => hsp.score);
        expect([...scores].sort((a, b) => b - a)).toEqual(scores);
    });

    it("honors the threshold without inventing matches", () => {
        const { final } = runAll("GATTACA", "GATCGATTACAG", 2, 12);
        const hsps = final.meta["hsps"] as Array<{ score: number }>;
        for (const hsp of hsps) expect(hsp.score).toBeGreaterThanOrEqual(12);
    });

    it("emits well-formed text frames with in-range code lines", () => {
        const { all } = runAll("GATTACA", "GATCGATTACAG", 2, 6);
        expect(all.length).toBeGreaterThan(3);
        all.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("text");
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            for (const entity of frame.entities) expect(entity.type).toBe("character");
        });
        const lines = new Set(all.map((frame) => frame.codeLineNumber));
        mod.pseudocode!.forEach((_, index) => expect(lines.has(index)).toBe(true));
    });

    it("is deterministic and terminates", () => {
        const a = runAll("GATTACA", "GATCGATTACAG", 2, 6).all.map((frame) => frame.meta);
        const b = runAll("GATTACA", "GATCGATTACAG", 2, 6).all.map((frame) => frame.meta);
        expect(a).toEqual(b);
        expect(a.length).toBeLessThan(2000);
    });
});
