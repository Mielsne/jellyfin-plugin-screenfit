/*
 * Used by the pipeline to publish a version in the Jellyfin plugin repository (manifest.json).
 *
 *   node scripts/release.js pending     prints the version in meta.json if it is not published yet
 *   node scripts/release.js add <zip>   adds that version to manifest.json
 */
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');

const ROOT = path.join(__dirname, '..');
const META = path.join(ROOT, 'Jellyfin.Plugin.ScreenFit/meta.json');
const MANIFEST = path.join(ROOT, 'manifest.json');
const DOWNLOADS = 'https://github.com/Mielsne/jellyfin-plugin-screenfit/releases/download';

function compareVersions(a, b) {
    const [left, right] = [a, b].map(version => version.split('.').map(Number));
    for (let i = 0; i < 4; i++) {
        if (left[i] !== right[i]) return left[i] - right[i];
    }
    return 0;
}

/** Returns the version to publish, or null when it is published already. */
function pendingVersion(meta, plugin) {
    if (!/^\d+\.\d+\.\d+\.\d+$/.test(meta.version)) throw new Error(`"${meta.version}" in meta.json is not a version like 1.2.3.0`);

    const newest = plugin.versions[0]?.version;
    if (meta.version === newest) return null;
    if (newest && compareVersions(meta.version, newest) < 0) {
        throw new Error(`Version ${meta.version} in meta.json is lower than ${newest}, which is already published`);
    }
    return meta.version;
}

/** Adds the version as the newest one. Jellyfin refuses a download that does not match the checksum. */
function addVersion(meta, plugin, zip, timestamp) {
    const version = pendingVersion(meta, plugin);
    if (!version) throw new Error(`Version ${meta.version} is published already`);

    return {
        ...plugin,
        name: meta.name,
        description: meta.description,
        overview: meta.overview,
        owner: meta.owner,
        category: meta.category,
        versions: [{
            version,
            changelog: meta.changelog,
            targetAbi: meta.targetAbi,
            sourceUrl: `${DOWNLOADS}/v${version}/ScreenFit_${version}.zip`,
            checksum: createHash('md5').update(zip).digest('hex'),
            timestamp
        }, ...plugin.versions]
    };
}

module.exports = { pendingVersion, addVersion };

if (require.main === module) {
    const [command, zipFile] = process.argv.slice(2);
    const meta = JSON.parse(fs.readFileSync(META, 'utf8'));
    const [plugin] = JSON.parse(fs.readFileSync(MANIFEST, 'utf8'));

    if (command === 'pending') {
        console.log(pendingVersion(meta, plugin) ?? '');
    } else if (command === 'add' && zipFile) {
        const timestamp = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
        const updated = addVersion(meta, plugin, fs.readFileSync(zipFile), timestamp);
        fs.writeFileSync(MANIFEST, JSON.stringify([updated], null, 2) + '\n');
    } else {
        console.error('Usage: node scripts/release.js pending | add <zip>');
        process.exit(1);
    }
}
