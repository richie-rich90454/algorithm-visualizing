/**
 * number-of-ways-to-reorder-array-to-get-same-bst.test.ts - Permutation
 * enumeration oracle, frame shape, termination, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./number-of-ways-to-reorder-array-to-get-same-bst";

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Preorder signature of the BST built by inserting the values in order. */
function signature(order: number[]): string {
    interface Node {
        value: number;
        left: Node | null;
        right: Node | null;
    }
    let root: Node | null = null;
    for (const value of order) {
        const node: Node = { value, left: null, right: null };
        if (!root) {
            root = node;
            continue;
        }
        let cur: Node = root;
        for (;;) {
            if (value < cur.value) {
                if (cur.left) cur = cur.left;
                else {
                    cur.left = node;
                    break;
                }
            } else if (cur.right) {
                cur = cur.right;
            } else {
                cur.right = node;
                break;
            }
        }
    }
    const parts: string[] = [];
    const walk = (node: Node | null): void => {
        if (!node) {
            parts.push("#");
            return;
        }
        parts.push(String(node.value));
        walk(node.left);
        walk(node.right);
    };
    walk(root);
    return parts.join(",");
}

/** Count permutations that rebuild the same BST. */
function brute(nums: number[]): number {
    const target = signature(nums);
    let count = 0;
    const used = new Array<boolean>(nums.length).fill(false);
    const current: number[] = [];
    const permute = (): void => {
        if (current.length === nums.length) {
            if (signature(current) === target) count += 1;
            return;
        }
        for (let i = 0; i < nums.length; i += 1) {
            if (used[i]) continue;
            used[i] = true;
            current.push(nums[i] as number);
            permute();
            current.pop();
            used[i] = false;
        }
    };
    permute();
    return count;
}

describe("Reorder Array to Get the Same BST", () => {
    it("matches permutation enumeration on small arrays", () => {
        const cases = [
            [3, 4, 5, 1, 2],
            [2, 1, 3],
            [4, 2, 1, 3, 5],
            [1, 2, 3],
        ];
        for (const nums of cases) {
            const frames = collect({ nums });
            const last = frames[frames.length - 1];
            expect(last?.meta.ways).toBe(brute(nums));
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
