import { useEffect, useState } from 'react'
import { projects, rooms, roomProjects } from './config'

// Projects announced in the "new projects" pop-up. Shown on every visit; change NEW to announce a new batch.
const NEW = [['minibot', 'Mini Bot'], ['vex-gearbox', 'Winch Gearbox'], ['vex-launcher', 'Sniper']]
const NEW_ROOM = 'design' // room announced at the top of the list (null for none)


export default function WhatsNew({ ready, hidden, onOpen, onRoom, room }) {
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
  const newRoom = room !== NEW_ROOM && rooms.find((r) => r.id === NEW_ROOM) // no need to announce the room you are in

  return (
    <div className="whatsnew" role="dialog" aria-labelledby="wn-title">
      <span className="wn-tag">New</span>
      <h3 id="wn-title">{newRoom ? `A new room and ${items.length} new projects` : `${items.length} new projects`} have been added to the portfolio</h3>
      <ul>
        {newRoom && (
          <li>
            <div>
              <b>{newRoom.name}</b>
              <small>New room · {roomProjects(newRoom.id).length} projects</small>
            </div>
            <button onClick={() => onRoom(newRoom.id)}>Take me there →</button>
          </li>
        )}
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
