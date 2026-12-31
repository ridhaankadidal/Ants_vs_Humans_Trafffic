"""
lab.py  -  tests every brain on lots of mazes, with no graphics.

    python lab.py

Every brain gets the same mazes, so it's a fair test. Use the numbers for your charts:
they are also saved in lab_results.csv, which opens in Excel.
"""
import csv

from engine import LEVELS, Game
from logic import BRAINS

MAZES = 20          # how many mazes to try at each level


def main():
    rows = []
    for level in LEVELS:
        print(f"\n{level.upper()}   average of {MAZES} mazes")
        print(f"{'brain':28}{'finished':>10}{'gave up':>10}{'late trips':>22}")
        for brain in BRAINS:
            if getattr(brain, "HUMAN", False):
                continue                            # needs a person to play it
            finished = gave_up = 0
            extras = []
            for maze_number in range(1, MAZES + 1):
                game = Game(level, maze_number, brain, brain)
                game.update(game.rules["seconds"])
                team = game.teams[0]
                extra = team.extra_steps(20)
                finished += team.score
                gave_up += team.lost
                if extra is not None:
                    extras.append(extra)
                rows.append([level, maze_number, brain.NAME, team.score, team.lost,
                             "" if extra is None else round(extra * 100)])
            late = f"{100 * sum(extras) / len(extras):.0f}% too long" if extras else "none"
            print(f"{brain.NAME:28}{finished / MAZES:>10.1f}{gave_up / MAZES:>10.1f}{late:>22}")

    with open("lab_results.csv", "w", newline="") as file:
        writer = csv.writer(file)
        writer.writerow(["level", "maze", "brain", "finished", "gave_up", "last_20_trips_percent_too_long"])
        writer.writerows(rows)
    print('\n"Late trips" are the last 20 to finish. 0% means they took a perfect route.')
    print("Saved every result in lab_results.csv")


if __name__ == "__main__":
    main()
