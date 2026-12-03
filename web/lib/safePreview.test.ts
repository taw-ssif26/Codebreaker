import { describe,expect,it } from "vitest";
import { fallbackMissions } from "./missions";
import { previewActions } from "./safePreview";

describe("safe mission preview",()=>{
  it("recognizes a command mission without evaluating user code",()=>{
    const result=previewActions(fallbackMissions[0],"forward()\nforward()\nforward()\nforward()\nforward()\n");
    expect(result.objective).toBe(true);
  });
  it("does not count comments as executable commands",()=>{
    const result=previewActions(fallbackMissions[0],"# forward()\nforward()\n");
    expect(result.objective).toBe(false);
    expect(result.steps[1]).toContain("1 forward");
  });
  it("checks loop concepts and core boss actions",()=>{
    const loop=previewActions(fallbackMissions[3],"for i in range(3):\n    attack()\n    forward()\n");
    const boss=previewActions(fallbackMissions[7],"for i in range(2):\n    forward()\ncollect()\nattack()\nopen_door()\nforward()\nforward()\n");
    expect(loop.objective).toBe(true); expect(boss.objective).toBe(true);
  });
});
