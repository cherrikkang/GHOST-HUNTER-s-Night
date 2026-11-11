import './styles.css'
import { mountIntro } from './features/intro/screen'
import { mountMenu } from './features/menu/screen'
import { mountHunt } from './features/hunt/screen'

const app = document.querySelector<HTMLElement>('#app')!
app.innerHTML = '<div id="menu-screen"></div><div id="intro-screen"></div><div id="hunt-screen" hidden></div>'
const hunt = mountHunt(document.querySelector<HTMLElement>('#hunt-screen')!)
let openingHunt = false
let disposed = false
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
}
if(import.meta.hot)import.meta.hot.dispose(cleanup)
