/*
 * Screen Fit: aspect ratio and crop button for the Jellyfin web client.
 *
 * The picture is changed with CSS only. The stream is untouched, so nothing is transcoded.
 * Nothing is saved: every video starts with the aspect ratio on Auto and the crop off.
 */
(function () {
    'use strict';

    const MIN_RATIO = 0.2;
    const MAX_RATIO = 5;
    const SCREEN_TOLERANCE = 0.03;

    // Jellyfin's own aspect ratio choices, with its names.
    const FITS = [['auto', 'Auto'], ['cover', 'Zoom'], ['fill', 'Stretch']];
    const START = { aspect: 'auto', crop: null };

    // ---------------------------------------------------------------- geometry

    /** Reads "16:9", "16/9" or "2.39". Returns null when it is not a usable ratio. */
    function parseRatio(text) {
        const match = /^(\d+(?:\.\d+)?)(?:\s*[:/]\s*(\d+(?:\.\d+)?))?$/.exec(String(text).trim());
        const value = match ? Number(match[1]) / Number(match[2] || 1) : NaN;
        return value >= MIN_RATIO && value <= MAX_RATIO ? value : null;
    }

    function parseRatioList(text) {
        return String(text || '').split(',').map(part => part.trim()).filter(part => parseRatio(part));
    }

    /**
     * Works out the fraction to cut from each side of a frame to give it another shape.
     * Monitors are often not exactly what they are sold as: a "21:9" one is 2.37 or 2.39, not 2.33.
     * So a crop that is nearly the shape of the screen becomes exactly that shape and leaves no thin bars.
     */
    function cropEdges(crop, frameRatio, boxRatio) {
        if (!crop) return { top: 0, bottom: 0, left: 0, right: 0 };

        let target = parseRatio(crop);
        if (Math.abs(boxRatio / target - 1) < SCREEN_TOLERANCE) target = boxRatio;
        const sides = target < frameRatio ? (1 - target / frameRatio) / 2 : 0;
        const ends = target > frameRatio ? (1 - frameRatio / target) / 2 : 0;
        return { top: ends, bottom: ends, left: sides, right: sides };
    }

    function centerIn(box, ratio) {
        const width = Math.min(box.width, box.height * ratio);
        const height = width / ratio;
        return { x: (box.width - width) / 2, y: (box.height - height) / 2, width, height };
    }

    /**
     * Works out where everything goes on screen.
     * The aspect ratio sets the shape of the whole frame; the crop then cuts from that frame.
     *
     * @param box         size of the player area
     * @param nativeRatio shape of the video as delivered
     * @param state       aspect: 'auto', 'cover', 'fill' or a ratio; crop: a ratio or null
     * @returns picture: visible part, frame: whole frame including cut parts,
     *          cut: fraction cut per side, overlay: where picture-based and ASS subtitles go
     */
    function computeLayout(box, nativeRatio, state) {
        const frameRatio = parseRatio(state.aspect) || nativeRatio;
        const boxRatio = box.width / box.height;
        const cut = cropEdges(state.crop, frameRatio, boxRatio);
        let ratio = frameRatio * (1 - cut.left - cut.right) / (1 - cut.top - cut.bottom);

        if (state.aspect === 'cover') {
            // Cut a little more, evenly, until the picture has the shape of the screen.
            const across = ratio > boxRatio;
            const kept = across ? 1 - cut.left - cut.right : 1 - cut.top - cut.bottom;
            const extra = kept * (1 - (across ? boxRatio / ratio : ratio / boxRatio)) / 2;
            for (const side of across ? ['left', 'right'] : ['top', 'bottom']) cut[side] += extra;
            ratio = boxRatio;
        } else if (state.aspect === 'fill') {
            ratio = boxRatio;
        }

        const picture = centerIn(box, ratio);
        const frame = {
            width: picture.width / (1 - cut.left - cut.right),
            height: picture.height / (1 - cut.top - cut.bottom)
        };
        frame.x = picture.x - cut.left * frame.width;
        frame.y = picture.y - cut.top * frame.height;

        // Subtitles belong on the full frame. If cropping pushes part of that frame off screen,
        // lines at the edge would disappear, so then they get the largest frame that does fit.
        const fits = frame.width <= box.width + 1 && frame.height <= box.height + 1
            && frame.x >= -1 && frame.y >= -1;
        return { picture, frame, cut, overlay: fits ? frame : centerIn(box, frameRatio) };
    }

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = { parseRatio, parseRatioList, computeLayout };
        return;
    }
    if (window.__screenFit) return;
    window.__screenFit = true;

    let aspects = ['4:3', '16:9'];
    let crops = ['16:9', '21:9'];
    fetch(new URL('ClientConfig', document.currentScript.src))
        .then(response => response.ok ? response.json() : Promise.reject(new Error('HTTP ' + response.status)))
        .then(config => {
            aspects = parseRatioList(config.aspectRatios);
            crops = parseRatioList(config.cropRatios);
        })
        .catch(error => console.warn('[ScreenFit] using built-in settings:', error));

    try {
        localStorage.removeItem('aspectcrop.v1'); // choices saved by versions 1.0 and 1.1
    } catch {
        // Storage is blocked, so there is nothing to remove.
    }

    // ---------------------------------------------------------------- which video is playing

    // The web client does not expose the current item, but its id is in the request it makes before playback.
    const ITEM_URL = /\/(?:Items|Videos)\/([0-9a-f-]{32,36})\/(?:PlaybackInfo|stream|master\.m3u8|main\.m3u8|live\.m3u8)/i;
    let lastItemId = null;

    /** Transcoding addresses write the same id with dashes. */
    function itemIdFrom(url) {
        return ITEM_URL.exec(url)?.[1].replace(/-/g, '').toLowerCase();
    }

    try {
        new PerformanceObserver(list => {
            for (const entry of list.getEntries()) {
                lastItemId = itemIdFrom(entry.name) || lastItemId;
            }
        }).observe({ type: 'resource', buffered: true });
    } catch (error) {
        console.warn('[ScreenFit] cannot tell which video is playing:', error);
    }

    // ---------------------------------------------------------------- applying it to the player

    const STYLE = `
.sf-on { overflow: hidden; }
.sf-on > video.htmlvideoplayer {
    position: absolute !important;
    left: var(--sf-x) !important; top: var(--sf-y) !important;
    width: var(--sf-w) !important; height: var(--sf-h) !important;
    min-width: 0 !important; min-height: 0 !important;
    max-width: none !important; max-height: none !important;
    object-fit: fill !important;
    clip-path: var(--sf-clip) !important;
    object-view-box: var(--sf-view) !important;
}
.sf-on > .libassjs-canvas-parent { position: absolute !important; inset: 0 !important; z-index: 1; pointer-events: none; }
.sf-on canvas {
    left: var(--sf-ox) !important; top: var(--sf-oy) !important;
    width: var(--sf-ow) !important; height: var(--sf-oh) !important;
}

/* Jellyfin's own aspect ratio entry in the settings menu; its choices are in our panel. */
.sf-ready .actionSheet [data-id="aspectratio"] { display: none !important; }
/* Ignore a Zoom or Stretch that was saved in Jellyfin before this plugin: every video starts on Auto. */
.videoPlayerContainer-onTop:not(.sf-on) > video.htmlvideoplayer,
.sf-ready .videoPlayerContainer:not(.sf-on) > video.htmlvideoplayer { object-fit: contain !important; }

.sf-layer { position: fixed; inset: 0; z-index: 1001; }
.sf-layer.sf-layer.sf-layer, .sf-layer.sf-layer.sf-layer * { cursor: default !important; }
.sf-layer.sf-layer.sf-layer button { cursor: pointer !important; }
.sf-panel {
    --sf-accent: var(--jf-palette-primary-main, #00a4dc);
    position: absolute; right: 1.2em; bottom: 8em; box-sizing: border-box;
    right: calc(1.2em + env(safe-area-inset-right)); width: min(25em, calc(100vw - 2.4em));
    max-height: calc(100vh - 10em); overflow-y: auto; padding: 1.1em 1.2em;
    background: rgba(24, 24, 24, .94); color: #fff; border-radius: .4em; box-shadow: 0 .3em 1.5em rgba(0, 0, 0, .6);
}
@media (max-height: 32em) { .sf-panel { bottom: 1em; max-height: calc(100vh - 2em); } }
.sf-panel h3 { margin: 0 0 .6em; font-size: 1em; font-weight: 600; }
.sf-panel section + section { margin-top: 1.3em; }
.sf-options { display: flex; flex-wrap: wrap; gap: .45em; }
.sf-panel button {
    font: inherit; color: inherit; background: rgba(255, 255, 255, .12); border: 0; border-radius: .25em;
    padding: .45em .75em; min-height: 2.3em;
}
.sf-panel button:hover { background: rgba(255, 255, 255, .22); }
.sf-panel button[aria-pressed=true] { background: var(--sf-accent); color: #000; }
.sf-panel .sf-close {
    float: right; position: sticky; top: 0; z-index: 1; box-sizing: border-box; width: 2em; height: 2em; min-height: 0;
    margin: -.45em -.5em 0 .5em; padding: 0; display: flex; align-items: center; justify-content: center; background: #333;
}
.sf-panel .sf-close:hover { background: #555; }
.sf-panel :focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
.sf-foot { display: flex; justify-content: flex-end; margin-top: 1.3em; }
`;

    // Chromium can show part of a video inside a normal-sized element. That keeps the browser's own
    // subtitles inside the visible picture. Other browsers get a larger element with the edges clipped off.
    const HAS_VIEW_BOX = CSS.supports('object-view-box', 'inset(1%)');

    let state = START;
    let itemId = null; // the video that state belongs to
    let osdPage = null;
    let video = null;
    let panel = null;

    function container() {
        return video?.closest('.videoPlayerContainer');
    }

    /** The same video element is also used for theme videos behind library pages. Those stay as they are. */
    function isFullPlayer() {
        return Boolean(osdPage || container()?.classList.contains('videoPlayerContainer-onTop'));
    }

    const resizeWatcher = new ResizeObserver(() => render());

    function watch(element) {
        if (element === video) return;
        resizeWatcher.disconnect();
        video = element;
        resizeWatcher.observe(container());
    }

    function render() {
        const area = container();
        if (!area) return;

        const box = { width: area.clientWidth, height: area.clientHeight };
        const active = isFullPlayer() && (state.aspect !== 'auto' || state.crop) && video.videoWidth > 0 && box.width > 0 && box.height > 0;
        if (!active) {
            if (area.classList.contains('sf-on')) {
                area.classList.remove('sf-on');
                window.dispatchEvent(new Event('resize')); // lets subtitle renderers put themselves back
            }
            return;
        }

        const layout = computeLayout(box, video.videoWidth / video.videoHeight, state);
        const { cut, overlay } = layout;
        const inset = 'inset(' + [cut.top, cut.right, cut.bottom, cut.left].map(part => (part * 100).toFixed(4) + '%').join(' ') + ')';
        const place = HAS_VIEW_BOX ? layout.picture : layout.frame;
        const values = {
            x: place.x, y: place.y, w: place.width, h: place.height,
            ox: overlay.x, oy: overlay.y, ow: overlay.width, oh: overlay.height
        };
        for (const name of Object.keys(values)) area.style.setProperty('--sf-' + name, values[name].toFixed(2) + 'px');
        area.style.setProperty('--sf-view', HAS_VIEW_BOX ? inset : 'none');
        area.style.setProperty('--sf-clip', HAS_VIEW_BOX ? 'none' : inset);
        area.classList.add('sf-on');
    }

    function change(next) {
        state = { ...state, ...next };
        render();
        panel?.update();
    }

    /**
     * Runs whenever a stream has loaded. Switching audio or quality loads a new stream of the same
     * video, and that keeps the current choice. Another video goes back to the start values.
     */
    function onStream() {
        const id = itemIdFrom(video.currentSrc) || lastItemId;
        const sameVideo = id && id === itemId;
        itemId = id;
        change(sameVideo ? {} : START);
    }

    // Media events do not bubble, but they can be captured.
    document.addEventListener('loadedmetadata', event => {
        if (!event.target.matches?.('.videoPlayerContainer > video')) return;
        watch(event.target);
        if (isFullPlayer()) onStream();
        else render();
    }, true);

    // The shape can change during playback, for example when a live channel switches format.
    document.addEventListener('resize', event => {
        if (event.target === video) render();
    }, true);

    document.addEventListener('viewshow', event => {
        if (event.target.id !== 'videoOsdPage') return;
        osdPage = event.target;
        addButton();
        const element = document.querySelector('.videoPlayerContainer > video');
        if (element) {
            watch(element);
            if (element.videoWidth) onStream();
        }
    });

    document.addEventListener('viewbeforehide', event => {
        if (event.target !== osdPage) return;
        osdPage = null;
        document.documentElement.classList.remove('sf-ready');
        panel?.close();
        itemId = null;
        change(START);
    });

    // ---------------------------------------------------------------- button and panel

    function make(tag, properties, ...children) {
        const element = Object.assign(document.createElement(tag), properties);
        element.append(...children);
        return element;
    }

    function addButton() {
        const root = document.documentElement;
        root.classList.toggle('sf-ready', Boolean(osdPage.querySelector('.btnScreenFit')));
        if (root.classList.contains('sf-ready')) return;
        const settings = osdPage.querySelector('.btnVideoOsdSettings');
        if (!settings) {
            console.warn('[ScreenFit] this version of the web client has no settings button to sit next to');
            return;
        }

        // As markup, because Jellyfin's web components polyfill does not support createElement(tag, { is }).
        settings.insertAdjacentHTML('beforebegin', `
            <button is="paper-icon-button-light" type="button" class="btnScreenFit autoSize"
                title="Aspect ratio and crop" aria-label="Aspect ratio and crop">
                <span class="largePaperIconButton material-icons aspect_ratio" aria-hidden="true"></span>
            </button>`);
        const button = settings.previousElementSibling;
        button.addEventListener('click', () => openPanel(button));
        root.classList.add('sf-ready');
    }

    function openPanel(opener) {
        if (panel) return;

        const actions = new WeakMap();
        function option(label, action) {
            const button = make('button', { type: 'button', textContent: label });
            actions.set(button, action);
            button.addEventListener('click', action);
            return button;
        }

        // One list, one choice: Jellyfin's own three, then the specific ratios.
        const aspectButtons = FITS.concat(aspects.map(ratio => [ratio, ratio]))
            .map(([aspect, label]) => [aspect, option(label, () => change({ aspect }))]);
        const cropButtons = [[null, 'Off']].concat(crops.map(ratio => [ratio, ratio]))
            .map(([crop, label]) => [crop, option(label, () => change({ crop }))]);
        const closeButton = option('', () => close());
        closeButton.className = 'sf-close';
        closeButton.title = 'Close';
        closeButton.setAttribute('aria-label', 'Close');
        closeButton.innerHTML = '<span class="material-icons close" aria-hidden="true"></span>';
        const section = (heading, buttons) => make('section', {},
            make('h3', { textContent: heading }),
            make('div', { className: 'sf-options' }, ...buttons.map(([, button]) => button)));
        const dialog = make('div', { className: 'sf-panel' },
            closeButton,
            section('Aspect ratio', aspectButtons),
            section('Crop', cropButtons),
            make('div', { className: 'sf-foot' }, option('Reset', () => change(START))));
        dialog.setAttribute('role', 'dialog');
        dialog.setAttribute('aria-label', 'Aspect ratio and crop');
        const layer = make('div', { className: 'sf-layer' }, dialog);

        function update() {
            for (const [aspect, button] of aspectButtons) button.setAttribute('aria-pressed', String(aspect === state.aspect));
            for (const [crop, button] of cropButtons) button.setAttribute('aria-pressed', String(crop === state.crop));
        }

        function close() {
            layer.remove();
            panel = null;
            if (opener.isConnected) opener.focus({ preventScroll: true });
        }

        // The player reacts to clicks, mouse movement and keys anywhere on the page. Keep ours to ourselves.
        for (const type of ['click', 'dblclick', 'pointerdown', 'pointermove', 'mousedown', 'mousemove', 'touchstart', 'wheel', 'keydown', 'keyup']) {
            layer.addEventListener(type, event => event.stopPropagation(), { passive: true });
        }
        layer.addEventListener('click', event => {
            if (event.target === layer) close();
        });
        layer.addEventListener('keydown', event => {
            const target = event.target;
            const isBack = ['Escape', 'GoBack', 'BrowserBack', 'GamepadB'].includes(event.key) || [27, 196, 461, 10009].includes(event.keyCode);
            if (isBack) {
                event.preventDefault();
                close();
            } else if ((event.key === 'Enter' || event.key === ' ') && actions.has(target)) {
                // Not left to the browser: in Firefox the player blocks clicks that come from the keyboard.
                event.preventDefault();
                if (!event.repeat) actions.get(target)();
            } else if (event.key.startsWith('Arrow') || event.key === 'Tab') {
                moveFocus(event, dialog);
            }
        });
        layer.addEventListener('keyup', event => {
            if (event.key === ' ' && actions.has(event.target)) event.preventDefault();
        });

        document.body.append(layer);
        panel = { update, close };
        update();
        (dialog.querySelector('.sf-options [aria-pressed=true]') || aspectButtons[0][1]).focus({ preventScroll: true });
    }

    /** Arrow keys for remotes and game controllers; Tab stays inside the panel. */
    function moveFocus(event, dialog) {
        const current = document.activeElement;
        const items = [...dialog.querySelectorAll('button')];

        if (event.key === 'Tab') {
            event.preventDefault();
            const step = event.shiftKey ? items.length - 1 : 1;
            items[(items.indexOf(current) + step) % items.length].focus();
            return;
        }

        const sideways = event.key === 'ArrowLeft' || event.key === 'ArrowRight';
        event.preventDefault();
        const sign = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : -1;
        const from = current.getBoundingClientRect();
        let best = null;
        for (const item of items) {
            const to = item.getBoundingClientRect();
            const dx = (to.left + to.width / 2) - (from.left + from.width / 2);
            const dy = (to.top + to.height / 2) - (from.top + from.height / 2);
            const ahead = sign * (sideways ? dx : dy);
            const aside = Math.abs(sideways ? dy : dx);
            if (ahead < 5 || (sideways && aside > from.height / 2)) continue;
            const distance = ahead * (sideways ? 1 : 10) + aside;
            if (!best || distance < best.distance) best = { item, distance };
        }
        best?.item.focus();
    }

    document.head.append(make('style', { textContent: STYLE }));
})();
