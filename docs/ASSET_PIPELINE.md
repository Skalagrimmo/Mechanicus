# Mechanicus — Asset Pipeline v0.1

## Design contract

The 384×216 framebuffer, 16px world grid, collision geometry, entity state,
camera and simulation are unchanged. Sprite pivots map the art to existing world
coordinates. All original telegraphs, hit flashes, elemental indicators, weapon
arcs and lighting remain visible. ART/PIX in the HUD switches between atlas art
and the original procedural renderer; any missing/loading/broken atlas frame
also falls back independently. Turret and conduit art is available in ART mode;
they have no original procedural renderer and are not currently placed by the
world generator.

## Build and art sources

```sh
python -m pip install Pillow
python tools/build_industrial_atlas.py
npm test
npm run build
```

The generator creates one power-of-two transparent PNG in
`public/assets/atlas/` and a typed-shape manifest in
`src/game/engine/atlasManifest.ts`. The source is deterministic, so the atlas can
be regenerated without downloading any asset. Both outputs must be committed
together. Change the asset filename and cache version for incompatible releases.
For replacements, preserve frame names and pivots or update the selectors and
coverage tests. Each frame is separated by a transparent gutter.

## Art registry

| Package | Source | Rights / provenance | Usage |
| --- | --- | --- | --- |
| industrial-v1 | tools/build_industrial_atlas.py | Original pixel drawings authored for Mechanicus; no third-party imagery | 16px environment, props, engineer, four enemy types |

Candidate sources for later import (not bundled): Quaternius Modular Sci-Fi
Megakit, Sci-Fi Essentials Kit (CC0) and Poly Haven materials (CC0). Their source
pages and per-file licenses should be recorded before importing. No protected
game graphics or levels should be extracted from decompilation projects. Unity
asset packs may have redistribution constraints; do not commit raw store assets
to a public repository unless the applicable license permits it.

## Next iteration

Extend the same manifest with imported licensed PNG frames or prerendered
orthographic models; document art source, modifications and license. Test
animation/pivots at native 384×216 before replacing mechanics. Measure frame
time on older Android before raising atlas complexity.
