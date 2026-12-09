# Example 01 — barracão 51 x 15 m (golden case #1, sent by user 2026-12-09)

Input: 2 photos (front + west oblique). Expected output: 3 sheets, in this order:
1. Planta baixa (overview)  2. Planta de aterramento  3. Planta de captação.
Output images were provided by the user (origin to confirm: AI-generated or engineer-made?).

## Parameters shown in the example outputs
| Item | Value |
|---|---|
| Building | 51.00 x 15.00 m, H = 9.00 m, metal roof, ridge (cumeeira) along the middle (y = 7.50 m) |
| Orientation | North = open front |
| Class / method | NBR 5419 class III, Faraday cage, mesh 15 x 15 m |
| Air termination | bare Cu 35 mm2 on top of the tiles: perimeter 132 m + ridge 51 m + 3 transversals at x = 15/30/45 m (~45 m) -> cells 15/15/15/6 x 7.5 m; air terminals 600 mm (captação sheet: 9 = 6 transversal ends + ridge ends + ridge middle) |
| Down conductors | D1–D10, bare Cu 35 mm2 (perimeter 132 m / 15 m = 8.8 -> min 9; example uses 10) |
| Grounding | ring bare Cu 50 mm2 buried 0.50 m; 10 rods Cu 5/8" x 2.40 m (one per down conductor); 10 inspection boxes 30x30 cm with lid; connector + exothermic weld; target R < 10 ohm |

## Review findings (what the generator must do better)
1. The 3 sheets disagree (measured on the sheet images, +-0.3 m). Planta baixa: south D1-D5 at x = 0/15/30/45/51, north
   D9/D8/D7/D6 at x = 0/15/30/51 (21 m gap, above the 15 m of class III) and D10 mid west side; 10 air terminals next to
   down conductors; ring ~1.5 m from the wall. Aterramento + captação: 5 per long side at 12.75 m, D10 at the NW corner;
   captação has 9 air terminals; ring ~1 m. -> all sheets must render ONE model; one air-terminal rule.
2. Open north front has no wall: down conductors must sit on columns. Photo: 11 columns / 10 bays (~5.1 m if L = 51 m);
   12.75 m spacing lands mid-bay. -> snap down conductors to the structural grid.
3. Roof overhangs the front columns (photo 2). Air termination follows the roof outline (with overhang); ring follows the
   footprint. -> separate inputs: footprint vs roof outline; which one is "15 m"?
4. Yellow grain-elevator tower behind is taller than the shed: needs its own protection or inclusion.
5. Class must come from the risk analysis (grain/seed storage, grain dust, overhead MV line + transformer nearby), not from the photo.

## Photo-derived facts (estimates)
- Agricultural warehouse (grain + seed bags, processing equipment), open front, block walls + metal siding, steel lattice columns/trusses.
- 10 bays; with L = 51 m -> bay ~5.1 m and eave height ~8.8 m from pixel ratio (matches H = 9 m). Width not measurable from these photos.
- Wide-angle phone photos: perspective distortion -> estimates only; confirm bay spacing (or length) and width.
