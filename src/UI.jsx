import { owner, rooms, roomProjects, tools } from './config'

const NAV = { robotics: [['overview', 'Studio'], ['gallery', 'Work'], ['bench', 'Bench'], ['about', 'About']],
  eng2: [['overview', 'Room'], ['gallery', 'Work'], ['bench', 'Desk'], ['about', 'About']] }
const HINT = { robotics: 'click a frame or a tool on the bench', eng2: 'click a frame to open it' }

export default function UI({ view, focus, tool, room, switchRoom, goto, close, step }) {
  const list = tool ? tools : roomProjects(room)
  const p = list.find((q) => q.id === (tool || focus))
  const i = p ? list.indexOf(p) : 0
  return (
    <div className="ui">
      <header>
        <span className="logo">{owner.name}<i>®</i></span>
        <div className="rooms" role="tablist" aria-label="Rooms">
          {rooms.map((r) => (
            <button key={r.id} role="tab" aria-selected={room === r.id} className={room === r.id ? 'on' : ''} onClick={() => switchRoom(r.id)}>{r.name}</button>
          ))}
        </div>
        <a href={`mailto:${owner.email}`}>Get in touch ↗</a>
      </header>

      {p ? (
        <aside className="panel" key={p.id}>
          <span className="idx">{tool ? 'TOOL' : 'PROJECT'}{p.date ? ` — ${p.date}` : ''}</span>
          <h2>{(p.title || p.name).trim()}</h2>
          <p>{p.text}</p>
          <ul>{p.tags.map((t) => <li key={t}>{t}</li>)}</ul>
          {p.gallery && (
            <section className="gallery" aria-label={p.galleryTitle || 'Sketches, CAD and notebook pages'}>
              <h3>{p.galleryTitle || 'Sketches, CAD & notebook'} <small>click an image to open it full size{p.gallery.some((g) => g[2] === 'video') ? ' · press play on a video' : ''}</small></h3>
              <div>
                {p.gallery.map(([src, cap, kind]) => (
                  <figure key={src} className={kind}>
                    {kind === 'video'
                      ? <div className="vid"><video src={src} controls playsInline preload="metadata" aria-label={cap} /></div>
                      : <a href={src} target="_blank" rel="noopener noreferrer"><img src={src} alt={cap} loading="lazy" /></a>}
                    <figcaption>{cap}</figcaption>
                  </figure>
                ))}
              </div>
            </section>
          )}
          {p.process && (
            <section className="process" aria-label={p.processTitle || 'Design process'}>
              <h3>{p.processTitle || 'Design process'} <small>{p.processNote || 'in my own words, from my weekly reports'}</small></h3>
              <ol>
                {p.process.map(([label, quote], n) => (
                  <li key={n}>
                    <span className="step">{label}</span>
                    <blockquote>{quote}</blockquote>
                  </li>
                ))}
              </ol>
            </section>
          )}
          <div className="row sticky">
            <button onClick={() => step(-1)}>← Prev</button>
            <button onClick={() => step(1)}>Next →</button>
            <button className="ghost" onClick={close}>Close ✕</button>
          </div>
        </aside>
      ) : (
        <p className="hint">Move the mouse to look around · {HINT[room]}</p>
      )}

      <nav>
        {NAV[room].map(([k, label]) => (
          <button key={k} className={!focus && !tool && view === k ? 'on' : ''} onClick={() => goto(k)}>{label}</button>
        ))}
      </nav>
    </div>
  )
}
