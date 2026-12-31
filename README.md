# Tippwerk

![Start page with the daily plan](dev/screenshot.png)

A touch-typing trainer for the German keyboard layout. It runs in the browser, uses plain JavaScript
modules and needs no build step and no dependencies. The user interface is in German.

[Try it online](https://lategambit.github.io/tippwerk/)

## Features

- A daily plan of 10, 15, 20 or 30 minutes, put together from your own results.
- A course of 119 lessons, from F and J to capitals, umlauts, digits and symbols. The daily plan moves on once
  the current unit test has at least two stars.
- Speed levels up to 150 WPM after the course.
- Drills for the keys you miss most, and practice with your own texts.
- Two games: falling words, and a sprint against your own record.
- Speed, accuracy and error rate per key.
- Light and dark mode, Mac and Windows keyboard layouts.

## Run it

You need a browser and either [Python](https://www.python.org/) or [Node.js](https://nodejs.org/).

1. Download the code with Code, Download ZIP and unpack it, or clone the repository.
2. Open a terminal in that folder and start a small local server. Browsers do not load JavaScript modules
   from `file://`, so opening the file directly does not work.

   ```bash
   python -m http.server 5173     # or: npx serve -l 5173
   ```

3. Open <http://localhost:5173/>.

Your progress stays in this browser's local storage. There is no export, so clearing the browser data or
switching devices means starting over. The page loads nothing from other servers.

## Tests

The tests run in plain Node.js:

```bash
npm test
```

`test-logic.mjs` and `test-journey.mjs` rewrite `dev/samples.txt` and `dev/journey.txt`.

## Project layout

| Path | Contents |
|---|---|
| `js/course.js` | Units and lessons |
| `js/generator.js` | Builds practice texts from the keys learned so far |
| `js/engine.js` | Typing session: input, timing, results |
| `js/plan.js`, `js/tempo.js` | Daily plan and speed phase |
| `js/view-*.js`, `js/games/` | Screens and games |
| `dev/science-notes.md` | Studies behind the training design (German) |

All practice texts were written for this project.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Bugs and ideas go to the issues.

## License

The code is under the [MIT License](LICENSE). The fonts in `fonts/` are Manrope and JetBrains Mono, both under
the SIL Open Font License; the license texts are next to them.
