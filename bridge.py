"""
bridge.py  -  carries messages between the Python game and the web page.

You don't need to change this file. The brains are in logic.py.
"""
import json
import traceback
import types

import engine

game = None
brains = []


def explain(error):
    """Turn a Python error into a short message with a line number in logic.py."""
    line = None
    if isinstance(error, SyntaxError):
        line = error.lineno
        text = f"Python can't read this line: {error.msg}"
    else:
        for frame in traceback.extract_tb(error.__traceback__):
            if frame.filename == "logic.py":
                line = frame.lineno
        text = str(error) if isinstance(error, engine.BrainError) else f"{type(error).__name__}: {error}"
    return {"error": text, "line": line}


def safely(function):
    def run(*args):
        try:
            return json.dumps(function(*args))
        except Exception as error:
            return json.dumps(explain(error))
    return run


@safely
def load(source):
    """Run logic.py and list the brains in it."""
    global brains
    module = types.ModuleType("logic")
    exec(compile(source, "logic.py", "exec"), module.__dict__)
    found = getattr(module, "BRAINS", None)
    if not found:
        return {"error": "logic.py needs a BRAINS list at the bottom.", "line": None}
    for brain in found:
        if not hasattr(brain, "choose"):
            return {"error": f"{getattr(brain, '__name__', brain)} needs a choose() function.", "line": None}
    brains = list(found)
    return {"brains": [{
        "name": str(getattr(b, "NAME", b.__name__)),
        "about": str(getattr(b, "ABOUT", "")),
        "human": bool(getattr(b, "HUMAN", False)),
    } for b in brains]}


def describe_maze():
    maze = game.maze
    return {"grid": maze.grid, "junctions": maze.junctions(), "roadblocks": game.roadblocks}


@safely
def new_game(level, seed, left, right):
    global game
    game = engine.Game(level, seed, brains[left], brains[right])
    return {"size": game.maze.size, "finish": game.maze.finish, "entrances": game.maze.entrances,
            "seconds": game.rules["seconds"], "stepTime": 1 / engine.STEPS_PER_SECOND,
            **describe_maze(), **snapshot()}


@safely
def tick(dt, arrows, block):
    """Place any new arrows, close a road, move time forward, and report what to draw."""
    for team, square, target in json.loads(arrows):
        game.set_arrow(team, tuple(square), tuple(target) if target else None)
    closed = len(game.roadblocks)
    refused = block != "null" and not game.block_road(tuple(json.loads(block)))
    game.update(dt)
    result = snapshot()
    if len(game.roadblocks) > closed:
        result.update(describe_maze(), closed=game.roadblocks[closed:])
    result["refused"] = refused
    return result


def snapshot():
    teams = []
    for team in game.teams:
        walkers = []
        for w in team.walkers:
            if w.leaves_at is not None:
                continue                # still indoors
            old = w.came_from or w.square
            walkers.append([w.number, *old, *w.square, *w.next_square, round(w.step_began, 3), int(w.going_home)])
        smell = getattr(team.brain, "smell", None) or {}
        trail = []
        for step, amount in smell.items():
            try:
                (r1, c1), (r2, c2) = step
                if amount > 1.05:
                    trail.append([r1, c1, r2, c2, round(float(amount), 2)])
            except (TypeError, ValueError):
                pass                    # a brain may store its smells in its own way
        extra = team.extra_steps()
        teams.append({
            "score": team.score, "home": team.home, "gotHome": team.got_home, "lost": team.lost, "walkers": walkers, "smell": trail,
            "arrows": [[*a, *b] for a, b in getattr(team.brain, "arrows", {}).items()],
            "arrivals": team.arrivals, "gaveUp": team.gave_up,
            "extra": None if extra is None else round(extra, 3),
        })
        team.arrivals, team.gave_up, team.got_home = [], [], []
    result = {"time": round(game.time, 3), "over": game.over, "blocksLeft": game.blocks_left, "teams": teams}
    if game.over:
        result["history"] = [team.history for team in game.teams]
    return result
