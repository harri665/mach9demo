# Mach9 cross-section demo

A quick prototype of a cross-section tool: a plane cuts through a scene of
meshes, and every cut is filled in as a solid face.

**Live demo:** https://mach9demo.harrison-martin.com

Built in a few hours with TypeScript and Three.js.

## How it works

All of the code is in `client/src/demo/`.

1. **Octree** (`octree.ts`): finds only the parts the plane touches.
2. **Cut** (`cut.ts`): finds where the plane crosses each triangle.
3. **Fill** (`fill.ts`): joins those crossings into closed loops and fills them in, leaving holes open.
4. **Cache** (`scene.ts`): identical parts cut in the same spot reuse one result. The stats box shows how much it saved.

## Tests

Cut, fill and octree each have tests. Run `npm test` from `client/`.

## Run it

    npm install
    npm run install:all
    npm run dev
