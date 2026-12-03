/**
 * Mission checkers.
 *
 * Two families of mission:
 *
 *  A. CODE missions  — the student writes ordinary Python and the result is
 *     graded from what their program actually produced: `print()` output, or
 *     values stored with `capture("name", expr)`. No walking a robot around, no
 *     hand-holding: mission 1 is literally `print("Hello, Codebreakers!")`.
 *
 *  B. SIM missions   — the tile world (BYTE) is still available, but only for
 *     the two ideas where seeing movement genuinely teaches something: loops
 *     repeating an action, and functions bundling repeated work.
 *
 * Everything here reads the interpreted world, never the raw source text, so a
 * student cannot pass by writing a comment that looks like the answer.
 */

export type Check = { pass: boolean; msg: string };

const norm = (value: unknown) =>
  String(value ?? "").trim().toLowerCase().replace(/\s+/g, " ").replace(/[.!?]+$/, "");

const num = (value: unknown) => Number(String(value ?? "").trim());

export type GradeInput = {
  /** lines produced by print() */
  output: string[];
  /** values recorded with capture("name", value) */
  answers: Record<string, unknown>;
  /** variable names that existed when the program finished */
  vars: Record<string, unknown>;
};

const printedNumbers = ({ output }: GradeInput) =>
  output.map(line => line.trim()).filter(line => /^-?\d+(\.\d+)?$/.test(line)).map(Number);

/** One grader per mission. Every mission is graded on what the program produced. */
export const codeChecks: Record<string, (input: GradeInput) => Check> = {
  // 1 · print
  p1: ({ output }) => {
    const hit = output.some(line => norm(line) === "hello, codebreakers");
    return hit
      ? { pass: true, msg: "Message printed. That is a real Python program." }
      : { pass: false, msg: `print() should show exactly: Hello, Codebreakers!  You printed: ${output.length ? output.map(o => `"${o}"`).join(", ") : "nothing yet"}` };
  },

  // 2 · variables
  p2: ({ answers, vars, output }) => {
    const source = { ...vars, ...answers };
    if (!("power" in source)) return { pass: false, msg: "Create a variable called power and give it the value 15." };
    if (num(source.power) !== 15) return { pass: false, msg: `power should hold 15 so the suit boots. It currently holds ${source.power}.` };
    if (!output.some(line => line.trim() === "15")) return { pass: false, msg: "Now print it, so the terminal shows 15." };
    return { pass: true, msg: "15 power stored and printed. That is a variable." };
  },

  // 3 · subtraction
  p3: ({ answers, vars, output }) => {
    const source = { ...vars, ...answers };
    if (!("energy" in source)) return { pass: false, msg: "Start with energy = 50." };
    if (num(source.energy) !== 35) return { pass: false, msg: `energy should be 35 after subtracting 15. It is ${source.energy}. Try energy = energy - 15.` };
    if (!printedNumbers({ output, answers, vars }).includes(35)) return { pass: false, msg: "Print energy so the terminal shows 35." };
    return { pass: true, msg: "50 minus 15 is 35. Subtraction works." };
  },

  // 4 · loop
  p4: ({ output, answers, vars }) => {
    const source = { ...vars, ...answers };
    const numbers = printedNumbers({ output, answers, vars });
    const counted = numbers.filter(n => n >= 1 && n <= 8);
    if (counted.length < 8) return { pass: false, msg: `The loop should print every number from 1 to 8. It printed ${counted.length} of them.` };
    if (num(source.total) !== 36) return { pass: false, msg: `Add each number into total inside the loop. total should be 36, it is ${source.total ?? "unset"}.` };
    if (!numbers.includes(36)) return { pass: false, msg: "Print total after the loop so the terminal shows 36." };
    return { pass: true, msg: "Eight passes, one total. That is a loop doing the work." };
  },

  // 5 · functions
  p5: ({ output, answers, vars }) => {
    const source = { ...vars, ...answers };
    const values = printedNumbers({ output, answers, vars });
    if (output.some(line => line.trim() === "0")) return { pass: false, msg: "The function still returns 0. Return the input multiplied by 2." };
    if (!values.includes(16)) return { pass: false, msg: `double(8) should give 16. The terminal shows: ${output.length ? output.join(", ") : "nothing yet"}.` };
    return { pass: true, msg: "A function took an input, did work, and returned a result." };
  },

  // 6 · text
  p6: ({ output }) => {
    const hit = output.some(line => norm(line) === "codebreaker tawsif reporting for duty");
    return hit
      ? { pass: true, msg: "Two pieces of text joined into one. That is string concatenation." }
      : { pass: false, msg: "Join the two texts with + and print: Codebreaker Tawsif reporting for duty" };
  },

  // 7 · if / else
  p7: ({ output }) => {
    const opening = output.some(line => norm(line) === "access granted");
    const denied = output.some(line => norm(line) === "access denied");
    if (denied && !opening) return { pass: false, msg: "A score of 82 is 50 or more, so the first branch should run and print access granted." };
    if (!opening) return { pass: false, msg: "Nothing printed yet. Use if score >= 50: and print access granted." };
    return { pass: true, msg: "The condition was checked and the right branch ran." };
  },

  // 8 · lists
  p8: ({ answers, vars, output }) => {
    const source = { ...vars, ...answers };
    const tools = source.tools;
    if (!Array.isArray(tools)) return { pass: false, msg: "Create an empty list first: tools = []" };
    if (tools.length !== 3) return { pass: false, msg: `The list should hold three tools. It holds ${tools.length}.` };
    if (!output.some(line => line.trim() === "3")) return { pass: false, msg: "Then print how many there are: print(len(tools)) shows 3." };
    return { pass: true, msg: "A list held three items and len() counted them." };
  },
};

/** Human-readable objective, used by the UI and by API messages. */
export const objectiveText: Record<string, string> = {
  p1: "Print the message: Hello, Codebreakers!",
  p2: "Store 15 in a variable called power and print it.",
  p3: "Start at 50, subtract 15, and print the result.",
  p4: "Use a loop to print 1 to 8 and add them up to 36.",
  p5: "Write a function double(n), call it with 8, print 16.",
  p6: "Join two strings with + and print the sentence.",
  p7: "Decide with if/else and print access granted.",
  p8: "Put three tools in a list and print how many there are.",
};
