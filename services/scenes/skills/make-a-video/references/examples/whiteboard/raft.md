# From plan to drawing: three servers, one history (whiteboard)

One video carried through all three levels: its whole-video plan, the plan of every scene, then the narration and code of two scenes in a row. The topic is unrelated to yours. What to take is the thinking: how much a plan decides before anything is drawn, and how a plan line turns into a state on a spoken word. What is free: the topic, the layout, the ids, the number of scenes, how a plan is worded.

## 1. The whole-video plan (`plan_video`)

`plan`:
The viewer knows a server stores data and can crash; everything else is new. At the end they can say why "a majority" is enough both to keep a command and to pick a leader, and why a crash costs time but never a kept command.
The video stands on one small cluster: servers A, B and C, each with its own log of four slots and tiny commands such as x=4. One write is done whole and slowly (scene 2). The same write with a server down goes in a breath (scene 3). Elections come only after that, and reuse the same sign for a majority.
Left out: heartbeats, term numbers, replies to clients, changing the set of servers. All true; none is needed to see why two of three is enough.
Carries: one board all video, and a cell never moves once written. An empty slot stays drawn, so a hole can be seen. Blue means "leads now" and nothing else. A brace labelled "2 of 3" always means a majority. A light never stays on past its sentence.

`scenes`:
1. idea: each server keeps its own log, slot by slot; equal logs mean equal servers. needs: nothing.
2. idea: a command is kept once a majority holds it (one write, in full). needs: servers, logs, slots.
3. idea: with a server down the same steps still work, and that server falls behind. needs: the write of scene 2.
4. idea: when the leader dies, a majority of votes makes a new one. needs: "2 of 3" from scenes 2 and 3.
5. idea: a server votes only for a log at least as long as its own, so the new leader has every kept command. needs: C's hole from scene 3, the vote from scene 4.
6. idea: the new leader fills the hole; the logs match again. needs: the hole, the new leader.

## 2. Every scene's plan (`plan_scene`)

**Scene 1.** The board is empty when the voice starts.
- "Three servers": three circles are drawn on in a row across the top of the board, left to right, lettered A, B and C. They are the same size, each about a fifth of the board's width, with a clear gap between them so each reads as its own machine. Drawn one stroke after another, not popped in, so the eye follows the row once.
- "Each one keeps a log": under each circle a column of four empty slots is drawn, one above the other. A slot is a little narrower than its server and about half as tall as it is wide. The gap between two rows is nearly as tall as a slot, which leaves room later for a mark between rows. All twelve are drawn in a pale line, so they read as places waiting, not as content. The log is on the board as a place before anything is written in it; that is what lets a missing entry be seen later as a hole.
- "Slot one": x=4 is written into the top slot of all three columns at the same moment, and those three slots take the full ink line.
- "Slot two": y=2 is written into the second slot of all three, the same way.
The filled rows line up straight across the three columns. "The same command in the same slot" is then something the viewer sees along a row; the voice does not have to carry it.
- "While the logs match": the six filled cells light together for about two seconds, then go back to plain ink before the scene ends. Whatever a scene ends on stays on the board, and a light that stays would no longer mean anything in scene 2.
Chosen: one column of slots for each server. Turned down: a single shared list in the middle with arrows out to the servers. It is tidier, but it hides that every server holds its own copy, and the copies drifting apart is the whole subject.
The pace is even and unhurried. Nothing here is hard; the scene only has to leave the parts in place: three servers, two full rows, two empty rows.

**Scene 2.** This is the slow scene. Each sentence gets one change, and nothing else on the board moves while it plays. It starts from the board as scene 1 left it.
- "Here, A leads": A's circle and its letter change to the leader's color, blue, and the circle gives one short pulse. B and C stay as they were. The color is the only sign of leading, so there is no word "leader" on the board.
- "A writes it in slot three": x=5 is drawn into A's third slot, and that slot takes the full ink line. For the next few seconds A's column is one entry longer than the other two. That unevenness is the question the rest of the scene answers, so it is left alone for a whole sentence.
- "sends a copy": a short arrow is drawn from the right edge of A's new cell across the gap to B's empty third slot. It covers only that gap; it does not start from A's circle. The copy comes from the entry, not from the server in general.
- "B writes it down": the arrow is removed and x=5 is drawn into B's third slot. The arrow goes at the same moment the copy lands, so there is never an arrow pointing at a cell that is already full.
- "Now two of the three": a brace is drawn under A's and B's third slots, as wide as the two cells together, with "2 of 3" written under its middle. It sits in the gap between row three and row four and touches neither. The count is written on the two cells it counts, not off to the side.
- "committed": the two cells light. This is the only light in the scene, and it comes on the word the scene exists for.
- "C's copy lands": the brace and its label are removed and x=5 is drawn into C's third slot. It is late on purpose: the entry was already kept before C had it. Row three is now full across and the board is plain again, with only A in blue.
Chosen: count the copies where they sit. Turned down: a "committed" stamp or a tick on the entry, which names the result without showing what made it true.
Slow up to "committed": two to five seconds of stillness after each change. The last two sentences go quickly.

