"""Motion-traced in-betweens for a creature kept on its own background (the giant
octopus): nothing is cut out. For the animal viewer (/viewer.html).

For each pair of neighbouring poses it measures how every pixel moves from one to
the other (dense optical flow, both ways), then makes the frames between them by
carrying both poses part of the way along that motion and blending them. A tentacle
glides from where it was to where it goes instead of fading out in one place and in
at another. Where the two directions disagree (a part slides over another and is
hidden in one pose), the pose that sees that spot clearly is trusted.

Before that, the frame numbers and grid lines of the Meshy sheet are blacked out,
and every pose is moved so its head (eyes and the dome above them) lies where the
first pose's head lies.

Needs Python with opencv-python and numpy. Run from the project folder:
    python tools/motion_inbetweens.py octopus
It reads the play order the viewer saved (pass it with --order, 1-based, as the
viewer shows it) and writes meshy/smooth/<name>.webp and .json, which the viewer
plays when its order matches.
"""

import argparse
import json
import os

import cv2
import numpy as np

SHEETS = {
    "octopus": {
        "file": "meshy/Meshy_AI_Octopus Flawless Tentacle Consistency.png",
        "cols": 6,
        "rows": 4,
    },
}


def clean(sheet, cols, rows):
    """Blacks out each cell's number (top-left) and the lines between cells."""
    out = sheet.copy()
    h, w = out.shape[:2]
    cw, ch = w // cols, h // rows
    for c in range(cols * rows):
        x, y = (c % cols) * cw, (c // cols) * ch
        out[y : y + 36, x : x + 40] = 0
    lit = out.max(axis=2) > 12
    for y in np.nonzero(lit.sum(axis=1) > w * 0.8)[0]:
        out[max(0, y - 2) : y + 3] = 0
    for x in np.nonzero(lit.sum(axis=0) > h * 0.8)[0]:
        out[:, max(0, x - 2) : x + 3] = 0
    return out


def eyes_of(cell):
    """Middle of the glowing orange eye pixels in a box around the head."""
    ch, cw = cell.shape[:2]
    x0, y0 = int(cw * 0.4), int(ch * 0.18)
    box = cell[y0 : y0 + int(ch * 0.32), x0 : x0 + int(cw * 0.32)].astype(int)
    b, g, r = box[..., 0], box[..., 1], box[..., 2]
    ys, xs = np.nonzero((r > 170) & (r > g * 1.5) & (b < 110) & (g > 40))
    if not len(xs):
        return cw / 2, ch / 3
    return x0 + xs.mean(), y0 + ys.mean()


def steady(cells):
    """Moves every cell so its head matches the first cell's head."""
    ch, cw = cells[0].shape[:2]
    ex, ey = eyes_of(cells[0])
    hw, hh, above = 96, 90, 64
    tx, ty = int(round(ex - hw / 2)), int(round(ey - above))
    template = cv2.cvtColor(cells[0][ty : ty + hh, tx : tx + hw], cv2.COLOR_BGR2GRAY)
    offsets = [(0, 0)]
    search = 22
    for cell in cells[1:]:
        cx, cy = eyes_of(cell)
        ax = max(0, int(round(cx - hw / 2)) - search)
        ay = max(0, int(round(cy - above)) - search)
        area = cv2.cvtColor(cell[ay : ay + hh + 2 * search, ax : ax + hw + 2 * search], cv2.COLOR_BGR2GRAY)
        score = cv2.matchTemplate(area, template, cv2.TM_CCOEFF_NORMED)
        _, _, _, (bx, by) = cv2.minMaxLoc(score)
        # Shift that puts this cell's matched head onto the first cell's head.
        offsets.append((tx - (ax + bx), ty - (ay + by)))
    margin = max(max(abs(dx), abs(dy)) for dx, dy in offsets) + 2
    poses = []
    for cell, (dx, dy) in zip(cells, offsets):
        pose = np.zeros((ch + 2 * margin, cw + 2 * margin, 3), np.uint8)
        pose[margin + dy : margin + dy + ch, margin + dx : margin + dx + cw] = cell
        poses.append(pose)
    return poses, offsets


def flow(a, b, dis):
    ga = cv2.cvtColor(a, cv2.COLOR_BGR2GRAY)
    gb = cv2.cvtColor(b, cv2.COLOR_BGR2GRAY)
    return tidy(dis.calc(ga, gb, None), ga)


def tidy(field, gray):
    """Keeps the measured motion where the creature is, and in the dark around it
    (where there is nothing to track and the measurement is noise that would drag
    bits of arm into the black) uses the motion of the creature nearby instead."""
    field = np.dstack([cv2.medianBlur(np.ascontiguousarray(field[..., k]), 5) for k in range(2)])
    trust = np.clip((gray.astype(np.float32) - 15) / 35, 0.01, 1)
    spread = lambda img: cv2.GaussianBlur(img, (0, 0), 9)
    nearby = np.dstack([spread(field[..., k] * trust) for k in range(2)]) / spread(trust)[..., None]
    return field * trust[..., None] + nearby * (1 - trust[..., None])


def warp(image, field):
    h, w = image.shape[:2]
    gx, gy = np.meshgrid(np.arange(w, dtype=np.float32), np.arange(h, dtype=np.float32))
    return cv2.remap(
        image, gx + field[..., 0], gy + field[..., 1], cv2.INTER_CUBIC, borderMode=cv2.BORDER_CONSTANT
    )


def between(a, b, f_ab, f_ba, t):
    """The frame a fraction t of the way from pose a to pose b."""
    # A pixel x of a sits at x + t * f_ab(x) at time t, so frame t samples a at
    # y - t * f_ab(y) (and b at y - (1 - t) * f_ba(y)).
    back_a = -t * f_ab
    back_b = -(1 - t) * f_ba
    from_a = warp(a.astype(np.float32), back_a)
    from_b = warp(b.astype(np.float32), back_b)
    # How well the two directions agree where each sample comes from: following the
    # motion a -> b and then b -> a should come back to the start.
    def round_trip(back, there, home):
        out = warp(there, back)
        return np.linalg.norm(out + warp(home, back + out), axis=2)

    err_a = round_trip(back_a, f_ab, f_ba)
    err_b = round_trip(back_b, f_ba, f_ab)
    sigma = 2.5
    # Eased, so near a pose the other one (carried almost all the way, where the
    # motion is least exact) only comes in gently: no pop next to the real poses.
    k = t * t * (3 - 2 * t)
    wa = (1 - k) * np.exp(-((err_a / sigma) ** 2)) + 1e-4
    wb = k * np.exp(-((err_b / sigma) ** 2)) + 1e-4
    total = wa + wb
    mix = from_a * (wa / total)[..., None] + from_b * (wb / total)[..., None]
    return np.clip(mix, 0, 255).astype(np.uint8)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("name", choices=sorted(SHEETS))
    parser.add_argument("--order", required=True, help="poses to play, 1-based, e.g. 4,5,6")
    parser.add_argument("--steps", type=int, default=12, help="frames per pose on average, the pose included")
    args = parser.parse_args()
    spec = SHEETS[args.name]
    sheet = clean(cv2.imread(spec["file"]), spec["cols"], spec["rows"])
    h, w = sheet.shape[:2]
    cw, ch = w // spec["cols"], h // spec["rows"]
    order = [int(i) - 1 for i in args.order.split(",")]
    cells = [sheet[(c // spec["cols"]) * ch : (c // spec["cols"] + 1) * ch, (c % spec["cols"]) * cw : (c % spec["cols"] + 1) * cw] for c in order]
    poses, offsets = steady(cells)

    # The finest settings: full resolution, small overlapping patches, long refinement.
    dis = cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM)
    dis.setFinestScale(0)
    dis.setPatchSize(8)
    dis.setPatchStride(2)
    dis.setGradientDescentIterations(40)
    dis.setVariationalRefinementIterations(10)
    # Motion both ways for every pair of neighbouring poses (the last leads back to
    # the first), and how far the creature moves in each: the mean motion of its
    # visible pixels.
    pairs = []
    for k, a in enumerate(poses):
        b = poses[(k + 1) % len(poses)]
        f_ab, f_ba = flow(a, b, dis), flow(b, a, dis)
        seen = cv2.cvtColor(a, cv2.COLOR_BGR2GRAY) > 30
        pairs.append((a, b, f_ab, f_ba, float(np.linalg.norm(f_ab, axis=2)[seen].mean())))
    # Even pace: each transition gets frames in proportion to how far things move,
    # so big movements are not rushed and small ones not dragged (at least 6 each).
    total = args.steps * len(poses)
    moves = np.array([p[4] for p in pairs])
    counts = [int(c) for c in np.maximum(6, np.round(moves / moves.sum() * total))]
    frames, starts = [], []
    for (a, b, f_ab, f_ba, move), count in zip(pairs, counts):
        starts.append(len(frames))
        for s in range(count):
            frames.append(a if s == 0 else between(a, b, f_ab, f_ba, float(s) / int(count)))
    print("frames per transition:", " ".join(str(c) for c in counts))

    fh, fw = frames[0].shape[:2]
    cols = int(np.ceil(np.sqrt(len(frames) * fh / fw)))
    rows = int(np.ceil(len(frames) / cols))
    out = np.zeros((rows * fh, cols * fw, 3), np.uint8)
    for i, frame in enumerate(frames):
        out[(i // cols) * fh : (i // cols + 1) * fh, (i % cols) * fw : (i % cols + 1) * fw] = frame
    os.makedirs("meshy/smooth", exist_ok=True)
    cv2.imwrite(f"meshy/smooth/{args.name}.webp", out, [cv2.IMWRITE_WEBP_QUALITY, 92])
    with open(f"meshy/smooth/{args.name}.json", "w", encoding="utf-8") as f:
        json.dump(
            {"order": order, "starts": starts, "cols": cols, "rows": rows, "frames": len(frames), "offsets": offsets},
            f,
        )
    print(f"{len(frames)} frames of {fw}x{fh} -> meshy/smooth/{args.name}.webp")


if __name__ == "__main__":
    main()
