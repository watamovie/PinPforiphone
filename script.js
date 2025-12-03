document.addEventListener('DOMContentLoaded', () => {
    const videoInput = document.getElementById('videoInput');
    const videoPlayer = document.getElementById('videoPlayer');
    const videoContainer = document.getElementById('videoContainer');
    const pipButton = document.getElementById('pipButton');

    videoInput.addEventListener('change', function(event) {
        const file = event.target.files[0];
        if (file) {
            const fileURL = URL.createObjectURL(file);
            videoPlayer.src = fileURL;
            videoContainer.style.display = 'flex';
            // Auto-play might be blocked by browsers until user interaction,
            // but since the user just clicked "upload", it might work.
            // Better to let them click play on the controls.
            videoPlayer.load();
        }
    });

    pipButton.addEventListener('click', async () => {
        try {
            if (videoPlayer !== document.pictureInPictureElement &&
                (!videoPlayer.webkitPresentationMode || videoPlayer.webkitPresentationMode !== 'picture-in-picture')) {

                // Enable PiP
                if (videoPlayer.requestPictureInPicture) {
                    await videoPlayer.requestPictureInPicture();
                } else if (videoPlayer.webkitSetPresentationMode) {
                    // iOS Safari specific
                    videoPlayer.webkitSetPresentationMode('picture-in-picture');
                } else {
                    alert('Picture-in-Picture is not supported by this browser.');
                }
            } else {
                // Disable PiP
                if (document.exitPictureInPicture) {
                    await document.exitPictureInPicture();
                } else if (videoPlayer.webkitSetPresentationMode) {
                    // iOS Safari specific
                    videoPlayer.webkitSetPresentationMode('inline');
                }
            }
        } catch (error) {
            console.error('PiP Error:', error);
            alert('Failed to enter Picture-in-Picture mode: ' + error.message);
        }
    });

    // Cleanup object URL to free memory
    videoPlayer.addEventListener('ended', () => {
        URL.revokeObjectURL(videoPlayer.src);
    });
});
