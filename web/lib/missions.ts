/**
 * MISSION CONTENT — beginner Python, taught the way people actually learn it.
 *
 * Story: someone wiped CodeBite Camp's showcase program the night before demo
 * day. The camp terminal (ORBIT-9) is dark except for one blinking prompt. Every
 * line you type brings a piece of it back.
 *
 * Design rules:
 *  - Missions are ordinary Python: print, variables, maths, text, if/else,
 *    loops, functions, lists. No walking a robot around a grid.
 *  - The starter is a scaffold, never the answer.
 *  - Hints are a ladder revealed one at a time; the last step describes the
 *    approach but never pastes the finished program.
 *  - `solution` is for automated tests only and is never rendered.
 */
export type Mission = {
  id: string; num: string; title: string; concept: string;
  xp: number; target: number; enabled: boolean; sort: number;
};

export const fallbackMissions: Mission[] = [
  {id:"p1",num:"01",title:"HELLO PROTOCOL",concept:"PRINT",xp:300,target:120,enabled:true,sort:0},
  {id:"p2",num:"02",title:"MEMORY CORE",concept:"VARIABLES",xp:400,target:150,enabled:true,sort:1},
  {id:"p3",num:"03",title:"POWER MATH",concept:"ARITHMETIC",xp:500,target:180,enabled:true,sort:2},
  {id:"p4",num:"04",title:"CLONE LOOP",concept:"LOOPS",xp:600,target:200,enabled:true,sort:3},
  {id:"p5",num:"05",title:"THE MACHINE",concept:"FUNCTIONS",xp:700,target:260,enabled:true,sort:4},
  {id:"p6",num:"06",title:"TEXT SIGNAL",concept:"STRINGS",xp:600,target:220,enabled:true,sort:5},
  {id:"p7",num:"07",title:"THE DOOR",concept:"IF / ELSE",xp:700,target:240,enabled:true,sort:6},
  {id:"p8",num:"08",title:"RESTORE ORBIT-9",concept:"LISTS",xp:1000,target:360,enabled:true,sort:7},
];

export type MissionBrief = {
  desc: string;
  briefing: string;
  goal: string;
  teach: string;
  starter: string;
  hints: string[];
  /** reference only, used by tests */
  solution: string;
};

