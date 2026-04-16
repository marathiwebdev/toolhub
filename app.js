// Initialize pdf.js worker globally
pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.4.120/pdf.worker.min.js';
const { jsPDF } = window.jspdf;

// DOM Elements
const DOM = {
    dashboard: document.getElementById('dashboard'),
    toolView: document.getElementById('tool-view'),
    toolTitle: document.getElementById('current-tool-title'),
    toolDesc: document.getElementById('current-tool-desc'),
    toolIcon: document.getElementById('tool-icon'),
    dropzone: document.getElementById('dropzone'),
    fileInput: document.getElementById('file-input'),
    acceptedFormats: document.getElementById('accepted-formats'),
    selectedFilesCount: document.getElementById('selected-files-count'),
    previewArea: document.getElementById('preview-area'),
    toolConfigs: document.getElementById('tool-configs'),
    processBtn: document.getElementById('process-btn'),
    downloadBtn: document.getElementById('download-btn'),
    btnText: document.getElementById('btn-text'),
    btnSpinner: document.getElementById('btn-spinner'),
    processIcon: document.getElementById('process-icon'),
    resultInfo: document.getElementById('result-info')
};

// State
let currentToolId = null;
let currentFiles = [];
let currentImageObj = null;
let sortableInstance = null;
let processedBlob = null;
let outputFilename = 'output';

