// Sanitize-And-Encode.cjs v1.1
// FIX: Removed the aggressive normalize() step that was corrupting punctuation.
// The script now focuses exclusively on typographic mapping.

const fs = require('fs');

const sanitizeString = (rawString) => {
    const typoMap = {
        '“': '"', '”': '"', // Smart double quotes to standard double quote
        '‘': "'", '’': "'", // Smart single quotes to standard single quote
        '—': '-',  // Em dash to hyphen
        '–': '-'   // En dash to hyphen
    };
    // Use a regex that specifically targets these characters
    return rawString.replace(/[“”‘’—–]/g, match => typoMap[match]);
};

let inputData = '';
try {
    inputData = fs.readFileSync(0, 'utf-8');
    const inputJson = JSON.parse(inputData);

    for (const key in inputJson) {
        if (typeof inputJson[key] === 'string') {
            inputJson[key] = sanitizeString(inputJson[key]);
        }
    }

    const finalJsonString = JSON.stringify(inputJson);
    const base64String = Buffer.from(finalJsonString).toString('base64');
    process.stdout.write(base64String);

} catch (error) {
    process.stderr.write(`Error: ${error.message}`);
    process.exit(1);
}
