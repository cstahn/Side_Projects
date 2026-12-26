# Playtester guide v0.1

You are a player, not a developer. **Do not read any file in `src/`, `tests/` or other `docs/`.** You know only what the screen shows.

## Playing
From `/home/user/Side_Projects/wreckline`:
```
node tools/play.mjs start NAME --touch            # an iPhone in landscape. Leave --touch away for keyboard
node tools/play.mjs do NAME "click PLAY; wait 1" --shots 2
node tools/play.mjs do NAME "thumb 0 1; thumb 0.5+BOOST 0.8; thumb -0.3 0.6" --shots 3      # touch
node tools/play.mjs do NAME "W 1; W+D 0.5; W+SHIFT 1.5; SPACE+A 0.6" --shots 4              # keyboard
node tools/play.mjs do NAME "bot racer 12" --shots 6 --cols 3      # watch the built-in driver when you want to see more, faster
node tools/play.mjs stop NAME                                       # always, at the end
```
Each command saves a picture and prints its path: look at it with the Read tool. `node tools/play.mjs --help x` lists everything. The first start takes one to two minutes. Game time stands still while you think. Act in short slices (0.3 to 1.5 s) while driving yourself; a real thumb reacts every 0.3 s, so do not expect perfect driving in long slices. Judge smoothness and speed only from the pictures (this machine has no graphics card), and sound not at all.

Drive yourself for at least half of your test. Use the bot to reach more places. Spend at least 25 commands.

## Reporting
1. **Every problem you found**, worst first: what you did, what happened, what you expected, picture path. Mark each: blocker / bad / minor.
2. **Scores 1 to 10** with one or two sentences of evidence each (picture paths): controls, crash satisfaction, clarity, variety, looks, "one more run". 8 = as good as a well-liked commercial phone game; 10 = best in class. Be strict and honest. A score without evidence does not count.
3. The three moments you enjoyed most and the three that annoyed you most.
4. What would make you play one more run.
