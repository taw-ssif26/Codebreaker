/**
 * Mission content — the teaching layer.
 *
 * Design rules (do not regress these):
 *  1. `starter` is a SCAFFOLD, never the answer. It may contain the commands the
 *     student already knows, but the thing being taught is always missing.
 *     (History: starters used to be full solutions, so missions "played
 *     themselves" and taught nothing.)
 *  2. `teach` explains the concept in plain language for a 13–18 year-old using
 *     only real-world analogies: no jargon without a definition.
 *  3. `hints` are a ladder, revealed one at a time. The last step explains the
 *     approach, never pastes the full program — students still type it.
 *  4. Copy avoids contractions that read as typos ("dont", "t like").
 *
 * `solution` exists only for the automated tests that assert each mission is
 * completable. It is never rendered to students.
 */
export type Mission = {
  id: string; num: string; title: string; concept: string;
  xp: number; target: number; enabled: boolean; sort: number;
};

export const fallbackMissions: Mission[] = [
  {id:"m1",num:"01",title:"WAKE THE ROBOT",concept:"COMMANDS",xp:300,target:120,enabled:true,sort:0},
  {id:"m2",num:"02",title:"MEMORY CORE",concept:"VARIABLES",xp:400,target:150,enabled:true,sort:1},
  {id:"m3",num:"03",title:"THE GATE",concept:"CONDITIONALS",xp:500,target:180,enabled:true,sort:2},
  {id:"m4",num:"04",title:"CLONE PROTOCOL",concept:"LOOPS",xp:600,target:200,enabled:true,sort:3},
  {id:"m5",num:"05",title:"INVENTORY",concept:"LISTS",xp:600,target:220,enabled:true,sort:4},
  {id:"m6",num:"06",title:"THE MACHINE",concept:"FUNCTIONS",xp:700,target:260,enabled:true,sort:5},
  {id:"m7",num:"07",title:"SYSTEM FAILURE",concept:"DEBUGGING",xp:700,target:240,enabled:true,sort:6},
  {id:"m8",num:"08",title:"NULL",concept:"FINAL PROTOCOL",xp:1000,target:360,enabled:true,sort:7},
];

export type MissionBrief = {
  /** one-line situation, shown on the mission card */
  desc: string;
  /** BYTE's opening line inside the mission */
  briefing: string;
  /** the concrete thing to achieve */
  goal: string;
  /** plain-language concept explanation, always visible */
  teach: string;
  /** code the student starts with — a scaffold, not an answer */
  starter: string;
  /** hint ladder: revealed one line at a time */
  hints: string[];
  /** reference only, used by tests */
  solution: string;
};

