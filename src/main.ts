import './styles.css'
import { mountArchive } from './features/archive/screen'
import { mountIntro } from './features/intro/screen'
import { mountMenu } from './features/menu/screen'
import { mountHunt } from './features/hunt/screen'
import { mountTodo } from './features/todo/screen'
import { mountDetector } from './features/detector/screen'
import { mountSlush } from './features/slush/screen'
import { mountWeapons } from './features/weapons/screen'
import { mountHunterId } from './features/hunter-id/screen'
import { mountHunterWall } from './features/hunter-wall/screen'
import { mountVictory } from './features/victory/screen'

function mountOnDemand<Screen extends { dispose(): void }>(mount: () => Screen) {
  let screen: Screen | undefined
  return {
    get() { return screen ??= mount() },
    dispose() { screen?.dispose() },
  }
}

const app = document.querySelector<HTMLElement>('#app')!
app.innerHTML = '<div id="menu-screen"></div><div id="intro-screen"></div><div id="hunt-screen" hidden></div><div id="todo-screen" hidden></div><div id="detector-screen" hidden></div><div id="slush-screen" hidden></div><div id="hunter-id-screen" hidden></div><div id="weapons-screen" hidden></div><div id="archive-screen" hidden></div><div id="wall-screen" hidden></div>'
let openingHunt = false
let showingDetail = false
let disposed = false
const huntHost = document.querySelector<HTMLElement>('#hunt-screen')!
const todoHost = document.querySelector<HTMLElement>('#todo-screen')!
let openingSlush=false
const slush = mountOnDemand(() => mountSlush(document.querySelector<HTMLElement>('#slush-screen')!, {
  onBeforeClose: () => { todo.get().setEnergyComplete(slush.get().isComplete()); todoHost.hidden = false },
  onClosed: complete => {
    if (disposed) return
    openingSlush = false
    todo.get().setEnergyComplete(complete)
    todo.get().resume()
  },
}))
const todo = mountOnDemand(() => {
  const screen = mountTodo(todoHost, {
    onEnergyDrink: async () => {
      if (openingSlush) return
      openingSlush = true
      screen.suspend()
      try { await slush.get().open(); if (!disposed) todoHost.hidden = true }
      catch (error) { openingSlush = false; screen.resume(); throw error }
    },
    onBeforeClose: () => { huntHost.hidden = false },
    onClosed: () => {
      if (disposed) return
      showingDetail = false
      hunt.get().resume()
    },
  })
  screen.setEnergyComplete(slush.get().isComplete())
  return screen
})
const detector = mountOnDemand(() => mountDetector(document.querySelector<HTMLElement>('#detector-screen')!, {
  onBeforeClose: () => { huntHost.hidden = false },
  onClosed: () => {
    if (disposed) return
    showingDetail = false
    hunt.get().resume('detector')
  },
}))
const hunt = mountOnDemand(() => mountHunt(huntHost, {
  onVictory: () => {
    showingDetail = true
    hunt.get().suspend()
    victory.show()
  },
  onAction: (detail) => {
    if (detail.action === 'home') { void returnToIntro(); return }
    if (detail.action === 'wall') {
      if (showingDetail) return
      showingDetail = true
      wallOrigin = 'hunt'
      hunt.get().suspend(true)
      huntHost.hidden = true
      wall.get().open()
      return
    }
    if (detail.action === 'weapon') {
      if (showingDetail || openingWeapons) return
      weaponOrigin = 'hunt'; openingWeapons = true; showingDetail = true; hunt.get().suspend(true)
      void weaponScreen.get().open('hunt').then(() => { if (!disposed) huntHost.hidden = true }).catch(() => {
        openingWeapons = false; showingDetail = false; hunt.get().resume('weapon')
      })
      return
    }
    if ((detail.action !== 'id' && detail.action !== 'todo' && detail.action !== 'detector') || showingDetail) return
    showingDetail = true
    hunt.get().suspend(detail.action === 'id')
    if(detail.action==='id')idOrigin='hunt'
    const screen = detail.action === 'id' ? hunterId : detail.action === 'todo' ? todo : detector
    void screen.get().open().then(() => {
      if (!disposed) huntHost.hidden = true
    }).catch(() => {
      if (disposed) return
      showingDetail = false
      hunt.get().resume(detail.action === 'id' ? 'id' : detail.action === 'detector' ? 'detector' : 'todo')
    })
  },
}))
const menuHost = document.querySelector<HTMLElement>('#menu-screen')!
let openingId=false
let idOrigin:'menu'|'hunt'='menu'
const hunterId=mountOnDemand(() => mountHunterId(document.querySelector<HTMLElement>('#hunter-id-screen')!, {
  onBeforeClose:()=>{if(idOrigin==='hunt')huntHost.hidden=false;else menuHost.hidden=false},
  onClosed:()=>{if(disposed)return;openingId=false;if(idOrigin==='hunt'){showingDetail=false;hunt.get().resume('id')}else menu.resume('hunter-id')},
}))
let openingWeapons=false
let weaponOrigin:'menu'|'hunt'='menu'
const weaponScreen=mountOnDemand(() => mountWeapons(document.querySelector<HTMLElement>('#weapons-screen')!, {
  onBeforeClose:()=>{if(weaponOrigin==='hunt')huntHost.hidden=false;else menuHost.hidden=false},
  onClosed:()=>{if(disposed)return;openingWeapons=false;if(weaponOrigin==='hunt'){showingDetail=false;hunt.get().resume('weapon')}else menu.resume('weapon')},
  onHunt:async()=>{
    if(weaponOrigin==='hunt'){huntHost.hidden=false;showingDetail=false;hunt.get().resume('weapon');openingWeapons=false;return}
    openingHunt=true;await hunt.get().reveal();if(disposed)return;menuHost.hidden=true;openingWeapons=false
  },
}))
let openingArchive=false
let archiveOrigin: 'menu' | 'wall' | 'victory' = 'menu'
let wallOrigin: 'menu' | 'hunt' = 'hunt'
const wall = mountOnDemand(() => mountHunterWall(document.querySelector<HTMLElement>('#wall-screen')!, {
  onBack: () => {
    wall.get().hide()
    if (wallOrigin === 'hunt') {
      showingDetail = false
      huntHost.hidden = false
      hunt.get().resume('wall')
    } else {
      menuHost.hidden = false
      menu.resume('archive')
    }
  },
  onPhoto: () => {
    if (openingArchive) return
    openingArchive = true
    archiveOrigin = 'wall'
    wall.get().hide()
    void archive.get().open('wall')
  },
}))
const archive = mountOnDemand(() => mountArchive(document.querySelector<HTMLElement>('#archive-screen')!, {
  onClosed: published => {
    openingArchive = false
    if (disposed) return
    if (archiveOrigin === 'wall' || published) {
      if (archiveOrigin !== 'wall') wallOrigin = archiveOrigin === 'victory' ? 'hunt' : 'menu'
      wall.get().open(published, archiveOrigin === 'wall')
    } else if (archiveOrigin === 'victory') {
      showingDetail = false
      huntHost.hidden = false
      hunt.get().resume()
    } else {
      menuHost.hidden = false
      menu.resume('archive')
    }
  },
}))
const victory = mountVictory(app, () => {
  if (disposed || openingArchive) return
  openingArchive = true
  archiveOrigin = 'victory'
  huntHost.hidden = true
  void archive.get().open('hunt')
})
const menu = mountMenu(menuHost, {
  onSelect: async (action) => {
    if(openingWeapons||openingArchive)return
    if(action==='archive'){
      if(openingId||openingHunt)return
      openingArchive=true;archiveOrigin='menu';menu.suspend();await archive.get().open();if(!disposed&&openingArchive)menuHost.hidden=true;return
    }
    if(action==='weapon'){
      if(openingId||openingHunt)return
      weaponOrigin='menu';openingWeapons=true;menu.suspend()
      try{await weaponScreen.get().open();if(!disposed)menuHost.hidden=true}catch{openingWeapons=false;if(!disposed)menu.resume('weapon')}
      return
    }
    if(action==='hunter-id'){
      if(openingId||openingHunt)return
      idOrigin='menu';openingId=true;menu.suspend()
      try{await hunterId.get().open();if(!disposed)menuHost.hidden=true}
      catch{openingId=false;if(!disposed)menu.resume('hunter-id')}
      return
    }
    if (action !== 'hunt' || openingHunt || openingId) return
    openingHunt = true
    menu.suspend()
    await hunt.get().reveal()
    if (!disposed) menuHost.hidden = true
  },
})
const introHost = document.querySelector<HTMLElement>('#intro-screen')!
introHost.addEventListener('intro:dismissed', menu.reveal)
let disposeIntro = mountIntro(introHost)
let returningToIntro = false
let returnAnimation: Animation | undefined

