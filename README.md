# Pocket Pins 口袋地图

A small browser-first web app for keeping your own places and finding the closest pins to **any** starting point. 可以先玩旧金山演示，再导入自己的收藏。

- MapLibre GL JS draggable 2D map, clustered pins, bookmark cards, and a separate origin marker.
- Import a CSV (e.g. `name,latitude,longitude,category,note,status`), GeoJSON Point features, or paste links one per line. Only explicit coordinates become pins. Entries without a coordinate wait for manual map selection or search; short social links are retained, not scraped.
- Select a start by browser location, place search, map click, or map center; filter by radius or 想去 / 去过. Distances are straight-line, not travel time.
- No sign-up or server-stored collection. Imports are parsed in the browser and data lives in localStorage for this browser profile. Download a GeoJSON backup before clearing it.
- Basemap tiles go to OpenFreeMap, or to OpenStreetMap tiles in the low-volume Leaflet fallback. Follow the [OSM tile policy](https://operations.osmfoundation.org/policies/tiles/) when reusing or deploying. Explicitly submitted nonlocal search terms go to [Photon](https://github.com/komoot/photon), which uses [OpenStreetMap](https://www.openstreetmap.org/copyright); private notes, source URLs, and GPS are not automatically sent to the search service. Match coverage varies. Opening an external map or source passes control to that service.
- The site uses selected ideas from [OpenMapX's import review](https://docs.openmapx.org/features/saved-places/) and [uMap](https://github.com/umap-project/umap), not their source code. [MapLibre GL JS](https://github.com/maplibre/maplibre-gl-js) is the map renderer, using [OpenFreeMap](https://openfreemap.org/quick_start/) tiles with their visible attribution.

## Run

```sh
npm ci
npm run build
npm test
npm start
```

Open http://localhost:8000. Deploy the `dist/` directory on any static HTTPS host. HTTPS (or localhost) is required to use browser GPS. No API keys are required. The public Photon endpoint is used for individual explicit searches only; for substantial usage, run a dedicated instance or switch providers.

## Not in this version

No automatic access to private social bookmarks, no recognition of a restaurant solely from a Douyin or Xiaohongshu video, no cloud sync, and no automatic walking-time calculation. Demo pins are public landmarks; no real person's saved places are included.
