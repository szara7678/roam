# Daegu and Seongju

Open the [Daegu simulator](https://szara7678.github.io/roam/?region=daegu) or [Seongju simulator](https://szara7678.github.io/roam/?region=seongju). Use **Region map** to switch regions, search by name or decimal latitude and longitude, or click a point in the boundary. Switching regions reloads the scene. Save your recording first.

The two regional datasets include all nine Daegu districts and counties (including Gunwi) and all ten Seongju towns and townships. Each has a starting point. The simulator downloads a regional archive on demand and constructs a local neighborhood about 1 × 1.24 km at a time. The factory is a separate synthetic scene.

| Region | Road features | Building footprints | Mapped footways | Crossing nodes |
|---|---:|---:|---:|---:|
| Daegu | 41,990 | 44,512 | 4,545 | 1,624 |
| Seongju | 6,588 | 1,155 | 126 | 1 |

Counts include the 850 m scene buffer. Coverage varies sharply. Several Seongju starts have no mapped buildings. Try [Gacheon](https://szara7678.github.io/roam/?region=seongju&start=4) for a denser village. Road geometry, terrain and land cover are approximations. Building facades are procedural and most heights are estimated. Filtered surface heights cannot resolve curbs or individual lanes. Land cover affects the scenery. Do not infer road safety or traversability from missing features.

## AntBot navigation

Start [Neural Lab](https://szara7678.github.io/roam/neural.html?area=daegu&seed=14500) and choose Dongseong-ro, Dongdaegu Station, Suseong Lake, Kyungpook National University, Duryu Park, Seongju-eup, Gacheon or Geumsugangsan. Routes use a nearby mapped segment, which can be offset from the district start.

The [trial log](../reports/regions.csv) covers eight short routes, five conditions and ten seeds (14500–14509) per policy. The baseline P uses its existing controller. Compact runs the frozen v1.3 ONNX policy without P intervention. The benchmark uses the Neural Lab simulation and its own traffic and collision model. These results measure simulated episodes only.

| Region | Policy | Arrivals | Contacts | Timeouts |
|---|---|---:|---:|---:|
| Daegu | P | 152 | 98 | 0 |
| Daegu | Compact | 112 | 101 | 37 |
| Seongju | P | 100 | 50 | 0 |
| Seongju | Compact | 69 | 60 | 21 |

Run from the repository root with Node.js and npm installed.

```sh
npm ci
node regions/test.mjs
node regions/benchmark.mjs
node regions/examples.mjs
node build.mjs dist --split
python -m http.server 8000 --directory dist
```

Visit http://localhost:8000/?region=seongju . The smoke test advances walking, bicycle and AntBot for 120 steps each at every district start without pedestrians. The export command writes four 100 × 100 m scenes under out/examples, checks the center coordinates and scans the OBJ, USDA and SDF for invalid numbers. Test imports in your target simulator before using these worlds for research.

## Rebuild the data

The committed assets are ready to use. To regenerate, use a Python environment with osmium, shapely 2, rasterio, numpy, scipy and affine. The scripts depend on the administrative relation IDs in the original extract. If the dated snapshot has expired, obtain the same snapshot from an archive or revalidate IDs and update provenance for the new date.

```sh
mkdir -p cache
cd cache
curl -fLO https://download.geofabrik.de/asia/south-korea/south-korea-261227.osm.pbf
echo 'd450bcec341a2c04e99e5a6a8ab58c5d  south-korea-261227.osm.pbf' | md5sum -c
for n in 35 36; do
  id=Copernicus_DSM_COG_10_N${n}_00_E128_00_DEM
  curl -fL "https://copernicus-dem-30m.s3.amazonaws.com/$id/$id.tif" -o "N${n}_00_E128.tif"
done
for n in 33 36; do
  curl -fL "https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_N${n}E126_Map.tif" -o "land${n}.tif"
done
python ../regions/extract.py
python ../regions/compile.py daegu
python ../regions/compile.py seongju
python ../regions/cover.py
```

## Data credits and licenses

- The vector databases (map.bin, districts.json and overview.json) are derived from [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) via [Geofabrik](https://download.geofabrik.de/asia/south-korea.html). They are distributed under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Source snapshot 2026-12-27 UTC. Retain the attribution when redistributing.
- The terrain.gz grids use [Copernicus GLO-30](https://doi.org/10.5270/ESA-c5d3d65), filtered, clipped and quantized to 0.25 m. See the [Copernicus DEM license](https://documentation.dataspace.copernicus.eu/APIs/SentinelHub/Data/DEM/resources/license/License-COPDEM-30.pdf).
- The cover.gz grids use [ESA WorldCover 2021 v200](https://doi.org/10.5281/zenodo.7254221), clipped and resampled onto a local 10 m grid under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). © ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium.

produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved. The organisations in charge of the Copernicus programme by law or by delegation do not incur any liability for any use of the Copernicus WorldDEM-30.
