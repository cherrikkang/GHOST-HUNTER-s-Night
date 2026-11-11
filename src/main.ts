import './styles.css'
import { mountIntro } from './features/intro/screen'
import { mountMenu } from './features/menu/screen'
import { mountHunt } from './features/hunt/screen'
import { mountTodo } from './features/todo/screen'

const app = document.querySelector<HTMLElement>('#app')!
app.innerHTML = '<div id="menu-screen"></div><div id="intro-screen"></div><div id="hunt-screen" hidden></div><div id="todo-screen" hidden></div>'
let openingHunt = false
let showingTodo = false
let disposed = false
const huntHost = document.querySelector<HTMLElement>('#hunt-screen')!
const todo = mountTodo(document.querySelector<HTMLElement>('#todo-screen')!, {
  onBeforeClose: () => { huntHost.hidden = false },
  onClosed: () => {
    if (disposed) return
    showingTodo = false
    hunt.resume()
  },
})
const hunt = mountHunt(huntHost, {
  onAction: (detail) => {
    if (detail.action !== 'todo' || showingTodo) return
    showingTodo = true
    hunt.suspend()
    void todo.open().then(() => {
      if (!disposed) huntHost.hidden = true
    }).catch(() => {
      if (disposed) return
      showingTodo = false
      hunt.resume()
    })
  },
})
const menuHost = document.querySelector<HTMLElement>('#menu-screen')!
const menu = mountMenu(menuHost, {
  onSelect: async (action) => {
    if (action !== 'hunt' || openingHunt) return
    openingHunt = true
    menu.suspend()
    await hunt.reveal()
    if (!disposed) menuHost.hidden = true
  },
})
const introHost = document.querySelector<HTMLElement>('#intro-screen')!
introHost.addEventListener('intro:dismissed', menu.reveal, { once: true })
const disposeIntro = mountIntro(introHost)
const cleanup = () => {
  disposed = true
  introHost.removeEventListener('intro:dismissed', menu.reveal)
  disposeIntro()
  menu.dispose()
  hunt.dispose()
  todo.dispose()
}
if(import.meta.hot)import.meta.hot.dispose(cleanup)