export const missionBrief: Record<string, MissionBrief> = {
  m1: {
    desc: "BYTE is offline in a half-lit relay station. Send five forward commands to reach the exit.",
    briefing: "I am awake. Barely. There is an open exit five tiles to my right, and my motors still work. Tell me where to go.",
    goal: "Move BYTE exactly five tiles right, onto the exit.",
    teach:
      "A command is an instruction you give the computer, written as a name followed by parentheses: forward(). " +
      "The robot does it immediately, then waits for the next instruction. Five forward() lines means five steps.",
    starter: "# Type one forward() per tile. There are five tiles to the exit.\nforward()\n",
    hints: [
      "One forward() moves BYTE one tile. Count the tiles between BYTE and the exit.",
      "That is five tiles, so you need five forward() lines.",
      "Copy the forward() line four more times, each on its own line, then press Run Code.",
    ],
    solution: "forward()\nforward()\nforward()\nforward()\nforward()\n",
  },
  m2: {
    desc: "The memory core is empty. Store enough energy to open the sealed gate, then get BYTE across.",
    briefing: "The gate is sealed. It only unlocks when my energy reads 10. I have 0, and there is a spare core you can write to.",
    goal: "Store 10 in the energy value, open the gate, then reach the exit.",
    teach:
      "A variable is a labelled box in the computer's memory. Writing energy = 10 puts the number 10 in a box called energy. " +
      "Anywhere the program says energy after that, the computer reads 10. The gate checks that box before it opens.",
    starter: "# Put the number 10 into the box named energy, then open the gate.\nenergy = 0\n\n# TODO: open the gate, then walk BYTE through it.\n",
    hints: [
      "energy = 0 stores the number 0. The gate needs the box to hold 10.",
      "Change that line to energy = 10. The gate reads the box, not your intentions.",
      "Then call open_door(), and follow with five forward() lines to cross to the exit.",
    ],
    solution: "energy = 10\nopen_door()\nforward()\nforward()\nforward()\nforward()\nforward()\n",
  },
  m3: {
    desc: "The gate only opens when energy reaches 5. Collect both cells, then decide with if.",
    briefing: "Two energy cells lie on my path ahead. The gate reads my energy and refuses to open below 5. Make me check before I try.",
    goal: "Collect both cells, then open the gate only if energy is at least 5.",
    teach:
      "An if statement lets the program choose. if energy >= 5: open_door() means \"check the box first; only open when it holds 5 or more\". " +
      "Lines tucked underneath an if belong to it — that indentation is how Python knows which lines are inside the decision.",
    starter: "energy = 0\nforward()\nforward()\ncollect()\nforward()\n\n# TODO: collect the second cell, then open the gate ONLY if energy >= 5.\nforward()\n",
    hints: [
      "collect() picks up a cell. The energy you already have is added to when you collect.",
      "After you collect both cells, energy will be 6. Write: if energy >= 5: and put open_door() on the next line, indented.",
      "Finish with forward() twice to pass through the open gate and reach the exit.",
    ],
    solution:
      "energy = 0\nforward()\nforward()\ncollect()\nforward()\ncollect()\nforward()\nif energy >= 5:\n    open_door()\nforward()\nforward()\n",
  },
  m4: {
    desc: "Three sentinels guard the bridge. Repeat your attack and movement with a loop.",
    briefing: "Three sentinels stand between me and the exit. Hitting each one by hand is three copies of the same code. There is a shorter way.",
    goal: "Clear all three sentinels with a loop, then step onto the exit.",
    teach:
      "A loop repeats the lines underneath it. for i in range(3): means \"do the following block three times\". " +
      "The block is the indented part. Each pass removes one sentinel, so three passes clear the bridge.",
    starter: "# range(3) repeats the indented block three times.\nfor i in range(3):\n    attack()\n\n# TODO: move between sentinels, then reach the exit.\n",
    hints: [
      "One sentinel sits directly in front of BYTE. attack() hits it, forward() steps into its place.",
      "Both need repeating, so both belong inside the loop. Add forward() on an indented line under the for.",
      "After the loop BYTE still has two tiles to travel. Add two forward() lines outside the loop (no indentation).",
    ],
    solution: "for i in range(3):\n    attack()\n    forward()\nforward()\nforward()\n",
  },
  m5: {
    desc: "The cargo cache holds three tools. Collect each into your list, then open the supply door.",
    briefing: "The supply door wants my inventory to hold all three tools: laser, ice and fire. Collect them and carry them for me.",
    goal: "Collect the three tools, keep them in a list, and open the supply door.",
    teach:
      "A list holds several items in one place, like a backpack. weapons = [] creates an empty backpack. " +
      "collect() drops what you pick up into that list, and the door checks that laser, ice and fire are all inside it.",
    starter: "# The backpack starts empty.\nweapons = []\n\n# TODO: walk the corridor, collect all three tools, then open the door\nforward()\n",
    hints: [
      "Three tools are on the floor ahead of BYTE. Each collect() takes the one you are standing on or facing.",
      "The tools sit two tiles apart, so you need forward() between the collect() calls.",
      "After the third collect(), call open_door(), then forward() twice to leave.",
    ],
    solution:
      "weapons = []\ncollect()\nforward()\ncollect()\nforward()\ncollect()\nforward()\nforward()\nopen_door()\nforward()\nforward()\n",
  },
  m6: {
    desc: "Three pylons line the corridor. Charge each one, open the core door, then walk BYTE out.",
    briefing: "Three pylons need charging from the tile in front of each. I am going to repeat myself a lot. Give my actions a name instead.",
    goal: "Write a function that charges a pylon, use it on all three, then open the door and leave.",
    teach:
      "A function is a named set of instructions you can use again and again. def charge_pylon(): defines it, " +
      "and charge_pylon() runs it. Change the instructions once and every call updates — that is why programmers bundle repeated work into functions.",
    starter: "# Define a function, then call it once per pylon.\ndef charge_pylon():\n    charge()\n\n# TODO: charge all three pylons, open the door, and reach the exit.\n",
    hints: [
      "charge_pylon() is already defined for you. Defining it does nothing until you call it.",
      "Each pylon is two tiles apart, so the pattern is: call, forward(), call, forward(), call.",
      "Then open_door(), followed by four forward() lines to reach the exit.",
    ],
    solution:
      "def charge_pylon():\n    charge()\n\ncharge_pylon()\nforward()\ncharge_pylon()\nforward()\ncharge_pylon()\nopen_door()\nforward()\nforward()\nforward()\nforward()\n",
  },
  m7: {
    desc: "NULL corrupted the gate script. Read the condition, fix the broken syntax, and restore the path.",
    briefing: "Someone edited my gate script and left it broken. It will not even start. Find the mistake, repair it, and get me out.",
    goal: "Repair the broken if line so the gate opens, then reach the exit.",
    teach:
      "This is debugging: the program is not wrong about what to do, it is written in a shape the computer cannot read. " +
      "In Python, an if line ends with a colon (:) and the lines it controls are indented beneath it. Either one missing breaks the whole file.",
    starter: "# NULL broke this line. Read it out loud, then repair it.\nenergy = 10\nif energy >= 5\n    open_door()\nforward()\nforward()\nforward()\nforward()\n",
    hints: [
      "Run it first and read the error. The error message tells you which line and which character is missing.",
      "if energy >= 5 is missing a colon at the end. A colon is how Python knows a block is starting.",
      "Add the colon after 5, keep the indentation in front of open_door(), then run it.",
    ],
    solution: "energy = 10\nif energy >= 5:\n    open_door()\nforward()\nforward()\nforward()\nforward()\n",
  },
  m8: {
    desc: "NULL CORE detected. Bring every skill: a loop, a collected power cell, a sentinel attack, and a gate override.",
    briefing: "This is the core. Two sentinels guard it and their energy cells will power the gate. Everything you learned goes here, and nothing is spelled out for you.",
    goal: "Clear both sentinels, collect their energy, open the core gate, and reach NULL.",
    teach:
      "Nothing new to learn — this is the exam. You need four things working together: a loop to repeat the clearing, collect() for the energy, " +
      "a condition to check energy before opening the gate, and forward() to walk in. Reuse the patterns from missions 1 to 7.",
    starter: "# Everything you need, you have already used. Build it.\nenergy = 0\nforward()\n",
    hints: [
      "Look at the map: two sentinels, each standing on an energy cell. You must attack first, then collect.",
      "That pair of actions repeats, so it belongs in a loop: for step in range(2): with attack() and collect() indented underneath.",
      "After both cells, energy is 6. Guard the gate with if energy >= 6:, put open_door() under it, then four forward() lines to reach NULL.",
    ],
    solution:
      "energy = 0\nfor i in range(2):\n    forward()\n    attack()\n    collect()\nif energy >= 6:\n    open_door()\nforward()\nforward()\nforward()\nforward()\n",
  },
};

/** Commands BYTE understands, shown in the mission reference panel. */
export const commandReference: { name: string; syntax: string; what: string }[] = [
  { name: "forward", syntax: "forward()", what: "Move one tile in the direction BYTE faces." },
  { name: "left / right", syntax: "left()  right()", what: "Turn 90°, without moving." },
  { name: "backward", syntax: "backward()", what: "Step one tile backwards." },
  { name: "attack", syntax: "attack()", what: "Destroy the sentinel directly in front of BYTE." },
  { name: "collect", syntax: "collect()", what: "Pick up the item BYTE stands on or faces." },
  { name: "open_door", syntax: "open_door()", what: "Unlock the gate if the requirements are met." },
  { name: "charge", syntax: "charge()", what: "Power the pylon BYTE is next to." },
  { name: "scan", syntax: "scan()", what: "Ask BYTE what is directly ahead." },
];