// Tool Configurations
const TOOLS = {
    compressor: {
        title: 'Image Compressor',
        desc: 'Reduce file size of your images (JPG, PNG) via smart lossy compression.',
        formats: 'image/jpeg, image/png, image/webp',
        multiple: false,
        icon: 'minimize-2',
        btnText: 'Compress Image',
        renderConfigs: () => `
            <div class="mb-2 flex justify-between items-center text-sm font-semibold text-slate-700">
                <span>Compression Level</span>
                <span id="quality-val" class="bg-indigo-100 text-primary px-2 py-1 rounded-md">70%</span>
            </div>
            <input type="range" id="compress-quality" min="0.1" max="1.0" step="0.1" value="0.7" class="w-full accent-primary h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer">
            <p class="text-xs text-slate-500 mt-2">Lower % means smaller file size but lower visual quality.</p>
        `,
        setupEvents: () => {
            const q = document.getElementById('compress-quality');
            if(q) q.oninput = (e) => {
                document.getElementById('quality-val').innerText = Math.round(e.target.value * 100) + '%';
            };
        },
        process: async (file) => {
            const quality = parseFloat(document.getElementById('compress-quality').value);
            const img = await loadImage(file);
            const canvas = document.createElement('canvas');
            canvas.width = img.width; canvas.height = img.height;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0);
            
            const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', quality));
            return { blob, filename: replaceExt(file.name, '_compressed.jpg') };
        }
    },
    resizer: {
        title: 'Image Resizer',
        desc: 'Change width and height of an image natively while respecting aspect ratio.',
        formats: 'image/jpeg, image/png, image/webp',
        multiple: false,
        icon: 'image-down',
        btnText: 'Resize Image',
        onFileLoaded: async (file) => {
            currentImageObj = await loadImage(file);
            document.getElementById('resize-w').value = currentImageObj.width;
            document.getElementById('resize-h').value = currentImageObj.height;
        },
        renderConfigs: () => `
            <div class="flex gap-4 mb-4">
                <div class="flex-1">
                    <label class="block text-sm font-semibold text-slate-700 mb-2">Width (px)</label>
                    <input type="number" id="resize-w" class="w-full border-2 border-slate-200 rounded-xl p-3 focus:border-primary focus:ring-0 outline-none transition font-medium text-slate-700">
                </div>
                <div class="flex-1">
                    <label class="block text-sm font-semibold text-slate-700 mb-2">Height (px)</label>
                    <input type="number" id="resize-h" class="w-full border-2 border-slate-200 rounded-xl p-3 focus:border-primary focus:ring-0 outline-none transition font-medium text-slate-700">
                </div>
            </div>
            <label class="flex items-center gap-3 cursor-pointer p-3 bg-slate-50 border border-slate-200 rounded-xl hover:bg-slate-100 transition">
                <input type="checkbox" id="resize-aspect" checked class="accent-primary w-5 h-5 rounded cursor-pointer">
                <span class="font-medium text-slate-700">Maintain aspect ratio</span>
            </label>
        `,
        setupEvents: () => {
            const w = document.getElementById('resize-w');
            const h = document.getElementById('resize-h');
            const asp = document.getElementById('resize-aspect');
            
            w.oninput = () => { if(asp.checked && currentImageObj) {
                const ratio = currentImageObj.width / currentImageObj.height;
                h.value = Math.round(w.value / ratio);
            }}
            h.oninput = () => { if(asp.checked && currentImageObj) {
                const ratio = currentImageObj.width / currentImageObj.height;
                w.value = Math.round(h.value * ratio);
            }}
        },
        process: async (file) => {
            const w = parseInt(document.getElementById('resize-w').value);
            const h = parseInt(document.getElementById('resize-h').value);
            const img = currentImageObj || await loadImage(file);
            
            const canvas = document.createElement('canvas');
            canvas.width = w; canvas.height = h;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0, w, h);
            
            const blob = await new Promise(resolve => canvas.toBlob(resolve, file.type));
            return { blob, filename: replaceExt(file.name, '_resized' + getExt(file.name)) };
        }
    },
    jpg2png: {
        title: 'JPG to PNG Converer',
        desc: 'Convert JPG photos to PNG format instantly without quality loss.',
        formats: 'image/jpeg',
        multiple: false,
        icon: 'file-image',
        btnText: 'Convert to PNG',
        renderConfigs: () => `<div class="p-4 bg-blue-50 text-blue-700 rounded-xl font-medium border border-blue-100"><i data-lucide="info" class="inline w-5 h-5 mr-1"></i> Ready to convert JPG to PNG.</div>`,
        setupEvents: () => { lucide.createIcons(); },
        process: async (file) => {
            const img = await loadImage(file);
            const canvas = document.createElement('canvas');
            canvas.width = img.width; canvas.height = img.height;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0);
            
            const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
            return { blob, filename: replaceExt(file.name, '.png') };
        }
    },
    png2jpg: {
        title: 'PNG to JPG Converter',
        desc: 'Convert PNG images to JPG. Transparent background becomes white.',
        formats: 'image/png',
        multiple: false,
        icon: 'file-output',
        btnText: 'Convert to JPG',
        renderConfigs: () => `<div class="p-4 bg-orange-50 text-orange-700 rounded-xl font-medium border border-orange-100"><i data-lucide="info" class="inline w-5 h-5 mr-1"></i> Transparency will be converted to a solid white background.</div>`,
        setupEvents: () => { lucide.createIcons(); },
        process: async (file) => {
            const img = await loadImage(file);
            const canvas = document.createElement('canvas');
            canvas.width = img.width; canvas.height = img.height;
            const ctx = canvas.getContext('2d');
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.drawImage(img, 0, 0);
            
            const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.9));
            return { blob, filename: replaceExt(file.name, '.jpg') };
        }
    },
    img2pdf: {
        title: 'Image to PDF Maker',
        desc: 'Merge multiple images into a professional PDF document. Drag to reorder pages.',
        formats: 'image/*',
        multiple: true,
        icon: 'file-text',
        btnText: 'Generate PDF',
        renderConfigs: () => `<p class="p-4 bg-slate-100 text-slate-600 rounded-xl text-sm font-medium border border-slate-200"><i data-lucide="move" class="inline w-4 h-4 mr-1"></i> You can drag the images in the preview area above to reorder them before making the PDF.</p>`,
        setupEvents: () => { lucide.createIcons(); },
        process: async () => {
            if (currentFiles.length === 0) return;
            const doc = new jsPDF();
            
            const listItems = Array.from(document.querySelectorAll('#sortable-list li'));
            let orderedFiles = [];
            
            if (listItems.length > 0) {
                orderedFiles = listItems.map(li => {
                    const name = li.dataset.name;
                    return currentFiles.find(f => f.name === name);
                }).filter(Boolean);
            } else {
                orderedFiles = [...currentFiles];
            }

            for (let i = 0; i < orderedFiles.length; i++) {
                const img = await loadImage(orderedFiles[i]);
                if (i > 0) doc.addPage();
                
                const pageWidth = doc.internal.pageSize.getWidth();
                const pageHeight = doc.internal.pageSize.getHeight();
                
                const imgRatio = img.width / img.height;
                const pageRatio = pageWidth / pageHeight;
                
                let w, h;
                if (imgRatio > pageRatio) {
                    w = pageWidth; h = pageWidth / imgRatio;
                } else {
                    h = pageHeight; w = pageHeight * imgRatio;
                }
                
                const x = (pageWidth - w) / 2;
                const y = (pageHeight - h) / 2;
                
                // Render via canvas for safest base64
                const canvas = document.createElement('canvas');
                canvas.width = img.width; canvas.height = img.height;
                canvas.getContext('2d').drawImage(img, 0, 0);
                const dataUrl = canvas.toDataURL('image/jpeg', 0.85); // Compress slightly for sanity
                
                doc.addImage(dataUrl, 'JPEG', x, y, w, h);
            }
            
            const arrayBuffer = doc.output('arraybuffer');
            const blob = new Blob([arrayBuffer], { type: 'application/pdf' });
            return { blob, filename: 'merged_images.pdf' };
        }
    },
    pdfcompressor: {
        title: 'PDF Compressor',
        desc: 'Reduce PDF file size by compressing internal pages into optimized images.',
        formats: 'application/pdf',
        multiple: false,
        icon: 'file-archive',
        btnText: 'Compress PDF',
        renderConfigs: () => `
            <label class="block text-sm font-semibold text-slate-700 mb-2">Compression Quality</label>
            <select id="pdf-quality" class="w-full border-2 border-slate-200 rounded-xl p-3 focus:border-primary focus:ring-0 outline-none transition font-medium text-slate-700 bg-white">
                <option value="0.8">High Quality (Larger File)</option>
                <option value="0.5" selected>Medium Quality (Balanced)</option>
                <option value="0.3">Low Quality (Smallest File)</option>
            </select>
            <p class="text-xs text-slate-500 mt-2">Note: This renders PDF pages into optimized JPEGs. Text will lose vector scalability but file size will drop vastly for scanned docs.</p>
        `,
        setupEvents: () => {},
        process: async (file) => {
            const quality = parseFloat(document.getElementById('pdf-quality').value);
            const arrayBuffer = await file.arrayBuffer();
            
            // Load PDF with PDF.js
            const pdf = await pdfjsLib.getDocument(arrayBuffer).promise;
            const newDoc = new jsPDF();
            
            for (let i = 1; i <= pdf.numPages; i++) {
                if (i > 1) newDoc.addPage();
                
                const page = await pdf.getPage(i);
                const viewport = page.getViewport({ scale: 1.5 }); // Good balance of quality vs size
                
                const canvas = document.createElement('canvas');
                canvas.width = viewport.width; canvas.height = viewport.height;
                const ctx = canvas.getContext('2d');
                
                // Clear white background
                ctx.fillStyle = "#ffffff";
                ctx.fillRect(0,0, canvas.width, canvas.height);
                
                await page.render({ canvasContext: ctx, viewport: viewport }).promise;
                
                const dataUrl = canvas.toDataURL('image/jpeg', quality);
                
                const pageWidth = newDoc.internal.pageSize.getWidth();
                const pageHeight = newDoc.internal.pageSize.getHeight();
                newDoc.addImage(dataUrl, 'JPEG', 0, 0, pageWidth, pageHeight);
            }
            
            const outBuffer = newDoc.output('arraybuffer');
            const blob = new Blob([outBuffer], { type: 'application/pdf' });
            return { blob, filename: replaceExt(file.name, '_compressed.pdf') };
        }
    }
};

