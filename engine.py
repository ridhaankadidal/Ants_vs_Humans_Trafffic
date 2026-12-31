"""
engine.py  -  the maze, the clock and the scores.

You don't need to change this file. The brains are in logic.py.
It has no drawing in it, so the same rules run in the game and in lab.py.
"""
import random
from collections import deque

WALL, OPEN = 1, 0
DIRECTIONS = [(-1, 0), (0, 1), (1, 0), (0, -1)]     # up, right, down, left

STEPS_PER_SECOND = 5
DOOR_GAP = 0.4                  # seconds between the first cars leaving one apartment
PLAYER_BLOCKS = 3               # roads the player may close in each round
START_TEAM = 10                 # walkers already in the maze when a round starts

# energy: steps a walker can take before it is too tired to go on
# extra:  how many inside walls are knocked down (0.14 = 14%)
LEVELS = {
    "easy":   {"size": 11, "energy": 40, "entrances": 2, "seconds": 120, "new_every": 2.0, "extra": 0.14, "block_at": None},
    "medium": {"size": 15, "energy": 60, "entrances": 3, "seconds": 120, "new_every": 1.6, "extra": 0.14, "block_at": None},
    "hard":   {"size": 19, "energy": 100, "entrances": 4, "seconds": 120, "new_every": 1.2, "extra": 0.14, "block_at": 60},
}


