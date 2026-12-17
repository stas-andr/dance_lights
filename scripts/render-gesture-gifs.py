"""Render synthetic pose traces and the current simulator output as looping GIFs."""
import colorsys
import json
from html import escape
import math
from pathlib import Path
import sys

from PIL import Image, ImageDraw, ImageFont

TITLES = {
    "forearm-right": ("Forearm sweep right", "Fixed elbow"),
    "forearm-left": ("Forearm sweep left", "Fixed elbow"),
    "forearm-reverse": ("Forearm counter-sweep", "Fixed elbow"),
    "forearm-slow": ("Slow forearm sweep", "Fixed elbow"),
    "raised-arm-sweep": ("Raised-arm sweep", "Sideways and back"),
    "across-chest-sweep": ("Cross-chest sweep", "Short forearm movement"),
    "across-chest-jitter": ("Cross-chest overlap", "Other wrist jitters near overlap"),
    "across-chest-occlusion": ("Cross-chest sweep", "Other wrist briefly loses tracking"),
    "sweep-during-weight-shift": ("Cross-chest sweep", "Sweep while the hips remain shifted"),
    "lean-with-still-arms": ("Torso lean with still arms", "No wrist movement relative to the torso"),
    "sweep-during-lean": ("Arm sweep while leaning", "The wrist moves relative to the torso"),
    "forearm-small": ("Small forearm adjustment", "Fixed elbow"),
    "forearm-lift": ("Vertical forearm lift", "Fixed elbow"),
    "wrist-pivot": ("Wrist rotation in place", "Fixed wrist position"),
    "wrist-flick-right": ("Short wrist flick right", "Small wrist displacement"),
    "wrist-flick-left": ("Short wrist flick left", "Small wrist displacement"),
    "head-turn": ("01 / Head movement", "Left / right mode"),
    "body-sway": ("02 / Whole-body sway", "Left / right mode"),
    "short-swipe": ("03 / Short swipe + recoil", "Left / right mode"),
    "counter-swipe": ("04 / Immediate counter-swipe", "Left / right mode"),
    "vertical-lift": ("05 / Dip and straighten", "Full torso in frame"),
    "vertical-cropped": ("Dip and straighten with hips out of frame", "Head and both shoulders tracked"),
    "diagonal-lift": ("06 / Diagonal hand lift", "Left / right mode"),
    "vertical-during-trail": ("07 / Body dip during a trail", "Left / right mode"),
    "cross-body-diagonal": ("08 / Cross-body diagonal", "Left / right mode"),
    "cross-body-down": ("09 / Cross-body diagonal down", "Left / right mode"),
    "stationary-jitter": ("10 / Stationary pose with jitter", "Left / right mode"),
    "short-swipe-left": ("11 / Mirrored leftward swipe", "Left / right mode"),
    "subtle-body-sway": ("Small side-to-side lean", "Only head and shoulders tracked"),
    "vertical-body-drift": ("Vertical body motion", "With slight sideways drift"),
    "vertical-arm-drift": ("Vertical arm lift", "With slight sideways drift"),
    "clap-and-spread": ("Clap and spread", "Two hands"),
    "raise-left-and-right": ("Raise one hand", "Left and right halves"),
    "raise-both-in-order": ("Raise both hands in sequence", "Left up, right up, left down, right down"),
    "raise-both-together": ("Raise and lower both hands together", "Both up, then both down"),
    "shoulder-step": ("Raise one shoulder", "Three lights shift one position"),
    "hip-step": ("Shift the hips sideways", "A gold pulse runs outward"),
    "hip-combo": ("Three hip shifts in a row", "The third gold pulse runs faster"),
    "hip-weight-shift": ("Slow sideways weight transfer", "Hips lead, shoulders follow"),
    "hip-occlusion": ("Subtle hip shift with one hip obscured", "Temporary tracking loss"),
    "hip-distant": ("Small weight transfer at a distance", "Shoulders follow the hips"),
    "hip-after-lean": ("Weight transfer after a lean", "The gold pulse starts immediately"),
    "hip-leads-shoulders": ("Hips move faster than shoulders", "The gold pulse follows the hips"),
    "hips-and-shoulders-together": ("Hips and shoulders move at the same speed", "No hip step"),
    "hip-angle-race": ("Shift the lower torso", "The lights follow the center of the hips"),
    "hip-equal-angles": ("Symmetric hip movement", "No sideways shift at the center"),
    "hip-side-compression": ("Shorten and straighten one side", "Watch the center of the hips"),
    "hip-with-passive-hands": ("Hip shift, then arm sweep", "100% sensitivity"),
    "hip-rock-relaxed-arms": ("Hip rock with relaxed arms", "Gold pulses follow the hip shifts"),
    "hip-with-passive-hands-160": ("Hip shift, then arm sweep", "160% sensitivity"),
    "all-gestures": ("All gestures in one take", "100% sensitivity"),
    "all-gestures-160": ("All gestures in one take", "160% sensitivity"),
    "hip-symmetric-compression": ("Shorten and straighten both sides", "No sideways hip step"),
    "arm-wave": ("Arm wave", "Rainbow trail in the same direction"),
    "arm-wave-above-shoulders": ("Rolling arm wave", "Overlapping motion above shoulder height"),
    "arm-wave-cropped": ("Rolling arm wave", "One wrist beyond the frame"),
    "arm-wave-transfer": ("Wave transfers across the elbows", "Recreated from the screen recording"),
    "speed-changing-swipe": ("Quick swipe that slows down", "Light follows hand speed"),
}
EXPECTATIONS = {
    "raise-both-in-order": "The full string lights when both hands are raised. Each half dims as its hand lowers.",
    "raise-both-together": "Both halves light up together above the shoulders. Lower both hands to restore the original dimmer level.",
    "forearm-right": "Expected: send a trail right.",
    "forearm-left": "Expected: send a trail left.",
    "forearm-reverse": "Expected: turn the moving trail around.",
    "forearm-slow": "Expected: send a trail sideways without changing the dimmer.",
    "raised-arm-sweep": "Expected: sweep both ways with the hand already above the shoulder.",
    "across-chest-sweep": "Expected: one moving trail in each direction, without an inward clap effect.",
    "across-chest-jitter": "Expected: jitter from the other wrist does not trigger an inward clap effect.",
    "across-chest-occlusion": "Expected: no clap when one wrist briefly disappears during a sweep.",
    "sweep-during-weight-shift": "Expected: the arm takes over from the hip pulse and can reverse the trail.",
    "lean-with-still-arms": "Expected: no running lights during a torso lean with still arms.",
    "sweep-during-lean": "Expected: running lights follow the wrist during a simultaneous lean.",
    "head-turn": "Expected: moving only the head does not launch a trail.",
    "body-sway": "Expected: with the wrists steady relative to the torso, swaying does not launch a trail.",
    "forearm-small": "Expected: no new effect. Idle lights fade.",
    "forearm-lift": "Expected: the dimmer stays steady as the forearm lifts.",
    "vertical-lift": "Expected: the garland dims as the body dips and brightens as it straightens.",
    "wrist-pivot": "Open issue: hand rotation alone does not wake the lights.",
    "wrist-flick-right": "Open issue: this short right flick does not trigger.",
    "wrist-flick-left": "Open issue: this short left flick does not trigger.",
}
CONNECTIONS = [
    (11, 12), (11, 13), (13, 15), (12, 14), (14, 16), (11, 23),
    (12, 24), (23, 24), (23, 25), (25, 27), (24, 26), (26, 28),
]
ACCENTS = [(255, 188, 112), (255, 105, 177), (102, 246, 210), (161, 136, 255)]
FONT = ImageFont.load_default(size=16)
TITLE = ImageFont.load_default(size=27)
OUTPUT = Path(__file__).resolve().parents[1] / "tests" / "fixtures"


