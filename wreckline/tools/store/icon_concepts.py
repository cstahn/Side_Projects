"""The four icon ideas; drift is the one in the app. Run through icon.py, which provides every helper used here.
The camera looks from the front of the car (+y in Blender) back along it, so picture right = -x."""
PIV = dict(hood=(0, .95, -.63), bumperF=(-.92, .36, -1.95))
HOOD, BUMPER, SCOOP = 3, 1, 19

def face():
    """The car stares you down out of the city glow. One lamp burns, the other is smashed and spitting sparks."""
    road(.62); world((.006, .007, .03), (.03, .010, .045), 1.)
    hit = chain(punch((.66, .60, -2.25), 1.0, (-.12, .05, .40), .5), punch((.80, .95, -1.75), .55, (-.02, -.10, .10), .8))
    up = about(PIV['hood'], rx=9, ry=-5); car(RED, lamps=15, dead=(1,), crumple=hit, parts={HOOD: up, SCOOP: up, BUMPER: about(PIV['bumperF'], ry=7, move=(0, .05, .01))})
    backdrop(-13, 1.9, 3.9, (1, .30, .03), (.17, .022, .055), 1.15); towers(-9)
    area((4.6, 2.6, 2.6), (0, 1.5, .6), SODIUM, 820, 1.4, 3); area((-4.4, 2.8, 1.9), (0, 1.8, .7), CYAN, 330, .7, 3); area((0, 5.2, 4.4), (0, 1.3, .9), (1, .55, .42), 330, 5, .7); area((0, -4.5, 3.0), (0, 0, 1.2), SODIUM, 1200, 5, .7)
    area((0, -.1, .17), (0, -.1, -1), MAGENTA, 85, 1.7, 4.1); area((0, 2.75, .30), (0, 6, .0), MAGENTA, 16, 1.6, .1)
    camera((0, 8.6, .50), (0, 0, .74), 116); a, al = render(); x, y = project((.60, 2.2, .66))
    a = sparks(a, x, y, 110, 118, 44, 430, grav=.55, width=3.2); a = a+screen_glow(x/PX, y/PX, .022, .022, (5, 2.2, .6), 1.); a = bloom(a, 1., (.55, .42, .3)); img = film(a, 1.0, 1.15, .5)
    yy, xx = np.mgrid[0:PX, 0:PX]/PX; lum = img.max(2); near = np.clip(1.25-np.hypot((xx-x/PX)/.34, (yy-y/PX)/.34), 0, 1); floor = np.clip((yy-.70)/.10, 0, 1)*np.clip(1.15-np.abs(xx-.5)/.42, 0, 1)*np.clip((1.0-yy)/.10, 0, 1)
    variant(img, np.clip((lum-.28)*1.7, 0, 1)*np.maximum(near, floor))

def smash():
    """The car goes through a glowing line and the line loses."""
    road(.6); world((.006, .007, .03), (.03, .012, .045), 1.)
    c = car(RED, lamps=26, crumple=punch((-.5, .5, -2.3), .8, (.02, .04, .22), .5)); c.rotation_euler = (math.radians(4), math.radians(-5), math.radians(28)); c.location = (0, 0, .10)
    r = random.Random(4); backdrop(-13, 1.6, 4.6, (.05, .22, .55), (.03, .03, .16), .7)
    for s in (-1, 1): tube([(-.35+s*(.55+i*.4), 2.75+(.22*math.sin(i*2.1) if i < 2 else 0), .92+(.20*math.cos(i*2.7) if i < 2 else 0)) for i in range(12)], MAGENTA, 9, .07)
    for i in range(22):
        t = r.uniform(0, 6.28); k = r.uniform(.35, 1.5); p = Vector((-.35+k*math.cos(t), 2.9+r.uniform(0, .8), 1.0+k*.8*math.sin(t))); q = Vector((r.gauss(0, 1), r.gauss(0, 1), r.gauss(0, 1))).normalized()*r.uniform(.02, .08); tube([p-q, p+q], MAGENTA, 9, r.uniform(.018, .04))
    area((4, 3, 3), (0, 0, .7), SODIUM, 700, 1.2, 3); area((-4.5, 1, 2.4), (0, 0, .7), CYAN, 420, .8, 3.5); area((0, 6, 4.5), (0, 0, .9), (.7, .55, 1), 120, 5, .6); area((0, 0, .16), (0, 0, -1), MAGENTA, 90, 1.5, 3.9)
    camera((-1.3, 8.6, .75), (-.32, .5, .86), 76, .06); a, al = render(); x, y = project((-.35, 2.75, .92))
    a = sparks(a, x, y, 160, 90, 75, 520, grav=.45, width=3); a = bloom(a, 1., (.55, .42, .3)); save(film(a, 1.1))

