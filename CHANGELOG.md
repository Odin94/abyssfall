# Changelog

- Each way of dying now has its own short closing scene with quiet sound: the octopus inks you after a wrong answer, the woken creature swallows you, and running out of air fades the lamp to a single point.
- The end screen is now a dive log with your depth on the trench gauge, the events you cleared, your record, and the XP you earned line by line. It leads back to the title.
- Behind the closing scenes the trench keeps drifting and the music fades out, instead of the game freezing the moment you die.
- The closing scenes no longer stutter in Firefox-based browsers such as Zen: they avoid effects those browsers draw slowly and stop drawing the dive once the screen has gone dark.
- On screens wider than 16:9 the scene now runs to the window's edges instead of leaving black bars at the sides.
- Esc pauses the dive at any point, with Resume and End dive (touch screens get a pause button).
- New special event: the Trench Quake at 8,500 m, where the walls close in and boulders break loose.
- A wrong quiz answer is now judged in place: the octopus flushes red and explains the right answer before ending the run. The quiz card has a new, calmer look without the header or question counter.
- In the final quiz you now swim your diver into an answer and stay there to choose it. The classic list is still available from the `jelly` menu.
- Text now surfaces letter by letter, and cards share one quieter style.
- The game waits for its fonts before drawing, so text no longer changes typeface on first load.

- Removed the lag in the comb jelly swarm by drawing its jellies far more efficiently.
- New sighting cards now wait for the one on screen to finish instead of cutting it short.
- The giant octopus now reveals the correct answer after a wrong quiz choice, before ending the run.
- Corrected English and German wording in wildlife sightings, quiz questions, dialogue, upgrade descriptions, and game-over messages.
- Reduced rendering work in the comb jelly maze and shortened startup pauses while preparing animated wildlife sprites.
- The creature awakened by disturbance now rises from the seafloor and catches the diver when their depths meet.
- Removed the speaker label from the darkness challenge subtitles to preserve the later reveal.
- Added a main-menu shortcut to jump straight to the final quiz.
- Upgrade offers now keep Spare Tank and Emergency Canister apart, as well as Lifeboat Whistle and Quiet Kick.
- Added touch controls and responsive menus so the full game can be played on phones and tablets.
- Added a title-screen language switch for English and German game text.
- Kept the Dash control name in both languages and removed the companion hint from the title screen.
- Moved landscape touch controls, status, and captions outside the playfield so approaching hazards stay visible.
- Jellyfish and comb jelly swarm contact now raise disturbance without costing air or ending the dive.
- Disabled dash invincibility in the comb jelly swarm so consecutive contacts can quickly build disturbance.
- Paused game audio when the tab becomes hidden or the game loses focus.
