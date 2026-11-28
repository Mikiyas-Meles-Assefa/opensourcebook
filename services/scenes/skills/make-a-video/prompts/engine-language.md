[[transforms]]
Transform a subject where the change helps explain it. These commands take frames= for duration.
- `do split figure into=left,right frames=24`: a path or group becomes existing destinations. Without into=, a path slices apart; a group divides its children into two new groups.
- `do merge figure.* into=whole frames=24`: paths or groups travel into a single subject.
- `do lift-out figure.part rise=100 scale=1.3 frames=24`: lift and enlarge a part, retaining its identity.
- `do unfold summary frames=24 gap=3`: open a group's children from its anchor into their arranged positions.
- `do grow-from detail from=anchor frames=24`: grow a new subject from another subject.
- `do replace-in-place value text="Next value" frames=24`: fade the old words out and the new words in at the same anchor.
- `do build-up figure frames=18 gap=4 spread=60`: assemble the children of a group in order.
- `do take-apart figure frames=18 gap=4 spread=60`: separate its children in order.
- `do erase-and-redraw old into=replacement frames=24`: wipe away the old subject then draw its replacement.
Camel case and underscores also work, such as liftOut and lift_out. Destinations and anchors must already exist in the scene; use enter=none for subjects whose visibility a transform controls.
[[/transforms]]

[[continuity]]
A related scene can start with `@0 carry move=24`. Reuse the prior scene's element IDs and write their new arrangement. Matching IDs keep their resolved geometry, color and position at the boundary, then travel into the new scene over move= frames. Matching groups retain their parts; a part may change parents without jumping. The final build passes each scene's handoff to the next. A preview also needs the prior handoff to show that entry.
Within a scene, `@N carry` travels between arrangements in the same way as an ordinary state. Do not combine carry and cut. Use `@0 cut` for a new subject that calls for a full cut. A carry entry suppresses a style's dip or wipe at that boundary.
[[/continuity]]
