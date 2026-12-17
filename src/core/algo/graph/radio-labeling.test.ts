/**
 * radio-labeling.test.ts – Structural checks plus an independent brute-force
 * oracle for the minimum span on the default 5-cycle.
 */

import { describe, expect, it } from "vitest";
import mod from "./radio-labeling";

const VERTICES = ["A", "B", "C", "D", "E"];
const ADJACENCY: Record<string, string[]> = {
    A: ["B", "E"],
    B: ["A", "C"],
    C: ["B", "D"],
    D: ["C", "E"],
    E: ["D", "A"],
};

function framesOf(input: unknown) {
    return [...mod.run(input)];
}

function distances(): Map<string, Map<string, number>> {
    const result = new Map<string, Map<string, number>>();
    for (const source of VERTICES) {
        const row = new Map<string, number>([[source, 0]]);
        const queue = [source];
        while (queue.length > 0) {
            const current = queue.shift() as string;
            for (const next of ADJACENCY[current] ?? []) {
                if (row.has(next)) continue;
                row.set(next, (row.get(current) ?? 0) + 1);
                queue.push(next);
            }
        }
        result.set(source, row);
    }
    return result;
}

function oracleSpan(): number {
    const dist = distances();
    let diameter = 0;
    for (const row of dist.values())
        for (const value of row.values()) diameter = Math.max(diameter, value);
    const need = (u: string, v: string) => diameter + 1 - (dist.get(u)?.get(v) ?? diameter + 1);
    const labels = new Map<string, number>();
    const used = new Set<number>();

    const search = (index: number, span: number): boolean => {
        if (index === VERTICES.length) return true;
        const vertex = VERTICES[index] as string;
        for (let label = 0; label <= span; label += 1) {
            if (used.has(label)) continue;
            let fits = true;
            for (const [other, otherLabel] of labels) {
                if (Math.abs(label - otherLabel) < need(vertex, other)) {
                    fits = false;
                    break;
                }
            }
            if (!fits) continue;
            labels.set(vertex, label);
            used.add(label);
            if (search(index + 1, span)) return true;
            labels.delete(vertex);
            used.delete(label);
        }
        return false;
    };

    for (let span = VERTICES.length - 1; span <= 2 * VERTICES.length; span += 1) {
        labels.clear();
        used.clear();
        if (search(0, span)) return span;
    }
    return -1;
}

describe("Radio Labeling", () => {
    it("emits well-formed graph frames that reference every pseudocode line", () => {
        const frames = framesOf(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(4);
        const lines = mod.pseudocode!.length;
        const referenced = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBe(VERTICES.length);
            expect(frame.layout).toBe("graph");
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(lines);
            referenced.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        });
        for (let line = 0; line < lines; line += 1) expect(referenced.has(line)).toBe(true);
    });

    it("matches the brute-force minimum span and satisfies every constraint", () => {
        const final = framesOf(mod.defaultInput).at(-1)!;
        const entries = String(final.meta.labels)
            .split(",")
            .filter(Boolean)
            .map((entry) => entry.split(":"));
        const labels = new Map(entries.map(([vertex, label]) => [vertex, Number(label)]));
        expect(labels.size).toBe(VERTICES.length);
        expect(new Set(labels.values()).size).toBe(VERTICES.length);

        const dist = distances();
        let diameter = 0;
        for (const row of dist.values())
            for (const value of row.values()) diameter = Math.max(diameter, value);
        for (const u of VERTICES) {
            for (const v of VERTICES) {
                if (u >= v) continue;
                const gap = Math.abs((labels.get(u) as number) - (labels.get(v) as number));
                const d = dist.get(u)?.get(v) ?? diameter + 1;
                expect(gap).toBeGreaterThanOrEqual(diameter + 1 - d);
            }
        }
        const span = Math.max(...labels.values());
        expect(span).toBe(oracleSpan());
        expect(final.meta.span).toBe(oracleSpan());
    });

    it("terminates and is deterministic", () => {
        const first = framesOf(mod.defaultInput);
        const second = framesOf(mod.defaultInput);
        expect(first.length).toBeGreaterThan(0);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        first.forEach((frame, index) => expect(frame.stepNumber).toBe(index));
    });
});
