// MAZEKIN RAW DECODER WORKER v1.1 - EXIF ENABLED
importScripts('https://cdn.jsdelivr.net/npm/@imagemagick/magick-wasm/magick-wasm.js');

const { initializeImageMagick, ImageMagick, MagickFormat } = MagickWasm;

self.onmessage = async (event) => {
    if (event.data.type === 'PROCESS_RAW') {
        try {
            await initializeImageMagick();
            const rawBuffer = new Uint8Array(event.data.data);
            
            ImageMagick.read(rawBuffer, (image) => {
                // Wyciąganie metadanych przed zmianą rozmiaru
                const metadata = {};
                const tags = ['exif:Make', 'exif:Model', 'exif:DateTimeOriginal', 'exif:ExposureTime', 'exif:FNumber', 'exif:ISOSpeedRatings'];
                tags.forEach(tag => {
                    const val = image.getAttribute(tag);
                    if (val) metadata[tag.replace('exif:', '')] = val;
                });

                // Optymalizacja pod i5
                if (image.width > 2500) image.resize(1600, 0);
                
                image.format = MagickFormat.Rgba;
                const pixels = image.getPixels((p) => p.toArray());

                self.postMessage({
                    type: 'SUCCESS',
                    payload: {
                        width: image.width,
                        height: image.height,
                        pixels: pixels.buffer,
                        metadata: metadata
                    }
                }, [pixels.buffer]);
            });
        } catch (error) {
            self.postMessage({ type: 'ERROR', payload: error.message });
        }
    }
};