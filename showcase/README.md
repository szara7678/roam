# Two paired runs

Open [the browser demo](https://roam-seoul-lab-8621.skzosxm2.chatgpt.site/demo.html). Add `?seed=12106&lang=ko` to select the dry run in Korean.

Each MP4 contains two ROAM software-rendered camera tracks at 15 fps. The left side is ROAM-RL and the right side is ROAM-Fusion. Both use the Gwanghwamun crowd60 scenario. Each side stops on its terminal frame. The player samples the speed chart from the same seeded simulator at 20 Hz. The camera recording and the sampled speed can therefore differ by a fraction of a frame.

The videos use the trajectories from `createReplay12` in [replay12-core.js](../replay12-core.js), sampled every four simulation ticks. The 832 × 672 renders use a 56° field of view, elevation offset −0.025, zoom 1.39 and orbit 0.025. The videos are combined horizontally and resized to 1280 × 516. The two outcomes were deliberately selected to show opposite results.

The demo uses existing recordings to keep startup light. The 3D links run the scenario again locally. Regenerate recordings and check the report whenever you change the model or simulator. See [data credits](../NOTICES.txt).
