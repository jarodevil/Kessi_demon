const worker = new Worker('raw-worker.js');
const canvas = document.getElementById('outCanvas');
const ctx = canvas.getContext('2d');
const dropZone = document.getElementById('dropZone');
const status = document.getElementById('status');
const statsDiv = document.getElementById('stats');

dropZone.onclick = () => document.getElementById('fileInput').click();
dropZone.ondragover = (e) => { e.preventDefault(); dropZone.classList.add('hover'); };
dropZone.ondragleave = () => dropZone.classList.remove('hover');
dropZone.ondrop = (e) => {
    e.preventDefault();
    dropZone.classList.remove('hover');
    handleFile(e.dataTransfer.files[0]);
};

document.getElementById('fileInput').onchange = (e) => handleFile(e.target.files[0]);

function handleFile(file) {
    if (!file) return;
    status.innerText = 'ANALYZING: ' + file.name.toUpperCase();
    const reader = new FileReader();
    reader.onload = (e) => {
        const buffer = e.target.result;
        worker.postMessage({ type: 'PROCESS_RAW', data: buffer }, [buffer]);
    };
    reader.readAsArrayBuffer(file);
}

worker.onmessage = (e) => {
    if (e.data.type === 'SUCCESS') {
        const { width, height, pixels, metadata } = e.data.payload;
        canvas.width = width;
        canvas.height = height;
        const imgData = new ImageData(new Uint8ClampedArray(pixels), width, height);
        ctx.putImageData(imgData, 0, 0);
        
        status.innerText = 'STATUS: RENDER_COMPLETE';
        statsDiv.innerHTML = `<b>METADATA:</b><br>${JSON.stringify(metadata, null, 2).replace(/\n/g, '<br>')}`;
        console.log('Mazekin Metadata:', metadata);
    } else {
        status.innerText = 'ERROR: ' + e.data.payload;
    }
};