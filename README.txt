HOW TO RUN
1. Unzip the folder.
2. Easiest: double-click index.html (needs internet for fonts and basemaps).
   Better: open a terminal in this folder and run   python -m http.server 8000
   then visit http://localhost:8001
3. To publish: upload the whole folder to GitHub Pages, Netlify or any web host.

FILES
index.html      page structure and text
css/style.css   all styling
js/app.js       map, year buttons, TCC/FCC toggle, play, opacity
js/boundary.js  study area boundary (generated from data/boundary/mangalore_district.geojson)
data/           your images, unchanged
lib/leaflet/    Leaflet 1.9.4, bundled locally