def line():
    """No car: a neon line that crashes. It dives into a W and bursts apart at the end."""
    road(.75); world((.004, .005, .022), (.02, .01, .035), 1.)
    pts = [(1.62, 1.95), (1.0, .30), (.32, 1.50), (-.32, .30), (-.82, 1.42)]; r = random.Random(9)
    tube([(x, 0, z) for x, z in pts], MAGENTA, 8, .14); tube([(x, .13, z) for x, z in pts], (1, .62, .85), 9, .035)
    for i in range(16):
        t = i/16; p = Vector((-(.90+t*.95+r.uniform(-.1, .1)), r.uniform(-.2, .5), 1.55+t*.6+r.uniform(-.25, .25)*(.4+t))); q = Vector((-(.5+r.gauss(0, .5)), r.gauss(0, .3), .9+r.gauss(0, .5))).normalized()*(.16*(1-t)+.04); tube([p-q, p+q], (1, .06+.3*t, .32*(1-t)+.03), 8, .10*(1-t)+.025)
    backdrop(-13, 1.2, 4.2, (.9, .25, .03), (.20, .02, .07), .55)
    camera((0, 8.4, .82), (0, 0, .98), 84); a, al = render(); x, y = project((-.84, 0, 1.48))
    a = sparks(a, x, y, 150, 50, 34, 480, grav=.35, width=3); a = bloom(a, 1., (.6, .5, .4)); save(film(a, 1.05))

def drift():
    """THE ICON. Wreck + line: the car slides through a bend, tears its nose open in a burst of sparks and leaves two ribbons of light."""
    road(.45, 1.2, lo=.22); world((.03, .035, .10), (.03, .02, .06), .8); h = math.radians(128); at = Vector((-.32, -.50, 0)); f = Matrix.Rotation(h, 3, 'Z')
    # the hit is on the corner that leads the slide: right front of the car, lower left of the picture
    hit = chain(punch((.78, .60, -2.20), 1.15, (-.20, .06, .52), .55), punch((.55, .90, -1.75), .7, (-.05, -.12, .16), .9)); up = about(PIV['hood'], rx=7, ry=-6, rz=5)
    c = car((.95, .15, .008), lamps=20, dead=(1,), crumple=hit, parts={HOOD: up, SCOOP: up, BUMPER: about(PIV['bumperF'], rz=-16, move=(0, .10, 0))}); c.rotation_euler = (0, 0, h); c.location = at
    C = at+f @ Vector((3.0, -1.7, 0))
    paint_line(C, 5.35, 0, 360, .16, (.75, .75, .72), dash=11, gap=9)
    for s, col in ((-.55, MAGENTA), (.55, CYAN)):
        v = at+f @ Vector((s, -2.30, .5))-C; tube([(C+Matrix.Rotation(math.radians(k*4), 3, 'Z') @ v).to_tuple() for k in range(40)], col, 8, .165)
    area((-4, 3, 5), at, SODIUM, 460, 2, 3); area((4.5, -2.5, 5), at, (.30, .55, 1), 150, 1, 4); g = area((at.x, at.y, .16), (at.x, at.y, -1), MAGENTA, 90, 2.0, 4.2); g.rotation_euler = (0, 0, h)
    camera((0, -.01, 14), (0, 0, 0), 80); a, al = render(); p = at+f @ Vector((.60, 1.93, .6)); x, y = project(p)
    a = sparks(a, x, y, 75, 66, 27, 520, grav=.10, width=5, power=8, seed=11); a = sparks(a, x, y, 45, 200, 48, 280, grav=.10, width=4, power=8, seed=5)
    a = a+screen_glow(x/PX, y/PX, .016, .016, (8, 3.2, .6), 1.2)+screen_glow(x/PX, y/PX, .13, .13, (.35, .085, .01), 1.2); a = bloom(a, 1., (.55, .42, .3)); img = film(a, 1.12, 1.12, .40)
    yy, xx = np.mgrid[0:PX, 0:PX]/PX; variant(img, np.clip((img.max(2)-.60)*3.2, 0, 1)*np.clip((np.hypot(xx-.12, yy-.12)-.26)/.10, 0, 1)*np.clip((np.hypot(xx-.99, yy-.77)-.055)/.04, 0, 1))
