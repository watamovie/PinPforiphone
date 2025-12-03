from playwright.sync_api import sync_playwright, expect

def verify_pip_player():
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        page = browser.new_page()

        # Navigate to the local server
        page.goto("http://localhost:8000")

        # Verify title
        expect(page).to_have_title("Video PiP Player")

        # Verify elements exist
        expect(page.locator("#videoInput")).to_be_visible()
        expect(page.locator("#videoPlayer")).to_be_visible()
        expect(page.locator("#pipButton")).to_be_visible()

        # Verify button is disabled initially
        expect(page.locator("#pipButton")).to_be_disabled()

        # Take a screenshot
        page.screenshot(path="verification/pip_player_initial.png")

        print("Verification script completed successfully.")
        browser.close()

if __name__ == "__main__":
    verify_pip_player()
