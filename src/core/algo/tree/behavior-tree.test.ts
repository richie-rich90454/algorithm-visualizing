import { describe, expect, it } from "vitest";
import behaviorTree from "./behavior-tree";

interface Spec {
    id: string;
    kind: string;
    key?: string;
    children?: Spec[];
}

/** Independent recursive evaluator used as the oracle. */
function oracle(
    spec: Spec,
    board: Record<string, boolean>,
): { status: string; board: Record<string, boolean> } {
    if (spec.kind === "condition") {
        return { status: board[spec.key ?? ""] ? "success" : "failure", board };
    }
    if (spec.kind === "action") {
        board[spec.key ?? spec.id] = true;
        return { status: "success", board };
    }
    if (spec.kind === "sequence") {
        for (const child of spec.children ?? []) {
            const result = oracle(child, board);
            if (result.status === "failure") {
                return result;
            }
        }
        return { status: "success", board };
    }
    for (const child of spec.children ?? []) {
        const result = oracle(child, board);
        if (result.status === "success") {
            return result;
        }
    }
    return { status: "failure", board };
}

function collect() {
    return [...behaviorTree.run(behaviorTree.defaultInput)];
}

describe("BehaviorTreeTick", () => {
    it("matches an independent recursive evaluator", () => {
        const input = behaviorTree.defaultInput as { tree: Spec; blackboard: Record<string, boolean> };
        const expected = oracle(input.tree, { ...input.blackboard });
        const frames = collect();
        const last = frames[frames.length - 1]!;
        expect(last.meta.status).toBe(expected.status);
        expect(last.meta.blackboard).toEqual(expected.board);
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = collect();
        const lines = behaviorTree.pseudocode ?? [];
        expect(lines.length).toBeGreaterThanOrEqual(5);
        const referenced = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("tree");
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            expect(typeof frame.meta).toBe("object");
            referenced.add(frame.codeLineNumber as number);
        });
        for (let line = 0; line < lines.length; line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
    });

    it("terminates and is deterministic", () => {
        const first = collect();
        const second = collect();
        expect(first.length).toBeGreaterThan(1);
        expect(first.length).toBeLessThan(1000);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
