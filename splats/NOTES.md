# Susukino • street-level Gaussian sample

**Attribution for all copies and renders.** [Sapporo Susukino – October 14th, 2025](https://superspl.at/scene/43789941) by **horiaki**. Licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Adapted for ROAM by cropping, converting coordinates, evaluating spherical harmonics at one reference position, reducing the number of Gaussians and quantizing attributes. The scan is a separate asset and retains its CC BY 4.0 license.

The author reports 12 vehicle passes, 2,235 images and registered LiDAR point clouds in Sapporo, Hokkaido, Japan. This is a view of an intersection in Japan. The scene is independent of Seoul and does not supply ground truth for robot training, a road network or colliders. Motion outside its captured viewing cone will expose gaps. Scale is in source units.

## Rebuild

Use Python 3, NumPy and the system libwebp decoder. Run from the directory containing this script.

```sh
python3 sapporo.py --cache ./cache --out ./sapporo.splat
```

The converter fetches only the public scene's version 1 level-zero compressed SOG buffers and verifies SHA-256 of the 32 decoded HTTP files against `sapporo-source.json`. Its source consists of four SOG v3 chunks containing 1,999,893 Gaussian primitives. This is a conversion of an already reconstructed, licensed photographic capture. No original images or neural model training are required here.

## Rendering

The output uses the 32-byte little-endian .splat layout. Each record stores XYZ and three positive standard deviations as six float32 values, RGBA bytes, then quaternion bytes in WXYZ order. Subtract 128 and normalize the quaternion. +Y is up. The source was antialiased. For a low-pass variance of 0.30 pixels squared, the opacity multiplier is `sqrt(max(0,det(C)/det(C + 0.30 I)))` where C is the projected covariance before the low-pass filter. This maintains approximate integrated opacity. The display colors no longer vary with viewing direction.

The publisher's original camera looks from [-6.0121, 3.5717, 2.7169] toward [20.1816, 16.5393, 20.9973] at an 85° field of view. The compact excerpt favors the street and façades. Use the framing below for the reduced example.

For a short 16:9 inspection shot, move from [-6, 2.35, 2.5] toward [-2, 2.35, 6.4] while looking at [21, 8.1, 21]. Use a horizontal field of view near 75°. Staying close to the recorded view keeps most of the image covered. The 375,000-splat scene uses 12,000,000 bytes. The optional `--preview preview.splat` flag emits a separate 93,750-splat (3,000,000-byte) scene for loading tests at reduced detail.

The source manifest tracks SHA-256 of uncompressed HTTP responses from the publisher's [SuperSplat viewer](https://superspl.at/s?id=43789941). For the SOG layout see [PlayCanvas splat-transform](https://github.com/playcanvas/splat-transform). Numerical differences and selection order may vary across NumPy versions.
