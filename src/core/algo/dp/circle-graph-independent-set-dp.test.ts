/** circle-graph-independent-set-dp.test.ts - Brute-force independence oracle. */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./circle-graph-independent-set-dp";

interface Chord {
    a: number;
    b: number;
    w: number;
}

function frames(input: unknown): VisualFrame[] {
    return Array.from(mod.run(input));
}

function crosses(x: Chord, y: Chord): boolean {
    const [a1, b1] = x.a < x.b ? [x.a, x.b] : [x.b, x.a];
    const [a2, b2] = y.a < y.b ? [y.a, y.b] : [y.b, y.a];
    return (a1 < a2 && a2 < b1 && b1 < b2) || (a2 < a1 && a1 < b2 && b2 < b1);
}

function brute(chords: Chord[]): number {
    let best = 0;
    for (let mask = 0; mask < 1 << chords.length; mask += 1) {
        let weight = 0;
        let ok = true;
        for (let i = 0; i < chords.length && ok; i += 1) {
            if ((mask & (1 << i)) === 0) continue;
            weight += chords[i]!.w;
            for (let j = i + 1; j < chords.length; j += 1) {
                if ((mask & (1 << j)) === 0) continue;
                if (crosses(chords[i]!, chords[j]!)) {
                    ok = false;
                    break;
                }
            }
        }
        if (ok) best = Math.max(best, weight);
    }
    return best;
}

function randomChords(n: number, seed: number): Chord[] {
    let s = seed >>> 0;
    const rnd = (): number => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 4294967296;
    };
    const endpoints = Array.from({ length: 2 * n }, (_, i) => i);
    for (let i = endpoints.length - 1; i > 0; i -= 1) {
        const j = Math.floor(rnd() * (i + 1));
        [endpoints[i], endpoints[j]] = [endpoints[j]!, endpoints[i]!];
    }
    const chords: Chord[] = [];
    for (let i = 0; i < n; i += 1) {
        chords.push({ a: endpoints[2 * i]!, b: endpoints[2 * i + 1]!, w: 1 + Math.floor(rnd() * 9) });
    }
    return chords;
}

function shape(fs: VisualFrame[], n: number): void {
    const pc = mod.pseudocode ?? [];
    expect(pc.length).toBeGreaterThanOrEqual(5);
    expect(pc.length).toBeLessThanOrEqual(12);
    expect(fs.length).toBeGreaterThan(2);
    fs.forEach((f, i) => {
        expect(f.stepNumber).toBe(i);
        expect(f.layout).toBe("point");
        expect(f.description.length).toBeGreaterThanOrEqual(10);
        expect(f.codeLineNumber ?? 0).toBeLessThan(pc.length);
        expect(f.entities.length).toBe(2 * n);
        expect(f.edges.length).toBe(n);
        const ids = new Set(f.entities.map((e) => e.id));
        for (const e of f.edges) {
            expect(ids.has(e.sourceId)).toBe(true);
            expect(ids.has(e.targetId)).toBe(true);
        }
    });
    const lines = new Set(fs.map((f) => f.codeLineNumber));
    for (let i = 0; i < pc.length; i += 1) expect(lines.has(i)).toBe(true);
}

describe("Circle Graph Independent Set", () => {
    it("matches brute force on random chord matchings", () => {
        for (let n = 1; n <= 8; n += 1) {
            for (let seed = 1; seed <= 4; seed += 1) {
                const chords = randomChords(n, n * 100 + seed);
                const fs = frames({ chords });
                shape(fs, n);
                expect(fs[fs.length - 1]!.meta["answer"]).toBe(brute(chords));
            }
        }
    });

    it("takes every chord when none cross", () => {
        const chords: Chord[] = [
            { a: 0, b: 1, w: 3 },
            { a: 2, b: 3, w: 4 },
            { a: 4, b: 5, w: 5 },
        ];
        const fs = frames({ chords });
        shape(fs, 3);
        expect(fs[fs.length - 1]!.meta["answer"]).toBe(12);
    });

    it("is deterministic and terminates", () => {
        const input = { chords: randomChords(7, 99) };
        const a = frames(input);
        const b = frames(input);
        expect(a[a.length - 1]!.meta["answer"]).toBe(b[b.length - 1]!.meta["answer"]);
        const g = mod.run(input);
        for (const _f of g) {
            // drain
        }
        expect(g.next().done).toBe(true);
    });
});
