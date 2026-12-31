# College Timetable Generator
HTML, CSS and vanilla JavaScript. Open `index.html` in a browser; no installation or internet needed.

## Hard constraints (checked by `canPlace`, used by the generator and drag-and-drop)
No class, teacher or room clash; breaks never allocated; teacher unavailability and daily/weekly limits;
lab subjects in lab rooms; "not last period"; no back-to-back periods unless the subject is a double.

## Soft preferences
Spread each subject across the week, balance class days, prefer earlier periods.

## Algorithm
Locked cells are kept. Remaining blocks are sorted most constrained first and placed by backtracking,
capped at 2 seconds. If that fails or demand cannot fit, a greedy best effort runs and reports each unplaced block.

## Files
index.html, style.css, scheduler.js (rules and generator), app.js (screens)

## Not included yet
Allowed-subject lists per room, room capacity checks, teachers' subject lists (assignment is set on each subject),
a clickable unavailability grid, deployment to Netlify/Vercel.
