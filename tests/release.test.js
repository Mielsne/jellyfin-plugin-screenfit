const test = require('node:test');
const assert = require('node:assert/strict');
const { pendingVersion, addVersion } = require('../scripts/release.js');
const meta = require('../Jellyfin.Plugin.ScreenFit/meta.json');
const [plugin] = require('../manifest.json');

const at = version => ({ ...meta, version });
const published = (...versions) => ({ ...plugin, versions: versions.map(version => ({ version })) });

test('the repository and the plugin describe the same plugin', () => {
    assert.equal(plugin.guid, meta.guid);
    assert.equal(plugin.name, meta.name);
    assert.equal(meta.autoUpdate, true);
    pendingVersion(meta, plugin); // throws when the version is wrong or too low
});

test('only a higher version is released', () => {
    assert.equal(pendingVersion(at('1.4.0.0'), published()), '1.4.0.0');
    assert.equal(pendingVersion(at('1.10.0.0'), published('1.9.0.0')), '1.10.0.0');
    assert.equal(pendingVersion(at('1.4.0.0'), published('1.4.0.0', '1.3.0.0')), null);
    assert.throws(() => pendingVersion(at('1.3.0.0'), published('1.4.0.0', '1.3.0.0')), /lower/);
    assert.throws(() => pendingVersion(at('1.4'), published()), /not a version/);
});

test('a release goes on top, with its download and checksum', () => {
    const { versions, imageUrl } = addVersion(at('1.4.0.0'), published('1.3.0.0'), Buffer.from('zip'), '2026-01-01T00:00:00Z');
    assert.deepEqual(versions.map(entry => entry.version), ['1.4.0.0', '1.3.0.0']);
    assert.equal(versions[0].sourceUrl, 'https://github.com/Mielsne/jellyfin-plugin-screenfit/releases/download/v1.4.0.0/ScreenFit_1.4.0.0.zip');
    assert.equal(versions[0].checksum, 'adcdbd79a8d84175c229b192aadc02f2');
    assert.equal(versions[0].targetAbi, meta.targetAbi);
    assert.equal(imageUrl, plugin.imageUrl);
});