def draw_person(draw, points, pose, cropped=False):
    def limb(indices, color, width):
        path = [points[index] for index in indices]
        draw.line(path, fill=color, width=width, joint="curve")
        radius = width / 2
        for x, y in path:
            draw.ellipse((x - radius, y - radius, x + radius, y + radius), fill=color)

    if not cropped:
        draw.ellipse((243, 224, 317, 231), fill="#15141e")
        limb((23, 25, 27), "#3a4d68", 12)
        limb((24, 26, 28), "#4b607d", 12)
        for ankle in (27, 28):
            x, y = points[ankle]
            outward = -1 if x < 280 else 1
            draw.line((x, y + 2, x + 8 * outward, y + 4), fill="#e9e7f0", width=6)

    left, right, left_hip, right_hip = (points[index] for index in (11, 12, 23, 24))
    shoulders = sorted((left, right))
    hips = sorted((left_hip, right_hip))
    if cropped:
        hips = [(x, 224) for x, _ in hips]
    draw.polygon([
        (shoulders[0][0] - 7, shoulders[0][1] - 4),
        (shoulders[1][0] + 7, shoulders[1][1] - 4),
        (hips[1][0] + 7, hips[1][1] + 7),
        (hips[0][0] - 7, hips[0][1] + 7),
    ], fill="#467483")
    for shoulder, elbow, wrist in ((11, 13, 15), (12, 14, 16)):
        limb((shoulder, elbow, wrist), "#dca48b", 8)
        draw.line((points[shoulder], points[elbow]), fill="#568b99", width=11)
    for wrist, fingertip in ((15, 19), (16, 20)):
        if pose[fingertip]["visibility"] > 0.5:
            limb((wrist, fingertip), "#ffc5a3", 6)

    x, y = points[0]
    neck = ((left[0] + right[0]) / 2, (left[1] + right[1]) / 2 - 4)
    draw.line(((x, y + 1), neck), fill="#dca48b", width=8)
    draw.ellipse((x - 10, y - 14, x + 10, y + 8), fill="#efb698")
    draw.pieslice((x - 11, y - 16, x + 11, y + 3), 180, 358, fill="#29273e")
    draw.line((x - 4, y - 4, x + 4, y - 4), fill="#3c3440", width=1)

    for start, end in CONNECTIONS:
        if cropped and max(start, end) >= 23:
            continue
        draw.line((points[start], points[end]), fill="#96e8d5", width=1)
    for index in (0, 11, 12, 13, 14, 15, 16, 23, 24):
        if cropped and index >= 23:
            continue
        x, y = points[index]
        draw.ellipse((x - 2, y - 2, x + 2, y + 2), fill="#dcfff3")


