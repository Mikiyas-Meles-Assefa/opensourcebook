# Whiteboard slice: why the sea has two high tides a day

One video carried from its plan to its drawing, as one example among many. What is fixed: plan the video, plan every scene, then draw. What is free: everything else here (four scenes, one drawing, a program, this way of writing a plan). Your topic decides those.

## The video plan (`plan_video`)

**plan:** The viewer has watched the sea go in and out and has heard the Moon is behind it; no physics. At the end they can say why there are two high tides a day and not one, and where the second comes from. The whole video is one drawing seen from above the pole: the Earth as a circle, its water as a ring round it, the Moon above. It never moves or resizes; each scene changes one thing in it. Left out: the Sun's part, coastlines, and why tides slip about 50 minutes a day. Each is a second idea. Carried across: the drawing, the red dot for one beach, and the red pull arrow from scene 2, which comes back as three in scene 3.

**scenes:**
1. idea: the puzzle. The Moon passes overhead once a day, yet the sea rises twice.
2. idea: the Moon pulls the water on its side into a bulge. needs: the drawing from 1.
3. idea: the pull is weaker farther away, so the Earth is drawn away from the far water: a second bulge. needs: the bulge and the pull arrow from 2.
4. idea: the Earth turns under both bulges, so one beach meets two highs a day. needs: both bulges from 3, the dot from 1.

## The scene plans (`plan_scene`)

Each step is: the spoken words, then what changes on those words, then why.

**Scene 1.** The view is from above the pole, looking down on the Earth as a circle, because scene 4 has to show it turning and that only reads from above. Turned down: a beach seen from the side with the water creeping up the sand. It shows a tide and hides the cause, and the video would have to change pictures to explain it. Slow at the end: the question is held, since the whole video answers it.
- "Stand on a beach for a day" → the video opens on the drawing, with no title. The Earth is drawn first, as an ink circle in the middle of the frame, a little under half the frame's width. Then a blue ring of water is drawn round it, the same thin depth all the way. Each is drawn on in about a second, Earth before water, so the viewer sees which is which without labels.
- "one beach" → a red dot pops onto the Earth's rim at the top. It is small, about a tenth of the Earth's width, and it is the only red thing on the board. This dot is the viewer's place in the picture for the rest of the video.
- "the Moon passes over once" → the Moon is drawn above the Earth, straight over the dot, as a small dark disc about a fifth of the Earth's width, with a gap of about half its own width above the water. It stays there all video: the Moon is "up".
- "but the sea comes up twice" → "2 high tides?" is written under the drawing, centred, in large blue letters, and nothing else moves for a second. The puzzle comes before any cause, so the viewer knows what the next three scenes are for.

**Scene 2.** One change to the drawing: the ring swells on the Moon's side. It is shown as the ring itself changing shape, in place. Turned down: a separate picture of a bucket of water being pulled, which would be a second thing to learn and then map back. Slow all the way through: it is the first time the ring changes, and scene 3 depends on the viewer having watched it happen.
- "the Moon pulls on the sea" → the "2 high tides?" line is wiped. One red arrow is drawn on the word "pulls", starting in the water just above the dot and pointing up at the Moon, about a third of the Earth's width long. It takes two thirds of a second to draw, base first, so the eye follows it toward the Moon.
- "the water on that side heaps up toward it" → the top of the ring rises toward the Moon until the water there is about four times as deep as at the sides. It takes two full seconds and nothing else moves, so there is one place to look. The sides and the bottom of the ring stay as thin as they were.
- "that heap is a high tide" → the red dot, now sitting under the deep water, pulses once, and "high tide" is written in blue under the drawing, where "2 high tides?" was. The words name the thing the viewer has just watched form.
- "so there should be one a day" → nothing new is drawn. The arrow, the bulge and the label hold. The scene ends on the half-answer, so the viewer feels the second tide is still missing.

