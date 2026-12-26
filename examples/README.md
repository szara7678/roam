# Example recordings

The simulation generated all files in this folder. No real-world camera recording or user trace is included.

- crossing.zip contains a 12-second rover run through Sejong-daero. The scene includes a walking person, a cone and passing traffic.
- warehouse.zip contains a separate 12-second scan of the virtual warehouse with a barrier and a falling crate.
- Both archives contain 120 motion records at 10 Hz and 24 aligned RGB, 16-bit depth and semantic ID frames at 2 Hz. The optical Z unit is 1 mm and zero denotes missing depth. Calibration, coordinate axes and the class dictionary are in metadata.json. cameraToWorld is present on camera frames.
- video/ contains the independent three-second RGB-only capture, poses and held-out depth references described in ../video/README.md.
- clouds/ holds the two prebuilt lab views. Run indoor/fuse.py on warehouse.zip and on the estimated video archive to regenerate them at default voxel size with --floor 0.
- training/ contains synthetic policy demonstrations from five courses at seed 890 and a fitted JSON policy. The model uses the local motion interface described in ../policy/ONNX.md.

© OpenStreetMap contributors, ODbL 1.0. See ../citydata/README.md and ../NOTICES.txt for attribution and terrain terms. All city appearances are illustrative.
