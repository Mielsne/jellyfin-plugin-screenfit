/*
 * Plays a video in the web client of a running Jellyfin server and looks at the picture on screen.
 * Set JELLYFIN_URL to the server. tests/run-in-jellyfin.sh starts one in Docker and does this.
 */
const { test, before, after, afterEach, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium } = require('playwright');
const { PNG } = require('pngjs');
const { EPISODE_1, EPISODE_2, SERVER, openPage } = require('./library.js');

const BASE = (process.env.JELLYFIN_URL || 'http://127.0.0.1:8096').replace(/\/$/, '');
const ASPECTS = ['4:3', '16:9', '16:10', '1.85:1', '2:1', '2.35:1', '2.39:1', '21:9'];
const MONITORS = ['1:1', '5:4', '4:3', '3:2', '16:10', '16:9', '21:9', '32:10', '32:9'];
const START = ['Auto', 'Off'];

let browser;
let page;

before(async () => {
    browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
});
after(() => browser?.close());
beforeEach(() => { page = null; });
afterEach(async context => {
    if (page && !context.passed) {
        fs.mkdirSync('test-results', { recursive: true });
        await page.screenshot({ path: `test-results/${context.name.replace(/\W+/g, '-')}.png` }).catch(() => {});
    }
    await page?.context().close();
});

// ---------------------------------------------------------------- helpers

const button = name => page.locator('.sf-panel').getByRole('button', { name, exact: true });
const section = index => page.locator('.sf-panel section').nth(index);
const selected = () => page.locator('.sf-panel [aria-pressed=true]').allInnerTexts();
const isPaused = () => page.locator('.htmlvideoplayer').evaluate(video => video.paused);
const source = () => page.locator('.htmlvideoplayer').evaluate(video => video.currentSrc);

async function play(item) {
    await page.goto(`${BASE}/web/#/details?id=${item}&serverId=${SERVER}`);
    await pressPlay();
}

async function pressPlay() {
    await page.locator('#itemDetailPage:not(.hide) .btnPlay:visible').first().click();
    await page.locator('#videoOsdPage:not(.hide) .btnScreenFit').waitFor();
    await playing();
}

async function playing() {
    await page.waitForFunction(() => document.querySelector('.htmlvideoplayer')?.videoWidth > 0
        && !document.querySelector('.videoPlayerContainer-onTop'));
    await page.waitForTimeout(700);
}

/** The controls hide after a few seconds; moving the mouse brings them back. */
async function showControls() {
    await page.mouse.move(200, 200);
    await page.mouse.move(300, 300);
}

async function openPanel() {
    await showControls();
    await page.locator('.btnScreenFit').click();
    await page.locator('.sf-panel').waitFor();
}

async function choose(index, name) {
    await openPanel();
    await section(index).getByRole('button', { name, exact: true }).click();
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('.sf-panel').count(), 0);
}
const chooseAspect = name => choose(0, name);
const chooseCrop = name => choose(1, name);

/** Measures the test picture: the size of its white square, and the colours at both sides of the screen. */
async function picture() {
    await page.addStyleTag({ content: '.sf-test header, .sf-test .skinHeader, .sf-test .videoOsdBottom { display: none !important; }' });
    await page.evaluate(() => document.documentElement.classList.add('sf-test'));
    await page.waitForTimeout(250);
    const image = PNG.sync.read(await page.screenshot());
    await page.evaluate(() => document.documentElement.classList.remove('sf-test'));

    const color = (x, y) => {
        const at = (y * image.width + x) * 4;
        const [red, green, blue] = image.data.subarray(at, at + 3);
        if (red > 200 && green > 200 && blue > 200) return 'white';
        if (red > 180 && green < 70 && blue < 70) return 'red';
        if (blue > 180 && red < 70 && green < 70) return 'blue';
        return red + green + blue < 90 ? 'black' : 'other';
    };
    const middle = { x: image.width >> 1, y: image.height >> 1 };
    let width = 0;
    let height = 0;
    for (let x = 0; x < image.width; x++) width += color(x, middle.y) === 'white';
    for (let y = 0; y < image.height; y++) height += color(middle.x, y) === 'white';
    return { width, height, left: color(3, middle.y), right: color(image.width - 4, middle.y) };
}

function near(actual, expected, tolerance, what) {
    assert.ok(Math.abs(actual - expected) <= tolerance, `${what}: ${actual}, expected ${expected}`);
}

// ---------------------------------------------------------------- tests
// The browser window is 1280x536, about the shape of a 21:9 monitor. Untouched, the square is 149x149.

test('starts on Auto with crop off, even if Jellyfin has Zoom saved', async () => {
    page = await openPage(browser, BASE, { before: "localStorage.setItem('aspectRatio', 'cover');" });
    await play(EPISODE_1);
    const { width, height, left } = await picture();
    near(width, 149, 2, 'width');
    near(height, 149, 2, 'height');
    assert.equal(left, 'black');

    await openPanel();
    assert.deepEqual(await selected(), START);
    assert.deepEqual(await section(0).getByRole('button').allInnerTexts(), ['Auto', 'Zoom', 'Stretch', ...ASPECTS]);
    assert.deepEqual(await section(1).getByRole('button').allInnerTexts(), ['Off', ...MONITORS]);
});

