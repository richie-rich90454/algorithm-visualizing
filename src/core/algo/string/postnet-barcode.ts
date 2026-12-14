/**
 * postnet-barcode.ts - POSTNET barcode encoding.
 *
 * POSTNET encodes each digit as five bars, exactly two of them tall, using the
 * 2-of-5 code with place values 7, 4, 2, 1, 0. A frame bar starts and ends the
 * symbol, and a check digit makes the digit sum a multiple of ten.
 *
 *   Time:  O(n) for n digits
 *   Space: O(n) for the bar pattern
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const PATTERNS: Record<string, string> = {
    "0": "11000",
    "1": "00011",
    "2": "00101",
    "3": "00110",
    "4": "01001",
    "5": "01010",
    "6": "01100",
    "7": "10001",
    "8": "10010",
    "9": "10100",
};

function cell(
    row: number,
    col: number,
    label: string,
    state: EntityState = "idle",
    value: string = label,
): VisualEntity {
    return {
        id: `cell-${row}-${col}`,
        type: "cell",
        label,
        value,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row, col },
    };
}

function readDigits(input: unknown): string {
    const task = (input as { zip?: unknown } | null) ?? {};
    const raw = typeof task.zip === "string" ? task.zip : "12345";
    const digits = raw.replace(/[^0-9]/g, "");
    return digits.length > 0 ? digits : "12345";
}

function toSymbols(pattern: string): string[] {
    return [...pattern].map((bit) => (bit === "1" ? "|" : "."));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const digits = readDigits(input);
    const bars: string[] = ["|"];
    let step = 0;
    let currentDigit = -1;
    let check = 0;

    const frame = (description: string, codeLineNumber: number, meta: VisualFrame["meta"] = {}): VisualFrame => {
        const entities: VisualEntity[] = [];
        [...digits].forEach((digit, index) => {
            const state: EntityState = index === currentDigit ? "comparing" : index < currentDigit ? "sorted" : "idle";
            entities.push(cell(0, index, digit, state));
        });
        if (currentDigit === digits.length) entities.push(cell(0, digits.length, String(check), "pivot"));
        bars.forEach((bar, index) => {
            entities.push(cell(1, index, bar, bar === "|" ? "active" : "idle"));
        });
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: { bars: bars.join(""), check, ...meta },
        };
    };

    yield frame("Start with a leading frame bar.", 0);
    step += 1;

    for (let index = 0; index < digits.length; index += 1) {
        currentDigit = index;
        const digit = digits[index] ?? "0";
        yield frame(`Take digit ${digit}.`, 1);
        step += 1;
        const pattern = PATTERNS[digit] ?? "11000";
        bars.push(...toSymbols(pattern));
        yield frame(`Append its 2-of-5 pattern ${pattern}.`, 2);
        step += 1;
    }

    const sum = [...digits].reduce((total, digit) => total + Number(digit), 0);
    check = (10 - (sum % 10)) % 10;
    currentDigit = digits.length;
    yield frame(`The digit sum is ${sum}, so the check digit is ${check}.`, 3);
    step += 1;

    bars.push(...toSymbols(PATTERNS[String(check)] ?? "11000"));
    yield frame(`Append the check pattern ${PATTERNS[String(check)] ?? "11000"}.`, 4);
    step += 1;

    bars.push("|");
    yield frame("Append the trailing frame bar.", 5);
    step += 1;

    yield frame(`Done: ${bars.length} bars for ${digits.length} digits plus a check digit.`, 6);
}

const module: AlgorithmModule = {
    id: "postnet-barcode",
    name: "POSTNET Barcode",
    category: "string",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { zip: "12345" },
    visualType: "grid",
    run,
    pseudocode: [
        "bars ← [frame bar]",
        "for each digit d of the zip code:",
        "append the 5-bar pattern for d (exactly two tall bars)",
        "check ← (10 − (sum of digits mod 10)) mod 10",
        "append the pattern for the check digit",
        "append the closing frame bar",
        "done: the barcode has 5·(n+1) + 2 bars",
    ],
    education: {
        intuition:
            "POSTNET prints digits as short and tall bars. Each digit uses five bars with exactly two tall ones, so a scanner can classify every digit by which two positions are tall. Frame bars bracket the symbol and a check digit guards against misreads.",
        invariants: [
            "Every digit pattern has exactly five bars, two of them tall.",
            "The digit sum plus the check digit is a multiple of ten.",
            "Frame bars appear only at the two ends of the symbol.",
        ],
        correctness:
            "The 2-of-5 table assigns each digit a unique pair of tall bars, so the pattern decodes unambiguously. The check digit is chosen to make the total sum divisible by ten, which detects any single-digit error and many transpositions. Concatenating the per-digit patterns between frame bars yields the complete barcode.",
        complexityRationale:
            "Each digit contributes a constant five bars, so the symbol length and the work are linear in the number of digits.",
        uses: [
            "Legacy US postal mail sorting",
            "Teaching 2-of-5 barcode symbologies and check digits",
            "Exercises in error detection",
        ],
        references: [
            "USPS Postal Bulletin, POSTNET barcode specification",
            "Kato, Bar Code Symbologies, chapter on numeric 2-of-5 codes",
        ],
        workedExample:
            'For ZIP 12345 the digit sum is 15, so the check digit is 5. Digit 5 is 01010, meaning short-tall-short-tall-short between the frame bars.',
    },
};

export default module;
