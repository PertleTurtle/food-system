# Our food galaxy

Live site: https://food-galaxy.pertle.dev/ (published from the `release` branch, so pushing to `main` does not change it)

Galaxy > solar system (category) > planet (restaurant). Everything shown comes from `restaurants.json`.

## Run it
`node serve.js`, then open http://localhost:5173. It also prints an address for phones on the same Wi-Fi.
Opening index.html by double-clicking will not work, because browsers block reading the JSON that way.
To put it online, upload `index.html`, `style.css`, `app.js`, `planets.js`, `rocket.js`, `fun.js`, `restaurants.json` and `images/` to any static host.

## Edit restaurants.json, then refresh
Category: `name`, `description`, `color` (its sun), `restaurants`.

Restaurant:
| Field | What it does |
| --- | --- |
| `name`, `tagline`, `description` | Text on the overview |
| `favorite`, `price` | Optional: "What to order" and the $ signs |
| `link` | Button link. Optional `linkLabel` changes the button text |
| `image` | A file such as `images/sushi.jpg`, or a full web address. Empty shows a drawn diner |
| `planet.style` | `bands`, `craters`, `swirl`, `marble`, `continents`, `waffle`, `glaze`, `pizza`, `burger`, `egg`, `crispy`, `pancakes`, `bowl`, `curd` |
| `planet.colors` | Four colors like `#ff8a5c` |
| `planet.size` | 0.4 to 1.4 |
| `planet.rings` | `true` for rings |
| `planet.type` | `moon` for a smaller body |

`id` is used in the page address (`#brunch--the-coop`), so keep it stable if you share links.

## After changing style.css or any .js file
Raise the `?v=` numbers in `index.html`, so browsers load the new files instead of saved copies. `restaurants.json` does not need this.

## The rocket and extras
`rocket.js` flies the rocket, its smoke and its sound (on by default after the first tap; the speaker button mutes it and the choice is remembered). The rocket and black hole are drawn in `planets.js`.
"Surprise me", or tapping the black hole, picks a random restaurant. Visitors whose device asks for reduced motion get jumps instead of flights.
Each flight has a 50% chance of an alien abduction, with music. After that the alien ship does the flying until the page is reloaded. Change `ABDUCTION_CHANCE` at the top of `rocket.js`: 0 is never, 1 is always.

## More surprises (`fun.js`)
- Flights without an abduction have a 50% chance of an encounter: a food meteor shower, a wormhole, or (once the aliens fly) a police chase. Change `ENCOUNTER_CHANCE`.
- The mirror ball button starts a 16 second disco.
- A space cow drifts by now and then. Tap it. Suns, and the planet you are visiting, also react to a tap.
