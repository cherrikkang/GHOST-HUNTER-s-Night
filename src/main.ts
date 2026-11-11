import './styles.css'
import { mountIntro } from './features/intro/screen'
import { mountMenu } from './features/menu/screen'

const app = document.querySelector<HTMLElement>('#app')!
app.innerHTML = '<div id="menu-screen"></div><div id="intro-screen"></div>'
const menu = mountMenu(document.querySelector<HTMLElement>('#menu-screen')!)
const introHost = document.querySelector<HTMLElement>('#intro-screen')!
introHost.addEventListener('intro:dismissed', menu.reveal, { once: true })
const disposeIntro = mountIntro(introHost)
const cleanup = () => {
  introHost.removeEventListener('intro:dismissed', menu.reveal)
  disposeIntro()
  menu.dispose()
}
if(import.meta.hot)import.meta.hot.dispose(cleanup)