class Maze:
    """A grid of WALL and OPEN squares, with the finish in the middle."""

    def __init__(self, size, entrances, extra, seed):
        self.size = size
        self.dice = random.Random(seed)
        self.finish = (size // 2, size // 2)
        last = size - 2
        self.entrances = [(1, 1), (last, last), (1, last), (last, 1)][:entrances]
        self.grid = [[WALL] * size for _ in range(size)]
        self._dig()
        self._open_extra_walls(extra)

    def _dig(self):
        """Dig tunnels at random. At a dead end, go back and dig elsewhere."""
        self.grid[1][1] = OPEN
        trail = [(1, 1)]
        while trail:
            row, col = trail[-1]
            choices = [(dr, dc) for dr, dc in DIRECTIONS
                       if 0 < row + 2 * dr < self.size and 0 < col + 2 * dc < self.size
                       and self.grid[row + 2 * dr][col + 2 * dc] == WALL]
            if choices:
                dr, dc = self.dice.choice(choices)
                self.grid[row + dr][col + dc] = OPEN
                self.grid[row + 2 * dr][col + 2 * dc] = OPEN
                trail.append((row + 2 * dr, col + 2 * dc))
            else:
                trail.pop()

    def _open_extra_walls(self, extra):
        """Knock down some walls, so there is a short way AND a long way."""
        walls = [(r, c) for r in range(1, self.size - 1) for c in range(1, self.size - 1)
                 if self.grid[r][c] == WALL and r % 2 != c % 2]
        for r, c in self.dice.sample(walls, round(len(walls) * extra)):
            self.grid[r][c] = OPEN

    def is_open(self, square):
        row, col = square
        return 0 <= row < self.size and 0 <= col < self.size and self.grid[row][col] == OPEN

    def can_block(self, square):
        """Is this an open road we can close without trapping anyone?"""
        if not self.is_open(square) or square == self.finish or square in self.entrances:
            return False
        before = len(self.distances())
        self.grid[square[0]][square[1]] = WALL
        after = len(self.distances())
        self.grid[square[0]][square[1]] = OPEN
        return after == before - 1

    def neighbors(self, square):
        row, col = square
        return [(row + dr, col + dc) for dr, dc in DIRECTIONS
                if self.grid[row + dr][col + dc] == OPEN]

    def distances(self):
        """Steps from every square to the finish. Only the referee uses this."""
        far = {self.finish: 0}
        queue = deque([self.finish])
        while queue:
            square = queue.popleft()
            for nxt in self.neighbors(square):
                if nxt not in far:
                    far[nxt] = far[square] + 1
                    queue.append(nxt)
        return far

    def way_to(self, start, home):
        """The squares from start to home, last one first. Used only for walking home.

        If home itself was closed, this leads to the open square nearest to it.
        """
        came_from = {start: None}
        queue = deque([start])
        while queue:
            square = queue.popleft()
            for nxt in self.neighbors(square):
                if nxt not in came_from:
                    came_from[nxt] = square
                    queue.append(nxt)
        square = min(came_from, key=lambda s: abs(s[0] - home[0]) + abs(s[1] - home[1]))
        way = []
        while square != start:
            way.append(square)
            square = came_from[square]
        return way

    def junctions(self):
        """Squares where there is a choice to make, so an arrow is useful."""
        found = []
        for r in range(1, self.size - 1):
            for c in range(1, self.size - 1):
                square = (r, c)
                if self.grid[r][c] == OPEN and square != self.finish:
                    ways = len(self.neighbors(square))
                    if ways >= 3 or (ways == 2 and square in self.entrances):
                        found.append(square)
        return found

    def pick_roadblock(self):
        """Find the busiest square on the best routes that still leaves a way round."""
        far = self.distances()
        traffic = {}
        for square in self.entrances:
            while square != self.finish:
                square = min(self.neighbors(square), key=far.get)
                traffic[square] = traffic.get(square, 0) + 1
        traffic.pop(self.finish, None)
        best, best_score = None, None
        for (r, c), busy in traffic.items():
            if (r, c) in self.entrances or len(self.neighbors((r, c))) != 2:
                continue
            self.grid[r][c] = WALL
            after = self.distances()
            if len(after) == len(far) - 1:                  # nobody gets trapped
                detour = sum(after[e] - far[e] for e in self.entrances)
                if detour > 0:
                    score = (busy, -abs(detour - 14), r, c)
                    if best is None or score > best_score:
                        best, best_score = (r, c), score
            self.grid[r][c] = OPEN
        return best


class Walker:
    """One ant or one car."""

    def __init__(self, number, square, time):
        self.number = number
        self.square = square
        self.came_from = None
        self.visited = {square}
        self.steps = 0
        self.route = [square]           # the way here, with the loops taken out
        self.best = 0                   # fewest steps possible from its start
        self.going_home = False
        self.took_detour = False        # True if a road closed on its way home
        self.next_square = None         # where it is walking to right now
        self.leaves_at = None           # set while it is still waiting indoors
        self.step_began = time


class BrainError(Exception):
    """Something in logic.py went wrong. The message says what, in plain words."""


class Team:
    """One side of the screen: a brain and all its walkers."""

    def __init__(self, brain_class, maze, energy):
        self.maze = maze
        self.brain = brain_class()
        self.walks_home = getattr(brain_class, "WALKS_HOME", True)
        self.walkers = []
        self.energy = energy            # steps a walker can take before it gives up
        self.score = 0
        self.home = 0                   # walkers that carried their food all the way back
        self.lost = 0                   # walkers that ran out of energy
        self.trips = []                 # (steps taken, fewest possible) per finisher
        self.history = [0]              # the score, second by second
        self.arrivals = []              # finishers since the last drawing
        self.gave_up = []               # squares where walkers gave up, since then
        self.got_home = []              # squares where walkers got home, since then

    def add(self, number, square, time, best, leaves_at=None):
        walker = Walker(number, square, time)
        walker.best = best
        self.walkers.append(walker)
        if leaves_at is None:
            self._decide(walker)
        else:
            walker.leaves_at = leaves_at

    def _decide(self, walker):
        """Ask the brain where to go next, and check that the answer is allowed."""
        options = self.maze.neighbors(walker.square)
        answer = self.brain.choose(walker, list(options))
        if answer not in options:
            raise BrainError(
                f"{type(self.brain).__name__}.choose() gave back {answer!r}, but the "
                f"walker is on {walker.square} and can only go to {options}.")
        walker.next_square = answer

    def _arrive(self, walker, time):
        """The walker has reached the square it was heading for."""
        before, here = walker.square, walker.next_square
        walker.came_from, walker.square = before, here
        walker.step_began = time

        if walker.going_home:
            return self._keep_going_home(walker)

        walker.steps += 1
        walker.visited.add(here)
        if here in walker.route:                            # we walked in a loop: cut it
            del walker.route[walker.route.index(here) + 1:]
        else:
            walker.route.append(here)

        if here == self.maze.finish:
            self.score += 1
            self.trips.append((walker.steps, walker.best))
            self.arrivals.append(walker.number)
            if not self.walks_home:
                return False
            walker.going_home = True
            walker.way_home = walker.route[:-1]
            return self._keep_going_home(walker)

        if walker.steps >= self.energy:                     # too tired: out of the game
            self.lost += 1
            self.gave_up.append(here)
            return False
        self._decide(walker)
        return True

    def _keep_going_home(self, walker):
        """Take the next step home. Returns False once the walker has arrived."""
        if walker.way_home and walker.way_home[-1] not in self.maze.neighbors(walker.square):
            # A road closed on the way back, so go around it.
            walker.way_home = self.maze.way_to(walker.square, walker.route[0])
            walker.took_detour = True
        if not walker.way_home:
            self.home += 1
            self.got_home.append(walker.square)
            return False
        nxt = walker.way_home.pop()
        walker.next_square = nxt
        # On a detour it leaves no smell: this isn't a route it found by itself.
        if hasattr(self.brain, "step_home") and not walker.took_detour:
            self.brain.step_home(walker, nxt, walker.square)
        return True

    def update(self, time):
        step_time = 1 / STEPS_PER_SECOND
        staying = []
        for walker in self.walkers:
            keep = True
            if walker.leaves_at is not None:
                if time < walker.leaves_at:
                    staying.append(walker)
                    continue
                walker.step_began, walker.leaves_at = walker.leaves_at, None
                self._decide(walker)
            while keep and time - walker.step_began >= step_time:
                keep = self._arrive(walker, walker.step_began + step_time)
            if keep:
                staying.append(walker)
        self.walkers = staying

    def every_second(self):
        if hasattr(self.brain, "every_second"):
            self.brain.every_second()
        self.history.append(self.score)

    def extra_steps(self, last=10):
        """How much longer than perfect the latest trips were. 0 is perfect."""
        recent = self.trips[-last:]
        if not recent:
            return None
        return sum(s for s, _ in recent) / max(1, sum(b for _, b in recent)) - 1


class Game:
    """One round: two teams on two copies of the same maze."""

    def __init__(self, level, seed, left_brain, right_brain):
        rules = LEVELS[level]
        random.seed(seed)
        self.seed = seed
        self.rules = rules
        self.maze = Maze(rules["size"], rules["entrances"], rules["extra"], seed)
        self.far = self.maze.distances()
        self.teams = [Team(brain, self.maze, rules["energy"])
                      for brain in (left_brain, right_brain)]
        self.time = 0.0
        self.seconds_done = 0
        self.next_new = rules["new_every"]
        self.count = 0
        self.roadblocks = []            # every road closed so far
        self.surprise_done = False
        self.blocks_left = PLAYER_BLOCKS
        self.over = False
        self._place_first_walkers()

    def _add_to_both(self, square):
        """Both teams get a new walker on the same square at the same time."""
        self.count += 1
        for team in self.teams:
            team.add(self.count, square, self.time, self.far[square])

    def _place_first_walkers(self):
        """The first 10 ants begin on 10 different squares, none of them near the finish.

        The first 10 cars and people begin in the apartments, and come out one by one.
        """
        ants, cars = self.teams
        doors = self.maze.entrances
        squares = sorted(self.far, key=self.far.get)
        far_half = squares[len(squares) // 2:]
        for i, square in enumerate(self.maze.dice.sample(far_half, START_TEAM)):
            self.count += 1
            ants.add(self.count, square, self.time, self.far[square])
            door = doors[i % len(doors)]
            cars.add(self.count, door, self.time, self.far[door], leaves_at=i // len(doors) * DOOR_GAP)

    def update(self, dt):
        """Move time forward by dt seconds."""
        while dt > 1e-9 and not self.over:
            slice_ = min(dt, 0.05)
            dt -= slice_
            self.time += slice_
            self._update_slice()

    def _update_slice(self):
        rules = self.rules
        if self.time >= self.next_new:
            entrance = self.maze.entrances[self.count % len(self.maze.entrances)]
            self._add_to_both(entrance)
            self.next_new += rules["new_every"]
        if rules["block_at"] and not self.surprise_done and self.time >= rules["block_at"]:
            self._surprise_block()
        for team in self.teams:
            team.update(self.time)
        if int(self.time) > self.seconds_done:
            self.seconds_done = int(self.time)
            for team in self.teams:
                team.every_second()
        if self.time >= rules["seconds"] - 1e-6:
            self.over = True

    def _surprise_block(self):
        """On Hard, a busy road closes halfway through."""
        self.surprise_done = True
        square = self.maze.pick_roadblock()
        if square:
            self._close(square)

    def block_road(self, square):
        """The player closes a road. Returns False if that isn't allowed."""
        if self.over or self.blocks_left < 1 or not self.maze.can_block(square):
            return False
        self.blocks_left -= 1
        self._close(square)
        return True

    def _close(self, square):
        """Close a square in both mazes, because the teams share one maze."""
        self.maze.grid[square[0]][square[1]] = WALL
        self.roadblocks.append(square)
        self.far = self.maze.distances()
        for team in self.teams:
            getattr(team.brain, "arrows", {}).pop(square, None)
            for walker in team.walkers:
                if walker.next_square == square:            # it's in the way: turn round
                    if self.maze.is_open(walker.square):
                        walker.next_square = walker.square
                    else:                                   # the square behind just closed too
                        ways = self.maze.neighbors(walker.square)
                        walker.next_square = ways[0] if ways else square

    def set_arrow(self, team_number, square, target):
        """The player placed an arrow. target=None takes it away."""
        arrows = getattr(self.teams[team_number].brain, "arrows", None)
        if arrows is None or self.over:
            return
        if target is None:
            arrows.pop(square, None)
        elif target in self.maze.neighbors(square):
            arrows[square] = target
