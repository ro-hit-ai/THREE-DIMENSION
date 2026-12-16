"""AvatarSpec: everything the frontend needs to draw the stylised character.

The ranges here are mirrored in frontend/src/avatar/spec.js (keep them in sync).
"""

from __future__ import annotations

import re
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from .analysis import Analysis

HAIR_STYLES = ("short", "buzz", "long", "bun", "bald", "wavy", "quiff")
HairStyle = Literal["short", "buzz", "long", "bun", "bald", "wavy", "quiff"]

_HEX = re.compile(r"^#[0-9a-fA-F]{6}$")

RANGES = {
    "face_ratio": (0.60, 1.10),  # head width / head height
    "eye_spacing": (0.30, 0.60),  # distance between the eyes / head width
    "mouth_width": (0.25, 0.60),  # mouth width / head width
    "build": (0.85, 1.15),  # body thickness multiplier
    "height": (0.85, 1.15),  # overall size multiplier
}


class AvatarSpec(BaseModel):
    model_config = ConfigDict(extra="forbid")

    skin_tone: str = "#e0b08c"
    hair_color: str = "#2b1f1a"
    hair_style: HairStyle = "short"
    face_ratio: Annotated[float, Field(ge=RANGES["face_ratio"][0], le=RANGES["face_ratio"][1])] = 0.82
    eye_spacing: Annotated[float, Field(ge=RANGES["eye_spacing"][0], le=RANGES["eye_spacing"][1])] = 0.44
    mouth_width: Annotated[float, Field(ge=RANGES["mouth_width"][0], le=RANGES["mouth_width"][1])] = 0.38
    build: Annotated[float, Field(ge=RANGES["build"][0], le=RANGES["build"][1])] = 1.0
    height: Annotated[float, Field(ge=RANGES["height"][0], le=RANGES["height"][1])] = 1.0
    shirt_color: str = "#3b6ea5"
    trouser_color: str = "#34405a"

    @field_validator("skin_tone", "hair_color", "shirt_color", "trouser_color")
    @classmethod
    def _hex_color(cls, v: str) -> str:
        if not _HEX.match(v):
            raise ValueError("must be a colour like #aabbcc")
        return v.lower()


def _clamp(name: str, value: float) -> float:
    lo, hi = RANGES[name]
    return round(min(hi, max(lo, value)), 3)


def spec_from_analysis(a: Analysis) -> tuple[AvatarSpec, list[str]]:
    """Build a spec from a photo analysis. Values are clamped into range; unknown things keep their defaults
    (hair style, build, height and clothes cannot be read from a face photo)."""
    notes = list(a.notes)
    fields = {
        "skin_tone": a.skin_hex,
        "face_ratio": _clamp("face_ratio", a.face_ratio),
        "eye_spacing": _clamp("eye_spacing", a.eye_spacing),
        "mouth_width": _clamp("mouth_width", a.mouth_width),
    }
    if a.hair_hex:
        fields["hair_color"] = a.hair_hex
    return AvatarSpec(**fields), notes
