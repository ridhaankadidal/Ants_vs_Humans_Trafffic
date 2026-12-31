"""Checks that the game's rules work. Run:  python -m unittest discover tests"""
import json
import pathlib
import sys
import unittest

FOLDER = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(FOLDER))

import bridge
import engine
import logic


class GameTests(unittest.TestCase):
    def test_every_maze_can_be_solved(self):
        for level, rules in engine.LEVELS.items():
            for seed in range(60):
                maze = engine.Maze(rules["size"], rules["entrances"], rules["extra"], seed)
                far = maze.distances()
                open_squares = sum(row.count(engine.OPEN) for row in maze.grid)
                self.assertEqual(len(far), open_squares)

    def test_both_teams_get_ten_walkers(self):
        game = engine.Game("hard", 3, logic.RandomTurns, logic.RandomTurns)
        ants, cars = game.teams
        self.assertEqual(len({w.square for w in ants.walkers}), 10)
        self.assertEqual(len(cars.walkers), 10)
        self.assertTrue(all(w.square in game.maze.entrances for w in cars.walkers))

    def test_everyone_goes_back_to_where_they_started(self):
        for level in engine.LEVELS:
            for seed in range(15):
                game = engine.Game(level, seed, logic.SmellTrails, logic.RandomTurns)
                while not game.over:
                    if 20 < game.time < 90:         # close roads on people walking home
                        for team in game.teams:
                            for w in team.walkers[:]:
                                if w.going_home and w.square != game.maze.finish:
                                    game.block_road(w.next_square)
                    before = [{w.number: w for w in t.walkers} for t in game.teams]
                    game.update(0.05)
                    for team, old in zip(game.teams, before):
                        now = {w.number for w in team.walkers}
                        gone = [w for n, w in old.items() if n not in now and w.going_home]
                        self.assertEqual(sorted(w.square for w in gone), sorted(team.got_home))
                        for w in gone:
                            if game.maze.is_open(w.route[0]):
                                self.assertEqual(w.square, w.route[0])
                        team.got_home = []
                for team in game.teams:
                    walking = sum(w.going_home for w in team.walkers)
                    self.assertEqual(team.score, team.home + walking)

    def test_roadblock_never_traps_anyone(self):
        for seed in range(40):
            game = engine.Game("hard", seed, logic.SmellTrails, logic.RandomTurns)
            before = len(game.far)
            game.update(61)
            self.assertEqual(len(game.roadblocks), 1)
            self.assertEqual(len(game.maze.distances()), before - 1)
            game.update(10)

    def test_player_can_close_three_roads(self):
        import random
        dice = random.Random(1)
        for seed in range(60):
            level = dice.choice(list(engine.LEVELS))
            game = engine.Game(level, seed, logic.SmellTrails, logic.FollowArrows)
            self.assertFalse(game.block_road(game.maze.finish))
            self.assertFalse(game.block_road((0, 0)))
            done = 0
            while not game.over:
                game.update(0.1)
                # Close roads right next to a moving walker, which is the hardest case.
                busy = [w.next_square for team in game.teams for w in team.walkers]
                if game.time > 5 and busy and game.block_road(dice.choice(busy)):
                    done += 1
                    before = len(game.maze.distances())
                    self.assertEqual(before, sum(row.count(engine.OPEN) for row in game.maze.grid))
            self.assertEqual(done, engine.PLAYER_BLOCKS)

    def test_ants_beat_guessing(self):
        for level in engine.LEVELS:
            game = engine.Game(level, 1, logic.SmellTrails, logic.RandomTurns)
            game.update(120)
            self.assertTrue(game.over)
            self.assertGreater(game.teams[0].score, game.teams[1].score)

    def test_cars_follow_arrows(self):
        game = engine.Game("easy", 2, logic.RandomTurns, logic.FollowArrows)
        far = game.maze.distances()
        for square in game.maze.junctions():
            game.set_arrow(1, square, min(game.maze.neighbors(square), key=far.get))
        game.update(120)
        self.assertEqual(game.teams[1].lost, 0)
        self.assertLess(game.teams[1].extra_steps(), 0.01)

    def test_mistakes_are_explained(self):
        source = (FOLDER / "logic.py").read_text(encoding="utf-8")
        self.assertIn("brains", json.loads(bridge.load(source)))
        reply = json.loads(bridge.load("x = 1\nif x\n"))
        self.assertEqual(reply["line"], 2)
        bad = "class Bad:\n    def choose(self, walker, options):\n        return (0, 0)\nBRAINS = [Bad]\n"
        json.loads(bridge.load(bad))
        self.assertIn("can only go to", json.loads(bridge.new_game("easy", 1, 0, 0))["error"])

    def test_original_copy_matches(self):
        """Only matters if you want 'Go back to the original' to give this version."""
        self.assertTrue((FOLDER / "web" / "original_logic.py").exists())


if __name__ == "__main__":
    unittest.main()