**Scene 3.** The same write again, in about half the time. The viewer has watched each move once; now they only need to see that it still works with a server missing. It starts from scene 2's board: three full rows, A in blue.
- "C crashes": C's circle fades to grey and a large cross is drawn over it, corner to corner and a little wider than the circle. C's column of slots is left exactly as it is. The server is gone; what it had already stored is not.
- "A writes it": x=9 is drawn into A's fourth slot.
- "B copies it": x=9 is drawn into B's fourth slot. There is no arrow this time. The viewer already knows how a copy travels, and drawing it again would slow a scene whose point is that this is routine.
- "two of three": the brace under A's and B's fourth slots, its "2 of 3" label and the light on the two cells all arrive in the same moment. Scene 2 gave them three separate sentences. The brace hangs below the bottom row, where the board is empty.
- "But C's log stops": the brace and label are removed, the two cells go back to plain ink, and a short arrow is drawn below C's empty fourth slot, pointing up at it. It is the only new thing on the board, and it stays: scenes 5 and 6 both come back to this hole.
Chosen: repeat scene 2's picture one row lower, so the viewer recognises it before the voice has finished the sentence. Turned down: showing the crash as a dramatic event (a flash, a shake). The crash is not the subject; the write surviving it is.
Fast through the write: the two cells, the brace and the light all land within about three seconds. Then about five seconds with nothing moving while the voice says the cluster kept working. Slow only on the last sentence, where the pointer arrives and holds.

**Scene 4.** Starts from scene 3's board: A in blue, C grey and crossed out, the pointer under C's empty fourth slot.
- "C comes back": C's crossed-out circle is wiped off and C is drawn again clean, in the same place and size. Its column, with the hole in it, does not change.
- "Then the leader dies": A's circle fades to grey, loses its blue, and gets the same corner-to-corner cross C had. For the first time no circle on the board is blue. That is left for a full sentence, since a cluster with nobody leading is the problem this scene solves.
- "each starts a timer": a thin bar is drawn just above B's circle and another above C's, each as wide as its circle. Both start emptying from the right, at visibly different speeds. The viewer watches a race and sees who wins; the voice does not announce it.
- "B's runs out first": B's bar is empty; C's is frozen about a third full. B's circle pulses once.
- "asks C for its vote": an arrow is drawn from B's circle to C's, across the gap between them.
- "C says yes": a second arrow is drawn back from C to B, bowed a little so the two do not lie on top of each other. Both bars are removed, so only the two arrows are left to look at.
- "two of three": the same brace as in scenes 2 and 3, with the same "2 of 3" label, now under circles B and C, in the gap between the servers and the first row. The viewer has met this sign twice as "enough copies". Seeing it under two servers makes a vote and a write read as one idea.
- "B leads": the arrows and brace are removed and B's circle and letter turn blue.
Chosen: reuse the majority brace. Turned down: a tally of ballots beside each server, which would be a second way of counting for the same idea.
Slow on the two arrows and the brace. The timers are quick, about two seconds.

**Scene 5.** Nothing new about the cluster is drawn. The scene reads what is already on the board, and that is its point: the rule can be checked against what the viewer has watched happen.
- "only for a log at least as long as its own": B's four filled cells light one after another from the top slot down, about a third of a second each, and stay lit.
- "C's is shorter": C's cells light the same way, top down, and stop after the third. The fourth slot stays pale and empty, with the pointer from scene 3 still under it. Two lit columns of different heights stand side by side, and the difference is one slot. Then both go back to plain ink.
- "had C's timer run out first": an arrow is drawn from C's circle to B's, the request the other way round from scene 4.
- "B would say no": a small cross is drawn over the middle of that arrow. B's circle does not change.
- "one vote of three": C's circle alone lights. No brace is drawn. The viewer has seen the brace under two things three times by now, and one lit circle with no brace reads as "not enough" without a word.
- "so the leader always has every kept command": the arrow and its cross are removed, and the four cells of B's column light once more, briefly.
Chosen: compare the two columns already on the board. Turned down: writing the rule out as a sentence. The voice is saying it, and reading it at the same time would compete with listening; the columns are the rule.
Quick through the two columns, since they are a reminder. Slow on the refusal: the crossed arrow holds for about three seconds with nothing else moving.