def render(name, frame, time, duration):
    image = Image.new("RGB", (560, 365), "#10111a")
    draw = ImageDraw.Draw(image)
    title, mode = TITLES[name.removesuffix("-mirrored")]
    if name == "raise-both-in-order-mirrored":
        mode = "Right up, left up, right down, left down"
    elif name.endswith("-mirrored"):
        mode += " · Mirrored"
    draw.text((24, 19), title, fill="#f8f4ff", font=TITLE)
    draw.text((24, 53), f"{mode}  |  Current behavior", fill="#bfb6cc", font=FONT)
    draw.rounded_rectangle((24, 86, 536, 243), radius=14, fill="#1b1926")
    draw.line((280, 99, 280, 231), fill="#393448")
    hip_demo = name.startswith(("hip-", "hips-"))
    pose_height = 151.5 if hip_demo else 161
    points = [(280 + (0.5 - p["x"]) * 202, 86 + p["y"] * pose_height) for p in frame["pose"]]
    draw_person(draw, points, frame["pose"], name.startswith("vertical-cropped"))
    if hip_demo and all(frame["pose"][index]["visibility"] >= 0.5 for index in (11, 12, 23, 24)):
        left, right, first_hip, second_hip = (points[index] for index in (11, 12, 23, 24))
        center = ((left[0] + right[0]) / 2, (left[1] + right[1]) / 2)
        hips = ((first_hip[0] + second_hip[0]) / 2, (first_hip[1] + second_hip[1]) / 2)
        axis = (left[1] - right[1], right[0] - left[0])
        scale = ((hips[0] - center[0]) * axis[0] + (hips[1] - center[1]) * axis[1]) / (axis[0] ** 2 + axis[1] ** 2)
        base = (center[0] + scale * axis[0], center[1] + scale * axis[1])
        draw.line((center, base), fill="#f5fbff", width=1)
        draw.line((base, hips), fill="#98ffd2" if frame.get("hipStep") else "#ffc66d", width=3)

    draw.rounded_rectangle((24, 254, 536, 329), radius=14, fill="#1b1926")
    wave = frame.get("wave") or [0] * 73
    wire = [(48 + index * 464 / 72, 276 + 10 * math.sin(index * math.pi / 72) + 19 * wave[index])
            for index in range(73)]
    draw.line(wire, fill="#51465e", width=2)
    for index, (x, y) in enumerate(wire[::4]):
        hues = frame.get("hues")
        accent = tuple(channel * 255 for channel in colorsys.hls_to_rgb(hues[index] / 360, 0.62, 0.95)) if hues else ACCENTS[index % len(ACCENTS)]
        color = tuple(round(channel * (0.1 + 0.9 * frame["lamps"][index]))
                      for channel in accent)
        draw.ellipse((x - 6, y - 1, x + 6, y + 16), fill=color)
    half = frame.get("litHalf")
    center = frame.get("shoulderCenter")
    label = "Both halves" if half == "both" else f"{half.title()} half" if half else f"Center {center}" if center else "Trail on" if frame["trailActive"] else "Trail off"
    if frame.get("hipCombo"):
        label = f'Hip pulse ×{frame["hipCombo"]}'
    if name.startswith("hip-with-passive-hands"):
        phase = "Arm sweep" if time >= 2880 else "Hips + passive hand" if time >= 1420 else "Hip shift"
        label = f"{phase} · {label}"
    if frame.get("phase"):
        label = frame["phase"]
    if name.startswith("speed-changing-swipe"):
        label = f'{frame["ledsPerSecond"]:.0f} LEDs/s'
    draw.text((24, 337), f'{time / 1000:.2f} s    {label}' if name.startswith("hip-with-passive-hands") or frame.get("phase")
              else f'{time / 1000:.2f} s    Dimmer {frame["dimmer"]:.0%}    {label}',
              fill="#bfb6cc", font=FONT)
    draw.rectangle((350, 345, 536, 349), fill="#393448")
    draw.rectangle((350, 345, 350 + 186 * time / duration, 349), fill="#85ffe0")
    return image


