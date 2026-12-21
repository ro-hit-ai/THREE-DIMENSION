"""Faster versions of SadTalker's two slow steps, used by talking_worker.py. Runs in the SadTalker environment, never in the project's.

Drawing the frames (make_animation): SadTalker runs the whole face renderer for every frame, including the part that only looks at the photo
(an encoder and six 3D layers) although the photo is the same in every frame. Here that part runs once and its result is reused, and the frames
go through in batches of any size. The pictures are the same as SadTalker's own (the same sums in the same order, only fewer of them).
With step 2 ("Quick") only every second frame is drawn and the ones between are blended from their neighbours: about half the work again,
but the mouth moves a little less crisply.

Sharpening (enhance): SadTalker's face enhancer (GFPGAN) looks for the face in every frame with a large detector, enlarges every frame to
twice its size and pastes the sharpened face into that. Here, when the head keeps still (as it does in the talking photo), the face is found
once and its position reused; the face is pasted back at the video's own size (it was scaled back down at the end anyway). The sharpening
itself (GFPGAN and the face-parsing mask) still runs on every frame.

Nothing here imports the app; torch and SadTalker's modules are imported by the caller first.
"""
from __future__ import annotations

import numpy as np

try:
    import torch
    import torch.nn.functional as F
except ImportError:  # the project's own environment (its tests use only the helpers that need neither)
    torch = F = None


# ---------- drawing the frames ----------

def source_features(generator, source_image):
    """The part of the renderer that depends only on the photo: the 3D feature volume, and the dense-motion network's compressed copy of it."""
    out = generator.first(source_image)
    for block in generator.down_blocks:
        out = block(out)
    out = generator.second(out)
    bs, _, h, w = out.shape
    feature_3d = generator.resblocks_3d(out.view(bs, generator.reshape_channel, generator.reshape_depth, h, w))
    dm = generator.dense_motion_network
    compressed = F.relu(dm.norm(dm.compress(feature_3d))) if dm is not None else None
    return feature_3d, compressed


def dense_motion(dm, compressed, kp_driving, kp_source):
    """DenseMotionNetwork.forward from its compressed feature on (the compress/norm/relu at its start is in source_features)."""
    feature = compressed
    bs, _, d, h, w = feature.shape
    out = {}
    sparse_motion = dm.create_sparse_motions(feature, kp_driving, kp_source)
    deformed_feature = dm.create_deformed_feature(feature, sparse_motion)
    heatmap = dm.create_heatmap_representations(deformed_feature, kp_driving, kp_source)
    input_ = torch.cat([heatmap, deformed_feature], dim=2).view(bs, -1, d, h, w)
    prediction = dm.hourglass(input_)
    mask = F.softmax(dm.mask(prediction), dim=1)
    out["mask"] = mask
    mask = mask.unsqueeze(2)
    mask = torch.where(mask < 1e-3, torch.zeros_like(mask), mask)
    sparse_motion = sparse_motion.permute(0, 1, 5, 2, 3, 4)
    out["deformation"] = (sparse_motion * mask).sum(dim=1).permute(0, 2, 3, 4, 1)
    if dm.occlusion:
        bs, c, d, h, w = prediction.shape
        out["occlusion_map"] = torch.sigmoid(dm.occlusion(prediction.view(bs, -1, h, w)))
    return out


def render(generator, feature_3d, compressed, kp_driving, kp_source):
    """OcclusionAwareSPADEGenerator.forward from its source features on. Returns the frames (n, 3, H, W), values 0..1."""
    out = feature_3d
    if generator.dense_motion_network is not None:
        motion = dense_motion(generator.dense_motion_network, compressed, kp_driving, kp_source)
        out = generator.deform_input(feature_3d, motion["deformation"])
        bs, c, d, h, w = out.shape
        out = generator.fourth(generator.third(out.view(bs, c * d, h, w)))
        occlusion_map = motion.get("occlusion_map")
        if occlusion_map is not None:
            if out.shape[2:] != occlusion_map.shape[2:]:
                occlusion_map = F.interpolate(occlusion_map, size=out.shape[2:], mode="bilinear")
            out = out * occlusion_map
    return generator.decoder(out)


def frames_to_draw(count: int, step: int) -> list[int]:
    """Which frames are drawn: every step-th one, and always the last."""
    if count <= 0:
        return []
    picked = list(range(0, count, max(1, step)))
    if picked[-1] != count - 1:
        picked.append(count - 1)
    return picked


