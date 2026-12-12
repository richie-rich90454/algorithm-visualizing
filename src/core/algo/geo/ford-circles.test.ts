/** ford-circles.test.ts - Pairwise tangency oracle and Farey enumeration. */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./ford-circles";

function gcd(a: number, b: number): number {
    return b === 0 ? Math.abs(a) : gcd(b, a % b);
}

function allFractions(n: number): string[] {
    const out: string[] = [];
    for (let q = 1; q <= n; q += 1) {
        for (let p = 0; p <= q; p += 1) {
            if (gcd(p, q) === 1) out.push(`${p}/${q}`);
        }
    }
    return out.sort();
}

function frames(input: unknown): VisualFrame[] {
    return Array.from(mod.run(input));
}

function shape(fs: VisualFrame[]): void {
    const pc = mod.pseudocode ?? [];
    expect(pc.length).toBeGreaterThanOrEqual(5);
    expect(pc.length).toBeLessThanOrEqual(12);
    expect(fs.length).toBeGreaterThan(2);
    fs.forEach((f, i) => {
        expect(f.stepNumber).toBe(i);
        expect(f.layout).toBe("point");
        expect(f.description.length).toBeGreaterThanOrEqual(10);
        expect(f.codeLineNumber ?? 0).toBeLessThan(pc.length);
        expect(f.entities.length).toBeGreaterThan(0);
        const ids = new Set(f.entities.map((e) => e.id));
        for (const e of f.edges) {
            expect(ids.has(e.sourceId)).toBe(true);
            expect(ids.has(e.targetId)).toBe(true);
        }
    });
    const lines = new Set(fs.map((f) => f.codeLineNumber));
    for (let i = 0; i < pc.length; i += 1) expect(lines.has(i)).toBe(true);
}

describe("Ford Circles", () => {
    it("lists every reduced fraction with denominator at most N", () => {
        for (const n of [1, 3, 6, 8]) {
            const fs = frames({ maxDenominator: n });
            shape(fs);
            const final = fs[fs.length - 1]!;
            const listed = (final.meta["fractions"] as string[]).slice().sort();
            expect(listed).toEqual(allFractions(n));
        }
    });

    it("places pairwise disjoint circles tangent exactly for Farey neighbors", () => {
        const fs = frames({ maxDenominator: 8 });
        const circles = fs[fs.length - 1]!.entities.map((e) => ({
            p: Number(e.metadata["p"]),
            q: Number(e.metadata["q"]),
            radius: Number(e.metadata["radius"]),
        }));
        expect(circles.length).toBeGreaterThan(10);
        for (let i = 0; i < circles.length; i += 1) {
            for (let j = i + 1; j < circles.length; j += 1) {
                const a = circles[i]!;
                const b = circles[j]!;
                const distance = Math.hypot(a.p / a.q - b.p / b.q, a.radius - b.radius);
                const sum = a.radius + b.radius;
                expect(distance).toBeGreaterThanOrEqual(sum - 1e-12);
                const tangent = Math.abs(a.p * b.q - b.p * a.q) === 1;
                expect(Math.abs(distance - sum) < 1e-9).toBe(tangent);
            }
        }
    });

    it("only draws edges between tangent circles", () => {
        const fs = frames({ maxDenominator: 6 });
        const final = fs[fs.length - 1]!;
        const byId = new Map(final.entities.map((e) => [e.id, e]));
        expect(final.edges.length).toBeGreaterThan(0);
        for (const edge of final.edges) {
            const a = byId.get(edge.sourceId)!;
            const b = byId.get(edge.targetId)!;
            const lhs = Number(a.metadata["p"]) * Number(b.metadata["q"]);
            const rhs = Number(b.metadata["p"]) * Number(a.metadata["q"]);
            expect(Math.abs(lhs - rhs)).toBe(1);
        }
    });

    it("is deterministic and terminates", () => {
        const a = frames(mod.defaultInput);
        const b = frames(mod.defaultInput);
        expect(a[a.length - 1]!.meta["fractions"]).toEqual(b[b.length - 1]!.meta["fractions"]);
        const g = mod.run(mod.defaultInput);
        for (const _f of g) {
            // drain
        }
        expect(g.next().done).toBe(true);
    });
});