data = json.load(sys.stdin)
selected = set(sys.argv[1:])
variants = {}
for name, recording in data["recordings"].items():
    step = data["frameMs"]
    if not selected or name in selected:
        duration = (len(recording) - 1) * step
        frames = [render(name, frame, index * step, duration) for index, frame in enumerate(recording)]
        frames[0].save(OUTPUT / f"{name}.gif", save_all=True, append_images=frames[1:],
                       duration=step, loop=0, optimize=True)
    base_name = name.removesuffix("-mirrored")
    title, _ = TITLES[base_name]
    launch = next((index for index, frame in enumerate(recording) if frame["trailActive"]), None)
    dimmers = [frame["dimmer"] for frame in recording]
    timing = "No trail" if launch is None else f"First trail at {launch * step / 1000:.2f} s"
    if any(frame.get("hipCombo") for frame in recording):
        timing = "Hip pulses" if launch is None else f"Hip pulses · {timing}"
    summary = f"{timing} · Dimmer {min(dimmers):.0%}–{max(dimmers):.0%}"
    label = "Mirrored" if name.endswith("-mirrored") else "Original"
    variants.setdefault(base_name, []).append(
        f'<figure><figcaption>{label} · {escape(summary)}</figcaption>'
                 f'<img src="{name}.gif" alt="{escape(title)} with simulated lights" '
        'width="560" height="365" loading="lazy"></figure>')

cards = []
for name, figures in variants.items():
    title, _ = TITLES[name]
    expectation = EXPECTATIONS.get(name)
    note = f"<p>{escape(expectation)}</p>" if expectation else ""
    cards.append(f'<article><h2>{escape(title)}</h2><div class="variants">{"".join(figures)}</div>{note}</article>')

gallery = """<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>DanceLights Gesture Tests</title>
<style>
  :root { color-scheme: dark; font-family: system-ui, sans-serif; color: #f8f4ff; background: #10111a; }
  main { max-width: 1160px; margin: auto; padding: 24px; }
  h1 { margin-bottom: 0; }
  .grid { display: grid; gap: 18px; }
  .variants { display: grid; grid-template-columns: 1fr 1fr; gap: 1px; background: #393448; }
  figure { min-width: 0; margin: 0; background: #1b1926; }
  figcaption { padding: 10px 16px; color: #c1b8ce; font-size: .95rem; }
  @media (max-width: 590px) { .variants { grid-template-columns: 1fr; } }
  article { border: 1px solid #393448; border-radius: 16px; background: #1b1926; overflow: hidden; }
  h2, article p { margin: 12px 16px; }
  h2 { font-size: 1.1rem; }
  p { color: #c1b8ce; }
  img { display: block; width: 100%; height: auto; }
</style>
</head>
<body><main>
<h1>DanceLights Gesture Tests</h1>
<p>Every synthetic gesture is replayed in its original and mirrored directions with the current lighting logic.</p>
<div class="grid">
"""
(OUTPUT / "index.html").write_text(gallery + "\n".join(cards) + "\n</div></main></body></html>\n", encoding="utf-8")
