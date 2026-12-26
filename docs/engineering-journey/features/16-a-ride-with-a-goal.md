# Chapter 16: A ride with a goal

**Commits:** `406a4ba`, `1eefca5`, `aae6c9f`, `10ab7ac`, `9d315e0`, `19208de` · **Date:** 26 December
**The one idea to take away:** let the machine use the same controls as the person, and all rules hold for both.

## 1. What was asked for

**Recorded** (summarised). After trying the car ride on a phone: a map, places to go to, and the choice between driving oneself and being driven. Later: other colours and other cars, if possible of known makers.

## 2. How the requirement was analysed

The ride had movement and no purpose. **Inferred:** a goal gives a reason to get in, something to talk about, and an end. The wish for known makers was answered with *no*: names, badges and shapes of real cars are protected. Four cars of the project's own were made instead: Classic, Sport, Luxury, Off-road.

## 3. How it was broken into parts

Goals as a list (`goals.js`) → roads and the way (`roads.js`) → the driver (`autopilot.js`) → who may decide (`ride.js`) → the buildings (`townGoals.js`) → the map (`map.js`). Three sessions worked at once. `goals.js` was agreed first; then town and driver could be built apart.

## 4. What code was studied first

The ride of chapter 7: seats, the wheel that changes hands, `lobby.js` for angles.

## 5. Why this technology, and 6. what else

| Way to drive by itself | Good | Bad |
| --- | --- | --- |
| Move the car along a fixed line | simple, never fails | looks like a train; one cannot take over in a bend |
| **Push the pad as a thumb would** | same rules, same look, taking over is seamless | it can miss a turn, like a person |

## 7. How it was built: the mechanisms

### Look ahead, steer there

The autopilot looks at a point on the way, 4 metres ahead plus a bit more when it is fast. It compares the direction to that point with where the car looks, and pushes to that side. This is called *pure pursuit*. Look too near and the car wobbles; too far and it cuts corners.

Its speed is 6.5 m/s on a straight road and 3.2 in a bend. Before the goal it uses the braking formula *v = √(2·a·s)*: with *s* metres left and gentle braking, this speed just comes to a stop.

### The way

Crossings are points, roads are lines between them. The shortest way through such a **graph** is a classic problem. Turning round on the spot counts as 1000 metres here, so the car goes round the block instead, as a polite driver would.

### Who may decide

The driver chooses the goal. The passenger can *wish*, and the driver says yes or no. Touching the pad gives the wheel back at once. These small rules are the social part of the feature.

## 8. Which files, and why

`autopilot.js` has fewer than 20 lines (long ones) and knows neither screen nor network. It gets a car and a way, and returns a push.

## 9 to 11. What went wrong, why, and the fix

| Problem | Cause | Fix |
| --- | --- | --- |
| The car missed a turn and went round the block ([B-025](../debugging.md#b-025)) | the way was worked out anew in every picture | `10ab7ac` |
| Going into a place alone left the camera behind | *recorded* in the title of the commit | `19208de` |
| While choosing a car, the panel hid the car | the panel showed everything | `a22db85` |
| The sign of a place could not be read when standing before it | the small map lay over it | `3fcd929` |

## 12. How it was tested

The tests drive whole rides without a screen, from many starts to every goal, and check that the car arrives, keeps to the road and stands. That takes seconds. How it *feels* was looked at in a phone-size window; a real phone was used by the owner before the change, and **not** documented after it.

## 13. From the first version to today

Driving about → stops and a passenger who can hop in → goals, map, autopilot → four cars in ten paints → **Home** as a goal, where the car waits at the door until both agree ([chapter 17](17-together.md)).

## 14. What to learn from it

1. **Give the robot the person's controls.**
2. **Decide, then stick to it.** Deciding anew 60 times a second is not being careful, it is being nervous.
3. **Write the shared list first** when several people build at once.
4. **"No, but this" is an answer.** Real brands were refused, and the wish behind them (choice, pride in one's car) was met.

## Try it yourself

1. Change `4 + car.v * 0.45` to `1` and then to `15`. Watch a corner.
2. Set `NO_TURN` to 5. Where does the car turn round, and is it ugly?
3. Work out on paper how far before the goal the car begins to brake at 6.5 m/s, with *a* = 1.5.

## Sources

The commits above; `docs/WORLD.md`; `frontend/test/autopilot.test.js`, `roads.test.js`; the coordination session, summarised.
