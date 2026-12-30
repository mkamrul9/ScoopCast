// A stand-in for expo-file-system that works on a real temporary folder, so
// tests exercise actual moves, reads and writes instead of mocked calls.

const fs = require('fs');
const os = require('os');
const path = require('path');

const toUri = (p) => `file:///${p.replace(/\\/g, '/').replace(/^\//, '')}`;
const toPath = (uri) => {
    const p = decodeURIComponent(uri.replace(/^file:\/\/\//, ''));
    return process.platform === 'win32' ? p : `/${p}`;
};
const join = (parts) => {
    const [first, ...rest] = parts.map((part) => (typeof part === 'string' ? part : part.uri));
    return toUri(path.join(toPath(first), ...rest));
};

class Entry {
    constructor(...parts) { this.uri = join(parts); }
    get path() { return toPath(this.uri); }
    get name() { return path.basename(this.path); }
}

class File extends Entry {
    get exists() { return fs.existsSync(this.path) && fs.statSync(this.path).isFile(); }
    get size() { return this.exists ? fs.statSync(this.path).size : 0; }
    get modificationTime() { return Math.round(fs.statSync(this.path).mtimeMs); }
    create() {
        if (this.exists) throw new Error('File already exists');
        fs.writeFileSync(this.path, '');
    }
    write(content) { fs.writeFileSync(this.path, content); }
    delete() { fs.unlinkSync(this.path); }
    copy(target) { fs.copyFileSync(this.path, target.path, fs.constants.COPYFILE_EXCL); }
    move(target) {
        if (!this.exists) throw new Error('Source does not exist');
        fs.renameSync(this.path, target.path);
        this.uri = target.uri;
    }
    open() {
        const fd = fs.openSync(this.path, 'r+');
        return {
            offset: 0,
            readBytes(length) {
                const buffer = Buffer.alloc(length);
                const count = fs.readSync(fd, buffer, 0, length, this.offset);
                this.offset += count;
                return new Uint8Array(buffer.subarray(0, count));
            },
            writeBytes(bytes) { this.offset += fs.writeSync(fd, bytes, 0, bytes.length, this.offset); },
            close() { fs.closeSync(fd); },
        };
    }
}

class Directory extends Entry {
    get exists() { return fs.existsSync(this.path) && fs.statSync(this.path).isDirectory(); }
    create() { fs.mkdirSync(this.path, { recursive: true }); }
    delete() { fs.rmSync(this.path, { recursive: true }); }
    list() {
        return fs.readdirSync(this.path, { withFileTypes: true }).map((item) =>
            (item.isDirectory() ? new Directory(this, item.name) : new File(this, item.name)));
    }
}

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'scoopcast-test-'));
const Paths = {
    document: new Directory(toUri(path.join(root, 'document'))),
    cache: new Directory(toUri(path.join(root, 'cache'))),
};

module.exports = {
    File,
    Directory,
    Paths,
    reset() {
        for (const folder of [Paths.document, Paths.cache]) {
            if (folder.exists) folder.delete();
            folder.create();
        }
    },
    cleanUp() { fs.rmSync(root, { recursive: true, force: true }); },
};
