const videoPlayer = document.getElementById('videoPlayer');
const fileInput = document.getElementById('fileInput');
const pipButton = document.getElementById('pipButton');
const statusDiv = document.getElementById('status');
const decreaseSpeedBtn = document.getElementById('decreaseSpeed');
const increaseSpeedBtn = document.getElementById('increaseSpeed');
const speedSelect = document.getElementById('speedSelect');
const playlistList = document.getElementById('playlist');
const queueCountSpan = document.getElementById('queueCount');
const autoPlayToggle = document.getElementById('autoPlayToggle');
const loopSelect = document.getElementById('loopSelect');

const DB_NAME = 'shared-media-db';
const STORE_NAME = 'media-files';

// State
let playlist = []; // Array of { id, file, name }
let currentTrackIndex = -1;
let appSettings = {
    autoPlay: true,
    loopMode: 'none' // 'none', 'all', 'one'
};

// --- Initialization ---

// Load Settings (Defaults for now, could add localStorage later)
function updateSettingsUI() {
    autoPlayToggle.checked = appSettings.autoPlay;
    loopSelect.value = appSettings.loopMode;
}
updateSettingsUI();

// Register Service Worker
if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js')
        .then(registration => {
            console.log('Service Worker registered with scope:', registration.scope);
        })
        .catch(error => {
            console.error('Service Worker registration failed:', error);
        });

    window.addEventListener('load', checkSharedFile);
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
            checkSharedFile();
        }
    });
}

// --- Playlist Logic ---

function addToPlaylist(files) {
    const wasEmpty = playlist.length === 0;
    const newItems = Array.from(files).map(file => ({
        id: Date.now() + Math.random().toString(36).substr(2, 9),
        file: file,
        name: file.name
    }));

    playlist.push(...newItems);
    renderPlaylist();
    updateQueueStatus();

    // If it was empty, start playing the first of the new batch
    if (wasEmpty && newItems.length > 0) {
        playTrack(0);
    }
}

function renderPlaylist() {
    playlistList.innerHTML = '';
    playlist.forEach((item, index) => {
        const li = document.createElement('li');
        li.className = 'playlist-item';
        li.dataset.index = index;
        if (index === currentTrackIndex) {
            li.classList.add('playing');
        }

        // Drag Handle
        const handle = document.createElement('span');
        handle.className = 'drag-handle';
        handle.textContent = '≡';
        // Attach drag events to handle
        setupDragEvents(handle, li);

        // Info
        const info = document.createElement('div');
        info.className = 'track-info';
        info.textContent = item.name;
        info.onclick = () => playTrack(index); // Click name to play

        // Remove Button
        const removeBtn = document.createElement('button');
        removeBtn.className = 'remove-btn';
        removeBtn.textContent = '✕'; // Cross mark
        removeBtn.onclick = (e) => {
            e.stopPropagation();
            removeFromPlaylist(index);
        };

        li.appendChild(handle);
        li.appendChild(info);
        li.appendChild(removeBtn);
        playlistList.appendChild(li);
    });
}

function removeFromPlaylist(index) {
    // If removing current track
    if (index === currentTrackIndex) {
        // Stop playback or play next?
        // Let's just stop for safety, or better: try to play next if available
        if (playlist.length > 1) {
            // Play next (which will become current index after removal logic? It's tricky)
            // Simpler: Just clear src. User picks next.
            videoPlayer.pause();
            videoPlayer.removeAttribute('src');
            statusDiv.textContent = 'Stopped';
            currentTrackIndex = -1;
        } else {
            // Only one item, removing it
            videoPlayer.pause();
            videoPlayer.removeAttribute('src');
            currentTrackIndex = -1;
        }
    } else if (index < currentTrackIndex) {
        // If removing item before current, decrement current index
        currentTrackIndex--;
    }

    playlist.splice(index, 1);
    renderPlaylist();
    updateQueueStatus();
}