**Scene 3** (code below). The second bulge is the step people get wrong: they expect the Moon to pull water toward it on both sides. So the cause is shown as three pulls of different strength, and the far bulge grows as slowly as the near one did. Turned down: writing the formula for how the pull falls with distance. Lengths can be compared at a glance; a formula is a second thing to learn. Fast on the arrows, which only compare; slow on the bulge.
- "The Moon pulls on everything, but it pulls nearer things harder" → nothing new. The board opens as scene 2 left it: Earth, ring bulged toward the Moon only, Moon above. It holds while the rule is said, so the rule is heard before it is shown.
- "The near water" → a red arrow is drawn pointing up at the Moon, starting in the near bulge just above the Earth's rim and to the left of the centre line. It is the longest of the three, about a third of the Earth's width, and takes two thirds of a second.
- "the Earth's centre" → a second arrow, drawn the same way from the middle of the Earth, about two thirds as long.
- "the far water" → a third, from the thin water under the Earth and to the right of the centre line, less than half as long as the first. Each arrow sits on the thing it pulls and lands on that thing's words, so there is no legend to look away to, and the three lengths read as a staircase from top to bottom.
- "the Earth is drawn away from that far water" → the bottom of the ring swells downward, away from the Moon, over two seconds, until it is exactly as deep as the top. The arrows stay, so the cause is still on screen while the effect happens.
- "left behind" → those two words fade in under the new bulge, centred, in blue, at label size. They are the scene's one label, and they say why this bulge is not a pull toward anything.

**Scene 4** (code below). The answer comes from following one beach round one turn, with the water staying put. Turned down: a chart of water height over a day with two humps, which shows the result and not the cause. The first quarter turn is slow and tied to the words; once the viewer has seen one high and one low, the other half turn runs at twice the speed.
- "The two bulges stay lined up with the Moon" → the three arrows and "left behind" are gone; their job is done and they would be in the way of the turning. What is left is the Earth, the ring with both bulges, and the Moon, exactly where scene 3 left them.
- "Follow one beach" → a thin grey spoke is drawn from the Earth's centre up to the rim, and the red dot from scene 1 pops on at its end, under the near bulge. The spoke is what makes the turning visible on a plain circle.
- "at high tide" → "high tide" fades in under the drawing, centred, in large blue letters, in the place "left behind" had.
- "A quarter turn on, the water is shallow" → the dot and spoke swing a quarter turn clockwise, easing in and out, and arrive at the side of the Earth on the word "shallow". Partway there the words underneath change to "low tide" by themselves: they are read from the water's depth at the dot, so they change when the water really is shallow.
- "it rides into the second bulge" → another quarter turn at the same pace, arriving at the bottom on "second"; the words go back to "high tide" on the way in.
- "The rest of the turn goes the same way" → after a hold of a few seconds while the high tide is named, the dot runs the remaining half turn in about the time one quarter took, with the words changing to "low tide" and back as it goes. It ends where it started, under the near bulge.
- "two high tides" → "one turn, two high tides" is written below everything else, centred, in the answer colour. It is the only new writing in the scene.

## The drawing, for scenes 3 and 4 only

Code is shown for these two scenes in a row; scenes 1 and 2 were drawn the same way, from their plans. Both scenes carry the same program and run it under the same id, `sea`, so scene 4 opens on what scene 3 left.

Scene 3 narration: "The Moon pulls on everything, but it pulls nearer things harder. The near water feels the strongest pull, the Earth's centre a weaker one, and the far water the weakest of all. So the Earth is drawn away from that far water, and it is left behind as a second bulge."

