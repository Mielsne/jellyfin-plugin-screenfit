/*
 * A small made-up library for the player tests. The web client and the plugin come from the real
 * server; only the server's answers about users, items and streams are replaced.
 */
const path = require('node:path');

// 16:9 frame, 1280x720, holding a 2.39:1 picture with black bars above and below it.
// The picture has a red left edge, a blue right edge and a white 200x200 square in the middle.
const VIDEO = path.join(__dirname, 'fixtures/video.webm');

const id = digit => digit.repeat(32);
const EPISODE_1 = id('1');
const EPISODE_2 = id('2');
const SERIES = id('5');
const USER = id('8');
const SERVER = id('7');
const TICKS = 600_000_000;
const SECOND_AUDIO = 3;

const list = items => ({ Items: items, TotalRecordCount: items.length, StartIndex: 0 });

function mediaSource(item) {
    return {
        Id: item, Protocol: 'File', Path: `/media/${item}.webm`, Type: 'Default', Container: 'webm', Name: 'Test',
        RunTimeTicks: TICKS, Bitrate: 300_000, SupportsDirectPlay: true, SupportsDirectStream: true, SupportsTranscoding: false,
        DefaultAudioStreamIndex: 1, DefaultSubtitleStreamIndex: -1, MediaAttachments: [], Formats: [], RequiredHttpHeaders: {},
        MediaStreams: [
            { Type: 'Video', Codec: 'vp9', Index: 0, Width: 1280, Height: 720, AspectRatio: '16:9', BitRate: 300_000, IsDefault: true, DisplayTitle: 'Video', VideoRange: 'SDR', VideoRangeType: 'SDR' },
            { Type: 'Audio', Codec: 'opus', Index: 1, Channels: 1, IsDefault: true, DisplayTitle: 'First audio' },
            { Type: 'Audio', Codec: 'aac', Index: SECOND_AUDIO, Channels: 1, IsDefault: false, DisplayTitle: 'Second audio' }
        ]
    };
}

function episode(item, number) {
    const source = mediaSource(item);
    return {
        Id: item, Name: `Episode ${number}`, ServerId: SERVER, Type: 'Episode', MediaType: 'Video', IsFolder: false, RunTimeTicks: TICKS,
        SeriesId: SERIES, SeriesName: 'Test Series', SeasonId: id('6'), SeasonName: 'Season 1', IndexNumber: number, ParentIndexNumber: 1,
        UserData: { PlaybackPositionTicks: 0, Played: false, IsFavorite: false, PlayCount: 0, Key: item },
        ImageTags: {}, BackdropImageTags: [], Genres: [], GenreItems: [], People: [], Studios: [], Tags: [], Taglines: [],
        RemoteTrailers: [], ProviderIds: {}, ExternalUrls: [], Chapters: [], LocationType: 'FileSystem', PlayAccess: 'Full',
        MediaSources: [source], MediaStreams: source.MediaStreams, MediaSourceCount: 1, LocalTrailerCount: 0, SpecialFeatureCount: 0
    };
}

const EPISODES = [episode(EPISODE_1, 1), episode(EPISODE_2, 2)];

function playbackInfo(item, request) {
    const source = mediaSource(item);
    if (JSON.parse(request.postData() || '{}').AudioStreamIndex === SECOND_AUDIO) {
        // As the server does when it has to transcode: another address, with dashes in the id.
        const dashed = item.replace(/^(.{8})(.{4})(.{4})(.{4})/, '$1-$2-$3-$4-');
        Object.assign(source, {
            SupportsDirectPlay: false, SupportsDirectStream: false, SupportsTranscoding: true, DefaultAudioStreamIndex: SECOND_AUDIO,
            TranscodingUrl: `/videos/${dashed}/stream.webm?audio=${SECOND_AUDIO}`, TranscodingSubProtocol: 'http', TranscodingContainer: 'webm'
        });
    }
    return { MediaSources: [source], PlaySessionId: 'test' };
}

