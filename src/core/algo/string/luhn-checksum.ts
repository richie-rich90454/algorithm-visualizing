/**
 * luhn-checksum.ts - The Luhn modulus-10 check digit.
 *
 * The Luhn algorithm validates identification numbers such as credit card
 * numbers. Scan the digits from the right, doubling every second digit
 * (positions 1, 3, 5, ...), subtract 9 from any doubled value above 9, and add
 * everything up. A number is valid when the total is a multiple of 10.
 *
 *   Time:  O(n) over the digits
 *   Space: O(1) beyond the emitted frames
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

/** Keep only decimal digits. */
function digitsOf(text: string): string {
    return text.replace(/\D/g, "");
}

/** Value contributed by one digit at a position counted from the right. */
function contribute(digit: number, position: number): { value: number; doubled: boolean } {
    if (position % 2 === 0) return { value: digit, doubled: false };
    const doubled = digit * 2;
    return { value: doubled > 9 ? doubled - 9 : doubled, doubled: true };
}

function makeDigits(digits: string, states: Map<number, EntityState>): VisualEntity[] {
    return makeCharacters(digits).map((char) => {
        const index = Number(char.metadata["index"]);
        return { ...char, state: states.get(index) ?? "idle" };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { digits?: string } | null) ?? {};
    const raw = typeof task.digits === "string" ? digitsOf(task.digits).slice(0, 400) : "";
    const digits = raw.length > 0 ? raw : "79927398713";

    let step = 0;
    const frame = (
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeDigits(digits, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "text",
        meta: { digits, ...meta },
    });

    yield frame(new Map(), `Check "${digits}" with the Luhn algorithm.`, 0);
    step += 1;

    let sum = 0;
    for (let i = digits.length - 1; i >= 0; i -= 1) {
        const position = digits.length - 1 - i;
        const digit = digits.charCodeAt(i) - 48;
        const states = new Map<number, EntityState>();
        for (let k = 0; k < digits.length; k += 1) {
            states.set(k, k > i ? "sorted" : k === i ? "comparing" : "idle");
        }
        yield frame(states, `Position ${position} from the right holds digit ${digit}.`, 1, {
            position,
            digit,
            sum,
        });
        step += 1;

        const { value, doubled } = contribute(digit, position);
        if (doubled) {
            states.set(i, "highlight");
            yield frame(
                states,
                `Double ${digit} to ${digit * 2}${digit * 2 > 9 ? `, subtract 9 to get ${value}` : ""}.`,
                2,
                { position, digit, adjusted: value, doubled, sum },
            );
            step += 1;
        }

        sum += value;
        yield frame(states, `Add ${value}; the running sum is ${sum}.`, 3, {
            position,
            digit,
            adjusted: value,
            doubled,
            sum,
        });
        step += 1;
    }

    const valid = sum % 10 === 0;
    // The digit that, appended to this string, would make the whole number valid.
    let shifted = 0;
    for (let i = digits.length - 1, position = 1; i >= 0; i -= 1, position += 1) {
        shifted += contribute(digits.charCodeAt(i) - 48, position).value;
    }
    const checkDigit = (10 - (shifted % 10)) % 10;
    const finalStates = new Map<number, EntityState>();
    for (let k = 0; k < digits.length; k += 1) finalStates.set(k, "sorted");
    yield frame(
        finalStates,
        `The sum is ${sum}, ${valid ? "a multiple of 10, so the number is valid" : "not a multiple of 10, so the number is invalid"}.`,
        4,
        { sum, valid, checkDigit },
    );
}

const module: AlgorithmModule = {
    id: "luhn-checksum",
    name: "Luhn Checksum",
    category: "string",
    complexity: { time: "O(n)", space: "O(1)" },
    defaultInput: { digits: "79927398713" },
    visualType: "text",
    run,
    pseudocode: [
        "start with the digit string and a running sum of zero",
        "scan the digits from right to left, counting positions from zero",
        "double every digit in an odd position and subtract 9 when the result exceeds 9",
        "add the adjusted digit to the running sum",
        "the string passes when the final sum is a multiple of 10",
    ],
    education: {
        intuition:
            "The Luhn algorithm is a weighted checksum. Starting at the rightmost digit, every second digit is doubled and folded back into a single digit by subtracting 9 when needed. The weighted digits are summed, and a valid identifier always sums to a multiple of ten. The uneven weighting catches single-digit typos and most adjacent transpositions.",
        invariants: [
            "After processing i digits from the right, the running sum equals the weighted sum of exactly those i digits.",
            "The rightmost digit is never doubled, so the check digit keeps its face value.",
            "A doubled digit is always reduced to a single value between 0 and 9.",
        ],
        correctness:
            "Each digit contributes a fixed weight determined only by its position from the right, and the loop visits every position exactly once, so the final sum is exactly the Luhn weighted sum. The validity test is the definition: the sum is divisible by 10. Because doubling then subtracting 9 is congruent to doubling modulo 10, the sum modulo 10 is unchanged by the folding step, which is why the test still detects the intended errors.",
        complexityRationale:
            "The loop performs a constant amount of arithmetic per digit, so time is linear in the length of the string. Only a counter and a few scalars are needed, so auxiliary space is constant apart from the frames emitted for display.",
        uses: [
            "Validating credit card and debit card numbers",
            "Checking IMEI numbers on mobile devices",
            "Generating and verifying check digits in identifiers",
        ],
        references: [
            "Luhn, Computer for Verifying Numbers, US Patent 2,950,048 (1960)",
            "Knuth, The Art of Computer Programming, Volume 2, Section 4.5.4",
        ],
        workedExample:
            'For "79927398713" the doubled digits from the right become 2, 4, 10 -> 1, 14 -> 5, 18 -> 9, giving a total of 70. Since 70 is a multiple of 10, the string is valid.',
    },
};

export default module;
