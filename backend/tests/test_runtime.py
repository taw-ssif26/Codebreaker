import sys, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))
from game_runtime import simulate_mission

SOLUTIONS = {
    "p1": 'print("Hello, Codebreakers!")',
    "p2": "power = 15\nprint(power)\n",
    "p3": "energy = 50\nenergy = energy - 15\nprint(energy)\n",
    "p4": "total = 0\nfor rung in range(1, 9):\n    print(rung)\n    total = total + rung\nprint(total)\n",
    "p5": "def double(n):\n    return n * 2\n\nprint(double(8))\n",
    "p6": 'print("Codebreaker " + "Tawsif" + " reporting for duty")\n',
    "p7": 'score = 82\nif score >= 50:\n    print("access granted")\nelse:\n    print("access denied")\n',
    "p8": 'tools = []\ntools.append("wrench")\ntools.append("lamp")\ntools.append("cable")\nprint(len(tools))\n',
}

REJECTED = {
    "p1": '# print("Hello, Codebreakers!")\n',
    "p2": "print(15)\n",
    "p3": "energy = 50\n",
    "p4": "print(0)\n",
    "p5": "print(16)\n",
    "p6": 'print("hello")\n',
    "p7": 'score = 82\nprint("access denied")\n',
    "p8": "tools = [1, 2, 3]\n",
}

def test_all_mission_solutions_pass():
    for mission_id, code in SOLUTIONS.items():
        passed, message, _logs = simulate_mission(mission_id, code)
        assert passed, f"{mission_id}: {message}"

def test_comments_never_pass():
    for mission_id, code in REJECTED.items():
        passed, message, _logs = simulate_mission(mission_id, code)
        assert not passed, f"{mission_id} should not pass: {message}"

def test_incomplete_program_is_rejected():
    passed, message, _ = simulate_mission("p4", "total = 0\nfor rung in range(1, 9):\n    total = total + rung\n")
    assert not passed and "print" in message

def test_network_and_filesystem_blocked():
    for code in ["import os\nos.system('id')", "open('/etc/passwd').read()", "__import__('os').system('ls')"]:
        passed, message, _ = simulate_mission("p1", code)
        assert not passed

def test_loops_are_bounded():
    passed, message, _ = simulate_mission("p1", "while True:\n    forward()\n")
    assert not passed
    assert "while" in message.lower() or "limit" in message.lower()

def test_range_cap():
    passed, message, _ = simulate_mission("p1", "for i in range(100000):\n    forward()\n")
    assert not passed

def test_infinite_recursion_blocked():
    passed, message, _ = simulate_mission("p1", "def loop():\n    loop()\n\nloop()\n")
    assert not passed
