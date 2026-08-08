const worker = new Worker('raw-worker.js');
const dropZone = document.getElementById('dropZone');
const fileInput = document.getElementById('fileInput');
const canvas = document.getElementById('photoCanvas');
const ctx = canvas.getContext('2d');
const downloadBtn = document.getElementById('downloadBtn');

dropZone.onclick = () => fileInput.click();
fileInput.onchange = (e) => process(e.target.files[0]);
dropZone.ondragover = (e) => { e.preventDefault(); };
dropZone.ondrop = (e) => { e.preventDefault(); process(e.dataTransfer.files[0]); };

function process(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
        const buffer = e.target.result;
        worker.postMessage({ type: 'PROCESS_RAW', data: buffer }, [buffer]);
    };
    reader.readAsArrayBuffer(file);
}

worker.onmessage = (e) => {
    if (e.data.type === 'SUCCESS') {
        const { width, height, pixels } = e.data.payload;
        canvas.width = width; canvas.height = height;
        ctx.putImageData(new ImageData(new Uint8ClampedArray(pixels), width, height), 0, 0);
        downloadBtn.style.display = 'block';
    }
};

downloadBtn.onclick = () => {
    const link = document.createElement('a');
    link.download = 'wywolane_przez_kessi.png';
    link.href = canvas.toDataURL('image/png');
    link.click();
};