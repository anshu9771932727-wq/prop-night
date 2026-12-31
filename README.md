# Anshu's Game — 3D Backrooms Prop Hunt (GitHub + Render)

## Folder Structure for Your GitHub Repo

```
your-prop-hunt-repo/
├── package.json
├── server.js
├── render.yaml
└── public/
    ├── index.html
    └── assets/
        ├── character.fbx
        ├── taunt.mp3                 <-- Your taunt sound file (.mp3 / .wav / .ogg)
        ├── map/                      <-- Unzip backrooms_vr.zip here (scene.gltf, scene.bin, textures/)
        ├── props/
        │   ├── barrel_02/            <-- Unzip Barrel_02_2k.gltf.zip here
        │   ├── plastic_crate/        <-- Unzip plastic_crate_02_2k.gltf.zip here
        │   ├── wine_barrel/          <-- Unzip wine_barrel_01_2k.gltf.zip here
        │   ├── wine_bottles/         <-- Unzip wine_bottles_01_2k.gltf.zip here
        │   └── wooden_lantern/       <-- Unzip wooden_lantern_01_1k.gltf.zip here
        └── animations/
            ├── Standing Idle.fbx
            ├── Walking.fbx
            ├── Running.fbx
            ├── Jump.fbx
            ├── Standing To Crouched.fbx
            ├── Crouch Walk.fbx
            ├── Crouched Walking.fbx
            ├── Crouch To Stand.fbx
            ├── Crouched To Sprinting.fbx
            ├── Knife Idle.fbx
            ├── Stabbing.fbx
            └── Dying.fbx
```

> **Note:** `server.js` also automatically extracts `.zip` archives on Render startup if you push them via `git push` (with `git lfs` or regular push under 100 MB), AND auto-detects `.fbx` / `taunt.*` files even if placed directly in `public/assets/`.

## Deploy on Render.com
1. Push all code + assets to your GitHub repo.
2. On Render, click **New → Web Service** and connect your GitHub repo.
3. Build Command: `npm install`
4. Start Command: `npm start`
5. Pick **Singapore** region for the lowest ping in India!
