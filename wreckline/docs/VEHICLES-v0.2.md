# TOTAL LOSS CLUB: Vehicles v0.2

*Changed in v0.2: all 22 vehicles were modelled again as cars of today. Names, talents, tasks, goals, handling and the numbers for the collision boxes did not change: they are in `docs/VEHICLES-v0.1.md`. This page says what the vehicles look like now.*

Paint is what each one leaves the factory with (`STOCK` in `src/tasks/economy.ts`). Length, width and height are of the model in `public/assets/cars.bin`, with mirrors, aerials and roof signs.

## The fourteen you drive
| id | Name | What you see | Stock paint | L x W x H (m) |
|---|---|---|---|---|
| rivet | RIVET | Muscle coupe. A bar of small round lamps across the whole nose and the same in red behind, one off-centre stripe, a low scoop, four round tailpipes | deep red, bone stripe | 4.66 x 2.03 x 1.34 |
| pico | PICO | Three-door hatchback on wide arches, wing over the rear window, white wheels, red calipers | yellow, black | 3.55 x 1.85 x 1.59 |
| tusk | TUSK | Lifted pickup with square lamps in a U of light, winch bumper, roll bar with a light bar, mud tyres | olive, black | 5.40 x 2.18 x 2.09 |
| vesper | VESPER | Long, low GT. Narrow lamps, wide oval mouth, one line of light from tail to tail | dark plum, pale silver | 4.80 x 2.08 x 1.13 |
| dunerat | DUNE RAT | Desert buggy: open tube cage, long springs, light bar, a flag on a whip | bone, black | 4.05 x 2.10 x 2.56 |
| ballast | BALLAST | Armoured bank van with small thick windows, rivets, amber bar on the roof, "Heavy & Sons" on the side | grey, ochre line | 5.86 x 2.35 x 2.56 |
| switchblade | SWITCHBLADE | A wedge that nearly touches the road, high wing, slatted engine cover, tail lamps like two blades | black, dark red | 4.89 x 2.15 x 1.21 |
| lastsupper | LAST SUPPER | Ice cream van with awning, hatch and menu board, loudspeakers, and a cone on the roof as tall as the van | bone, pink | 5.27 x 2.30 x 4.67 |
| oldflame | OLD FLAME | Open hot rod: engine outside with bright intake pipes, wire wheels in front, very wide tyres behind | petrol blue, copper | 3.96 x 1.86 x 1.32 |
| meter | FARE ENOUGH | Taxi with a chequered line, bronze wheels and a roof sign with its name | taxi yellow, black | 4.77 x 2.02 x 1.66 |
| towtruck | FINAL NOTICE | Tow truck with crane, hook, amber bar, rubber push blocks on the bumper, chevron lamps, and a traffic cone it did not pay for | dark blue, yellow | 5.94 x 2.28 x 2.48 |
| highchair | HIGH CHAIR | Monster truck: a pickup on tyres 1.7 m high, green frame and flags | blue, lime | 4.83 x 2.52 x 3.06 |
| nightbus | NIGHT SERVICE | City bus with lit saloon, red seats and "N13 Total Loss" on the blind | dark blue, bone | 10.34 x 2.75 x 3.13 |
| premium | PREMIUM | Fuel lorry with a mirror-bright tank and a flat cab | red, bone | 9.12 x 2.66 x 3.14 |

## The eight in traffic (a crash-test dummy at the wheel)
All carry a small sensor pod or a warning bar on the roof: they drive themselves.

| id | What you see | L x W x H (m) |
|---|---|---|
| sedan | Plain electric saloon, thin lamps, closed wheels, plate "POD 7" | 4.40 x 1.91 x 1.56 |
| hatch | Small round city car with a line of light from lamp to lamp | 3.54 x 1.76 x 1.69 |
| taxi | The saloon as a taxi, chequered line, TAXI on the roof | 4.40 x 1.91 x 1.70 |
| van | Parcel van of the firm THUD, "Parcels. They land." | 4.95 x 1.99 x 2.25 |
| boxtruck | Box lorry, "Mostly on time" | 6.79 x 2.62 x 3.12 |
| bus | Green bus, "Not in service", behind: "Sorry" | 10.42 x 2.84 x 3.03 |
| mixer | Concrete mixer with a striped drum | 8.14 x 2.75 x 3.42 |
| tanker | Fuel lorry with a grey tank, orange line and danger signs. Goes boom | 9.80 x 2.78 x 3.31 |

## Detail
About 38,500 to 40,000 triangles for each of the fourteen, 12,900 to 14,000 for traffic, plus a coarse body (770 to 2,500) for the distance; two steps in between are made by `tools/car-mids.mjs`. Glass shows a real cabin or load space, wheels have discs and calipers, and doors, bonnet, boot, bumpers, mirrors and glass are parts of their own that dent and come off.

All brands, badges and names on the vehicles are invented. The bodies were drawn from scratch; none is meant to look like a real model.
