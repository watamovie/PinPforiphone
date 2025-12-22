const videoPlayer = document.getElementById('videoPlayer');
const fileInput = document.getElementById('fileInput');
const pipButton = document.getElementById('pipButton');
const statusDiv = document.getElementById('status');
const decreaseSpeedBtn = document.getElementById('decreaseSpeed');
const increaseSpeedBtn = document.getElementById('increaseSpeed');
const speedSelect = document.getElementById('speedSelect');
const DB_NAME = 'shared-media-db';
const STORE_NAME = 'media-files';

// Register Service Worker
if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js')
        .then(registration => {
            console.log('Service Worker registered with scope:', registration.scope);
        })
        .catch(error => {
            console.error('Service Worker registration failed:', error);
        });

    // Check for shared files when the page loads (or becomes visible)
    window.addEventListener('load', checkSharedFile);
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
            checkSharedFile();
        }
    });
}

async function checkSharedFile() {
    try {
        const file = await getFileFromDB();
        if (file) {
            console.log('Found shared file:', file.name);
            playFile(file);
            // Optional: Clear it so we don't play it again on reload?
            // For now, let's keep it until a new one comes or user manual input.
            // Actually, better to clear it to avoid loop if playsinline/autoplay issues occur.
            // But let's leave it for now to ensure it loads.
            await deleteFileFromDB();
        }
    } catch (err) {
        console.error('Error checking shared file:', err);
    }
}

function getFileFromDB() {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME, 1);

        request.onupgradeneeded = (event) => {
            const db = event.target.result;
            if (!db.objectStoreNames.contains(STORE_NAME)) {
                db.createObjectStore(STORE_NAME, { keyPath: 'id' });
            }
        };

        request.onsuccess = (event) => {
            const db = event.target.result;
            const tx = db.transaction(STORE_NAME, 'readonly');
            const store = tx.objectStore(STORE_NAME);
            const getRequest = store.get('latest-shared-file');

            getRequest.onsuccess = () => {
                if (getRequest.result) {
                    resolve(getRequest.result.file);
                } else {
                    resolve(null);
                }
            };
            getRequest.onerror = () => reject(getRequest.error);
        };
        request.onerror = () => reject(request.error);
    });
}

function deleteFileFromDB() {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME, 1);
        request.onsuccess = (event) => {
            const db = event.target.result;
            const tx = db.transaction(STORE_NAME, 'readwrite');
            const store = tx.objectStore(STORE_NAME);
            store.delete('latest-shared-file');
            tx.oncomplete = () => resolve();
        };
        request.onerror = () => reject(request.error);
    });
}

// Handle manual file selection
fileInput.addEventListener('change', (event) => {
    const file = event.target.files[0];
    if (file) {
        playFile(file);
    }
});

function playFile(file) {
    const url = URL.createObjectURL(file);
    videoPlayer.src = url;
    videoPlayer.load();
    videoPlayer.play().catch(e => {
        console.error("Auto-play failed:", e);
        statusDiv.textContent = "Auto-play blocked. Please press play.";
    });
    pipButton.disabled = false;
    statusDiv.textContent = `Playing: ${file.name}`;
}

// Drag and Drop Logic
const dropZone = document.getElementById('dropZone');

['dragenter', 'dragover', 'dragleave', 'drop'].forEach(eventName => {
    dropZone.addEventListener(eventName, preventDefaults, false);
});

function preventDefaults(e) {
    e.preventDefault();
    e.stopPropagation();
}

['dragenter', 'dragover'].forEach(eventName => {
    dropZone.addEventListener(eventName, highlight, false);
});

['dragleave', 'drop'].forEach(eventName => {
    dropZone.addEventListener(eventName, unhighlight, false);
});

function highlight(e) {
    dropZone.classList.add('dragover');
}

function unhighlight(e) {
    dropZone.classList.remove('dragover');
}

dropZone.addEventListener('drop', handleDrop, false);

function handleDrop(e) {
    const dt = e.dataTransfer;
    const files = dt.files;
    if (files.length > 0) {
        playFile(files[0]);
    }
}

// Picture-in-Picture logic
pipButton.addEventListener('click', async () => {
    try {
        if (videoPlayer.requestPictureInPicture) {
            // Standard API
            if (document.pictureInPictureElement) {
                await document.exitPictureInPicture();
            } else {
                await videoPlayer.requestPictureInPicture();
            }
        } else if (videoPlayer.webkitSetPresentationMode) {
            // iOS Specific API
            if (videoPlayer.webkitPresentationMode === 'inline') {
                videoPlayer.webkitSetPresentationMode('picture-in-picture');
            } else {
                videoPlayer.webkitSetPresentationMode('inline');
            }
        } else {
            alert('Picture-in-Picture not supported on this device/browser.');
        }
    } catch (error) {
        console.error('PiP failed:', error);
        alert('PiP failed: ' + error.message);
    }
});

// Check PiP support on load
if (!videoPlayer.requestPictureInPicture && !videoPlayer.webkitSetPresentationMode) {
    pipButton.style.display = 'none';
}

// Playback Speed Logic
const MIN_SPEED = 0.1;
const MAX_SPEED = 16.0;

function updateSpeed(newSpeed) {
    // Clamp values
    if (newSpeed < MIN_SPEED) newSpeed = MIN_SPEED;
    if (newSpeed > MAX_SPEED) newSpeed = MAX_SPEED;

    // Round to 1 decimal place to avoid floating point errors
    newSpeed = Math.round(newSpeed * 10) / 10;

    videoPlayer.playbackRate = newSpeed;

    // Sync Select
    const speedStr = newSpeed.toFixed(1); // "1.0"

    // Check if this value exists in options
    let optionExists = false;
    for (let i = 0; i < speedSelect.options.length; i++) {
        if (speedSelect.options[i].value === speedStr) {
            speedSelect.selectedIndex = i;
            optionExists = true;
            break;
        }
    }

    // Hybrid Logic: If custom value, add it
    if (!optionExists) {
        // Remove any previously added temporary options (logic: if it has class 'temp-option')
        // Actually, simpler: we just append. If we switch away, we can clean up?
        // Let's implement cleanup: remove all options that are not in the original preset list IF they are not selected.
        // But simpler: just add the new one.
        const newOption = document.createElement('option');
        newOption.value = speedStr;
        newOption.textContent = `${speedStr}x`;
        newOption.classList.add('temp-option');
        speedSelect.appendChild(newOption);
        speedSelect.value = speedStr;
    }

    // Clean up old temp options that are not selected
    // Convert to array to iterate safely while removing
    Array.from(speedSelect.options).forEach(opt => {
        if (opt.classList.contains('temp-option') && opt.value !== speedStr) {
            opt.remove();
        }
    });
}

decreaseSpeedBtn.addEventListener('click', () => {
    updateSpeed(videoPlayer.playbackRate - 0.1);
});

increaseSpeedBtn.addEventListener('click', () => {
    updateSpeed(videoPlayer.playbackRate + 0.1);
});

speedSelect.addEventListener('change', (e) => {
    updateSpeed(parseFloat(e.target.value));
});
