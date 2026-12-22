# Seven Powers

A solo strategy game for the browser, set in Europe in 1901. You lead one of seven great powers against six computer opponents. There are no dice: everyone gives orders in secret and they all happen at once. Hold 18 of the 34 supply centres to win.

It works on phones, tablets and computers. There is nothing to install and no account to create. Your game is saved in your own browser.

## How to play

Choose a power and how tough the opponents should be, then tap one of your units and tap where it should go. The menu has a short guide to the rules.

## Running it yourself

It is plain HTML, CSS and JavaScript with no build step. Open `index.html` in a browser, or serve the folder from any web host.

To run the rules tests: `node tests/rules.test.js`

## What is in here

| File | What it does |
| --- | --- |
| `map.js` | The map: outlines, names and which places touch |
| `rules.js` | Orders, conflicts, retreats and builds |
| `bots.js` | The computer players |
| `talk.js` | Letters and promises, used only when the game runs inside Claude |
| `game.js`, `style.css`, `index.html` | The screen |

## Credits

The map was drawn for this game from [Natural Earth](https://www.naturalearthdata.com/) public domain data. The rules follow the tradition of the classic board game Diplomacy. This is an unofficial fan project, not connected with that game's publisher.
