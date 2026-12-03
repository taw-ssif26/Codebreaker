import { describe,expect,it } from "vitest";
import { previewActions } from "./safePreview";

describe("safe mission preview",()=>{
  it("summarizes prints without executing the program",()=>{
    const result=previewActions({id:"p1",concept:"PRINT"},'print("Hello, Codebreakers!")\n');
    expect(result.steps[1]).toContain("1 print");
    expect(result.steps.join(" ")).not.toContain("Hello, Codebreakers!");
  });
  it("does not count commented-out lines",()=>{
    const result=previewActions({id:"p1",concept:"PRINT"},'# print("nope")\npower = 15\n');
    expect(result.steps[1]).toContain("0 print");
  });
  it("reports loops, functions and variables that the student started",()=>{
    const loop=previewActions({id:"p4",concept:"LOOPS"},"for rung in range(1, 9):\n    total = total + rung\n");
    const fn=previewActions({id:"p5",concept:"FUNCTIONS"},"def double(n):\n    return n * 2\n");
    expect(loop.steps.join(" ").toLowerCase()).toContain("loop found");
    expect(fn.steps.join(" ").toLowerCase()).toContain("function defined");
  });
  it("never claims the objective is met — only the grader decides",()=>{
    const result=previewActions({id:"p1",concept:"PRINT"},'print("Hello, Codebreakers!")\n');
    expect(result.objective).toBe(false);
    expect(result.steps.join(" ")).toContain("validator");
  });
});
