# Unsymbolized — Quest 2 (WebXR)

A black void around the viewer. Wherever the head points and rests, a soft, grainy hole slowly opens onto the video; look away and it closes. Sound follows how much is revealed.

## Files
- `index.html` — page (loads three.js 0.160.0 from jsDelivr)
- `main.js` — everything else
- `bg.mp4` — H.264 1080p, ~36 MB (re-encoded from the HEVC original)

## Publish on GitHub Pages
1. Commit and push this folder to the GitHub repo.
2. On GitHub: repo → Settings → Pages → Source: "Deploy from a branch", branch `main`, folder `/ (root)` → Save.
3. After a minute the page is at  
   `https://<your-username>.github.io/<repo-name>/Unsymbolized_OQ/`

## On the Quest
1. Open the Meta Quest Browser and go to the address above (bookmark it).
2. Press **Enter VR**. Pressing the button also turns on the sound.
3. To leave, press the Meta button on the right controller.

## Test on a computer
Open the page through Live Server, drag to look around, press **D** for debug values.

## Tuning (top of `main.js`)
- `PANEL_ANGLE` (150): how many degrees the screen wraps around the viewer
- `PX_PER_DEGREE` (30): scales all pixel parameters (hole size, fixation radius) into VR
- All other parameters are the same as the laptop version.

## Safe house / storm (v14)
- Stand in the middle of the Quest play area before pressing **Enter VR**: that spot is the centre of the safe house.
- Inside the red circle (`SAFE_RADIUS`, 0.6 m): the interior view and sound.
- Step outside it: the whole world is exposed but blurred and grainy beyond recognition, the sound is several times louder and `storm.wav` plays on top.
- Tuning: the "安全屋 / 风暴" block at the top of `main.js`.
- Blue filter outside (v17): `STORM_TINT` and the three `STORM_TINT_*` colours in `main.js`.

## Saved versions
Each backup opens on its own (it uses the video and sound in the main folder):
- `backup_v13/` — 360° sphere, walkable, before the safe house → `.../Unsymbolized_OQ/backup_v13/`
- `backup_v16/` — safe house + storm, no blue filter → `.../Unsymbolized_OQ/backup_v16/`
- Main folder — current version (v17)