**Scene 6.** Starts with B in blue, A grey and crossed out, and C one slot short.
- "B checks slot four": B's fourth cell lights, and a small cross is drawn inside C's empty fourth slot, no bigger than the slot. They do not match.
- "then slot three": B's fourth cell goes back to plain ink and the small cross is removed. B's third cell and C's third cell light together, the same x=5 in the same row. This is where the two logs agree. It is the alignment along a row from scene 1, now used as a test.
- "and sends everything after it": an arrow is drawn from the right edge of B's x=9 to C's fourth slot, the same short arrow across the gap as in scene 2.
- "C writes it down": the arrow is removed. C's empty slot and the pointer under it are wiped off together, and a full cell with x=9 is drawn in the same place. The hole that has been on the board since scene 3 is gone, which is the picture of the repair.
- "every server holds every kept command": all twelve filled cells light together, four rows straight across three columns. It is the last picture of scene 1 again, two rows taller. A's column lights too, although A is still crossed out: what it stored was never lost.
- "failures cost time, not history": the lights are let go and nothing is added. The closing line is not written on the board. The voice says it and the captions carry it, and the full grid is the thing to look at.
Chosen: end on the same picture the video opened with. Turned down: a list of three rules as a summary, which would be new reading at the moment the viewer should be looking at the result.
Slow on the two checks, about three seconds each, since walking back is the one new move in the scene. Quick on the copy, which is scene 2's move again. Then the full grid holds for the last sentence.

## 3. Two scenes in a row, as written

Code is shown for scenes 2 and 3 only; the other four were drawn the same way from their plans. Scene 1 left on the board three circles (`A`, `B`, `C`) and twelve slots (`la1` to `lc4`), with rows 1 and 2 filled. In this style the board stays from scene to scene. A scene lists again, in its first state, only the earlier things it is going to change, with the same id and place; marks and arrows can attach to anything already there.

Scene 2 narration: "One server is the leader, and only the leader takes new commands. Here, A leads. A new command arrives: set x to five. A writes it in slot three of its own log. Then it sends a copy to B. B writes it down. Now two of the three servers hold it. That is a majority, and that makes it committed: it can never be lost. C's copy lands a moment later. It was already safe."

```scene
@0
board b1 w=1 h=1
  circle A "A" at=18,13 w=230 h=230
  box la3 at=18,66 w=210 h=125 role=muted
  box lb3 at=50,66 w=210 h=125 role=muted
  box lc3 at=82,66 w=210 h=125 role=muted
@13 keep
  circle A "A" at=18,13 w=230 h=230 role=key into=b1
do pulse A frames=16
@24 keep enter=draw
  box la3 "x=5" at=18,66 w=210 h=125 into=b1
@35 keep
arrow la3 -> lb3 id=send
@41 keep enter=draw
drop send
  box lb3 "x=5" at=50,66 w=210 h=125 into=b1
@45 keep
mark brace la3,lb3 "2 of 3" id=maj
@60 keep
light la3 lb3
@68 keep enter=draw
drop maj
  box lc3 "x=5" at=82,66 w=210 h=125 into=b1
```

Scene 3 narration: "Now C crashes. The next command sets x to nine. Same steps: A writes it in slot four, B copies it, two of three, committed. The cluster kept working with one server down. But C's log stops at three."

```scene
@0
board b1 w=1 h=1
  circle C "C" at=82,13 w=230 h=230
  box la4 at=18,82 w=210 h=125 role=muted
  box lb4 at=50,82 w=210 h=125 role=muted
  box lc4 at=82,82 w=210 h=125 role=muted
@2 keep
  circle C "C" at=82,13 w=230 h=230 role=muted into=b1
mark cross C
@13 keep enter=draw
  box la4 "x=9" at=18,82 w=210 h=125 into=b1
@19 keep enter=draw
  box lb4 "x=9" at=50,82 w=210 h=125 into=b1
@21 keep
mark brace la4,lb4 "2 of 3" id=maj2
light la4 lb4
@36 keep
drop maj2
mark pointer lc4 side=bottom
```

Scene 3 is scene 2's plan run again with steps dropped: no arrow, and the brace, its label and the light arrive in one state.