function updateQueueStatus() {
    queueCountSpan.textContent = `${playlist.length} video${playlist.length !== 1 ? 's' : ''}`;
}

function playTrack(index) {
    if (index < 0 || index >= playlist.length) return;

    currentTrackIndex = index;
    const item = playlist[index];

    // Revoke old URL if needed (browser handles this usually, but good practice if we stored it)
    // Here we create fresh
    const url = URL.createObjectURL(item.file);

    videoPlayer.src = url;
    videoPlayer.load();

    const playPromise = videoPlayer.play();
    if (playPromise !== undefined) {
        playPromise.catch(e => {
            console.error("Auto-play failed:", e);
            statusDiv.textContent = `Auto-play blocked for: ${item.name}`;
        });
    }

    pipButton.disabled = false;
    statusDiv.textContent = `Playing: ${item.name} (${index + 1}/${playlist.length})`;

    renderPlaylist(); // Update active class
}

// --- Video Events ---

videoPlayer.addEventListener('ended', () => {
    // Check loop mode
    if (appSettings.loopMode === 'one') {
        videoPlayer.currentTime = 0;
        videoPlayer.play();
        return;
    }

    // Check Auto Play
    if (appSettings.autoPlay) {
        let nextIndex = currentTrackIndex + 1;

        // Loop All Logic
        if (nextIndex >= playlist.length) {
            if (appSettings.loopMode === 'all') {
                nextIndex = 0;
            } else {
                // End of playlist
                statusDiv.textContent = 'Playlist finished.';
                return;
            }
        }

        playTrack(nextIndex);
    }
});

// --- Drag & Drop Reordering (Sortable) ---

let draggingItem = null;
let dragSourceIndex = -1;

function setupDragEvents(handle, li) {
    // Touch Events
    handle.addEventListener('touchstart', handleDragStart, { passive: false });
    handle.addEventListener('touchmove', handleDragMove, { passive: false });
    handle.addEventListener('touchend', handleDragEnd);

    // Mouse Events
    handle.addEventListener('mousedown', handleDragStart);
    // Mouse move/up need to be on document to catch fast drags
}

function handleDragStart(e) {
    if (e.type === 'touchstart') {
        // Prevent scroll
        // e.preventDefault(); // Sometimes prevents touch, careful
    }

    const li = e.target.closest('.playlist-item');
    if (!li) return;

    draggingItem = li;
    dragSourceIndex = parseInt(li.dataset.index);
    li.classList.add('dragging');

    // For mouse, we need global listeners
    if (e.type === 'mousedown') {
        document.addEventListener('mousemove', handleDragMove);
        document.addEventListener('mouseup', handleDragEnd);
    }
}

function handleDragMove(e) {
    if (!draggingItem) return;
    e.preventDefault(); // Stop scrolling while reordering

    const clientY = e.type.startsWith('touch') ? e.touches[0].clientY : e.clientY;

    // Find element below cursor
    // We can use elementFromPoint, but we need to ignore the dragging item itself often
    // Simpler approach for vertical list:
    // Get all items, find which one we are over
    const siblings = [...playlistList.querySelectorAll('.playlist-item:not(.dragging)')];

    const nextSibling = siblings.find(sibling => {
        const box = sibling.getBoundingClientRect();
        return clientY <= box.top + box.height / 2;
    });

    // Reorder in DOM visually
    if (nextSibling) {
        playlistList.insertBefore(draggingItem, nextSibling);
    } else {
        playlistList.appendChild(draggingItem);
    }
}

