"""How someone's avatar looks on their dating card (docs/DATING_PROFILES.md): the kind of body, colours, hair style and clothes, as names and colours.

Only what is listed here is kept. The page may send more, but nothing measured on the photo (the proportions of the face, the hair as photographed) and
no picture is stored: the card shows an avatar, and the face stays for the photo steps (dating_photos.py). The page that shows a card draws the avatar.
"""

from __future__ import annotations

import re
from typing import get_args

from .spec import RANGES, BodyShape, FacialHair, HairStyle, ReadyFace

KINDS = ("male", "female", "styled")
HEX = re.compile(r"^#[0-9a-fA-F]{6}$")
WORD = re.compile(r"^[a-zA-Z]{1,16}$")
COLOURS = ("skin_tone", "hair_color", "shirt_color", "trouser_color")
HAIR = tuple(h for h in get_args(HairStyle) if h != "photo")  # 'photo' is built from what was measured on the photo
# what the avatar wears: the names in frontend/src/avatar/wardrobe.js (DEFAULT_LOOK); the page checks the choices themselves
WEAR = ("topPattern", "bottom", "bottomPattern", "legs", "layer", "layerPattern", "neckwear", "neckPattern", "hat", "eyewear", "necklace", "earrings", "wrist",
        "rings", "nosepin", "metal", "hairFx")
WEAR_COLOURS = ("topColor", "topColor2", "bottomColor", "bottomColor2", "legColor", "shoeColor", "layerColor", "layerColor2", "neckColor", "neckColor2",
                "hatColor", "eyeColor", "gemColor", "hairFxColor")


def clean_look(look: dict) -> dict | None:
    """The parts that may be kept; None when it is not a look at all."""
    if look.get("kind") not in KINDS:
        return None
    colour = lambda v: isinstance(v, str) and bool(HEX.match(v))  # noqa: E731
    out: dict = {"kind": look["kind"], **{k: look[k].lower() for k in COLOURS if colour(look.get(k))}}
    if look.get("hair_style") in HAIR:
        out["hair_style"] = look["hair_style"]
    if look.get("facial_hair") in get_args(FacialHair):
        out["facial_hair"] = look["facial_hair"]
    for k, known in (("ready_face", ReadyFace), ("body_shape", BodyShape)):
        if look.get(k) in get_args(known):
            out[k] = look[k]
    for k in ("build", "height"):
        v = look.get(k)
        if isinstance(v, (int, float)) and not isinstance(v, bool) and RANGES[k][0] <= v <= RANGES[k][1]:
            out[k] = round(float(v), 3)
    wear = look.get("wear") if isinstance(look.get("wear"), dict) else {}
    out["wear"] = {k: wear[k].lower() for k in WEAR_COLOURS if colour(wear.get(k))}
    out["wear"] |= {k: wear[k] for k in WEAR if isinstance(wear.get(k), str) and WORD.match(wear[k])}
    return out
