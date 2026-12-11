/**
 * struct-field-reordering-dp.test.ts - Exhaustive permutation oracle, size
 * bounds, frame shape, pseudocode coverage, termination, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./struct-field-reordering-dp";

interface Field {
    name: string;
    size: number;
    align: number;
}

function packSize(fields: Field[]): number {
    let offset = 0;
    for (const field of fields) {
        offset = Math.ceil(offset / field.align) * field.align + field.size;
    }
    const maxAlign = fields.reduce((m, f) => Math.max(m, f.align), 1);
    return Math.ceil(offset / maxAlign) * maxAlign;
}

/** Try every permutation of the fields, no dynamic programming. */
function brute(fields: Field[]): number {
    let best = Number.POSITIVE_INFINITY;
    const used = new Array<boolean>(fields.length).fill(false);
    const order: Field[] = [];
    const walk = (): void => {
        if (order.length === fields.length) {
            best = Math.min(best, packSize(order));
            return;
        }
        for (let i = 0; i < fields.length; i += 1) {
            const field = fields[i];
            if (!field || used[i]) continue;
            used[i] = true;
            order.push(field);
            walk();
            order.pop();
            used[i] = false;
        }
    };
    walk();
    return best;
}

function frames(input: unknown = mod.defaultInput): VisualFrame[] {
    return Array.from(mod.run(input));
}

function answer(input: unknown): number {
    const all = frames(input);
    return Number(all[all.length - 1]?.meta.answer ?? Number.NaN);
}

describe("StructFieldReordering", () => {
    it("matches exhaustive permutation on small structs", () => {
        const cases: Field[][] = [
            [{ name: "a", size: 1, align: 1 }],
            [
                { name: "a", size: 1, align: 1 },
                { name: "b", size: 4, align: 4 },
            ],
            [
                { name: "a", size: 1, align: 1 },
                { name: "b", size: 8, align: 8 },
                { name: "c", size: 4, align: 4 },
            ],
            [
                { name: "a", size: 2, align: 2 },
                { name: "b", size: 1, align: 1 },
                { name: "c", size: 4, align: 4 },
                { name: "d", size: 1, align: 1 },
            ],
            [
                { name: "a", size: 1, align: 1 },
                { name: "b", size: 2, align: 2 },
                { name: "c", size: 1, align: 1 },
                { name: "d", size: 8, align: 8 },
                { name: "e", size: 4, align: 4 },
            ],
        ];
        for (const fields of cases) {
            expect(answer({ fields })).toBe(brute(fields));
        }
    });

    it("never beats the sum of sizes and never loses to declaration order", () => {
        const fields: Field[] = [
            { name: "a", size: 1, align: 1 },
            { name: "b", size: 8, align: 8 },
            { name: "c", size: 4, align: 4 },
            { name: "d", size: 1, align: 1 },
            { name: "e", size: 2, align: 2 },
        ];
        const optimal = answer({ fields });
        const total = fields.reduce((s, f) => s + f.size, 0);
        expect(optimal).toBeGreaterThanOrEqual(total);
        expect(optimal).toBeLessThanOrEqual(packSize(fields));

        const all = frames({ fields });
        const last = all[all.length - 1];
        const byName = new Map(fields.map((f) => [f.name, f]));
        const ordered = String(last?.meta.order ?? "")
            .split("")
            .map((name) => byName.get(name));
        expect(ordered.every((f) => f !== undefined)).toBe(true);
        expect(packSize(ordered as Field[])).toBe(optimal);
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const all = frames();
        const lines = mod.pseudocode ?? [];
        expect(lines.length).toBeGreaterThanOrEqual(5);
        expect(lines.length).toBeLessThanOrEqual(12);
        const used = new Set<number>();
        all.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.entities.length).toBeGreaterThan(5);
            expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            used.add(frame.codeLineNumber ?? 0);
        });
        expect(used.size).toBe(lines.length);
    });

    it("terminates and is deterministic", () => {
        const first = frames();
        const second = frames();
        expect(first.length).toBeLessThan(5000);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
