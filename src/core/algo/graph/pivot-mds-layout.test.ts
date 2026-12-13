import { describe, expect, it } from "vitest";
import mod from "./pivot-mds-layout";

function frames(input: unknown) {
    return [...mod.run(input)];
}

function correlation(a: number[], b: number[]): number {
    const n = a.length;
    const ma = a.reduce((s, x) => s + x, 0) / n;
    const mb = b.reduce((s, x) => s + x, 0) / n;
    let num = 0;
    let da = 0;
    let db = 0;
    for (let i = 0; i < n; i += 1) {
        const x = a[i]! - ma;
        const y = b[i]! - mb;
        num += x * y;
        da += x * x;
        db += y * y;
    }
    return num / Math.sqrt(da * db || 1);
}

describe("Pivot MDS Layout", () => {
    it("emits well-formed frames and terminates", () => {
        const all = frames(mod.defaultInput);
        expect(all.length).toBeGreaterThan(0);
        for (const frame of all) {
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.layout).toBe("point");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            for (const entity of frame.entities) {
                expect(Number.isFinite(entity.x)).toBe(true);
                expect(Number.isFinite(entity.y)).toBe(true);
            }
        }
        expect(all.at(-1)?.description).toContain("Done");
    });

    it("references every pseudocode line at least once", () => {
        const seen = new Set(frames(mod.defaultInput).map((f) => f.codeLineNumber));
        for (let i = 0; i < mod.pseudocode!.length; i += 1) expect(seen.has(i)).toBe(true);
    });

    it("produces nonnegative, descending eigenvalues", () => {
        const last = frames(mod.defaultInput).at(-1)!;
        const values = last.meta.eigenvalues as number[];
        expect(values.length).toBe(2);
        expect(values[0]!).toBeGreaterThanOrEqual(values[1]!);
        expect(values[1]!).toBeGreaterThanOrEqual(0);
    });

    it("preserves graph distances better than chance", () => {
        const graph = {
            A: ["B", "C"],
            B: ["A", "D"],
            C: ["A", "D", "E"],
            D: ["B", "C", "E"],
            E: ["C", "D"],
        };
        const all = frames({ ...(mod.defaultInput as Record<string, unknown>), graph } as Record<
            string,
            unknown
        >);
        const last = all.at(-1)!;
        const labels = last.entities.map((e) => e.label).sort();
        const index = new Map(labels.map((l, i) => [l, i]));
        const n = labels.length;
        const dist = labels.map(() => labels.map(() => Infinity));
        for (let i = 0; i < n; i += 1) dist[i]![i] = 0;
        for (const [u, list] of Object.entries(graph)) {
            for (const v of list) {
                const i = index.get(u)!;
                const j = index.get(v)!;
                dist[i]![j] = 1;
                dist[j]![i] = 1;
            }
        }
        for (let k = 0; k < n; k += 1) {
            for (let i = 0; i < n; i += 1) {
                for (let j = 0; j < n; j += 1) {
                    if (dist[i]![k]! + dist[k]![j]! < dist[i]![j]!)
                        dist[i]![j] = dist[i]![k]! + dist[k]![j]!;
                }
            }
        }
        const pos = new Map(last.entities.map((e) => [e.label, e]));
        const graphDistances: number[] = [];
        const drawDistances: number[] = [];
        for (let i = 0; i < n; i += 1) {
            for (let j = i + 1; j < n; j += 1) {
                graphDistances.push(dist[i]![j]!);
                const a = pos.get(labels[i]!)!;
                const b = pos.get(labels[j]!)!;
                drawDistances.push(Math.hypot(a.x - b.x, a.y - b.y));
            }
        }
        expect(correlation(graphDistances, drawDistances)).toBeGreaterThan(0.4);
    });

    it("is deterministic", () => {
        const a = frames(mod.defaultInput);
        const b = frames(mod.defaultInput);
        expect(a.map((f) => f.description)).toEqual(b.map((f) => f.description));
        expect(a.at(-1)?.entities).toEqual(b.at(-1)?.entities);
    });
});