// Navigation
function showDashboard() {
    DOM.dashboard.classList.remove('hidden');
    DOM.toolView.classList.add('hidden');
    resetToolState();
}

function openTool(toolId) {
    currentToolId = toolId;
    const tool = TOOLS[toolId];
    
    // Update UI
    DOM.dashboard.classList.add('hidden');
    DOM.toolView.classList.remove('hidden');
    
    DOM.toolTitle.innerText = tool.title;
    DOM.toolDesc.innerText = tool.desc;
    DOM.toolIcon.setAttribute('data-lucide', tool.icon);
    lucide.createIcons();
    
    DOM.fileInput.accept = tool.formats;
    DOM.acceptedFormats.innerText = \`Supported: \${tool.formats.replace(/image\\//g, '.').replace('application/pdf', '.pdf').toUpperCase()}\`;
    if(tool.multiple) DOM.fileInput.setAttribute('multiple', 'multiple');
    else DOM.fileInput.removeAttribute('multiple');
    
    DOM.btnText.innerText = tool.btnText;
    
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

// Reset Tool State
function resetToolState() {
    currentFiles = [];
    currentImageObj = null;
    processedBlob = null;
    if(sortableInstance) {
        sortableInstance.destroy();
        sortableInstance = null;
    }
    
    DOM.fileInput.value = '';
    DOM.previewArea.innerHTML = '';
    DOM.previewArea.classList.add('hidden');
    DOM.toolConfigs.innerHTML = '';
    DOM.toolConfigs.classList.add('hidden');
    DOM.processBtn.classList.add('hidden');
    DOM.downloadBtn.classList.add('hidden');
    DOM.selectedFilesCount.classList.add('hidden');
    DOM.resultInfo.classList.add('hidden');
}

// Drag, Drop & File Selection
DOM.dropzone.addEventListener('dragover', (e) => {
    e.preventDefault();
    DOM.dropzone.classList.add('dragover');
});

DOM.dropzone.addEventListener('dragleave', (e) => {
    e.preventDefault();
    DOM.dropzone.classList.remove('dragover');
});

DOM.dropzone.addEventListener('drop', (e) => {
    e.preventDefault();
    DOM.dropzone.classList.remove('dragover');
    if (e.dataTransfer.files.length) handleFiles(e.dataTransfer.files);
});

DOM.fileInput.addEventListener('change', (e) => {
    if (e.target.files.length) handleFiles(e.target.files);
});

async function handleFiles(files) {
    const tool = TOOLS[currentToolId];
    
    // Validation
    const validFiles = Array.from(files).filter(f => {
        if(tool.formats.includes('*')) return f.type.startsWith(tool.formats.replace('/*', ''));
        return tool.formats.includes(f.type);
    });
    
    if (validFiles.length === 0) {
        alert("Invalid file format selected!");
        return;
    }
    
    currentFiles = tool.multiple ? [...currentFiles, ...validFiles] : [validFiles[0]];
    
    // UI updates
    DOM.selectedFilesCount.innerText = \`\${currentFiles.length} file(s) selected\`;
    DOM.selectedFilesCount.classList.remove('hidden');
    DOM.downloadBtn.classList.add('hidden');
    DOM.resultInfo.classList.add('hidden');
    
    // Render Preview
    renderPreview();
    
    // Render Tool Configs
    DOM.toolConfigs.innerHTML = tool.renderConfigs();
    DOM.toolConfigs.classList.remove('hidden');
    if(tool.setupEvents) tool.setupEvents();
    
    // Call onFileLoaded if tool needs it
    if(tool.onFileLoaded) {
        try {
            await tool.onFileLoaded(currentFiles[0]);
        } catch(e) { console.error("Error loading file early", e); }
    }
    
    DOM.processBtn.classList.remove('hidden');
    DOM.processBtn.disabled = false;
    
    window.scrollTo({ top: DOM.previewArea.offsetTop - 50, behavior: 'smooth' });
}

function renderPreview() {
    DOM.previewArea.innerHTML = '';
    DOM.previewArea.classList.remove('hidden');
    const tool = TOOLS[currentToolId];
    
    if (tool.multiple) {
        let html = '<ul id="sortable-list" class="grid grid-cols-3 md:grid-cols-5 gap-3">';
        currentFiles.forEach(f => {
            const url = URL.createObjectURL(f);
            html += \`
            <li class="relative group rounded-lg overflow-hidden border border-slate-200 shadow-sm bg-white cursor-move" data-name="\${f.name}">
                \${f.type.startsWith('image/') 
                    ? \`<img src="\${url}" class="w-full h-24 object-cover" />\` 
                    : \`<div class="w-full h-24 flex items-center justify-center bg-slate-100"><i data-lucide="file" class="text-slate-400"></i></div>\`
                }
                <div class="absolute inset-0 bg-indigo-900 bg-opacity-40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition backdrop-blur-[1px]">
                    <i data-lucide="move" class="text-white w-6 h-6"></i>
                </div>
                <div class="absolute bottom-0 left-0 right-0 bg-black bg-opacity-60 text-white text-[10px] truncate px-1 py-0.5 pointer-events-none">\${f.name}</div>
            </li>\`;
        });
        html += '</ul>';
        DOM.previewArea.innerHTML = html;
        lucide.createIcons();
        sortableInstance = new Sortable(document.getElementById('sortable-list'), { 
            animation: 150,
            ghostClass: 'opacity-50'
        });
    } else {
        const file = currentFiles[0];
        if(file.type.startsWith('image/')) {
           const url = URL.createObjectURL(file);
           DOM.previewArea.innerHTML = \`
           <div class="mx-auto flex flex-col items-center">
             <div class="rounded-xl shadow-md overflow-hidden border border-slate-200 bg-white p-2">
               <img src="\${url}" class="max-w-[250px] max-h-[250px] object-contain rounded-lg" />
             </div>
             <p class="text-center font-semibold text-slate-700 mt-4">\${file.name}</p>
             <p class="text-center text-sm font-medium text-slate-500 bg-slate-100 px-3 py-1 rounded-full mt-2">Original Size: \${formatSize(file.size)}</p>
           </div>\`;
        } else if (file.type === 'application/pdf') {
           DOM.previewArea.innerHTML = \`
           <div class="mx-auto flex flex-col items-center p-6 bg-rose-50 rounded-2xl border border-rose-100 max-w-sm">
             <i data-lucide="file-text" class="w-16 h-16 text-rose-500 mb-4"></i>
             <p class="font-bold text-slate-800 text-center break-all">\${file.name}</p>
             <p class="text-center text-sm font-medium text-slate-500 bg-white px-3 py-1 rounded-full mt-3 shadow-sm">Original Size: \${formatSize(file.size)}</p>
           </div>\`;
           lucide.createIcons();
        }
    }
}

// Processing Logic
DOM.processBtn.addEventListener('click', async () => {
    if(!currentFiles.length) return;
    const tool = TOOLS[currentToolId];
    
    // UI Loading state
    DOM.processBtn.disabled = true;
    DOM.btnSpinner.style.display = 'block';
    DOM.processIcon.classList.add('hidden');
    DOM.btnText.innerText = 'Processing...';
    
    try {
        // Little timeout for UI map
        await new Promise(r => setTimeout(r, 100));
        
        let result;
        if(tool.multiple) {
            result = await tool.process(currentFiles);
        } else {
            result = await tool.process(currentFiles[0]);
        }
        
        processedBlob = result.blob;
        outputFilename = result.filename;
        
        // Success State
        DOM.processBtn.classList.add('hidden');
        DOM.downloadBtn.classList.remove('hidden');
        
        // Show result info
        let savingsHtml = '';
        if(!tool.multiple && currentFiles[0].size > 0 && result.blob.size > 0) {
            const savings = currentFiles[0].size - result.blob.size;
            const percent = ((savings / currentFiles[0].size) * 100).toFixed(1);
            if (savings > 0) {
                savingsHtml = \` | <span class="font-bold text-emerald-600">Saved: \${percent}%</span>\`;
            } else {
                savingsHtml = \` | <span class="text-amber-600">Note: Output is larger</span>\`;
            }
        }
        
        DOM.resultInfo.innerHTML = \`<i data-lucide="check-circle" class="inline w-5 h-5 mr-1 text-emerald-500"></i> Success! Output size: \${formatSize(result.blob.size)}\${savingsHtml}\`;
        DOM.resultInfo.classList.remove('hidden');
        lucide.createIcons();
        
    } catch(err) {
        console.error(err);
        alert('An error occurred during processing: ' + err.message);
    } finally {
        DOM.processBtn.disabled = false;
        DOM.btnSpinner.style.display = 'none';
        DOM.processIcon.classList.remove('hidden');
        DOM.btnText.innerText = tool.btnText;
    }
});

// Download Action
DOM.downloadBtn.addEventListener('click', () => {
    if(!processedBlob) return;
    const url = URL.createObjectURL(processedBlob);
    const link = document.createElement('a');
    link.href = url;
    link.download = outputFilename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
});

// Utilities
function loadImage(file) {
    return new Promise((resolve, reject) => {
        const url = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
        img.onerror = reject;
        img.src = url;
    });
}

function formatSize(bytes) {
    if (bytes === 0) return '0 Bytes';
    const k = 1024, sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

function getExt(filename) {
    const idx = filename.lastIndexOf('.');
    return idx !== -1 ? filename.substring(idx) : '';
}

function replaceExt(filename, newExt) {
    const idx = filename.lastIndexOf('.');
    if(idx !== -1) return filename.substring(0, idx) + newExt;
    return filename + newExt;
}
