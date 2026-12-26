# Contributing to ROAM Seoul

Please include a reproducible location or synthetic scene, robot mode, random seed and expected outcome. For graphics, add a before/after pair at matching coordinates and camera angles. For motion, report goal error and contacts alongside completion time. Document the origin and redistribution terms of map data and assets.

Use Node 24 and run `npm ci && npm test && npm run build`. Run the checks in the corresponding module README for sensor, Gymnasium or geometry changes. Do not commit private captures, credentials, indoor floor plans or identifiable personal data. The datasets under examples/ are generated from the simulator.

Source contributions follow the MIT license. The map database and sourced assets retain their own licenses in NOTICES.txt and citydata/README.md.
