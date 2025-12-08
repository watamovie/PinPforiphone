const CACHE_NAME = 'pinp-player-v1';
const DB_NAME = 'shared-media-db';
const STORE_NAME = 'media-files';

self.addEventListener('install', (event) => {
    self.skipWaiting();
});

self.addEventListener('activate', (event) => {
    event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', (event) => {
    const url = new URL(event.request.url);

    // Check if this is the share target action
    if (url.pathname.includes('share-target') && event.request.method === 'POST') {
        event.respondWith(
            (async () => {
                try {
                    const formData = await event.request.formData();
                    const mediaFile = formData.get('media');

                    if (mediaFile) {
                        // Store in IndexedDB
                        await storeFileInDB(mediaFile);
                    }

                    // Redirect to the main page
                    return Response.redirect('./index.html', 303);
                } catch (err) {
                    console.error('Share target failed:', err);
                    return Response.redirect('./index.html?error=share_failed', 303);
                }
            })()
        );
    }
});

// Helper to store file in IndexedDB
function storeFileInDB(file) {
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
            const tx = db.transaction(STORE_NAME, 'readwrite');
            const store = tx.objectStore(STORE_NAME);

            // We store it with a fixed ID so the client knows what to look for
            store.put({ id: 'latest-shared-file', file: file, timestamp: Date.now() });

            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error);
        };

        request.onerror = () => reject(request.error);
    });
}
