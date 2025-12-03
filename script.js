const videoInput = document.getElementById('videoInput');
const videoPlayer = document.getElementById('videoPlayer');
const pipButton = document.getElementById('pipButton');

let currentObjectUrl = null;

videoInput.addEventListener('change', function(event) {
    const file = event.target.files[0];
    if (file) {
        if (currentObjectUrl) {
            URL.revokeObjectURL(currentObjectUrl);
        }
        currentObjectUrl = URL.createObjectURL(file);

        // Disable button until metadata is loaded for the new video
        pipButton.disabled = true;

        // Enable button when metadata is loaded
        videoPlayer.addEventListener('loadedmetadata', function() {
            pipButton.disabled = false;
        }, { once: true });

        videoPlayer.src = currentObjectUrl;
        videoPlayer.load();
    }
});

pipButton.addEventListener('click', async function() {
    try {
        // Check if we are in PiP mode
        // Standard API
        const isPipStandard = document.pictureInPictureElement === videoPlayer;
        // WebKit API
        const isPipWebKit = videoPlayer.webkitPresentationMode === 'picture-in-picture';

        if (!isPipStandard && !isPipWebKit) {
            // Enter PiP
            if (videoPlayer.requestPictureInPicture) {
                await videoPlayer.requestPictureInPicture();
            } else if (videoPlayer.webkitSetPresentationMode) {
                // iOS Safari
                videoPlayer.webkitSetPresentationMode('picture-in-picture');
            } else {
                alert('Picture in Picture is not supported in this browser.');
            }
        } else {
            // Exit PiP
            if (document.exitPictureInPicture && document.pictureInPictureElement) {
                await document.exitPictureInPicture();
            } else if (videoPlayer.webkitSetPresentationMode && videoPlayer.webkitPresentationMode === 'picture-in-picture') {
                // iOS Safari
                videoPlayer.webkitSetPresentationMode('inline');
            }
        }
    } catch (error) {
        console.error('Failed to enter/exit Picture in Picture mode:', error);
        alert('Error: ' + error.message);
    }
});

// Update button text or state based on PiP events
videoPlayer.addEventListener('enterpictureinpicture', () => {
    pipButton.textContent = "Exit Picture in Picture";
});

videoPlayer.addEventListener('leavepictureinpicture', () => {
    pipButton.textContent = "Enter Picture in Picture";
});

// WebKit specific events
videoPlayer.addEventListener('webkitpresentationmodechanged', () => {
    if (videoPlayer.webkitPresentationMode === 'picture-in-picture') {
        pipButton.textContent = "Exit Picture in Picture";
    } else {
        pipButton.textContent = "Enter Picture in Picture";
    }
});