```scene
program tide near=0 mid=0 weak=0 far=-1 left=0 mark=0 high=0 turn=0 low=0 second=0 rest=0 done=0 doc="Earth, its water and the Moon above it; the far bulge can grow, and a beach can ride one turn." proves="The far bulge grows as tall as the near one, and one turn carries a beach through two highs."
  // Angles are measured from the direction of the Moon, which is straight up.
  const cx = W * .5, cy = H * .5, R = H * .21, lift = H * .1, shallow = H * .03;
  const depth = (a, farAmt) => { const c = Math.cos(a); return shallow + lift * (c > 0 ? c * c : farAmt * c * c); };
  const spot = (a, r) => [cx + r * Math.sin(a), cy - r * Math.cos(a)];
  const water = (farAmt) => { const p = []; for (let i = 0; i < 72; i++) { const a = TAU * i / 72; p.push(...spot(a, R + depth(a, farAmt))); } return p; };
  const growing = args.far > T0;
  const sea = path("water", { points: water(growing ? 0 : 1), closed: 1, smooth: 1, stroke: "accent", strokeWidth: 16 });
  path("earth", { points: circle(cx, cy, R), closed: 1, stroke: "ink", strokeWidth: 10 });
  path("moon", { points: circle(cx, H * .06, H * .045), closed: 1, stroke: "ink", strokeWidth: 10, fill: "pencil" });
  const under = cy + R + shallow + lift + H * .07;
  if (args.near > 0) {
    // The same pull, drawn three times, each on its own words: longest on the near water, shortest on the far water.
    [[cx - R * .5, cy - R - H * .03, .14, args.near], [cx, cy, .1, args.mid], [cx + R * .5, cy + R + H * .1, .06, args.weak]].forEach(([x, y, len, when], i) => {
      const to = y - H * len;
      appear(path("pull" + i, { points: [x, y, x, to, x - 18, to + 24, x, to, x + 18, to + 24], stroke: "red", strokeWidth: 10 }), when, "draw", 20);
    });
  }
  if (growing) {
    anim(sea, "points", args.far, args.far + 60, (t) => water(smooth(t)));
    measure("farOverNear", args.far + 60, depth(Math.PI, 1) / depth(0, 1));
    appear(text("left", { text: "left behind", x: cx, y: under, size: 64, color: "accent", weight: 700, opacity: 0 }), args.left, "fade", 12);
  }
  if (args.turn > 0) {
    // One beach on the rim. Its angle is tied to the words: a quarter turn by `low`, half by `second`, a wait, then the other half twice as fast.
    const end = args.done, stops = [[args.turn, 0], [args.low, .25], [args.second, .5], [args.rest, .5], [end, 1]];
    const at = (f) => { for (let i = 1; i < stops.length; i++) if (f <= stops[i][0]) return TAU * lerp(stops[i - 1][1], stops[i][1], smooth(clamp((f - stops[i - 1][0]) / (stops[i][0] - stops[i - 1][0]), 0, 1))); return TAU; };
    const spoke = path("spoke", { points: [cx, cy, cx, cy - R], stroke: "pencil", strokeWidth: 7 });
    const beach = path("beach", { points: circle(0, 0, 24), closed: 1, fill: "red", x: cx, y: cy - R });
    appear(spoke, args.mark, "draw", 14); appear(beach, args.mark + 10, "pop", 10);
    anim(beach, "x", args.turn, end, (_, f) => spot(at(f), R)[0]);
    anim(beach, "y", args.turn, end, (_, f) => spot(at(f), R)[1]);
    anim(spoke, "points", args.turn, end, (_, f) => [cx, cy, ...spot(at(f), R)]);
    // The words under the drawing are read off the water's real depth at the beach, never set by hand.
    const level = text("level", { text: "high tide", x: cx, y: under, size: 76, color: "accent", weight: 700, opacity: 0 });
    appear(level, args.high, "fade", 10);
    let highs = 0, was = true;
    for (let f = args.turn; f <= end; f++) {
      const high = depth(at(f), 1) > shallow + lift * .5;
      if (high !== was) { key(level, "text", f, high ? "high tide" : "low tide", "step"); if (high) highs++; was = high; }
    }
    measure("highs", end, highs);
  }
end
@0 carry
board b1 w=1 h=1
  run tide sea w=1040 h=1100 at=50,40 near=@12 mid=@19 weak=@26 far=@36 left=@45
```

Scene 4 narration: "The two bulges stay lined up with the Moon, while the Earth turns underneath them. Follow one beach. It starts in the first bulge, at high tide. A quarter turn on, the water is shallow: low tide. Then it rides into the second bulge, and the tide is high again. The rest of the turn goes the same way. One turn, one day, two high tides."

