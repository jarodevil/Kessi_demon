self.onmessage = async (e) => {
    if (e.data.type === 'PROCESS_RAW') {
        // Tu wejdzie prawdziwy LibRaw WASM
        // Na razie symulujemy proces, żeby sprawdzić architekturę
        const width = 1920; const height = 1080;
        const pixels = new Uint8ClampedArray(width * height * 4).fill(100);
        self.postMessage({ type: 'SUCCESS', payload: { width, height, pixels: pixels.buffer } }, [pixels.buffer]);
    }
};