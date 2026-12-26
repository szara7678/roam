"""Read metric, registered pinhole observations from a ROAM log without extraction."""
import io
import json
from pathlib import Path, PurePosixPath
from zipfile import ZipFile

import numpy as np
from PIL import Image


class Log:
    def __init__(self, source):
        self.source = Path(source).resolve()
        self.zip = None if self.source.is_dir() else ZipFile(self.source)

    def __enter__(self):
        return self

    def __exit__(self, *_):
        if self.zip is not None:
            self.zip.close()

    def read(self, name):
        if not isinstance(name, str) or not name or "\\" in name:
            raise ValueError("Expected a relative POSIX file name")
        rel = PurePosixPath(name)
        if rel.is_absolute() or ".." in rel.parts or ":" in name:
            raise ValueError(f"Unsafe dataset path: {name}")
        if self.zip is not None:
            entry = self.zip.getinfo(name)
            if entry.file_size > 128 * 1024**2:
                raise ValueError(f"Dataset entry too large: {name}")
            return self.zip.read(entry)
        path = (self.source / name).resolve()
        if not path.is_relative_to(self.source):
            raise ValueError(f"Dataset path escapes source: {name}")
        return path.read_bytes()

    def inputs(self):
        meta = json.loads(self.read("metadata.json"))
        if "camera" not in meta:
            raise ValueError("Missing camera calibration. This tool requires posed RGB-D data.")
        frames = []
        for n, line in enumerate(self.read("run.jsonl").splitlines(), start=1):
            if line.strip():
                row = json.loads(line)
                if row.get("depth"):
                    if "cameraToWorld" not in row:
                        raise ValueError(f"Missing cameraToWorld on line {n}")
                    frames.append(row)
        if not frames:
            raise ValueError("No depth frames. A plain motion log or RGB movie is insufficient.")
        if len({row.get("scene") for row in frames}) > 1:
            raise ValueError("Use one scene coordinate system per capture")
        return meta, frames

    def image(self, path, size, channel):
        with Image.open(io.BytesIO(self.read(path))) as img:
            if img.size != size:
                raise ValueError(f"Image size does not match K: {path}")
            if channel == "rgb":
                return np.asarray(img.convert("RGB"))
            legal = ("I;16", "I;16B", "I") if channel == "depth" else ("L",)
            if img.format != "PNG" or img.mode not in legal:
                raise ValueError(f"Invalid {channel} encoding on {path}. Expected a grayscale PNG.")
            return np.asarray(img)


def floor_level(frames, override):
    if override is not None:
        if not np.isfinite(override):
            raise ValueError("--floor must be finite")
        return override, "explicit"
    for key in ("elevationM", "y"):
        heights = [float(r[key]) for r in frames if r.get(key) is not None]
        if heights and np.isfinite(heights).all():
            return float(np.median(heights)), "median " + key
    raise ValueError("No ground reference in log. Supply --floor in world up metres.")


def camera_rays(camera, stride):
    """Optical Z, not Euclidean range. The first integer pixel centre is (0,0)."""
    if camera.get("projection", "pinhole") != "pinhole" or np.any(camera.get("distortion", [])):
        raise ValueError("Undistort and align the camera channels before fusion")
    k = np.asarray(camera["K"], dtype=float).reshape(3, 3)
    if not (np.isfinite(k).all() and np.allclose(k[2], (0, 0, 1)) and
            k[0, 0] > 0 and k[1, 1] > 0 and abs(np.linalg.det(k)) > 1e-10):
        raise ValueError("Invalid camera intrinsics")
    w, h = int(camera["width"]), int(camera["height"])
    if min(w, h) < 1 or w * h > 32_000_000:
        raise ValueError("Invalid camera dimensions")
    v, u = np.mgrid[0:h:stride, 0:w:stride]
    rays = np.stack((u, v, np.ones_like(u)), axis=-1) @ np.linalg.inv(k).T
    return (w, h), rays


def pose_enu(row, floor):
    """Map optical right/down/forward to east/north/up with the floor at Z=0."""
    pose = np.asarray(row["cameraToWorld"], dtype=float).reshape(4, 4)
    rot = pose[:3, :3]
    if not (np.isfinite(pose).all() and np.allclose(pose[3], [0, 0, 0, 1]) and
            np.allclose(rot.T @ rot, np.eye(3), atol=2e-4) and np.linalg.det(rot) > 0):
        raise ValueError(f"cameraToWorld is not a rigid row-major transform at {row['depth']}")
    transform = pose[[0, 2, 1], :].copy()
    transform[1] *= -1
    transform[2, 3] -= floor
    return transform[:, :3], transform[:, 3]


def observations(log, row, model, floor, stride, max_depth, mask):
    size, rays = model
    rot, eye = pose_enu(row, floor)
    depth = log.image(row["depth"], size, "depth")[::stride, ::stride]
    if row.get("semantic"):
        labels = log.image(row["semantic"], size, "semantic")[::stride, ::stride]
    else:
        labels = np.full(depth.shape, 255, dtype=np.uint8)
    valid = (depth > 0) & (depth <= max_depth * 1000)
    removed = int(np.count_nonzero(valid & mask[labels]))
    valid &= ~mask[labels]
    if row.get("rgb"):
        rgb = log.image(row["rgb"], size, "rgb")[::stride, ::stride][valid]
    else:
        rgb = np.full((int(valid.sum()), 3), 176, dtype=np.uint8)
    optical = rays[valid] * (depth[valid, None] * 0.001)
    points = optical @ rot.T + eye
    return points, rgb, labels[valid], eye, np.nonzero(valid)[1], removed
