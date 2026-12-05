# Planning how a video teaches

Open this before `plan_video`. The teaching guide says what a viewer needs; this page is how to turn that into a plan, first for the whole video and then for each scene, before anything is drawn. A scene follows its plan closely, so a plan with no teaching in it gives a scene with none. The plan is where the teaching is decided.

A plan is a guide, not a contract. Send `plan_video` or `plan_scene` again whenever the frames, the voice's real pace or a better idea show the plan was wrong.

Every pair below is one example among many, on a topic unrelated to yours. Take the thinking, not the case.

For a whole video planned and then drawn, open the make-a-video skill's `references/examples.md`. A slice there shows a whole-video plan, every scene's plan, and the code for two of its scenes; the other scenes were drawn the same way. It is one example among many, not a template.

## What is happening in the viewer's head

Thirteen things a plan decides. Each has the plain idea first, then the name researchers and animators give it, a moment that missed it beside the same moment done right, and the question to ask for the whole video and inside a scene. Not every one decides something in every scene. Across the whole video, each should have been asked.

**They cannot follow a part they have not met.** A name that arrives while it is already being used is noise (pre-training).
*Missed:* a heat pump video says "the compressor raises the pressure" over a loop with four unlabelled blobs. *Right:* the loop is drawn first and each of its four parts is named as it lights; only then does anything flow.
Video: which parts and words does the viewer need, and in which scene does each one arrive, before the scene that uses it? Scene: is everything this step acts on already on screen and named?

**One case done fully teaches the move; the rest only need to confirm it.** (worked example, then fading)
*Missed:* three dot products appear at once as finished numbers. *Right:* the first pair of rows is lined up, each matching pair of entries multiplied where the viewer can watch, the products merged into one sum; the second goes in one phrase, the third with "and the last the same way".
Video: which is the one case shown in full, and where do the repeats go? Scene: which step is the slow one, and what do the later ones drop?

**A real instance gives the general form something to stick to.** (concreteness fading)
*Missed:* a compound interest video opens on the formula. *Right:* 100 becomes 105, then 110.25; the viewer sees the extra 0.25 is interest on interest; the formula is written last, each symbol landing on the number it stands for.
Video: what is the concrete case, and in which scene does the general form take over? Scene: is this step still the case, or already the rule?

**A person takes in one new thing, then needs it to settle.** (segmenting)
*Missed:* one scene carries how a vaccine is made, how it enters a cell and how the body answers. *Right:* three scenes, each ending on a picture the next one starts from.
Video: what is the one new idea of each scene? If a scene has two, it is two scenes. Scene: what is the one thing each step adds?

**Words and picture are joined only when they happen together.** A change before its word is unexplained; a change after it is late (temporal contiguity).
*Missed:* the tide rises on screen two seconds before the voice says the moon pulls it. *Right:* the water swells on the word "pulls".
Video: nothing to decide. Scene: for each change, which spoken word starts it?

**The eye should not have to travel to find what a word names.** (spatial contiguity)
*Missed:* a bridge with a legend in the corner: red for tension, blue for compression. *Right:* "tension" is written along the cable itself as the cable turns red.
Video: nothing to decide. Scene: where does each label sit, and is it on or against its thing?

**Emphasis works only while it is rare.** If everything is marked, nothing is (signaling).
*Missed:* every heading and every term underlined. *Right:* the board is quiet; when the voice reaches the one number that changes the answer, that number alone lights and the rest dims.
Video: what is the one thing in each scene that must be noticed? Scene: at this step, what is lit, and what steps back?

**Everything on screen is something to process.** What does not teach still costs (coherence).
*Missed:* a scene on how a lock lifts a boat also shows gulls, clouds drifting and a waving figure. *Right:* two gates, the water, the boat.
Video: what true and interesting thing is left out, because this viewer does not need it yet? Scene: what on screen would not be missed?

**Reading and listening to the same sentence compete.** The captions already carry the narration (redundancy).
*Missed:* the voice says "the heart has four chambers" while those words are written out in the picture. *Right:* four chambers are drawn and counted; the only writing is each chamber's name.
Video: nothing to decide. Scene: is every word in the picture a label, a number or a term to keep, and not the sentence being spoken?