def fill_between(drawn: dict[int, torch.Tensor], count: int) -> list[torch.Tensor]:
    """All `count` frames: the drawn ones as they are, each one between two drawn frames blended from them by distance."""
    keys = sorted(drawn)
    frames = []
    j = 0
    for i in range(count):
        if i in drawn:
            frames.append(drawn[i])
            continue
        while keys[j + 1] < i:
            j += 1
        a, b = keys[j], keys[j + 1]
        t = (i - a) / (b - a)
        frames.append(drawn[a] * (1 - t) + drawn[b] * t)
    return frames


def make_animation_fast(source_image, source_semantics, target_semantics, generator, kp_detector, mapping, keypoint_transformation,
                        frame_count: int, batch: int = 4, step: int = 1, progress=None):
    """What SadTalker's make_animation returns, (1, frames, 3, H, W), for target_semantics packed as (b, t, ...) in frame order b * t_len + t.

    source_image / source_semantics are SadTalker's copies of the photo (one per batch row; only the first is used). frame_count is the
    number of real frames (SadTalker pads the list to a multiple of its batch size; the padding is not drawn, the caller cuts it off)."""
    rows, per_row = target_semantics.shape[:2]
    total = rows * per_row
    count = max(1, min(frame_count, total))
    semantics = target_semantics.reshape(total, *target_semantics.shape[2:])
    with torch.inference_mode():
        source = source_image[:1]
        kp_canonical = kp_detector(source)
        kp_source = keypoint_transformation(kp_canonical, mapping(source_semantics[:1]))
        feature_3d, compressed = source_features(generator, source)

        wanted = frames_to_draw(count, step)
        drawn: dict[int, torch.Tensor] = {}
        if progress:
            progress(0, len(wanted))
        for start in range(0, len(wanted), max(1, batch)):
            idx = wanted[start:start + batch]
            n = len(idx)
            he_driving = mapping(semantics[idx])
            kp_driving = keypoint_transformation({k: v.expand(n, *v.shape[1:]) for k, v in kp_canonical.items() if v is not None}, he_driving)
            kp_src = {"value": kp_source["value"].expand(n, *kp_source["value"].shape[1:])}
            frames = render(generator, feature_3d.expand(n, *feature_3d.shape[1:]),
                            None if compressed is None else compressed.expand(n, *compressed.shape[1:]), kp_driving, kp_src)
            for i, f in zip(idx, frames):
                drawn[i] = f
            if progress:
                progress(min(start + n, len(wanted)), len(wanted))
        frames = fill_between(drawn, count)
        frames += [frames[-1]] * (total - count)  # stands in for SadTalker's padding, so the shape is what its caller expects
        return torch.stack(frames).unsqueeze(0)


# ---------- sharpening ----------

class Sharpener:
    """GFPGAN over the frames of a video, like SadTalker's face enhancer (same model and weight, same face-parsing blend), but pasted back at
    the frame's own size, and with the face found once when the head keeps still."""

    def __init__(self, model_path: str, device: str, still: bool):
        from gfpgan import GFPGANer

        self.restorer = GFPGANer(model_path=model_path, upscale=1, arch="clean", channel_multiplier=2, bg_upsampler=None,
                                 device=torch.device(device))
        self.still = still
        self.landmarks = None  # the face's 5 points from the first frame, reused while the head keeps still

    def __call__(self, rgb: np.ndarray) -> np.ndarray:
        import cv2

        helper = self.restorer.face_helper
        helper.clean_all()
        img = cv2.cvtColor(rgb, cv2.COLOR_RGB2BGR)
        helper.read_image(img)
        if self.still and self.landmarks is not None:
            helper.all_landmarks_5 = [self.landmarks.copy()]
        else:
            helper.get_face_landmarks_5(only_center_face=True, resize=640, eye_dist_threshold=5)
            if not helper.all_landmarks_5:
                return rgb  # no face found: the frame stays as it is (SadTalker does the same)
            self.landmarks = helper.all_landmarks_5[0].copy()
        helper.align_warp_face()
        from basicsr.utils import img2tensor, tensor2img
        from torchvision.transforms.functional import normalize

        for face in helper.cropped_faces:
            t = img2tensor(face / 255.0, bgr2rgb=True, float32=True)
            normalize(t, (0.5, 0.5, 0.5), (0.5, 0.5, 0.5), inplace=True)
            with torch.inference_mode():
                out = self.restorer.gfpgan(t.unsqueeze(0).to(self.restorer.device), return_rgb=False, weight=0.5)[0]
            helper.add_restored_face(tensor2img(out.squeeze(0), rgb2bgr=True, min_max=(-1, 1)).astype("uint8"))
        helper.get_inverse_affine(None)
        return cv2.cvtColor(helper.paste_faces_to_input_image(), cv2.COLOR_BGR2RGB)
