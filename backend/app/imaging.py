"""Decode, validate and sanitise an uploaded photo."""

from __future__ import annotations

import io
from dataclasses import dataclass

import cv2
import numpy as np
from PIL import Image, ImageOps, UnidentifiedImageError

from .config import Settings

ALLOWED_FORMATS = {"JPEG", "PNG", "WEBP"}


class UploadError(Exception):
    def __init__(self, status: int, code: str, message: str):
        super().__init__(message)
        self.status, self.code, self.message = status, code, message


@dataclass
class CleanImage:
    jpeg_bytes: bytes  # re-encoded, EXIF-free, upright
    bgr: np.ndarray
    width: int
    height: int


def load_and_clean(data: bytes, s: Settings) -> CleanImage:
    """Validate by decoding the bytes (never trust file name or Content-Type), fix orientation, drop all metadata."""
    Image.MAX_IMAGE_PIXELS = s.max_pixels
    try:
        img = Image.open(io.BytesIO(data))
        fmt = img.format
        if fmt not in ALLOWED_FORMATS:
            raise UploadError(415, "unsupported_type", "Only JPG, PNG and WebP photos are accepted.")
        if img.width * img.height > s.max_pixels:
            raise UploadError(413, "too_many_pixels", "That photo has too many pixels. Use a smaller one.")
        img.load()
    except UploadError:
        raise
    except Image.DecompressionBombError:
        raise UploadError(413, "too_many_pixels", "That photo has too many pixels. Use a smaller one.") from None
    except (UnidentifiedImageError, Image.DecompressionBombError, OSError, ValueError, SyntaxError):
        raise UploadError(415, "not_an_image", "That file is not a readable JPG, PNG or WebP image.") from None

    img = ImageOps.exif_transpose(img)  # apply the orientation tag to the pixels
    if img.mode in ("RGBA", "LA", "P"):
        rgba = img.convert("RGBA")
        bg = Image.new("RGB", rgba.size, (255, 255, 255))
        bg.paste(rgba, mask=rgba.getchannel("A"))
        img = bg
    else:
        img = img.convert("RGB")

    if min(img.size) < s.min_side_px:
        raise UploadError(
            422, "resolution_too_low",
            f"The photo is {img.width}x{img.height}. The shorter side must be at least {s.min_side_px} px.",
        )

    out = io.BytesIO()
    # Saving a fresh image without passing exif/icc/info writes no metadata at all (GPS, camera, etc.).
    img.save(out, format="JPEG", quality=s.jpeg_quality, optimize=True)
    bgr = cv2.cvtColor(np.asarray(img), cv2.COLOR_RGB2BGR)
    return CleanImage(out.getvalue(), bgr, img.width, img.height)
