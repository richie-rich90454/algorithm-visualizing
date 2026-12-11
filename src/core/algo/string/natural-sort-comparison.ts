/**
 * natural-sort-comparison.ts - Human-friendly ordering of mixed text and numbers.
 *
 * Plain lexicographic order puts "file10" before "file2" because "1" is smaller
 * than "2". Natural sort instead splits each string into runs of digits and
 * non-digits, compares digit runs by their numeric value, and compares text
 * runs lexicographically. This module sorts a list with insertion sort while
 * using that comparator.
 *
 *   Time:  O(n^2 · L) for n items of at most L characters
 *   Space: O(n) for the working list
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const CHUNK = /\d+|\D+/g;

/** Split into digit and non-digit runs, keeping the original text. */
function chunks(text: string): string[] {
    return text.match(CHUNK) ?? [];
}

/**
 * Compare two strings the way a person reads them: digit runs by value,
 * everything else by text.
 */
export function naturalCompare(a: string, b: string): number {
    const left = chunks(a);
    const right = chunks(b);
    const shared = Math.min(left.length, right.length);
    for (let i = 0; i < shared; i += 1) {
        const x = left[i] ?? "";
        const y = right[i] ?? "";
        const xNumeric = /^\d/.test(x);
        const yNumeric = /^\d/.test(y);
        if (xNumeric && yNumeric) {
            const xs = x.replace(/^0+/, "") || "0";
            const ys = y.replace(/^0+/, "") || "0";
            if (xs.length !== ys.length) return xs.length - ys.length;
            if (xs !== ys) return xs < ys ? -1 : 1;
        } else {
            const xl = x.toLowerCase();
            const yl = y.toLowerCase();
            if (xl !== yl) return xl < yl ? -1 : 1;
            if (x !== y) return x < y ? -1 : 1;
        }
    }
    return left.length - right.length;
}

function itemCell(index: number, label: string, state: EntityState): VisualEntity {
    return {
        id: `item-${index}`,
        type: "cell" as const,
        label,
        value: label,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: 0, col: index },
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { items?: string[] } | null) ?? {};
    const items =
        Array.isArray(task.items) && task.items.length > 0
            ? task.items.map((item) => String(item))
            : ["file10", "file2", "File1", "file02", "a1b10", "a1b2"];

    const list = [...items];
    let step = 0;
    let active = -1;
    let compared: [number, number] | null = null;
    let comparison = 0;

    const frame = (
        description: string,
        codeLineNumber: number,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => {
        const entities = list.map((label, index) =>
            itemCell(
                index,
                label,
                index === active ? "active" : compared?.includes(index) ? "comparing" : "idle",
            ),
        );
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: { order: [...list], comparison, ...meta },
        };
    };

    yield frame("Start with the list in its original order.", 0);
    step += 1;

    for (let i = 1; i < list.length; i += 1) {
        active = i;
        yield frame(`Take item ${i} and grow the sorted prefix.`, 1);
        step += 1;

        const key = list[i] ?? "";
        let j = i - 1;
        compared = null;
        yield frame(`Key is "${key}"; begin at position ${j}.`, 2);
        step += 1;

        while (j >= 0) {
            compared = [j, j + 1];
            comparison = naturalCompare(list[j] ?? "", key);
            yield frame(`Compare "${list[j] ?? ""}" with "${key}" → ${comparison}.`, 3, {
                left: list[j] ?? "",
                right: key,
                j,
            });
            step += 1;
            if (comparison <= 0) break;

            list[j + 1] = list[j] ?? "";
            yield frame(`Shift "${list[j] ?? ""}" one slot right.`, 4, { j });
            step += 1;

            j -= 1;
            yield frame(`Move left to position ${j}.`, 5, { j });
            step += 1;
        }

        compared = null;
        list[j + 1] = key;
        yield frame(`Insert "${key}" at position ${j + 1}.`, 6, { j });
        step += 1;
    }

    active = -1;
    yield frame(`Done: ${list.length} item(s) in natural order.`, 7, { sorted: [...list] });
}

const module: AlgorithmModule = {
    id: "natural-sort-comparison",
    name: "Natural Sort Comparison",
    category: "string",
    complexity: { time: "O(n^2 · L)", space: "O(n)" },
    defaultInput: { items: ["file10", "file2", "File1", "file02", "a1b10", "a1b2"] },
    visualType: "grid",
    run,
    pseudocode: [
        "start with the list in its original order",
        "for i ← 1 to n-1: grow the sorted prefix",
        "key ← list[i]; j ← i-1",
        "while j ≥ 0 and naturalCompare(list[j], key) > 0",
        "list[j+1] ← list[j]",
        "j ← j - 1 (shrink the numeric run)",
        "list[j+1] ← key",
        "done: return the sorted list",
    ],
    education: {
        intuition:
            "People expect file2 to come before file10, but character-by-character comparison disagrees because the first differing characters are 2 and 1. Natural sort fixes this by cutting each string into runs: a run of digits is compared as a number, while a run of other characters is compared as text. Equal-prefix runs simply move on to the next pair.",
        invariants: [
            "The prefix list[0..i-1] is always sorted under naturalCompare.",
            "The key is held outside the list while the prefix shifts right.",
            "Digit runs compare by numeric value, so leading zeros do not change the order.",
        ],
        correctness:
            "Insertion sort is correct for any total preorder: after each outer step the first i+1 items are sorted, and the inner loop moves the key left past every strictly larger neighbor. The comparator orders digit runs by value and text runs lexicographically, which is the definition of natural order, so the final list is naturally sorted.",
        complexityRationale:
            "Each comparison walks at most L characters, and insertion sort performs O(n^2) comparisons in the worst case, giving O(n^2 · L) time. The working list and the chunk arrays need O(n + L) space, reported as O(n).",
        uses: [
            "File browsers and media libraries that mix names with numbers",
            "Sorting version tags such as v2 and v10",
            "Human-friendly ordering of table columns",
        ],
        references: ["McIlroy, Natural Sorting, USENIX ;login: 2007"],
        workedExample:
            "Comparing file2 with file10 splits them into file + 2 and file + 10. The text runs tie, and 2 < 10 numerically, so file2 comes first even though the raw strings compare the other way.",
    },
};

export default module;
