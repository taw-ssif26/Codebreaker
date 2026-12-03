import sys, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))
from game_runtime import simulate_mission

SOLUTIONS = {
    "m1": "forward()\n" * 5,
    "m2": "energy = 10\nopen_door()\n" + "forward()\n" * 5,
    "m3": "energy = 0\nforward()\nforward()\ncollect()\nforward()\ncollect()\nforward()\nif energy >= 5:\n    open_door()\nforward()\nforward()\n",
    "m4": "for i in range(3):\n    attack()\n    forward()\nforward()\nforward()\n",
    "m5": "weapons = []\ncollect()\nforward()\ncollect()\nforward()\ncollect()\nforward()\nforward()\nopen_door()\nforward()\nforward()\n",
    "m6": "def charge_pylon():\n    charge()\n\ncharge_pylon()\nforward()\ncharge_pylon()\nforward()\ncharge_pylon()\nopen_door()\nforward()\nforward()\nforward()\nforward()\n",
    "m7": "energy = 10\nif energy >= 5:\n    open_door()\nforward()\nforward()\nforward()\nforward()\n",
    "m8": "energy = 0\nfor i in range(2):\n    forward()\n    attack()\n    collect()\nif energy >= 6:\n    open_door()\nforward()\nforward()\nforward()\nforward()\n",
}

def test_all_mission_solutions_pass():
    for mission_id, code in SOLUTIONS.items():
        passed, message, _logs = simulate_mission(mission_id, code)
        assert passed, f"{mission_id}: {message}"

def test_incomplete_program_is_rejected():
    passed, message, _ = simulate_mission("m1", "forward()\n")
    assert not passed and "exit" in message

def test_energy_gate_blocks_until_enough():
    passed, message, logs = simulate_mission("m2", "energy = 3\nopen_door()\n" + "forward()\n" * 5)
    assert not passed and "ACCESS DENIED" in " ".join(logs)

def test_network_and_filesystem_blocked():
    for code in ["import os\nos.system('id')", "open('/etc/passwd').read()", "__import__('os').system('ls')"]:
        passed, message, _ = simulate_mission("m1", code)
        assert not passed

def test_loops_are_bounded():
    passed, message, _ = simulate_mission("m1", "while True:\n    forward()\n")
    assert not passed
    assert "while" in message.lower() or "limit" in message.lower()

def test_range_cap():
    passed, message, _ = simulate_mission("m1", "for i in range(100000):\n    forward()\n")
    assert not passed

def test_infinite_recursion_blocked():
    passed, message, _ = simulate_mission("m1", "def loop():\n    loop()\n\nloop()\n")
    assert not passed
