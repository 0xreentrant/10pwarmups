# Video backups

- All videos should be converted to H.264. iOS browsers can't be relied on to play VP9 in MP4.
- Files in this folder may be VP9 originals. Convert one to H.264 before it becomes `public/videos/<DECK>.mp4`.
- `vite/videoCodec.test.ts` checks the top level of `public/videos` only. It doesn't check this folder.