function handleDragEnd(e) {
    if (!draggingItem) return;

    draggingItem.classList.remove('dragging');

    // Rebuild playlist array based on new DOM order
    const newOrderIndices = [...playlistList.children].map(li => parseInt(li.dataset.index));

    // Map old playlist to new order
    // We need to preserve the object references
    const newPlaylist = newOrderIndices.map(oldIndex => playlist[oldIndex]);

    // If the playing track moved, we need to find its new index
    const playingItem = playlist[currentTrackIndex];
    playlist = newPlaylist;

    // Find new index of current track
    if (playingItem) {
        currentTrackIndex = playlist.indexOf(playingItem);
    }

    // Cleanup global listeners
    document.removeEventListener('mousemove', handleDragMove);
    document.removeEventListener('mouseup', handleDragEnd);

    draggingItem = null;
    dragSourceIndex = -1;

    // Re-render to fix dataset indices (important for next drag)
    renderPlaylist();
}


// --- Shared File Logic ---

async function checkSharedFile() {
    try {
        const file = await getFileFromDB();
        if (file) {
            console.log('Found shared file:', file.name);
            addToPlaylist([file]); // Add to queue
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
            getRequest.onsuccess = () => resolve(getRequest.result ? getRequest.result.file : null);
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


// --- Event Listeners ---

fileInput.addEventListener('change', (event) => {
    if (event.target.files.length > 0) {
        addToPlaylist(event.target.files);
        // Reset input so same files can be selected again if needed
        fileInput.value = '';
    }
});

// Drop Zone
const dropZone = document.getElementById('dropZone');

['dragenter', 'dragover', 'dragleave', 'drop'].forEach(eventName => {
    dropZone.addEventListener(eventName, preventDefaults, false);
});

function preventDefaults(e) {
    e.preventDefault();
    e.stopPropagation();
}

['dragenter', 'dragover'].forEach(eventName => {
    dropZone.addEventListener(eventName, () => dropZone.classList.add('dragover'), false);
});

['dragleave', 'drop'].forEach(eventName => {
    dropZone.addEventListener(eventName, () => dropZone.classList.remove('dragover'), false);
});

dropZone.addEventListener('drop', (e) => {
    const dt = e.dataTransfer;
    const files = dt.files;
    if (files.length > 0) {
        addToPlaylist(files);
    }
}, false);


// Settings
autoPlayToggle.addEventListener('change', (e) => {
    appSettings.autoPlay = e.target.checked;
});

loopSelect.addEventListener('change', (e) => {
    appSettings.loopMode = e.target.value;
});


// PiP
pipButton.addEventListener('click', async () => {
    try {
        if (videoPlayer.requestPictureInPicture) {
            if (document.pictureInPictureElement) {
                await document.exitPictureInPicture();
            } else {
                await videoPlayer.requestPictureInPicture();
            }
        } else if (videoPlayer.webkitSetPresentationMode) {
            if (videoPlayer.webkitPresentationMode === 'inline') {
                videoPlayer.webkitSetPresentationMode('picture-in-picture');
            } else {
                videoPlayer.webkitSetPresentationMode('inline');
            }
        }
    } catch (error) {
        console.error('PiP failed:', error);
    }
});

// Check PiP support
if (!videoPlayer.requestPictureInPicture && !videoPlayer.webkitSetPresentationMode) {
    pipButton.style.display = 'none';
}


// Playback Speed Logic
const MIN_SPEED = 0.1;
const MAX_SPEED = 16.0;

function updateSpeed(newSpeed) {
    if (newSpeed < MIN_SPEED) newSpeed = MIN_SPEED;
    if (newSpeed > MAX_SPEED) newSpeed = MAX_SPEED;
    newSpeed = Math.round(newSpeed * 10) / 10;

    videoPlayer.playbackRate = newSpeed;

    const speedStr = newSpeed.toFixed(1);
    let optionExists = false;
    for (let i = 0; i < speedSelect.options.length; i++) {
        if (speedSelect.options[i].value === speedStr) {
            speedSelect.selectedIndex = i;
            optionExists = true;
            break;
        }
    }

    if (!optionExists) {
        const newOption = document.createElement('option');
        newOption.value = speedStr;
        newOption.textContent = `${speedStr}x`;
        newOption.classList.add('temp-option');
        speedSelect.appendChild(newOption);
        speedSelect.value = speedStr;
    }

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