async function returnToIntro(): Promise<void> {
  if (disposed || returningToIntro || showingDetail) return
  returningToIntro = true
  // Stop camera, pending room navigation and ghost timers before the transition.
  hunt.get().suspend()
  menu.suspend()
  disposeIntro()
  disposeIntro = mountIntro(introHost)
  const intro = introHost.querySelector<HTMLElement>('.intro')!
  const continueButton = introHost.querySelector<HTMLButtonElement>('.intro-continue')!
  continueButton.disabled = true
  intro.style.zIndex = '6'
  returnAnimation = intro.animate([{opacity:0},{opacity:1}], {
    duration:matchMedia('(prefers-reduced-motion: reduce)').matches?0:300,
    easing:'ease-in-out', fill:'both',
  })
  await returnAnimation.finished.catch(() => undefined)
  if (disposed) return
  huntHost.hidden = true
  openingHunt = false
  menu.resetForIntro()
  menuHost.hidden = false
  returnAnimation.cancel()
  returnAnimation = undefined
  returningToIntro = false
  continueButton.disabled = false
  continueButton.focus({preventScroll:true})
}
const cleanup = () => {
  disposed = true
  returnAnimation?.cancel()
  introHost.removeEventListener('intro:dismissed', menu.reveal)
  disposeIntro()
  menu.dispose()
  victory.dispose()
  hunt.dispose()
  todo.dispose()
  detector.dispose()
  slush.dispose()
  hunterId.dispose()
  weaponScreen.dispose()
  archive.dispose()
  wall.dispose()
}
if(import.meta.hot)import.meta.hot.dispose(cleanup)
