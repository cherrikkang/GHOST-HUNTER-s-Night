import './styles.css'
import { mountIntro } from './features/intro/screen'
import { mountMenu } from './features/menu/screen'
import { mountHunt } from './features/hunt/screen'
import { mountTodo } from './features/todo/screen'
import { mountDetector } from './features/detector/screen'
import { mountSlush } from './features/slush/screen'
import { mountHunterId } from './features/hunter-id/screen'

const app = document.querySelector<HTMLElement>('#app')!
app.innerHTML = '<div id="menu-screen"></div><div id="intro-screen"></div><div id="hunt-screen" hidden></div><div id="todo-screen" hidden></div><div id="detector-screen" hidden></div><div id="slush-screen" hidden></div><div id="hunter-id-screen" hidden></div>'
let openingHunt = false
let showingDetail = false
let disposed = false
const huntHost = document.querySelector<HTMLElement>('#hunt-screen')!
const todoHost = document.querySelector<HTMLElement>('#todo-screen')!
let openingSlush=false
const slush=mountSlush(document.querySelector<HTMLElement>('#slush-screen')!,{
  onBeforeClose:()=>{todo.setEnergyComplete(slush.isComplete());todoHost.hidden=false},
  onClosed:complete=>{if(disposed)return;openingSlush=false;todo.setEnergyComplete(complete);todo.resume()},
})
const todo = mountTodo(todoHost, {
  onEnergyDrink:async()=>{
    if(openingSlush)return
    openingSlush=true;todo.suspend()
    try{await slush.open();if(!disposed)todoHost.hidden=true}
    catch(error){openingSlush=false;todo.resume();throw error}
  },
  onBeforeClose: () => { huntHost.hidden = false },
  onClosed: () => {
    if (disposed) return
    showingDetail = false
    hunt.resume()
  },
})
todo.setEnergyComplete(slush.isComplete())
const detector = mountDetector(document.querySelector<HTMLElement>('#detector-screen')!, {
  onBeforeClose: () => { huntHost.hidden = false },
  onClosed: () => {
    if (disposed) return
    showingDetail = false
    hunt.resume('detector')
  },
})
const hunt = mountHunt(huntHost, {
  onAction: (detail) => {
    if ((detail.action !== 'todo' && detail.action !== 'detector') || showingDetail) return
    showingDetail = true
    hunt.suspend()
    const screen = detail.action === 'todo' ? todo : detector
    void screen.open().then(() => {
      if (!disposed) huntHost.hidden = true
    }).catch(() => {
      if (disposed) return
      showingDetail = false
      hunt.resume(detail.action === 'detector' ? 'detector' : 'todo')
    })
  },
})
const menuHost = document.querySelector<HTMLElement>('#menu-screen')!
let openingId=false
const hunterId=mountHunterId(document.querySelector<HTMLElement>('#hunter-id-screen')!, {
  onBeforeClose:()=>{menuHost.hidden=false},
  onClosed:()=>{if(disposed)return;openingId=false;menu.resume('hunter-id')},
})
const menu = mountMenu(menuHost, {
  onSelect: async (action) => {
    if(action==='hunter-id'){
      if(openingId||openingHunt)return
      openingId=true;menu.suspend()
      try{await hunterId.open();if(!disposed)menuHost.hidden=true}
      catch{openingId=false;if(!disposed)menu.resume('hunter-id')}
      return
    }
    if (action !== 'hunt' || openingHunt || openingId) return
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
  detector.dispose()
  slush.dispose()
  hunterId.dispose()
}
if(import.meta.hot)import.meta.hot.dispose(cleanup)
