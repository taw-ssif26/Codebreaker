"""Server-side mission grading.

All eight missions are ordinary Python tasks (print, variables, maths, loops,
functions, text, if/else, lists) and are graded from what the sandboxed
interpreter actually produced: print() output, final variable values, and
anything stored explicitly with capture("name", value).

Nothing here reads a student's source text for keywords — a comment that says
"print hello" cannot pass. The interpreter in game_runtime.py evaluates the
program, and these functions judge the results.
"""
from __future__ import annotations

from typing import Any

CODE_MISSIONS = {"p1", "p2", "p3", "p4", "p5", "p6", "p7", "p8"}


def _norm(value: Any) -> str:
    text = " ".join(str(value if value is not None else "").split()).strip().lower()
    return text.rstrip(".!?")


def _num(value: Any) -> float:
    try:
        return float(str(value).strip())
    except (TypeError, ValueError):
        return float("nan")


def spoken_numbers(printed: list[str]) -> set[int]:
    """Numeric tokens that appeared on their own, so '35' matches but 'p35x' does not."""
    found: set[int] = set()
    for line in printed:
        token = line.strip()
        if token.lstrip("-").replace(".", "", 1).isdigit():
            found.add(int(float(token)))
    return found


def _merged(state: dict[str, Any], answers: dict[str, Any]) -> dict[str, Any]:
    merged = dict(state or {})
    merged.update(answers or {})
    return merged


def grade_code(mission_id: str, output: list[str], answers: dict[str, Any], state: dict[str, Any]) -> tuple[bool, str]:
    src = _merged(state, answers)
    printed = [_norm(line) for line in output]

    if mission_id == "p1":
        if "hello, codebreakers" in printed:
            return True, "Message printed. That is a real Python program."
        shown = ", ".join(f'"{line}"' for line in output[:4]) or "nothing yet"
        return False, f'print() should show exactly: Hello, Codebreakers!  You printed: {shown}'

    if mission_id == "p2":
        if "power" not in src:
            return False, "Create a variable called power and give it the value 15."
        if _num(src.get("power")) != 15:
            return False, f"power should hold 15 so the suit boots. It currently holds {src.get('power')}."
        if not any("15" in line for line in printed):
            return False, "Now print it, so the terminal shows 15."
        return True, "15 power stored and printed. That is a variable."

    if mission_id == "p3":
        if "energy" not in src:
            return False, "Create energy and set it to 50 first."
        if _num(src.get("energy")) != 35:
            return False, f"energy should be 35 after subtracting 15. It is {src.get('energy')}. Try energy = 50 - 15."
        if 35 not in spoken_numbers(printed):
            return False, "Print energy so the terminal shows 35."
        return True, "50 minus 15 is 35. Subtraction works."

    if mission_id == "p4":
        numbers = spoken_numbers(printed)
        counted = [n for n in numbers if 1 <= n <= 8]
        if len(counted) < 8:
            return False, f"The loop should print every number from 1 to 8. It printed {len(counted)} of them."
        if _num(src.get("total")) != 36:
            return False, f"Add each number into total inside the loop. total should be 36, it is {src.get('total', 'unset')}."
        if 36 not in numbers:
            return False, "Print total after the loop so the terminal shows 36."
        return True, "Eight passes, one total. That is a loop doing the work."

    if mission_id == "p5":
        if "double" not in (src.get("_funcs") or []):
            return False, "Define a function called double that takes one number."
        if 16 not in spoken_numbers(printed):
            return False, f"double(8) should give 16. The terminal shows: {', '.join(printed) or 'nothing yet'}."
        return True, "A function took an input, did work, and returned a result."

    if mission_id == "p6":
        if any("codebreaker tawsif reporting for duty" in line for line in printed):
            return True, "Two pieces of text joined into one. That is string concatenation."
        return False, "Join the two texts with + and print: Codebreaker Tawsif reporting for duty"

    if mission_id == "p7":
        opening = any("access granted" in line for line in printed)
        denied = any("access denied" in line for line in printed)
        if denied and not opening:
            return False, "A score of 82 is 50 or more, so the first branch should run and print access granted."
        if not opening:
            return False, "Nothing printed yet. Use if score >= 50: and print access granted."
        return True, "The condition was checked and the right branch ran."

    if mission_id == "p8":
        tools = answers.get("tools", src.get("tools"))
        if not isinstance(tools, list):
            return False, "Create an empty list called tools: tools = []"
        if len(tools) != 3:
            return False, f"The list should hold three tools. It holds {len(tools)}."
        if not any(line.strip() == "3" for line in printed):
            return False, "Then print how many there are: print(len(tools)) should show 3."
        return True, "A list held three items and len() counted them."

    return False, "Unknown mission objective."
