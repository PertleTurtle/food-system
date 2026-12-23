# Our food galaxy

Live site: https://food-galaxy.pertle.dev/ (updates a minute or so after each push to `main`)

Galaxy > solar system (category) > planet (restaurant). Everything shown comes from `restaurants.json`.

## Run it
`node serve.js`, then open http://localhost:5173. It also prints an address for phones on the same Wi-Fi.
Opening index.html by double-clicking will not work, because browsers block reading the JSON that way.
To put it online, upload `index.html`, `style.css`, `app.js`, `planets.js`, `restaurants.json` and `images/` to any static host.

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

## After changing style.css, app.js or planets.js
Raise the `?v=` numbers in `index.html`, so browsers load the new files instead of saved copies. `restaurants.json` does not need this.
