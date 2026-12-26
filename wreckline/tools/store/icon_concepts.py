"""The compositions. Run through icon.py, which provides every helper used here. `launch` is the icon in the app; the others are in store/icon-concepts-v0.2.jpg.
From a camera at +x +y the car's nose points to the right of the picture and its right-hand side is seen."""
RED = 'b0140a'

def slide():
    """A corner of the car as close as a rival sees it: full lock, a bar of white lamps, tyre smoke lit from behind."""
    sky((.030, .060, .105), (.003, .007, .018), 1., glow=(.50, .74, 1), at=(-.70, -1, .16), wide=.42, strength=.55); road(.6, .022, speed=(2.6, -4.2)); c = car(paint=RED, steer=26, speed=4, lamps=2.6); cloud(c, density=8.)
    soft((-4.0, -7.0, 3.4), (0, -1, 1.1), (.66, .82, 1), 3000, 3.4, 2.4)                      # behind the cloud: makes it shine and draws the line along the roof
    soft((.4, .6, 4.4), (.1, .4, .6), NEUTRAL, 300, .7, 4.8)                                  # long box overhead: the crisp line on bonnet and roof
    soft((5.0, 1.4, 1.4), (.8, .6, .6), (1, .84, .70), 230, 4.4, .8); soft((1.0, 7.4, 2.2), (0, 2, .5), NEUTRAL, 170, 3.0, .8)
    camera((2.20, 4.45, .56), (.30, 1.05, .66), 40, roll=-6, focus=(.7, 2.2, .65), f=5.6); finish(*render(), exposure=1.1)

def slide_sun():
    """The same corner against a low sun: the dust glows."""
    sky((.42, .13, .035), (.012, .016, .045), 1., glow=(1, .44, .13), at=(-.70, -1, .12), wide=.34, strength=3.2); road(.6, .024, speed=(2.6, -4.2)); c = car(paint=RED, steer=26, speed=4, lamps=2.6); cloud(c, density=7., col=(.95, .82, .68))
    soft((-4.0, -7.0, 3.0), (0, -1, 1.1), SUN, 3000, 3.0, 2.0); soft((.4, .6, 4.4), (.1, .4, .6), NEUTRAL, 230, .7, 4.8)
    soft((5.0, 1.4, 1.4), (.8, .6, .6), (.60, .78, 1), 230, 4.4, .8); soft((1.0, 7.4, 2.2), (0, 2, .5), NEUTRAL, 150, 3.0, .8)
    camera((2.20, 4.45, .56), (.30, 1.05, .66), 40, roll=-6, focus=(.7, 2.2, .65), f=5.6); finish(*render(), exposure=1.05)

def launch():
    """THE ICON. All four wheels off the ground, the last sun behind its tail, and what it jumped through is still in the air."""
    sky((.060, .045, .080), (.004, .011, .042), 1., glow=(1, .34, .075), at=(-.16, -1, .035), wide=.25, strength=7.5); road(.45, .013, speed=(0, -14), rough=(.16, .44))
    c = car(paint=RED, steer=-12, speed=9, lamps=3., droop=.07); c.location = (0, 0, 1.0); c.rotation_euler = (math.radians(-8), math.radians(16), 0)
    cloud(None, density=7., col=(.88, .74, .62), at=(.35, -1.5, -.05), turn=4, scale=1.2)
    soft((-3.4, -6.6, 2.6), (0, 0, 1.6), SUN, 1900, 2.2, .9); soft((-3.0, -5.2, 6.4), (.1, .4, 1.6), (1, .74, .46), 620, 4.6, 1.3)                                     # the sun: a burning line along roof, shoulder and rear wing
    soft((1.0, .9, 5.6), (.1, .5, 1.4), NEUTRAL, 330, .45, 5.0)                                 # narrow box overhead: one crisp line down the bonnet
    soft((5.6, 2.2, 2.0), (.9, 0, 1.2), (.74, .84, 1), 170, 4.4, .45); soft((1.2, 7.4, 2.9), (.1, 1.8, 1.4), (.92, .95, 1), 190, 3.4, .45); soft((2.6, 5.4, .15), (0, 1.0, 1.3), WARM, 70, 3, .6)
    con = concrete(); burst(lambda s: chunk(s, con), 80, (-.3, -1.2, .35), (.12, -.05, .60), .80, 7, (.04, .46), .6, 3.6, keep=lambda p, s: p.y < 2.4 and not (abs(p.x) < 1.2+s and abs(p.y) < 2.5 and .7 < p.z < 2.7))
    sparks((-.2, -2.0, .75), (.1, -.7, .25), .45, 90, speed=8., power=45., r=.004)
    camera((1.96, 4.08, .84), (.01, .60, 1.45), 31.5, roll=5, focus=(.5, 2.0, 1.4), f=6.3); finish(*render(), exposure=1.05)

def breach():
    """Straight through a shop front and at you."""
    sky((.018, .028, .052), (.003, .005, .012), 1.); road(.6, .022, speed=(0, -6)); g = glass(); con = concrete()
    c = car(paint=RED, speed=5, lamps=2.8, steer=9); c.rotation_euler = (0, 0, math.radians(-19)); cloud(c, density=7., col=(.95, .84, .72))
    soft((-1.2, -7, 2.6), (0, 0, 1.0), WARM, 3000, 5.0, 2.6); soft((-4.2, 2.2, 2.6), (0, .8, .7), (.55, .74, 1), 360, 1.0, 3.6); soft((4.2, 3.0, 2.2), (0, 1, .6), (1, .80, .62), 260, 1.0, 3.2); soft((0, 1.0, 4.4), (0, .8, .7), NEUTRAL, 220, 3.4, .7)
    clear = lambda p, s: not (abs(p.x+.2) < 1.2+s and p.z < 1.4+s)
    burst(lambda s: shard(s, g), 120, (0, 1.6, .8), (0, .9, .25), .62, 9, (.03, .20), .7, 3.6, keep=clear); burst(lambda s: chunk(s, con), 30, (0, .6, .8), (0, .7, .3), .7, 8, (.03, .20), 1., 3.4, keep=clear)
    camera((.40, 6.4, .56), (-.05, .3, .80), 62, roll=4, focus=(0, 2.3, .6), f=5.6); finish(*render(), exposure=1.1)
