# Merkato Minibus (መርካቶ ሚኒባስ)

A playable 3D driving game built with Three.js, TypeScript, React, and Vite. Drive an iconic blue-and-white Ethiopian share taxi (*minibus*) along a real OpenStreetMap-mapped routes in **Merkato, Addis Ababa**, picking up and dropping off passengers at mapped stops near **St. Raguel Church**, **Cinema Ras**, **Anwar Grand Mosque**, **Gojam Berenda**, and **Autobis Tera**.

**Live site:** https://merkato-minibus.netlify.app/

---

## Play the included edition

Extract the archive and open **Play-Merkato.html** in a desktop browser with WebGL 2 enabled. The game, map, photograph and textures are embedded. No installation or network connection is required for this edition.

## Street and market reconstruction

The road mesh uses a planar union of the bundled road centerlines buffered by their estimated widths. Walking surfaces and raised verges are clipped to that union. Shop walls and roof outlines use footprint polygons, with additional illustrative stalls along the mission streets. The minimap and physics use the same building set. Street widths, stall locations, heights, facade materials and landmark elevations are estimates. The selectable shifts are game routes.

The opening photograph and crate texture are derivatives of [Merkato streets by Abpics234](https://commons.wikimedia.org/wiki/File:Merkato_streets.jpg), resized and cropped. Both image derivatives are distributed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). The ochre open belfry and silver-gray church dome take visual cues from M. Torres’s “Addis Ababa, Ethiopia: St Ragueal church” photograph. That photo is not distributed. Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL.

## Launch Instructions

```bash
npm install
npm run dev
```

Open `http://localhost:3000` in your browser. Pick a shift and departure time on the home screen, then press **Start shift**. In chase view, drag to orbit the taxi or hold V to look behind.

For a production build:

```bash
npm run build
npm run preview
```

---

## Controls

| Action | Keyboard | Touch |
|---|---|---|
| Accelerate | `W` or `↑` | `GAS` pad |
| Brake, then Reverse | `S` or `↓` | `BRAKE / REV` pad |
| Steer Left / Right | `A` / `D` or `←` / `→` | `◀` / `▶` pads |
| Open / Close Sliding Door | `E` | `DOOR (E)` button |
| Sound Horn | `H` | `HORN (H)` button |
| Toggle Driver / Chase Camera | `C` | `CAM (C)` button |
| Recover to Nearest Route Point | `R` | Top-right recover icon |
| Cycle radio (Sheger FM 102.1, Ethio FM 107.8, FM Addis 97.1, Off) | `T` | `RADIO` button, or radio icon top-right |
| Pause / Density Settings | `Esc` | Top-right pause icon |

---

## Route & Map Data (OpenStreetMap)

All street centerlines, junctions, one-way carriageways, building footprints, pedestrian lanes, and landmark coordinates are bundled offline in `src/data/merkatoMapData.json` (extracted via Overpass API centered at `9.0322° N, 38.7400° E`). The game runs with zero live map API calls.

- **Map Attribution:** © OpenStreetMap contributors, licensed under the Open Database License (ODbL).
- **Route Label:** `Game route` — A connected, one-way-compliant ~2.67 km loop constructed from verified OSM drivable streets (`primary`, `secondary`, `tertiary`) and verified Addis Ababa Transport Bureau `share_taxi=yes` / `public_transport=platform` stops:
  1. **Autobis Tera (`አውቶቢስ ተራ`)** — Kenya Street starting pickup
  2. **St. Raguel Church (`ቅዱስ ራጉኤል ቤተ ክርስቲያን`)** — Kenya Street south gate
  3. **Cinema Ras (`ሲኒማ ራስ`)** — Tesema Aba Kemaw St (Southbound `oneway=yes`, OSM node `10937762912`)
  4. **Anwar Grand Mosque (`ታላቁ አንዋር መስጊድ`)** — Tesema Aba Kemaw St (Northbound `oneway=yes`, east of OSM way `42656246`)
  5. **Raguel North (`ራጉኤል ሰሜን`)** — Fitawrari Habte Giorgis St (Westbound `oneway=yes`, OSM node `10925161782`)
  6. **Gojam Berenda (`ጎጃም በረንዳ`)** — Fitawrari Habte Giorgis St (Westbound `oneway=yes`, OSM node `10845731585`)
  7. **Autobis Tera Terminal** — Loop return via `25683064` (`oneway=yes`) & Kenya Street
- **Pedestrian-Only Ways:** Mapped `footway` / `pedestrian` ways are rendered as cobble market alleys populated with pedestrians and excluded from taxi routing.

## Rebuild the bundled edition

Run `npm ci`, `npm run build`, then `node scripts/offline.mjs`. The offline HTML is regenerated from the production bundle. The baked geometry is included. After changing the source map, regenerate it with `python3 scripts/bake-streets.py` using GDAL with Python bindings and GEOS.

## Market shift edition

Esc or the pause icon opens Resume driving, Controls, Graphics & sound, About & credits, Restart shift and Return to home. Controls support WASD, arrow keys and touch. Graphics changes resolution and shadow detail. The bundled Amharic voices are synthesized with eSpeak NG. Stop boarding, seller exchanges and passenger fare calls use separate cabin and street audio channels.

The train follows the two elevated OpenStreetMap light-rail ways 255542235 and 496198580 in the supplied district. Its stop uses the Gojam Berenda platform ways 759354435 and 759354436. The train's timing, height and detailing are illustrative. Pedestrian phases, officer positions and the non-contact street-vending encounter are game scenes.

Visual materials use Diego Delso’s January 19, 2024 Merkato photographs [DD 29](https://commons.wikimedia.org/wiki/File:Addis_Mercato,_Ad%C3%ADs_Abeba,_Etiop%C3%ADa,_2024-01-19,_DD_29.jpg), [DD 32](https://commons.wikimedia.org/wiki/File:Addis_Mercato,_Ad%C3%ADs_Abeba,_Etiop%C3%ADa,_2024-01-19,_DD_32.jpg) and [DD 33](https://commons.wikimedia.org/wiki/File:Addis_Mercato,_Ad%C3%ADs_Abeba,_Etiop%C3%ADa,_2024-01-19,_DD_33.jpg). The facade, masonry, roof and horizon textures are perspective-corrected or cropped derivatives, distributed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). These materials represent market building types. They do not identify individual storefronts.

Field references include [Piassa–Merkato vending research, Addis Ababa University](https://etd.aau.edu.et/items/7b205168-cd81-4ac2-9557-aac9c7a1b752), [Chased for a Living, Addis Fortune](https://addisfortune.news/chased-for-a-living), and [Capital Ethiopia on the role of the weyala](https://capitalethiopia.com/wp-content/uploads/2026/06/Capital_Jun_14_-Iss-1436_2026-_compressed.pdf).

Developed by Tebib Labs, founded by Neguse Solomon Mekonnen.


## Batch 1 update (radio and shifts)

**Live radio.** Press `T` (or the on-screen RADIO button) to cycle Sheger FM 102.1, Ethio FM 107.8, FM Addis 97.1 and Radio off. The HUD shows the station and its state: connecting, live, buffering or unavailable. Pause settings hold a station picker and an independent radio volume. Switching stops the previous stream at once; a failed or offline station never interrupts the shift, and pressing `T` moves on. Stream addresses are in `src/game/liveRadio.ts`. They returned HTTP 200 audio/mpeg in an earlier network probe; live browser playback of the real stations still needs confirming on a connected machine. The radio is silent offline and the game remains fully playable.

**Shift selection.** The home screen offers Random Shift, Autobis Tera, Addis Ketema and Gojam Berenda. Six itineraries are bundled in `src/data/shiftPaths.json` (two per start). Random never repeats the previous itinerary; Restart replays the current one. Checked by script: every point and stop lies on the mapped drivable network, no segment runs against a one-way street or on a pedestrian way, and every passenger boards before a later drop-off with at most 8 of 12 seats used. Vehicle clearance and legal-turn rules are not yet modelled beyond that.


**School data.** Addis Ketema Secondary & Preparatory School, Ummar Semeter School and May Day Primary Public School come from OpenStreetMap ways 42974934, 58252867 and 203610506. Building shapes and posters are artistic representations.

**Build.** `bash build-offline.sh` installs dependencies with `npm ci` if needed, type-checks, builds and regenerates `Play-Merkato.html`.


## Batch 2 update (traffic-police encounter, wallet, shift record)

Hit a pedestrian with the moving taxi and one encounter starts: the pedestrian is knocked down, bystanders react, the taxi stops, and an officer walks to the driver's (left) window. Keys: `Enter`/`Space` continue or take the citation, `1` pay, `2` bribe. Every step also has an on-screen button.

1. The officer states the fine (2,000 ETB). 2. You answer back (driver line). 3. Choose: **Pay the fine** (2,000 ETB, official citation, shows the wallet before and after) or **Offer a bribe** (500 ETB shown first; no citation, but Safe Score drops by 25). 4. On payment the officer holds out a paper citation and you take it.

**Money is four separate numbers** (`src/game/shiftLedger.ts`): gross passenger fares, fines, bribe payments, and net wallet = fares − fines − bribes. Net may be negative: 350 ETB earned then one fine shows −1,650 ETB. The wallet is in the top bar; tap it (or use pause menu, Shift record) for the record: reference (MM-0001), amount, street, shift time, and whether the citation was taken. The end-of-shift screen repeats the breakdown.

**One collision, one encounter, one payment.** A choice is valid from one stage only, so repeated clicks or keys do nothing; a line cannot be skipped by double-pressing; pausing and resuming keeps the stage; the hit pedestrian cannot trigger again, and a 6 s grace period follows each encounter. Walking and the radio are unaffected.

**Needs a native Amharic check.** All officer and driver lines are drafts in `src/game/streetEncounter.ts` (Amharic, transliteration, English). Voice clips `fine.ogg`, `argue.ogg` and `thanks.ogg` have not been verified against the subtitles by a native speaker. The shared person model is faceless, so the officer has an added face, cap brim and badge.



## Batch 3 update (getting out and walking)

**Controls on foot.** `F` beside a stopped taxi to step out (the taxi must be under 0.45 m/s and there must be clear ground beside it). `W/S` walk, `A/D` or drag the view to turn, `Shift` run, `E` greet or read the nearest sign or poster, `F` at the taxi door to get back in, `T` to change the radio (only within 4 m of the taxi). Touch: GET OUT / GET IN, GREET, RUN (hold), WALK/BACK, left/right turn, and drag to turn.

**What stays put.** The taxi stays exactly where you left it with the same passengers, wallet, fares and stop progress. The mission clock and boarding are paused while you walk; the market, traffic and light rail keep running around you. You can only get back in when standing within 1.5 m of the taxi body, so you cannot board from across the street.

**Sound follows you.** Radio volume falls to silence by about 20 m from the taxi (the radio setting itself is unchanged and returns when you get back in); passengers' voices fade out by about 10 m; street vendors are heard clearly on foot (about three times louder than from inside the cab).

**Solid things.** Mapped buildings, the school perimeter walls and school block, parked vehicles, the district roadblocks and the taxi itself block you; you slide along them and the camera stops short of walls. Market stalls and awnings are not solid yet.

**Reading and greeting.** Signs and posters show an Amharic and English reading card. Greeting near a shop makes the seller answer; greeting near a passer-by makes them slow down and turn to you. The three school signs use OpenStreetMap school data. The poster wording is still to be reviewed.

## License

Source code is released under the [MIT License](LICENSE), © 2026 Tebib Labs. Photograph-derived textures are CC BY-SA 4.0 and map data is ODbL; see [CREDITS.md](CREDITS.md).
