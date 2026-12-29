const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');

const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file));
const [plugin] = JSON.parse(read('manifest.json'));
const meta = JSON.parse(read('Jellyfin.Plugin.ScreenFit/meta.json'));

test('the newest version in the manifest is the one in the source', () => {
    assert.equal(plugin.guid, meta.guid);
    assert.equal(plugin.name, meta.name);
    assert.equal(plugin.versions[0].version, meta.version);
    assert.equal(plugin.versions[0].targetAbi, meta.targetAbi);
    assert.match(String(read('Jellyfin.Plugin.ScreenFit/Jellyfin.Plugin.ScreenFit.csproj')), new RegExp(`<Version>${meta.version}</Version>`));
});

test('every version has a zip with the right checksum', () => {
    for (const { version, sourceUrl, checksum } of plugin.versions) {
        const file = `releases/ScreenFit_${version}.zip`;
        assert.ok(sourceUrl.endsWith('/main/' + file), sourceUrl);
        assert.equal(createHash('md5').update(read(file)).digest('hex'), checksum, file);
    }
});
