# Compliance dashboard (design)

## The question each part answers

| Part | Question |
|---|---|
| Two tabs, top right | How far is this model from the plan, and from the code? |
| Milestone strip, bottom | What is due when, and which firm is there? One row per firm. |
| 3D view | Where in the building? |
| Side panel | What exactly is missing, and on which elements? |
| Floor plan, middle | Where on the floor? |

## Layout

3D view on the left, floor plan in the middle, side panel on the right, milestones in a strip under the views. On a phone everything stacks and the milestones scroll sideways.

## Time comes first

A plan asks for more at each milestone, so one score means nothing without a date.

- The strip shows each milestone: name, date, share filled, target. The page opens on the next one due.
- With a firms file, the strip has one row per firm. The headline says how many firms are late or under the target: a project is on target only when all its firms are, whatever the average.
- **Late values.** A value asked at a past milestone that its firm has not met, and still missing, is late. It stays late at every later milestone, and none of them is met until it is filled, even when the share filled is over the target. The share itself does not change.
- Late comes first everywhere: in the headline, in the firm rows, at the top of every list, and in a colour of its own.
- **Milestones** is the list with one row per category and one column per milestone. Each cell has the LOD asked for and the share filled today. A click opens that category at that milestone.
- An element's own page starts with **Over time**: values filled of values asked for, at each milestone.
- Final design has three steps: 50 % asks what code review, energy and coordination need. 90 % adds cost and quantities. 100 % adds the chosen products, finishes and operation.

## Colours

- An element that meets the target has no colour: grey on the plan, see-through in 3D. Only what needs work is coloured: yellow is close, orange is halfway, red is far. Purple is late, the worst state: a value due at a past milestone is missing, however full the rest of the element is.
- Green is only used for a firm or a check that passes.
- In one parameter: grey filled, orange missing, purple missing and late.
- Building code: red failed, yellow needs information, green passed, grey check by hand.
- The legend always shows the words and the counts. Colour is never the only sign.
- The same colour is used in 3D, in the lists and on the floor plan.

## Building code tab

- Opens on **Failed** when a check failed, otherwise on **Needs information**.
- In Needs information, the first list is the missing facts, sorted by how many checks wait on each. It names the parameter to fill in where there is one.
- Facts that the check cannot read from the model at all are a second list, **To check by hand**. They are never counted as something to fill in, because no parameter would decide them.
- **What to do** is under every failed check, and under a missing fact, a check or an element once it is opened: what to change in the design, or which parameter to fill in and where. The words come from the check itself (`engine/code-advice.js`), not from the screen.
- Under it, the same checks by rule, with the article number, the rule in plain words, the measured value and the value needed.
- A guard rule lights the railing, not the whole stair.

## One selection everywhere

- Clicking a row, or the element in 3D, does the same thing: the element is shown alone, the camera goes to it, and the panel opens its page.
- "Show the whole building" is always there while something is picked.

## The floor plan

- Cut from the model itself, 1.2 m above each level. Ducts, lights and the like are drawn over it with **Overhead**.
- Same colours as 3D, for the same milestone or the same rule.
- A click on an element in the plan selects it in 3D and in the panel, and the reverse.
- Picking an element goes to its floor, zooms to it and outlines it.
- If an element is on no plan, say so.

So every line and fill on the plan must know its Revit element.

## Honest numbers

- A gap is never a zero, and 99.95 % never rounds up to 100 %.
- "Not run", "Not measured" and "Nothing required" are shown as words, with the reason.
- The Level list says whether it uses the model's own levels or an organized levels file.
- Opening another plan or closing the model clears every number and colour of the old one.
- Every element row shows its Revit element ID when it has one.

## Words

Revit's own words: Category, Family, Type, Level, Parameter. Milestone names come from the plan.