export const missionBrief: Record<string, MissionBrief> = {
  p1: {
    desc: "ORBIT-9 is dark. Say hello and watch the screen wake up.",
    briefing: "Nothing on the screen yet. Just a blinking cursor. Type one line and I will show you what comes back.",
    goal: "Print exactly: Hello, Codebreakers!",
    teach:
      "print() is the first thing everyone learns. Text inside the brackets is called a string, and it goes inside quote marks. " +
      "Run it and the computer writes that text on the screen. That is the whole idea.",
    starter: "# print() shows text on the screen. Fill in the message.\nprint(\"\")\n",
    hints: [
      "print(\"\") is empty — there is no text between the quotes.",
      "Put the words Hello, Codebreakers! between the quote marks.",
      "The line should read: print(\"Hello, Codebreakers!\") — keep the quotes and the dot at the end.",
    ],
    solution: 'print("Hello, Codebreakers!")\n',
  },
  p2: {
    desc: "The screen works, but the suit has no power stored anywhere.",
    briefing: "Memory is empty. Everything I know disappears when the program ends unless you store it somewhere first.",
    goal: "Store 15 in a variable called power, then print it.",
    teach:
      "A variable is a name for a value you want to keep. power = 15 means \"remember 15 under the name power\". " +
      "You can use that name anywhere later, and the computer reads the value back for you.",
    starter: "# power = 15 stores the number 15 under the name power.\npower = 0\n\n# TODO: print the value so the terminal shows 15.\n",
    hints: [
      "power = 0 stores zero. That is why the terminal shows 0.",
      "Change the number to 15 so the name holds the right value.",
      "Then add a second line: print(power) — with no quotes, because you want the value, not the word.",
    ],
    solution: "power = 15\nprint(power)\n",
  },
  p3: {
    desc: "The reactor needs exactly 35 units after a small drain. Do the maths in code.",
    briefing: "The reactor starts at 50. A drain of 15 hits it before ignition. I could do this in my head, but do it in code so the machine can repeat it.",
    goal: "Start with energy = 50, subtract 15, and keep 35 as the answer.",
    teach:
      "Code does maths the way you write it: + adds, - subtracts, * multiplies and / divides. " +
      "You can store the result back into the same variable: energy = energy - 15 takes the value, subtracts, and puts it back.",
    starter: "# Start at 50, then subtract 15 from it.\nenergy = 50\nenergy = 0\n\n# TODO: fix the second line so energy ends up as 35.\n",
    hints: [
      "The second line throws away the 50 and stores 0 instead.",
      "Use the variable on both sides: energy = energy - 15.",
      "Add print(energy) to check the result is 35.",
    ],
    solution: "energy = 50\nenergy = energy - 15\nprint(energy)\n",
  },
  p4: {
    desc: "Eight charging lights. Writing the same line eight times is not the answer.",
    briefing: "I could ask you to type the same command over and over, but there is a shortcut, and it is the best part of programming.",
    goal: "Use a loop to print the numbers 1 to 8, then print the total, which is 36.",
    teach:
      "A for loop repeats the lines underneath it. for rung in range(1, 9): counts from 1 up to 8 (Python stops one before the " +
      "second number). Each pass through the loop adds the number into total.",
    starter: "# Repeat the indented lines for 1 up to 8.\ntotal = 0\nfor rung in range(1, 9):\n    total = 0\n\n# TODO: print each number, and add it to total.\n",
    hints: [
      "Inside the loop you want two things: print the current number and add it to total.",
      "The loop variable is rung. Inside the loop: print(rung) and total = total + rung, both indented.",
      "When the loop ends, the total of 1 to 8 is 36. Print total after the loop, not inside it.",
    ],
    solution: "total = 0\nfor rung in range(1, 9):\n    print(rung)\n    total = total + rung\nprint(total)\n",
  },
  p5: {
    desc: "One useful instruction, used three times. Give it a name.",
    briefing: "There is a rule I need to apply again and again. Instead of writing it over and over, name it once and call the name.",
    goal: "Write a function called double that doubles a number, use it on 8, and print 16.",
    teach:
      "A function is a name for a set of steps. def double(n): creates it, return sends a value back to whoever called it. " +
      "double(8) runs the function with n equal to 8. Change the steps once and every call follows.",
    starter: "# Finish the function so it returns double the input.\ndef double(n):\n    return 0\n\n# TODO: call the function with 8 and print the result.\n",
    hints: [
      "return 0 always gives back zero, no matter what was passed in.",
      "Multiply the input by two: return n * 2.",
      "Then print(double(8)) and the terminal should show 16.",
    ],
    solution: "def double(n):\n    return n * 2\n\nprint(double(8))\n",
  },
  p6: {
    desc: "Two halves of a message drifted apart. Join them back into one line.",
    briefing: "The display booted, but it shows two separate fragments. Text can be joined, like clicking two pieces of a broken sign together.",
    goal: "Join the two pieces and print: Codebreaker Tawsif reporting for duty",
    teach:
      "Text (a string) can be joined with the + sign. \"Codebreaker \" + \"Tawsif\" puts them together into one longer string. " +
      "Watch the space: if you forget it inside the quotes, the words run together.",
    starter: '# Join the two pieces with + and print the result.\npart1 = "Codebreaker "\npart2 = "Tawsif"\n\n# TODO: print the two parts joined into one line.\n',
    hints: [
      "part1 already ends with a space, so you do not need to add one.",
      "You can print the sum of two strings just like you print numbers: print(part1 + part2).",
      "Add the ending text too, so the sentence reads: Codebreaker Tawsif reporting for duty",
    ],
    solution: 'part1 = "Codebreaker "\npart2 = "Tawsif"\nprint(part1 + part2 + " reporting for duty")\n',
  },
  p7: {
    desc: "The door asks for a score. Program it to decide, instead of you deciding for it.",
    briefing: "This door used to check whether a Codebreaker scored 50 or more. Now it must decide by itself, and announce what it chose.",
    goal: "If score is 50 or more, print access granted. Otherwise print access denied.",
    teach:
      "An if statement lets the program choose. In Python you write if score >= 50: — note the colon — then indent the line that should " +
      "happen when the test is true. else: catches everything that does not pass the test.",
    starter: "# score is 82. Let the program decide.\nscore = 82\n\n# TODO: if score >= 50 you should print access granted, otherwise access denied.\nprint(\"nothing happens yet\")\n",
    hints: [
      "Start with if score >= 50: and the next line indented underneath.",
      "Add else: at the same indentation as if, then print access denied under it.",
      "With score = 82 the first branch runs, so the terminal should show: access granted",
    ],
    solution: 'score = 82\nif score >= 50:\n    print("access granted")\nelse:\n    print("access denied")\n',
  },
  p8: {
    desc: "The last piece of ORBIT-9 is a list. Put three things in it, then count them.",
    briefing: "This is the final screen. It needs a container for the tools we recovered, and it should be able to tell me how many there are.",
    goal: "Create an empty list called tools, add three tools to it, then print how many there are.",
    teach:
      "A list holds several values in one place: tools = [] is an empty list. .append() adds an item to the end. " +
      "len(tools) tells you how many items are inside. Lists are how real programs keep collections of things.",
    starter: "# Start with an empty list and add three tools.\ntools = []\n\n# TODO: append three tools, then print how many there are.\n",
    hints: [
      "Add one item at a time: tools.append(\"laser\").",
      "Add two more, so the list holds three items in total.",
      "Then print(len(tools)) and the terminal should show 3.",
    ],
    solution: 'tools = []\ntools.append("laser")\ntools.append("ice")\ntools.append("fire")\nprint(len(tools))\n',
  },
};

/** Commands and built-ins the student can use, shown in the reference panel. */
export const commandReference: { name: string; syntax: string; what: string }[] = [
  { name: "print", syntax: "print(...)", what: 'Show a value on the screen. Text needs quotes: print("hi").' },
  { name: "variable", syntax: "score = 10", what: "Store a value under a name so you can use it later." },
  { name: "maths", syntax: "+  -  *  /", what: "Add, subtract, multiply and divide numbers." },
  { name: "text join", syntax: '"a" + "b"', what: "Join two strings into one longer string." },
  { name: "if / else", syntax: "if x >= 50:", what: "Run indented lines only when a condition is true." },
  { name: "for loop", syntax: "for i in range(1, 5):", what: "Repeat the indented lines for each number." },
  { name: "function", syntax: "def double(n):", what: "Name a set of steps. Use return to send a value back." },
  { name: "list", syntax: "tools = []", what: "A container for several values. Add with .append()." },
  { name: "len", syntax: "len(tools)", what: "How many items are in a list, or letters in a string." },
];
