// Pure helpers of the Store media pipeline: reading media headers and checking them against the central requirements.
const fs = require('node:fs');
const crypto = require('node:crypto');
const path = require('node:path');

const root = path.resolve(__dirname, '..', '..');
const json = (file) => JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'));
const sha256 = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');

function png(file) {
  const b = fs.readFileSync(file);
  if (b.length < 33 || b.toString('hex', 0, 8) !== '89504e470d0a1a0a' || b.toString('ascii', 12, 16) !== 'IHDR' || !b.includes('IEND')) throw Error('keine vollständige PNG-Datei');
  return { width: b.readUInt32BE(16), height: b.readUInt32BE(20), alpha: b[25] === 4 || b[25] === 6, bytes: b.length };
}

/** Top-level MP4 boxes in file order, and whether any edit list exists. */
function mp4Layout(file) {
  const b = fs.readFileSync(file), order = [];
  let at = 0;
  while (at + 8 <= b.length) {
    let size = b.readUInt32BE(at);
    if (size === 1) size = Number(b.readBigUInt64BE(at + 8));
    order.push(b.toString('ascii', at + 4, at + 8));
    if (size < 8) break;
    at += size;
  }
  return { order, fastStart: order.indexOf('moov') >= 0 && order.indexOf('moov') < order.indexOf('mdat'), editList: b.includes('elst') };
}

const seconds = (t) => { const m = /^(\d\d):(\d\d):(\d\d)\.(\d{3})$/.exec(t); return m ? +m[1] * 3600 + +m[2] * 60 + +m[3] + +m[4] / 1000 : NaN; };
function parseVtt(text) {
  const blocks = text.replaceAll('\r', '').split('\n\n').filter((x) => x.trim());
  if (blocks.shift()?.trim() !== 'WEBVTT') throw Error('WEBVTT-Kopf fehlt');
  return blocks.map((block) => {
    const [time, ...lines] = block.split('\n');
    const m = /^(\S+) --> (\S+)$/.exec(time);
    if (!m || Number.isNaN(seconds(m[1])) || Number.isNaN(seconds(m[2]))) throw Error('ungültige Zeitzeile: ' + time);
    return { start: seconds(m[1]), end: seconds(m[2]), text: lines.join(' ').trim() };
  });
}
/** Problems of captions against the video length and the spoken text. */
function checkCaptions(cues, duration, spoken) {
  const problems = [];
  cues.forEach((c, i) => {
    if (c.end <= c.start || !c.text) problems.push(`Untertitel ${i + 1}: leer oder ohne Dauer`);
    if (i && c.start < cues[i - 1].end - 0.002) problems.push(`Untertitel ${i + 1}: überschneidet sich`);
    if (c.end > duration + 0.05) problems.push(`Untertitel ${i + 1}: endet nach dem Video`);
  });
  const plain = (s) => s.replace(/\s+/g, ' ').trim();
  if (spoken !== undefined && plain(cues.map((c) => c.text).join(' ')) !== plain(spoken)) problems.push('Untertitel weichen vom Sprechertext ab');
  return problems;
}

module.exports = { root, json, sha256, png, mp4Layout, parseVtt, checkCaptions };
