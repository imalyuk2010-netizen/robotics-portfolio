import { useEffect, useState } from 'react'
import { projects, rooms } from './config'

// Projects announced in the "new projects" pop-up. Shown on every visit; change NEW to announce a new batch.
const NEW = [['minibot', 'Mini Bot'], ['vex-gearbox', 'Winch Gearbox'], ['vex-launcher', 'Sniper']]


export default function WhatsNew({ ready, hidden, onOpen }) {
  const [show, setShow] = useState(false)
  useEffect(() => {
    if (!ready) return
    const t = setTimeout(() => setShow(true), 900) // after the loading screen fades out
    return () => clearTimeout(t)
  }, [ready])
  if (!show || hidden) return null // tucked away while a project is open, back when it closes

  const items = NEW.map(([id, label]) => ({ ...projects.find((p) => p.id === id), label })).filter((p) => p.id)
  const roomName = (id) => rooms.find((r) => r.id === (id || 'robotics'))?.name
  const dismiss = () => setShow(false)
  const go = (id) => onOpen(id)

  return (
    <div className="whatsnew" role="dialog" aria-labelledby="wn-title">
      <span className="wn-tag">New</span>
      <h3 id="wn-title">{items.length} new projects have been added to the portfolio</h3>
      <ul>
        {items.map((p) => (
          <li key={p.id}>
            <div>
              <b>{p.label}</b>
              <small>{roomName(p.room)}</small>
            </div>
            <button onClick={() => go(p.id)}>Take me there →</button>
          </li>
        ))}
      </ul>
      <button className="wn-close" onClick={dismiss} aria-label="Dismiss">✕</button>
    </div>
  )
}
