/**
 * count-all-valid-pickup-delivery-options.test.ts - Independent permutation
 * oracle, frame shape, termination, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./count-all-valid-pickup-delivery-options";

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Count valid orderings by enumerating every permutation of labeled events. */
function oracle(orders: number): number {
    const tokens: string[] = [];
    for (let i = 0; i < orders; i += 1) {
        tokens.push(`P${i}`, `D${i}`);
    }
    let count = 0;
    const used = new Array<boolean>(tokens.length).fill(false);
    const placedPickup = new Set<number>();
    const delivered = new Set<number>();
    const walk = (depth: number): void => {
        if (depth === tokens.length) {
            count += 1;
            return;
        }
        for (let index = 0; index < tokens.length; index += 1) {
            if (used[index]) continue;
            const token = tokens[index] ?? "";
            const order = Number(token.slice(1));
            const isPickup = token.startsWith("P");
            if (!isPickup && !placedPickup.has(order)) continue;
            if (!isPickup && delivered.has(order)) continue;
            used[index] = true;
            if (isPickup) placedPickup.add(order);
            else delivered.add(order);
            walk(depth + 1);
            if (isPickup) placedPickup.delete(order);
            else delivered.delete(order);
            used[index] = false;
        }
    };
    walk(0);
    return count % 1_000_000_007;
}

describe("Count All Valid Pickup and Delivery Options", () => {
    it("matches exhaustive event-permutation enumeration", () => {
        for (const orders of [0, 1, 2, 3, 4]) {
            const frames = collect({ orders });
            const last = frames[frames.length - 1];
            expect(last?.meta.answer, String(orders)).toBe(oracle(orders));
        }
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = collect();
        const codeLines = mod.pseudocode ?? [];
        expect(codeLines.length).toBeGreaterThanOrEqual(5);
        expect(codeLines.length).toBeLessThanOrEqual(12);
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.meta).toBeTypeOf("object");
            expect(frame.codeLineNumber).toBeDefined();
            if (frame.codeLineNumber !== undefined) {
                expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
                expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
                expect(frame.codeLineNumber).toBeLessThan(codeLines.length);
                used.add(frame.codeLineNumber);
            }
        });
        expect(used.size).toBe(codeLines.length);
    });

    it("terminates and is deterministic", () => {
        const first = collect();
        const second = collect();
        expect(first.length).toBeLessThan(500);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