```scene
program tide near=0 mid=0 weak=0 far=-1 left=0 mark=0 high=0 turn=0 low=0 second=0 rest=0 done=0 doc="Earth, its water and the Moon above it; the far bulge can grow, and a beach can ride one turn." proves="The far bulge grows as tall as the near one, and one turn carries a beach through two highs."
  // Angles are measured from the direction of the Moon, which is straight up.
  const cx = W * .5, cy = H * .5, R = H * .21, lift = H * .1, shallow = H * .03;
  const depth = (a, farAmt) => { const c = Math.cos(a); return shallow + lift * (c > 0 ? c * c : farAmt * c * c); };
  const spot = (a, r) => [cx + r * Math.sin(a), cy - r * Math.cos(a)];
  const water = (farAmt) => { const p = []; for (let i = 0; i < 72; i++) { const a = TAU * i / 72; p.push(...spot(a, R + depth(a, farAmt))); } return p; };
  const growing = args.far > T0;
  const sea = path("water", { points: water(growing ? 0 : 1), closed: 1, smooth: 1, stroke: "accent", strokeWidth: 16 });
  path("earth", { points: circle(cx, cy, R), closed: 1, stroke: "ink", strokeWidth: 10 });
  path("moon", { points: circle(cx, H * .06, H * .045), closed: 1, stroke: "ink", strokeWidth: 10, fill: "pencil" });
  const under = cy + R + shallow + lift + H * .07;
  if (args.near > 0) {
    // The same pull, drawn three times, each on its own words: longest on the near water, shortest on the far water.
    [[cx - R * .5, cy - R - H * .03, .14, args.near], [cx, cy, .1, args.mid], [cx + R * .5, cy + R + H * .1, .06, args.weak]].forEach(([x, y, len, when], i) => {
      const to = y - H * len;
      appear(path("pull" + i, { points: [x, y, x, to, x - 18, to + 24, x, to, x + 18, to + 24], stroke: "red", strokeWidth: 10 }), when, "draw", 20);
    });
  }
  if (growing) {
    anim(sea, "points", args.far, args.far + 60, (t) => water(smooth(t)));
    measure("farOverNear", args.far + 60, depth(Math.PI, 1) / depth(0, 1));
    appear(text("left", { text: "left behind", x: cx, y: under, size: 64, color: "accent", weight: 700, opacity: 0 }), args.left, "fade", 12);
  }
  if (args.turn > 0) {
    // One beach on the rim. Its angle is tied to the words: a quarter turn by `low`, half by `second`, a wait, then the other half twice as fast.
    const end = args.done, stops = [[args.turn, 0], [args.low, .25], [args.second, .5], [args.rest, .5], [end, 1]];
    const at = (f) => { for (let i = 1; i < stops.length; i++) if (f <= stops[i][0]) return TAU * lerp(stops[i - 1][1], stops[i][1], smooth(clamp((f - stops[i - 1][0]) / (stops[i][0] - stops[i - 1][0]), 0, 1))); return TAU; };
    const spoke = path("spoke", { points: [cx, cy, cx, cy - R], stroke: "pencil", strokeWidth: 7 });
    const beach = path("beach", { points: circle(0, 0, 24), closed: 1, fill: "red", x: cx, y: cy - R });
    appear(spoke, args.mark, "draw", 14); appear(beach, args.mark + 10, "pop", 10);
    anim(beach, "x", args.turn, end, (_, f) => spot(at(f), R)[0]);
    anim(beach, "y", args.turn, end, (_, f) => spot(at(f), R)[1]);
    anim(spoke, "points", args.turn, end, (_, f) => [cx, cy, ...spot(at(f), R)]);
    // The words under the drawing are read off the water's real depth at the beach, never set by hand.
    const level = text("level", { text: "high tide", x: cx, y: under, size: 76, color: "accent", weight: 700, opacity: 0 });
    appear(level, args.high, "fade", 10);
    let highs = 0, was = true;
    for (let f = args.turn; f <= end; f++) {
      const high = depth(at(f), 1) > shallow + lift * .5;
      if (high !== was) { key(level, "text", f, high ? "high tide" : "low tide", "step"); if (high) highs++; was = high; }
    }
    measure("highs", end, highs);
  }
end
@0 carry
board b1 w=1 h=1
  run tide sea w=1040 h=1100 at=50,40 mark=@15 high=@25 turn=@27 low=@34 second=@42 rest=@50 done=@58
@63 keep
text twice "one turn, two high tides" role=answer into=b1 at=50,83
```
