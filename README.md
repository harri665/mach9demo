# Mach9 cross-section demo

Live demo: https://mach9demo.harrison-martin.com

## What it does

Drag the slider to move a cutter through a grid of my own models. Every part it touches gets cut, and the cut is filled in red.

Built with TypeScript, Three.js and React.



The code is in `client/src/demo/`.

- scene.ts
- octree.ts
- cut.ts
- fill.ts 
- *.test.ts // Example tests for cut fill and octree 

## Run it

```bash
npm install
npm run install:all
npm run dev
```

Run the tests from `client/` with `npm test`.


