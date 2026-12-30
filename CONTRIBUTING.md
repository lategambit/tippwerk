# Contributing

Bug reports, ideas and pull requests are welcome, in English or German.

## Set up

You need [Node.js](https://nodejs.org/) 22 or later for the tests, and any static web server to open the page.
There is nothing to install.

```bash
npx serve -l 5173     # or: python -m http.server 5173
npm test
```

## Before you open a pull request

- For anything larger than a small fix, open an issue first so we can agree on the approach.
- Run `npm test`. It also rewrites `dev/samples.txt` and `dev/journey.txt`. Commit those only if your change
  affects the generated texts.
- Keep it free of dependencies and build steps: plain JavaScript modules that run in the browser as they are.
- The user interface is in German. Practice texts must be your own words, not copied from books or websites.
