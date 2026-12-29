const test = require('node:test');
const assert = require('node:assert/strict');
const { parseRatio, parseRatioList, computeLayout } = require('../Jellyfin.Plugin.ScreenFit/Web/screenfit.js');

const near = (actual, expected, what = '') => assert.ok(Math.abs(actual - expected) < 0.01, `${what} ${actual} != ${expected}`);
const HD = 16 / 9;
const MONITORS = ['1:1', '5:4', '4:3', '3:2', '16:10', '16:9', '21:9', '32:10', '32:9'];
const state = (aspect, crop) => ({ aspect: aspect || 'auto', crop: crop || null });

test('reads ratios and refuses anything else', () => {
    near(parseRatio('16:9'), HD);
    near(parseRatio('2.39:1'), 2.39);
    near(parseRatio(' 16 / 9 '), HD);
    for (const bad of ['', 'abc', '0', '16:0', '-1', '9:', '100', '0.1', '1e3', null, undefined]) assert.equal(parseRatio(bad), null, String(bad));
    assert.deepEqual(parseRatioList('4:3, x,,2.39:1'), ['4:3', '2.39:1']);
    assert.deepEqual(parseRatioList(MONITORS.join(', ')), MONITORS);
});

test('every combination keeps the picture on screen and in the right shape', () => {
    for (const box of [{ width: 1920, height: 1080 }, { width: 390, height: 844 }, { width: 3440, height: 1440 }, { width: 5120, height: 1440 }]) {
        for (const native of [4 / 3, HD, 2.39, 9 / 16]) for (const aspect of ['auto', 'cover', 'fill', '4:3', '2.39:1']) for (const crop of [null, ...MONITORS]) {
            const { picture, frame, cut, overlay } = computeLayout(box, native, state(aspect, crop));
            for (const area of [picture, overlay]) {
                assert.ok(area.x >= -1.01 && area.y >= -1.01 && area.x + area.width <= box.width + 1.01 && area.y + area.height <= box.height + 1.01);
            }
            near(frame.x + cut.left * frame.width, picture.x);
            near(frame.y + cut.top * frame.height, picture.y);
            const fillsScreen = aspect === 'cover' || aspect === 'fill';
            if (aspect !== 'fill') near(frame.width / frame.height, parseRatio(aspect) || native, 'frame shape');
            if (fillsScreen) { near(picture.width, box.width); near(picture.height, box.height); }
            if (crop && !fillsScreen) {
                const shape = picture.width / picture.height;
                assert.ok(Math.abs(shape / parseRatio(crop) - 1) < 0.031, `${crop} gave ${shape}`);
            }
        }
    }
});

test('a crop close to the shape of the screen fills it completely', () => {
    for (const [width, height, crop] of [[2560, 1080, '21:9'], [3440, 1440, '21:9'], [3840, 1600, '21:9'], [1366, 768, '16:9'], [5120, 1440, '32:9'], [3840, 1200, '32:10']]) {
        const { picture } = computeLayout({ width, height }, HD, state('auto', crop));
        near(picture.width, width, crop);
        near(picture.height, height, crop);
    }
});