test('takes the place of the aspect ratio entry in the settings menu', async () => {
    page = await openPage(browser, BASE);
    await play(EPISODE_1);
    await showControls();
    await page.locator('.btnVideoOsdSettings').click();
    await page.locator('.actionSheet.opened').waitFor();
    assert.equal(await page.locator('.actionSheet [data-id="aspectratio"]').count(), 1, 'Jellyfin no longer has the entry this plugin hides');
    assert.equal(await page.locator('.actionSheet [data-id="aspectratio"]').isVisible(), false);
    assert.equal(await page.locator('.actionSheet [data-id="playbackrate"]').isVisible(), true);
});

// Firefox and Safari cannot use object-view-box, so the plugin has a second way to draw the picture.
for (const [name, before] of [
    ['with object-view-box', ''],
    ['without object-view-box', "const supports = CSS.supports.bind(CSS); CSS.supports = (...args) => args[0] !== 'object-view-box' && supports(...args);"]
]) {
    test(`shows every aspect ratio and crop correctly, ${name}`, async () => {
        page = await openPage(browser, BASE, { before });
        await play(EPISODE_1);

        await chooseAspect('Zoom');
        let shown = await picture();
        near(shown.width, 200, 3, 'Zoom width');
        near(shown.height, 200, 3, 'Zoom height');
        assert.deepEqual([shown.left, shown.right], ['red', 'blue']);

        await chooseAspect('Stretch');
        shown = await picture();
        near(shown.width, 200, 3, 'Stretch width');
        near(shown.height, 149, 3, 'Stretch height');

        for (const ratio of ASPECTS) {
            await chooseAspect(ratio);
            const [across, down] = ratio.split(':').map(Number);
            shown = await picture();
            near(shown.width / shown.height, across / down / (16 / 9), 0.04, `shape at ${ratio}`);
        }

        await chooseAspect('Auto');
        for (const ratio of MONITORS) {
            await chooseCrop(ratio);
            shown = await picture();
            assert.ok(shown.width > 20, `crop ${ratio} shows the picture`);
            near(shown.width, shown.height, 4, `crop ${ratio} keeps the shape`);
            if (ratio === '21:9') assert.deepEqual([shown.left, shown.right], ['red', 'blue'], 'fills an ultrawide screen');
        }

        await openPanel();
        await button('Reset').click();
        assert.deepEqual(await selected(), START);
    });
}

test('keeps the choice when the audio track changes, and starts clean for every video', async () => {
    page = await openPage(browser, BASE);
    await play(EPISODE_1);
    await chooseAspect('4:3');
    await chooseCrop('21:9');

    const firstSource = await source();
    await showControls();
    await page.locator('.btnAudio').click();
    await page.locator('.actionSheetMenuItem', { hasText: 'Second audio' }).click();
    await page.waitForFunction(old => document.querySelector('.htmlvideoplayer').currentSrc !== old, firstSource);
    await playing();
    await openPanel();
    assert.deepEqual(await selected(), ['4:3', '21:9'], 'after the audio switch');
    await page.keyboard.press('Escape');

    await showControls();
    await page.locator('.btnNextTrack').click();
    await page.waitForFunction(id => document.querySelector('.htmlvideoplayer').currentSrc.includes(id), EPISODE_2);
    await playing();
    await openPanel();
    assert.deepEqual(await selected(), START, 'next episode');
    await page.keyboard.press('Escape');

    await chooseAspect('Zoom');
    await page.goBack();
    await page.waitForTimeout(700); // the pages change with an animation
    await pressPlay();
    await openPanel();
    assert.deepEqual(await selected(), START, 'same video again');
});

test('the panel closes without pausing the video', async () => {
    page = await openPage(browser, BASE);
    await play(EPISODE_1);

    const waysToClose = {
        'close button': () => button('Close').click(),
        'close button by keyboard': async () => {
            await page.keyboard.press('Shift+Tab');
            await page.keyboard.press('Enter');
        },
        'click next to the panel': () => page.mouse.click(150, 250),
        Escape: () => page.keyboard.press('Escape')
    };
    for (const [name, close] of Object.entries(waysToClose)) {
        await openPanel();
        await close();
        await page.waitForTimeout(450); // the player waits 300 ms to tell a click from a double click
        assert.equal(await page.locator('.sf-panel').count(), 0, name);
        assert.equal(await isPaused(), false, name);
    }

    await openPanel();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Space');
    assert.deepEqual(await selected(), ['Zoom', 'Off'], 'arrow keys and space');
    assert.equal(await isPaused(), false);
});

test('the settings page refuses invalid ratios and saves valid ones', async () => {
    page = await openPage(browser, BASE);
    const saved = [];
    await page.route('**/Plugins/*/Configuration', route => {
        if (route.request().method() === 'GET') return route.fulfill({ json: { AspectRatios: '4:3', MonitorRatios: '16:9' } });
        saved.push(route.request().postDataJSON());
        return route.fulfill({ status: 204 });
    });

    await page.goto(`${BASE}/web/#/configurationpage?name=ScreenFit`);
    const ratios = page.locator('#sfAspectRatios');
    await page.waitForFunction(() => document.querySelector('#sfAspectRatios')?.value === '4:3');
    await ratios.fill('4:3, wrong');
    await page.locator('#screenFitForm .button-submit').click();
    assert.match(await page.locator('#sfError').innerText(), /wrong/);
    assert.deepEqual(saved, []);

    await ratios.fill('4:3,  21:9,');
    await page.locator('#screenFitForm .button-submit').click();
    await page.waitForTimeout(500);
    assert.deepEqual(saved, [{ AspectRatios: '4:3, 21:9', MonitorRatios: '16:9' }]);
});
