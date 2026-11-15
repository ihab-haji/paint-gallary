# Three.js for the 3D party games

`assets/vendor/three.min.js` is Three.js (WebGL renderer) plus a few add-ons (RoomEnvironment,
RoundedBoxGeometry, BufferGeometryUtils), bundled into one classic script that sets `window.THREE`.
A classic script (not an ES module) keeps the games working when `index.html` is opened by double-click
(`file://`) and offline through `sw.js`.

To rebuild it (only needed to upgrade Three.js):

```sh
cd tools/three-build
npm init -y && npm install three esbuild
npx esbuild entry.js --bundle --minify --format=iife --global-name=THREE --target=es2019 --outfile=../../assets/vendor/three.min.js
```
