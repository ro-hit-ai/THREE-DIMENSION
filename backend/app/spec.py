"""AvatarSpec: everything the frontend needs to draw the stylised character.

The ranges here are mirrored in frontend/src/avatar/spec.js (keep them in sync).
"""

from __future__ import annotations

import re
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from .analysis import Analysis
from .ovals import FaceOval

HAIR_STYLES = ("short", "buzz", "long", "bun", "bald", "wavy", "quiff", "swept", "cropped", "afro", "curly", "spiky", "mohawk", "bob", "ponytail", "topknot", "longwavy", "sidepart", "curlytop", "photo")  # photo: built from measurements["hair"] (hair.py)
HairStyle = Literal["short", "buzz", "long", "bun", "bald", "wavy", "quiff", "swept", "cropped", "afro", "curly", "spiky", "mohawk", "bob", "ponytail", "topknot", "longwavy", "sidepart", "curlytop", "photo"]
FacialHair = Literal["none", "stubble", "moustache", "beard"]
Figure = Literal["male", "female"]  # the realistic body's shape; chosen by the user, never read from the photo

ReadyFace = Literal["", "arjun", "kabir", "leo", "mateo", "idris", "kenji", "meera", "ananya", "sofia", "elena", "amara", "yuna"]  # frontend/src/avatar/faces.js
BodyShape = Literal["standard", "slim", "athletic", "strong", "curvy", "full"]  # frontend/src/avatar/build.js

_HEX = re.compile(r"^#[0-9a-fA-F]{6}$")

RANGES = {
    "face_ratio": (0.60, 1.10),  # head width / head height
    "eye_spacing": (0.30, 0.60),  # distance between the eyes / head width
    "mouth_width": (0.25, 0.60),  # mouth width / head width
    "jaw_width": (0.80, 1.20),  # width of the lower face, 1 = the base head (realistic body)
    "chin": (0.80, 1.20),  # chin width: below 1 pointed, above 1 square (realistic body)
    "chin_shorten": (0.0, 0.5),  # centimetres the chin is moved up (realistic body); not measured, manual only
    "nose_width": (0.80, 1.20),  # width of the nose, 1 = the base head (realistic body)
    "colour_cast": (0.0, 1.0),  # share of the colour-cast correction that is applied (needs the whites of the eyes in the photo)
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
    jaw_width: Annotated[float, Field(ge=RANGES["jaw_width"][0], le=RANGES["jaw_width"][1])] = 1.0
    chin: Annotated[float, Field(ge=RANGES["chin"][0], le=RANGES["chin"][1])] = 1.0
    nose_width: Annotated[float, Field(ge=RANGES["nose_width"][0], le=RANGES["nose_width"][1])] = 1.0
    chin_shorten: Annotated[float, Field(ge=RANGES["chin_shorten"][0], le=RANGES["chin_shorten"][1])] = 0.1
    colour_cast: Annotated[float, Field(ge=RANGES["colour_cast"][0], le=RANGES["colour_cast"][1])] = 0.5
    facial_hair: FacialHair = "none"
    figure: Figure = "male"
    ready_face: ReadyFace = ""
    body_shape: BodyShape = "standard"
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


def spec_from_analysis(a: Analysis, oval: FaceOval | None = None, mesh: bool = False) -> tuple[AvatarSpec, list[str]]:
    """Build a spec from a photo analysis. Values are clamped into range; unknown things keep their defaults
    (build, height and clothes cannot be read from a face photo)."""
    notes = list(a.notes)
    fields = {
        "skin_tone": a.skin_hex,
        "face_ratio": _clamp("face_ratio", a.face_ratio),
        "eye_spacing": _clamp("eye_spacing", a.eye_spacing),
        "mouth_width": _clamp("mouth_width", a.mouth_width),
    }
    if a.jaw_width is not None:
        fields["jaw_width"] = _clamp("jaw_width", a.jaw_width)
    fields["facial_hair"] = a.facial_hair
    hair = a.measurements.get("hair")
    if hair:
        fields["hair_style"] = "bald" if hair["kind"] == "bald" else "photo"
        if (hair.get("low") or 0) > 0.9:
            notes.append("Your hair looks longer than the realistic body can show, so it ends at the ears.")
    else:
        notes.append("The hair could not be read in this photo, so a short cut is shown. Pick a style yourself.")
    if a.hair_hex:
        fields["hair_color"] = a.hair_hex
    if oval is not None or mesh:
        # the measured outline of the face (or the 3D face model fitted to the photo's 3D points) makes the head as wide and as long as the
        # person's: the estimates from the landmarks step aside (width and jaw go back to the base head; the sliders stay as manual changes on top)
        fields["face_ratio"] = AvatarSpec.model_fields["face_ratio"].default
        fields["jaw_width"] = AvatarSpec.model_fields["jaw_width"].default
        notes.append("The shape of the head comes from a 3D face model fitted to your photo." if mesh else "The head width and length follow the outline of the face in your photo.")
    return AvatarSpec(**fields), notes
