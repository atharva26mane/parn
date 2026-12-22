# Parity notes: shore lane (Home shore strip)

- 22 Dec: The shore plays DLN's 15 s story from shore3d/scene.ts with the same numbers (wave out 1.5 to 4 s and back 11.2 to 13.4 s, three-sine edge, shells rising from 3 + 0.4 i s, crab digs up, walks out, dances, is scared, runs home and digs down, sand thrown up, wet sand). The timing math is in src/shore/timeline.ts; DLN's camera (38 degree lens, 55 degree tilt, 10 units across) is used to place everything, so it is still a 2D SVG picture, not WebGL.
- 22 Dec: Still frame differs from DLN on purpose. DLN shows p = 13.8, where the wave covers the whole strip and every shell is hidden. Parn shows the tide out, all seven shells up and no crab, so shells can still be seen and tapped with Reduce Motion, battery saver or "Move the shore" off.
- 22 Dec: No "Play the shore animation" button under Reduce Motion (DLN has one). Parn keeps motion off when the phone asks; the "Move the shore" switch already covers the rest.
- 22 Dec: Shell tap areas stay on all the time (44 dp each), also while a shell is under the wave; DLN only takes a tap on a shell that shows. This keeps them reachable for screen readers.
- 22 Dec: While Home is not focused, the app is in the background or the strip is scrolled off screen, the story pauses where it is and goes on from there (DLN's clock keeps running and jumps ahead). Motion turned off and on again starts the story at 0, as DLN.
- 22 Dec: The clock wraps every 600 s (40 loops) at p = 0, when the wave is in and its edge is under the top fade, so the wobble's jump does not show.
- 22 Dec: The tide eases with a 4.62 s out-exponential timing, which is DLN's 1.5 per second approach. Like DLN, it starts from 0 each time the strip appears.
- 22 Dec: Full width, 250 px tall, no card and no corners, top 34% fading into the page colour (DLN .hx-shore). The old sky, pines and today ring are gone, as DLN has none. Day labels under the shells use the phone language's short weekday (DLN uses English).
- 22 Dec: Sand, sea, shell and crab colours are DLN's shader and vertex colours, the same in light and dark (DLN's shader does not change with the mode). The sea's colour bands are fixed to the strip's middle depth instead of per pixel.
- 22 Dec: Sand grains use a fixed seed instead of Math.random so the picture is the same each time.
