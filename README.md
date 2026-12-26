# Doodle Derby

Draw a creature, watch it learn to walk, then race it.

<p><a href="https://doodle-derby-livid.vercel.app">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="screenshots/play-button-dark.png">
    <img src="screenshots/play-button-light.png" width="349" alt="Play it in your browser">
  </picture>
</a></p>

https://github.com/user-attachments/assets/63b9bedc-c5df-45d1-90ce-cebc8ecfd3a5

<p>
  <img src="screenshots/draw.jpg" width="49%" alt="Drawing a purple creature with orange legs on lined paper">
  <img src="screenshots/learn.jpg" width="49%" alt="The creature learning to run, on attempt 1,104">
  <img src="screenshots/race.jpg" width="49%" alt="A hurdles race against a crab and a giraffe">
  <img src="screenshots/moon.jpg" width="49%" alt="A race on the moon">
</p>

You doodle a body on a sheet of paper. The game finds its limbs, gives it bones and joints, and drops it on a track. It falls over a lot. A few hundred attempts later it has usually worked out some way of getting to the finish line, and it is rarely the way you had in mind.

## Play

Go to https://doodle-derby-livid.vercel.app, or download this repo and open `index.html`. There is nothing to install or build. If you would rather use a local server:

```bash
python3 -m http.server 8765
```

Then go to http://localhost:8765.

1. Draw something with legs. Or without, snakes do fine. "Lend me one" hands you a ready-made doodle.
2. Press "Bring it to life" and watch it practise. The strategy buttons change what it gets rewarded for, so "Bounce" and "Walk nicely" breed quite different animals.
3. Pick a track and three rivals, then race. There are five tracks: a flat dash, hills, hurdles, an ice rink with almost no grip, and the moon.

Your creatures are saved in the browser. To send one to a friend, share its text code or its card. The card is a PNG with the creature packed inside it, brain included.

## How it works

There is a [page that explains it with live demos](https://doodle-derby-livid.vercel.app/how.html), running the real code. The short version:

**From doodle to skeleton.** `js/rig.js` turns the pen strokes into a solid shape, finds the limbs, and places joints with limits.

**Physics.** `js/sim.js` is a small 2D physics engine written for this game. It only uses arithmetic and square roots that every browser computes identically, so a race plays out the same on every device.

**Learning.** Each joint listens to 13 sensor values. `js/evo.js` tunes the weights with an evolution strategy called MA-ES. It makes a batch of slightly different brains, keeps what the best ones had in common, and tries again. `js/trainer.js` runs the attempts on up to eight web workers.

**Drawing.** `js/art.js` draws the crowd, the scenery and the tracks in code with a shaky line. `tools/edges.js` generates `edges.css`, the wobbly borders on the buttons and panels.

**Sound.** `js/sound.js` synthesises all of it. There are no audio files.

There are no libraries. The one thing the page downloads is the [Shantell Sans](https://fonts.google.com/specimen/Shantell+Sans) font, and it falls back to a system font when offline.

## Files

| Path | What is in it |
| --- | --- |
| `js/game.js` | Screens, camera, racing, saving and sharing |
| `how.html`, `how.css`, `js/how.js` | The explainer page and its demos |
| `js/pad.js` | The drawing sheet |
| `js/codec.js` | Creatures as short text codes |
| `js/film.js` | The short clips you can export |
| `data/house.js` | The house creatures and their trained brains |
| `screenshots/` | The pictures in this README |
| `tools/` | Node scripts that trained the house creatures and test the rigging |

## License

[MIT](LICENSE)
