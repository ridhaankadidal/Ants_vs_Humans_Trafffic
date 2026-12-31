"""
logic.py  -  THE BRAINS OF THE GAME

This is the file to read, explain and change. Everything else (the maze, the
drawing, the scores) lives in other files, and you can leave those alone.

HOW IT WORKS
A "brain" decides where a walker (an ant or a car) goes next. Every time a
walker reaches a new square, the game asks its brain one question:

        choose(walker, options)   ->   which square do you want next?

    options            the open squares next to the walker, like [(3, 4), (5, 4)]
    walker.square      where it is now, as (row, column). (0, 0) is the top left
    walker.came_from   the square it was on before this one (None at the start)
    walker.visited     every square it has been on so far
    walker.steps       how many steps it has taken

The brain must give back ONE of the options. That's all a brain has to do!
A walker that takes too many steps runs out of energy and is out of the game,
so good brains find SHORT routes.

To add your own brain, change MyBrain below, or copy it and give it a new name.
Then add it to the BRAINS list at the bottom, and it shows up in the game menu.
"""
import random


def dont_turn_back(walker, options):
    """Remove the square we just came from, unless it's a dead end."""
    ahead = [square for square in options if square != walker.came_from]
    if ahead:
        return ahead
    return options


# ----------------------------------------------------------------------------
# 1. THE ANTS
# ----------------------------------------------------------------------------
class SmellTrails:
    NAME = "Smell trails"
    ABOUT = "Ants leave a smell on routes that led to food. Short routes smell stronger."
    WALKS_HOME = True           # after eating, each ant walks back to where it began

    # ---- NUMBERS TO EXPERIMENT WITH ----
    DROP = 60                   # how much smell each ant has to share out
    FADE = 0.02                 # each second, 2% of every smell fades away
    TRAIL_POWER = 2             # 0 = ignore the smell, 2 = like it, 5 = obey it
    START_SMELL = 1             # a tiny smell everywhere, so ants still explore

    def __init__(self):
        # smell[(a, b)] is how good it smells to step from square a to square b.
        self.smell = {}

    def choose(self, walker, options):
        """Roll the dice, but a stronger smell gives a bigger chance."""
        options = dont_turn_back(walker, options)
        chances = []
        for square in options:
            smell = self.smell.get((walker.square, square), self.START_SMELL)
            chances.append(smell ** self.TRAIL_POWER)
        return random.choices(options, chances)[0]

    def step_home(self, walker, a, b):
        """An ant with food is walking home. It marks the way: "from a, go to b".

        Every ant has the same amount of smell to share over its whole route,
        so a SHORT route gets MORE smell on each step. This is the big idea!
        """
        amount = self.DROP / len(walker.route)
        self.smell[(a, b)] = self.smell.get((a, b), self.START_SMELL) + amount

    def every_second(self):
        """Old smells fade, so the ants can forget routes that stop working."""
        for step in self.smell:
            faded = self.smell[step] * (1 - self.FADE)
            self.smell[step] = max(faded, self.START_SMELL)


# ----------------------------------------------------------------------------
# 2. THE CARS
# ----------------------------------------------------------------------------
class FollowArrows:
    NAME = "You: place the arrows"
    ABOUT = "Cars follow the arrows you place. With no arrow, they guess."
    HUMAN = True                # tells the game to let the player place arrows

    def __init__(self):
        self.arrows = {}        # arrows[square] = the square the arrow points to

    def choose(self, walker, options):
        target = self.arrows.get(walker.square)
        if target in options:
            return target
        return random.choice(dont_turn_back(walker, options))


# ----------------------------------------------------------------------------
# 3. SIMPLE BRAINS TO COMPARE WITH
# ----------------------------------------------------------------------------
class RandomTurns:
    NAME = "Random turns"
    ABOUT = "Guesses at every junction and never learns."

    def choose(self, walker, options):
        return random.choice(dont_turn_back(walker, options))


class RightHand:
    NAME = "Right hand on the wall"
    ABOUT = "Always takes the right-most turn. It can drive in circles forever!"

    def choose(self, walker, options):
        row, col = walker.square
        if walker.came_from is None:
            return options[0]
        old_row, old_col = walker.came_from
        down, right = row - old_row, col - old_col      # which way we are facing

        turn_right = (row + right, col - down)
        straight = (row + down, col + right)
        turn_left = (row - right, col + down)
        for square in [turn_right, straight, turn_left]:
            if square in options:
                return square
        return walker.came_from                         # dead end: turn around


# ----------------------------------------------------------------------------
# 4. YOUR BRAIN  -  change this one!
# ----------------------------------------------------------------------------
class MyBrain:
    NAME = "My brain"
    ABOUT = "My own idea."

    def choose(self, walker, options):
        # Right now this just guesses, the same as RandomTurns.
        # Idea 1: pick a square that is not in walker.visited, if there is one.
        # Idea 2: copy SmellTrails, then change how the smell works.
        options = dont_turn_back(walker, options)
        return random.choice(options)


# The game menu shows these brains, in this order.
BRAINS = [SmellTrails, FollowArrows, RandomTurns, RightHand, MyBrain]
