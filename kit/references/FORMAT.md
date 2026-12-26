# story.json reference

```json
{
 "title": "...", "narrator": "me", "music": "happy | mystery | sad | horror | none",
 "keys": ["words", "to", "colour", "yellow"],
 "voice": { "provider": "free | elevenlabs", "free": "en-US-AndrewMultilingualNeural", "rate": "+12%", "elevenlabs": "<voice id>" },
 "cast": { "<name>": { CHARACTER } },
 "places": { "<name>": { "kind": "<kind>", "time": "day|night|dusk|fog|red", "extras": 6, ... } },
 "props": [ { "place": "street", "thing": "car", "at": [6, -3] } ],
 "lines": [ { "say": "spoken line", "speaker": "<name>", "pause": 0.12, "mood": "...", "shots": [ SHOT, ... ] } ]
}
```

## CHARACTER
`kind` baby | kid | adult | tall · `skin` light fair tan brown dark yellow (or #hex) · `shirt` #hex ·
`top` hoodie stripes suit jacket dress overalls uniform apron jersey (+ `stripe`, `tie`, `inner`, `number`, `logo`) ·
`pants` #hex · `shoes` #hex · `hair` short spiky long bob bun pigtails curly mohawk grandma bald · `hairColor` ·
`hat` cap tophat police chef crown beanie bunny bow (+ `hatColor`) · `glasses` true · `beard` #hex ·
`faceStyle` classic | anime · `traits` { size, neck, head, belly, float } (start values)

## Places (`kind`)
Outside: suburb, street (`shops`: names on the shop signs), square (`signs`), park, hill, forest, school (`name`), beach, sky (in the clouds), space (moon + earth).
Inside: living, kitchen, classroom (`board` text), bedroom, hallway (`banner`), hospital, shop, office, cafeteria, hall (`banner`), dark.
`time`: day night dusk fog red. `extras`: background people (outside default 6).

## SHOT
| field | meaning |
|---|---|
| `on` | word (or word index) the shot cuts on; first shot of a line can omit it |
| `place` | change place (sticks for later shots) |
| `cam` | close · face · medium · two · group · ots · low · top · wide · insert · sign |
| `who` | people in the shot, main first (sticks until changed) |
| `face` | expression of the main, or `{ name: expr }` for each: neutral smile happy grin laugh smirk sad cry angry mad shock scared worried love cool sleep dead evil determined bored cute tongue proud nervous confused |
| `do` / `acts` | action of the main / `{ name: action }` for others: idle talk wave point cheer shrug facepalm cry laugh jump walk run think scared clap dance nod no fall sit hold give hug stomp flex bow knock look peek scream sleep carry type eat throw grab shiver float |
| `hold` | a thing the main holds in front (name or `{thing, text, color, scale}`) |
| `has` | things placed beside the people: `[{ "thing": "cat", "at": [x, z] }]` |
| `thing` | for `insert`: the thing alone, big (`fall`, `spin`, `text`, `color`, `scale`) |
| `sign` | for `sign`: the text (`\n` for 2 lines), `signStyle` { bg, ink } |
| `set` | trait changes from this shot on: `{ name: { size, neck, head, belly, float, look: "<other cast>", red, glow, face } }` |
| `over` / `after` / `instant` / `poof` | change time (s) / delay / no animation / smoke puff + instant |
| `fx` | poof wind confetti money hearts rain shake flash zoom |
| `label` / `labelColor` | floating text over the main ("+$1,000", "0 THANKS", "ZZZ") |
| `mood` | night dusk fog red dark memory (sepia) for this shot |
| `extras` false / `extrasDo` / `extrasFace` | hide or direct the background people |
| `still` / `frame` / `follow` | no camera drift / tighten (<1) or loosen (>1) / follow a floating person |

## Things (built in)
card sign note letter map ticket phone cake balloon money moneypile coin burger food pizza book key gift box clock trophy
glove crown bag tissues ball flower heart star umbrella bucket cup bottle potion machine door car bus bell hammer apple
icecream egg sword shield mirror candle skull ghost tv computer camera rocket bed chair dog cat bird fish tree house
monster hand eye water fire rope watertower mailbox cookies plate earth. Most take `text` and `color`.
Anything else becomes a crate with its name on it, so prefer these or a `sign`.


## Avatar kit (cast fields)
- `hair`: short, spiky, long, bob, bun, pigtails, curly, mohawk, grandma, bald, plus the layered styles **fringe, swoop, layered, wavy, anime, ponytail**. `hairColor2` adds a streak in a second colour.
- `persona`: **smug, sweet, goofy, grumpy, cool, goth**. Each character keeps its own face style on top of every expression. `freckles: true` adds freckles.
- `acc`: a list of accessories, with `accColor` for their colour: **headphones, moustache, earrings, scarf, bowtie, badge, backpack, bag, watch, suspenders, belt, necklace**. Give every speaking character one thing that breaks the silhouette.
- `print`: an all-over shirt print, with `printColor`: **clouds, butterflies, hearts, stars, dots, flowers, lightning, checker, flannel, camo, ribbed**. `pantsPrint` and `jeans: true` do the same for trousers.
- `jacket`: an open 3D jacket over the shirt, in this colour. `sleeveStripe` adds stripes down the sleeves.