/** Answers a request to the server's API, or returns undefined for "not found". */
function answer(request, base) {
    const url = new URL(request.url());
    const route = url.pathname.slice(new URL(base).pathname.replace(/\/$/, '').length).toLowerCase();
    const item = /[0-9a-f]{32}/.exec(route)?.[0];

    if (route.endsWith('/playbackinfo')) return playbackInfo(item, request);
    if (request.method() !== 'GET' && !route.includes('displaypreferences')) return null;
    if (route.startsWith('/system/info')) {
        return { Id: SERVER, ServerName: 'Test', Version: '12.4.0', ProductName: 'Jellyfin Server', LocalAddress: base, StartupWizardCompleted: true };
    }
    if (route === '/system/endpoint') return { IsLocal: true, IsInNetwork: true };
    if (route === '/branding/configuration') return { SplashscreenEnabled: false };
    if (route === '/users/me' || route === `/users/${USER}`) {
        return {
            Id: USER, Name: 'Test', ServerId: SERVER,
            Configuration: { PlayDefaultAudioTrack: true, SubtitleMode: 'None', EnableNextEpisodeAutoPlay: true, OrderedViews: [], LatestItemsExcludes: [], MyMediaExcludes: [], GroupedFolders: [] },
            Policy: { IsAdministrator: true, EnableMediaPlayback: true, EnableVideoPlaybackTranscoding: true, EnablePlaybackRemuxing: true, EnableAllFolders: true }
        };
    }
    if (route.includes('displaypreferences')) return { Id: 'test', CustomPrefs: {}, SortBy: 'SortName', SortOrder: 'Ascending' };
    if (route.endsWith('/thememedia')) {
        const none = { ...list([]), OwnerId: item };
        return { ThemeVideosResult: none, ThemeSongsResult: none, SoundtrackSongsResult: none };
    }
    if (route.endsWith('/episodes')) return list(EPISODES);
    if (/\/items\/[0-9a-f]{32}$/.test(route)) {
        return EPISODES.find(entry => entry.Id === item) || { ...EPISODES[0], Id: item, Type: 'Series', Name: 'Test Series' };
    }
    if (route.endsWith('/items')) {
        const ids = (url.searchParams.get('ids') || url.searchParams.get('Ids') || '').split(',');
        return list(EPISODES.filter(entry => ids.includes(entry.Id)));
    }
    if (/\/(ancestors|list|localtrailers|specialfeatures|latest|packages|configurationpages|sessions|plugins)$/.test(route)) return [];
    if (route.includes('/images/')) return undefined;
    return list([]);
}

/** Opens a signed-in browser page that uses this library. */
async function openPage(browser, base, { viewport = { width: 1280, height: 536 }, before = '' } = {}) {
    const context = await browser.newContext({ viewport });
    const credentials = {
        Servers: [{ Id: SERVER, Name: 'Test', ManualAddress: base, LocalAddress: base, LastConnectionMode: 2, DateLastAccessed: 1, UserId: USER, AccessToken: 'test' }]
    };
    await context.addInitScript(`
        localStorage.setItem('jellyfin_credentials', ${JSON.stringify(JSON.stringify(credentials))});
        localStorage.setItem('enableAutoLogin', 'true');
        ${before}`);

    const page = await context.newPage();
    await page.route('**/*', route => {
        const { pathname, origin } = new URL(route.request().url());
        if (origin !== new URL(base).origin) return route.abort();
        if (/\/stream\.webm$/i.test(pathname)) return route.fulfill({ path: VIDEO, contentType: 'video/webm' });
        if (/\/(web|ScreenFit)\//i.test(pathname) && !/\/ConfigurationPages$/i.test(pathname)) return route.continue();

        const body = answer(route.request(), base);
        if (body === undefined) return route.fulfill({ status: 404 });
        return body === null ? route.fulfill({ status: 204 }) : route.fulfill({ json: body });
    });
    return page;
}

module.exports = { EPISODE_1, EPISODE_2, SERVER, openPage };
