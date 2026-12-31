# Ants vs Cars

Two copies of the same maze. On the left, ants look for food by leaving smells for each
other. On the right, **you** place arrows to steer the traffic. Get more cars to the middle
than the ants get ants, before they sniff out the best route.

The ants carry watermelon back to where they started. The cars, and the people walking, carry
groceries from the store in the middle back to their apartments.

![The game](screenshot.jpg)

The game's logic is real Python, and it's all in one file: [`logic.py`](logic.py).

## Play on your computer

You need Python 3 from [python.org](https://www.python.org/downloads/). Nothing else needs to be
installed, and it works without the internet. If you downloaded a zip, right-click it and choose
**Extract All** first. Then open a terminal in this folder and type:

    python play.py

The game opens in your web browser. Keep the terminal window open while you play. (Opening
`index.html` by double-clicking doesn't work, because browsers block Python that way.)

## How to play

- **Plan first:** nothing moves until you press **Start**, so take as long as you like to place arrows.
  You can keep changing them during the round.
- **Place an arrow:** drag from a circle on the car side. You can also point at a circle and press
  an arrow key, or tap it to turn it around.
- **Remove an arrow:** right-click it, or keep tapping until it's gone.
- **Block a road:** press **Block a road** (or B), then choose a road in either maze. It closes in both,
  so it's fair. You get 3 each round, on every level. Let a friend do it, so the driver has to rethink!
- Every car that reaches an arrow follows it. Cars with no arrow guess.
- **The big number** counts arrivals in the middle, and decides who wins. **Watermelons home** and
  **Groceries home** count the ones that made it all the way back.
- Every ant and car has limited energy on the way in. If it wanders too long, it's out.
- A round lasts 2 minutes. On **Hard**, a road also closes by itself halfway through.

| Level | Maze | Ways in | Energy |
|---|---|---|---|
| Easy | 11 x 11 | 2 | 40 steps |
| Medium | 15 x 15 | 3 | 60 steps |
| Hard | 19 x 19 | 4 | 100 steps |

## Change the code

A **brain** decides where an ant or a car goes next. At every square, the game asks it one
question: *"Here are the squares you can go to. Which one do you want?"*

    class MyBrain:
        NAME = "My brain"

        def choose(self, walker, options):
            options = dont_turn_back(walker, options)
            return random.choice(options)

1. Press **Change the code** in the game, or open `logic.py` in any editor.
2. Change `MyBrain`, then press **Save**.
3. In the menu, pick **My brain** for the ants or the cars, and press **Play**.

If there's a mistake, the game shows the line it's on. `print()` works too: the words show up under
the code. If you edit `logic.py` in another program, refresh the web page to load it.

**Things to try**

1. In `SmellTrails`, change `FADE` to 0, 0.02 and 0.3. What if smells never fade, or fade too fast?
2. Change `TRAIL_POWER` to 0, 1, 2 and 5. When do ants follow the crowd too much?
3. Make `MyBrain` prefer squares that aren't in `walker.visited`. Does it beat `RandomTurns`?
4. Give the cars `SmellTrails` and the ants your own brain, and watch them race at 4x speed.

## How the ants learn

1. At first, every ant guesses.
2. An ant that finds the food walks home the way it came and leaves a smell on the way.
3. Every ant has the same amount of smell to share out, so a **short** route gets **more** on each step.
4. The next ants usually follow the stronger smell, which makes it stronger still.
5. Smells slowly fade, so routes that stop working are forgotten.

One simplification: our smells also say which *direction* the food is in. Real ants
use other clues for that.

## Test brains for a science project

    python lab.py

This runs every brain on the same 20 mazes at each level, with no graphics, and saves the results
in `lab_results.csv`. The game's maze numbers work the same way: the same number always gives the
same maze.

## Put it on GitHub

1. On GitHub, create a new **public** repository.
2. Choose **uploading an existing file**, then drag in everything from **inside** this folder,
   including the `web` and `vendor` folders. Press **Commit changes**.
3. Open **Settings**, then **Pages**. Under **Source**, choose **Deploy from a branch**. Pick `main`
   and `/ (root)`, and press **Save**.
4. After a few minutes, the game is at `https://YOUR-NAME.github.io/YOUR-REPOSITORY/`.

If the page doesn't work, check that the empty file called `.nojekyll` was uploaded too.

On the website, each player's code changes are kept only in their own browser. To change the game
for everyone, press **Download** in the code editor and upload the new `logic.py` to GitHub.

## What's in the folder

| File | What it does |
|---|---|
| `logic.py` | **The brains. This is the one to read and change.** |
| `engine.py` | The maze, the clock and the scores |
| `lab.py` | Tests the brains without graphics |
| `play.py` | Starts the game on your computer |
| `bridge.py` | Passes messages between Python and the web page |
| `index.html`, `web/` | The screens, drawing and sounds |
| `vendor/` | Other people's free software: Pyodide (Python for browsers), CodeMirror (the code editor) and two font families |
| `tests/` | Checks that the rules work: `python -m unittest discover tests` |
