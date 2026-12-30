# Build notes

Advait Jha directed the project, rejected earlier concepts, reviewed the interface and requested the phone workflow and flood scene simulation. OpenAI Codex generated substantial application code, tests, scene modeling, design and documentation. Local Friday and Ollama were consulted during research. The running app requires no AI service.

The Blender scene was created programmatically for this project. The [Blender Skills repository](https://github.com/arjun988/blender-skills) informed the animation, architecture and asset optimization workflow. The flood scene geometry, colors, signs and props are defined in tools/venue.py. Blender Cycles renders a 1500 by 1000 orthographic view with procedural roughness and bump maps, a warm sun and three area lights. The walking character is generated in src/terrain.js.

Verification distinguishes browser automation from physical device results. A simulated camera streams a generated code into the browser scanner. A successful simulated scan does not establish field performance.
