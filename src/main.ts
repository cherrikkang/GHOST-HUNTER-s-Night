import './styles.css'
import { mountIdCard } from './features/id-card/screen'

document.querySelector('#app')!.innerHTML=`<div class="game-terminal"><header class="terminal-header"><div class="wordmark">GHOST HUNTER’s <b>Night</b><span>G.H.N. FIELD TERMINAL</span></div><div class="terminal-location"><span class="header-status" aria-hidden="true"></span> PERSONNEL / ID SETUP <small>01</small></div></header><main id="id-screen"></main><footer class="terminal-footer"><span>GHOST HUNTER’s Night</span><span>IDENTIFICATION SYSTEM — STANDBY</span></footer></div>`
const cleanup=mountIdCard(document.querySelector('#id-screen')!)
if(import.meta.hot)import.meta.hot.dispose(cleanup)
