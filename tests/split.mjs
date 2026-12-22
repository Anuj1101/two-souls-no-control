import {io} from 'socket.io-client'
import assert from 'node:assert/strict'
const backend='http://127.0.0.1:3000', origin='http://127.0.0.1:5173'
const html=await (await fetch(origin)).text()
const script=html.match(/src="([^"]+\.js)"/)[1]
assert.ok((await (await fetch(origin+script)).text()).includes(backend))
assert.ok((await (await fetch(backend+'/health')).json()).ok)
const url=backend+'/socket.io/?EIO=4&transport=polling'
assert.equal((await fetch(url,{headers:{origin:'https://invalid.example'}})).status,403)
assert.equal((await fetch(url,{headers:{origin}})).headers.get('access-control-allow-origin'),origin)
const s=io(backend,{extraHeaders:{Origin:origin},transports:['websocket'],reconnection:false})
await new Promise((resolve,reject)=>{
 s.on('connect_error',reject)
 s.on('connect',()=>s.emit('create','Training',false,{}))
 s.on('room',room=>{assert.equal(room.mode,'Training');s.close();resolve()})
})
console.log('Static client, health, CORS, WebSocket room passed')
