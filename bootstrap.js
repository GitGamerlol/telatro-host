(async function () {
    const CDN = "https://cdn.jsdelivr.net/gh/GitGamerlol/telatro-host@f49be6751b3d2e018d86a77c0fd079c7ce95ae25/";
    const RAW = "https://raw.githubusercontent.com/GitGamerlol/telatro-host/main/";

    const CHUNKS = [
        "data_chunks/part-00.bin",
        "data_chunks/part-01.bin",
        "data_chunks/part-02.bin",
        "data_chunks/part-03.bin",
        "data_chunks/part-04.bin"
    ];

    const button = document.getElementById("loaderbutton");

    function status(message) {
        if (button) button.textContent = message;
    }

    function loadScript(url, id) {
        return new Promise((resolve, reject) => {
            const script = document.createElement("script");

            if (id) script.id = id;

            script.src = url;
            script.onload = resolve;
            script.onerror = () => reject(
                new Error("Failed to load " + url)
            );

            document.body.appendChild(script);
        });
    }

    try {
        if (typeof Module === "undefined") {
            throw new Error("Module was not initialized by ui.js");
        }

        if (button) button.disabled = true;

        // 1. Download WASM and game data from GitHub Raw.
        status("Downloading game files...");

        const [wasmResponse, ...chunkResponses] = await Promise.all([
            fetch(RAW + "game.wasm"),
            ...CHUNKS.map(file => fetch(RAW + file))
        ]);

        if (!wasmResponse.ok) {
            throw new Error("Failed to download game.wasm");
        }

        for (const response of chunkResponses) {
            if (!response.ok) {
                throw new Error("Failed to download a game data chunk");
            }
        }

        // 2. Read downloaded files.
        status("Preparing game data...");

        const wasmBuffer = await wasmResponse.arrayBuffer();

        const chunks = await Promise.all(
            chunkResponses.map(response => response.arrayBuffer())
        );

        // 3. Combine all five chunks.
        const totalSize = chunks.reduce(
            (sum, chunk) => sum + chunk.byteLength, 0
        );

        const combined = new Uint8Array(totalSize);

        let offset = 0;

        for (const chunk of chunks) {
            combined.set(new Uint8Array(chunk), offset);
            offset += chunk.byteLength;
        }

        const gameDataBuffer = combined.buffer;

        // 4. Configure Emscripten.
        Module.wasmBinary = new Uint8Array(wasmBuffer);

        Module.getPreloadedPackage = function () {
            Module.getPreloadedPackage = null;
            return gameDataBuffer;
        };

        // 5. Load game-loader.js through jsDelivr.
        status("Loading game engine...");

        await loadScript(CDN + "game-loader.js");

        // 6. Load LÖVE runtime through jsDelivr.
        status("Starting game engine...");

        await loadScript(CDN + "love.js", "data");

        // 7. Ready!
        status("Game ready! Click to start.");

        if (button) button.disabled = false;

        console.log("Game data loaded:", totalSize, "bytes");
        console.log("WebAssembly loaded:", wasmBuffer.byteLength, "bytes");

    } catch (error) {
        console.error("Game loading failed:", error);
        status("Loading failed: " + error.message);
    }
})();