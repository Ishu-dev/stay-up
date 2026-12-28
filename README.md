![A sleepwalker in striped pyjamas crosses a flying bed, folds when his muscle slider drops to zero, gets up at full strength and is hit by an alarm clock](media/demo.gif)

# Stay Up

A sleepwalker who is two characters at once. His dream is a walk animation. His body is a ragdoll with weight, and its muscles pull it towards the dream. Shove him, throw a clock at him or tip the bed, and see which one wins.

**[Play it](https://ishu-dev.github.io/stay-up/)** (mouse or touch, nothing to install)

## Play

- **Muscle slider:** 0% is a limp ragdoll, 100% is close to the plain animation. Below about 30% he cannot stand.
- **Tap him** to shove. **Drag a hand or foot** to yank it.
- **Drag anywhere else** to tip the bed. He slides off if you hold it steep, and drops back in from above.
- **Tap empty space** to throw a pillow. There are buttons for the pillow and the clock too.
- Keys: `P` pillow, `C` clock, space to shove, arrows to tip.

The green glow is the dream. The threads show how hard each muscle is pulling, from green to red.

## What the slider does to him

I shoved him from 16 directions at each strength and counted the falls. The push is the change in his overall speed.

| Muscle | 2 m/s | 2.5 m/s | 3 m/s | 3.5 m/s | 4 m/s | 5 m/s |
|---|---|---|---|---|---|---|
| 30% | 15 | 16 | 16 | 16 | 16 | 16 |
| 40% | 0 | 7 | 14 | 16 | 16 | 16 |
| 60% | 0 | 6 | 12 | 16 | 16 | 16 |
| 80% | 0 | 0 | 8 | 13 | 16 | 16 |
| 100% | 0 | 0 | 3 | 9 | 15 | 16 |

At 80%, after a 6 m/s shove, he was walking again in 2.8 to 5 seconds.

## How it works

All the physics is in [`docs/body.js`](docs/body.js), with no libraries and no drawing code. It can be copied into another project.

1. The body is 18 weighted points joined by bones of fixed length, stepped 120 times a second.
2. The dream gives a target position for each point. A damped spring pulls the point there, and `strength` limits the spring's force.
3. The pulls are added up, and the total has to come through his feet: no more upward push than his muscles allow, and no more sideways push than his slippers grip. In the air, muscles can only bend joints.
4. The dream follows the body. When he is pushed sideways the dream's steps go sideways, and that is where the stumbling comes from.
5. If he leans past 57 degrees, sinks too low or gets too far from the dream, he goes limp. Once he is still, the dream sits up, then stands, and pulls him along.

Balance is helped. While his feet are down the springs can also turn him upright, which real ankles could not do this well. The "too far from the dream" limit is a number I tuned by hand.

## Tests

```sh
npm test      # 13 physics checks, no packages needed
npm start     # the page, on port 8487
node tests/browser.mjs   # needs playwright-core and Chrome
```

The browser check uses a mouse at 1280 px and emulated touch at 400 px. It has not been tried on a real phone.

The idea came from [a reel by @jevedynamics](https://www.instagram.com/reel/Dha1OSoMrpZ/) showing an active ragdoll in their game. No code or art is taken from it.

MIT licence. [three.js](https://github.com/mrdoob/three.js) is MIT, and the [Caprasimo](https://github.com/docrepair-fonts/caprasimo-fonts) font is under the SIL Open Font License.
