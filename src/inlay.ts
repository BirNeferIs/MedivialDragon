// Geometric interlace for the corners and title, drawn in the same view box
// on every screen. All graphics are decorative and excluded from navigation.
const corner = `<svg aria-hidden="true" viewBox="0 0 138 138" fill="none" stroke="currentColor" stroke-width="1.1">
<path d="M1 138V1H138M1 84 12 73V38L38 12H73L84 1M1 68l19-19V20h29L68 1M1 114l6-6v-5l-6-6M97 1l6 6h5l6-6"/>
<path d="M9 10h12l8-8 8 8h12v11l8 8-8 8v11H37l-8 8-8-8H9V37l-8-8 8-8z" fill="#15191a"/>
<path d="m29 9 20 20-20 20L9 29zM15 15h28v28H15z"/>
<path d="M29 15q1 12 14 14-13 1-14 14-2-13-14-14 12-2 14-14ZM2 82l5 7-5 7M82 2l7 5 7-5" fill="currentColor"/>
</svg>`
export const frame = `<div class="inlay" aria-hidden="true">${corner.repeat(4)}</div>`
export const rosette = `<svg class="rosette" aria-hidden="true" viewBox="-32 -32 64 64" fill="none" stroke="currentColor" stroke-width="1.5">
<path d="M0-31 9-21H21v12L31 0 21 9V21H9L0 31-9 21H-21V9L-31 0-21-9V-21H-9z"/>
<path d="M0-23 6-7 23 0 6 7 0 23-6 7-23 0-6-7zM-16-16 0-10 16-16 10 0 16 16 0 10-16 16-10 0Z"/>
<path d="M0-7 5 0 0 7-5 0Z" fill="currentColor"/></svg>`
export const titleMark = `<h1 lang="la" aria-label="Ignis &amp; Glacies">
<span>Ignis</span><small aria-hidden="true">&amp;</small><span>Glacies</span></h1>`
export const lance = `<svg aria-hidden="true" class="lance" viewBox="0 0 114 16">
  <path fill="currentColor" d="M0 8 74 7l9-4 31 5-31 5-9-4L0 8Zm37-4 6 4-6 4-6-4z"/>
  <path stroke="currentColor" fill="none" d="M57 8 68 1 79 8 68 15z"/>
</svg>`
export const medallion = (ice: boolean) => {
  const emblem = ice
    ? Array.from(
        { length: 6 },
        (_, i) => `<path transform="rotate(${i * 60})" d="M0-2V-19M-5-15 0-10 5-15M-3-6 0-3 3-6"/>`,
      ).join('')
    : '<path fill="currentColor" stroke="none" d="M-1 19C-16 15-19 4-10-5q0 7 5 8c-6-12 10-14 4-24Q13-12 8-4l4-4c8 16-1 24-8 26Q9 12 6 6L2 8Q5 1 2-3c-1 9-13 11-3 22Z"/>'
  return `<svg aria-hidden="true" class="seal" viewBox="-33 -33 66 66" fill="none" stroke="currentColor" stroke-width="1.2">
  <path d="M0-32 10-23H23V-10L32 0 23 10V23H10L0 32-10 23H-23V10L-32 0-23-10V-23H-10Z" fill="#10161b"/>
  <circle r="25" opacity=".55"/><circle r="21.6" stroke-dasharray="1 3" opacity=".7"/>
  <g stroke-linecap="round" stroke-linejoin="round" stroke-width="2">${emblem}</g>
</svg>`
}
