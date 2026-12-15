import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { expect, it } from "vitest"

// Served clips are /videos/{deckId}.mp4. backup/ and backups/ keep pre-edit originals, some of them VP9.
const videosDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../public/videos")

function boxes(data: Buffer) {
  const found: { type: string, body: Buffer }[] = []
  let at = 0
  while (at < data.length) {
    if (data.length - at < 8) throw new Error("truncated box header")
    let size = data.readUInt32BE(at)
    let header = 8
    if (size === 1) {
      size = Number(data.readBigUInt64BE(at + 8))
      header = 16
    } else if (size === 0) {
      size = data.length - at
    }
    if (size < header || size > data.length - at) throw new Error("truncated or invalid box")
    found.push({ type: data.toString("latin1", at + 4, at + 8), body: data.subarray(at + header, at + size) })
    at += size
  }
  return found
}

function child(data: Buffer, type: string) {
  const box = boxes(data).find(item => item.type === type)
  if (!box) throw new Error(`no ${type} box`)
  return box.body
}

/** Sample entry types of the video tracks, not the brands in ftyp. */
function videoCodecs(file: Buffer) {
  const top = boxes(file)
  const moov = top.find(box => box.type === "moov")
  if (!moov || !top.some(box => box.type === "mdat")) throw new Error("no moov or mdat box")
  const codecs = boxes(moov.body)
    .filter(box => box.type === "trak")
    .map(trak => child(trak.body, "mdia"))
    .filter(mdia => child(mdia, "hdlr").toString("latin1", 8, 12) === "vide")
    .flatMap(mdia => boxes(child(child(child(mdia, "minf"), "stbl"), "stsd").subarray(8)).map(entry => entry.type))
  if (!codecs.length) throw new Error("no video sample entry")
  return codecs
}

it("every served clip is H.264, which iOS browsers can play", () => {
  const clips = fs.readdirSync(videosDir).filter(name => /\.mp4$/i.test(name))
  expect(clips.length, "no clips in public/videos").toBeGreaterThan(0)

  const problems = clips.flatMap(name => {
    try {
      const codecs = videoCodecs(fs.readFileSync(path.join(videosDir, name)))
      return codecs.every(codec => codec === "avc1" || codec === "avc3") ? [] : [`${name}: ${codecs.join(", ")}`]
    } catch (err) {
      return [`${name}: unreadable (${err instanceof Error ? err.message : String(err)})`]
    }
  })

  expect(problems, `clips that are not H.264:\n${problems.join("\n")}`).toEqual([])
})