**Working memory is small and empties as the video moves on.** (cognitive load)
*Missed:* a diagram of five servers appears whole, with twelve labels. *Right:* one server and its log; a second arrives when the voice needs it; what the last step finished is made smaller or cleared.
Video: what must the viewer still be holding when scene four starts, and is it on screen or long gone? Scene: how many things are new at once, and what leaves to make room?

**The same idea can be shown many ways, and most of them only name it.** (choice of representation)
*Missed:* five quarters shown as a box with "5/4" in it. *Right:* a bar cut in four, all four filled, and a fifth piece of the same size beside it.
Video: what does the viewer need to *see happen* for the main idea, and which picture lets them? Scene: which way was chosen, and which was turned down and why?

**Time belongs where the difficulty is.** An even pace is too fast for the hard part and too slow for the easy one (pacing).
*Missed:* ten seconds on what a list is, two on why the sort ends. *Right:* the list in a phrase; the swap that matters with its own sentence and a pause.
Video: which scene is the hard one, and does it get the most time? Scene: where is it slow, where does it speed up, where does the voice wait for the picture?

**The eye goes to whatever moves, and reads nothing that is moving.** (staging and timing)
*Missed:* a chart's bars grow while its axis labels are still fading in. *Right:* axes and labels land and hold; then one bar grows, alone.
Video: nothing to decide. Scene: for each motion, is the frame still first, is it the only thing moving, and does its result stay long enough to read?

## Planning the whole video (`plan_video`)

Write `plan` in plain words. It says:

- **Who is watching and what they already have.** From what the request says the viewer knows and from the sources. Unless told otherwise, they are new to everything inside this video's scope and have what came before it. A later video in a series does not teach the earlier ones again.
- **What they can see or do at the end** that they could not at the start.
- **The path.** The concrete case the video stands on, the order ideas arrive in, where the full worked case is and where the repeats are, where the general form comes in.
- **What is left out,** and why this viewer does not need it yet.
- **What carries across scenes:** a drawing that stays and grows, a number that comes back, a color that keeps its meaning.

Then `scenes`, in order. Each has `idea`, the one new thing the scene gives, and `needs`, what it uses from earlier scenes. Read the list as the viewer: if a scene needs something no earlier scene gave, the order is wrong or a scene is missing. If two scenes give the same thing, one goes.

## Planning one scene (`plan_scene`)

One `plan` for each scene, by its `scene` number (1 for the first), written as the steps of the scene in the order the viewer meets them. For each step:

- **the spoken words that start it**, so the picture and the voice are planned together;
- **what is on screen and where**, in words about relations: beside, under, in line with, above the column of scores, twice the size of, the same width as. Never pixel numbers; those are decided when the scene is drawn;
- **how it arrives, moves or changes**: drawn on, slides from the thing it came from, two things merging into one, a part lighting while the rest dims, what it turns into and where it ends up;
- **why this helps the viewer**, in a few words. Name a principle only where it decided something.

Also say which way of showing the idea you chose and one you turned down; where the scene is slow and where it speeds up; what is on screen at the first frame (what the last scene left) and what it leaves for the next.

A plan is not a form. There is no blank for each of the thirteen, and a line such as "signaling: highlight the important part" is true of every video and decides nothing. A useful step reads like this: "on 'line them up', the query row slides down to sit directly over the first key row, entry above entry, so the pairs to multiply are already next to each other." Someone else could draw it, and could tell why.

After the last scene is planned, the plans come back together. Read them once, start to finish, as someone watching for the first time. Look for the same picture or the same move in two scenes, a part used before it is shown, a scene that only repeats, a pace that never changes. Send again the ones that need it.

## While drawing

Each scene's plan comes back when you write it. Draw from it, and look at the frames with it beside you: does the frame at each moment show what the plan meant? When the drawing finds something better than the plan, keep the drawing and send the scene's plan again, so the scenes after it are planned against what is really there.
