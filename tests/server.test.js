import {test} from 'node:test'
import assert from 'node:assert/strict'
import {localDB} from '../local-db.mjs'
import {toPgSql,wrapPgPool} from '../src/pg-db.js'
import {createApp} from '../src/server.js'

test('toPgSql converts positional ? outside string literals',()=>{
 assert.equal(
  toPgSql("SELECT * FROM village_history WHERE owner_id=? AND note='what?' AND group_id=?"),
  "SELECT * FROM village_history WHERE owner_id=$1 AND note='what?' AND group_id=$2"
 )
})

test('wrapPgPool adapts pg.Pool query results to D1-style interface',async()=>{
 const calls=[]
 const mockPool={
  async query(text,values){
   calls.push({text,values})
   return {rows:[{id:'1'}],rowCount:1}
  },
  async end(){}
 }
 const db=wrapPgPool(mockPool)
 assert.deepEqual(await db.prepare('SELECT id FROM users WHERE username=?').bind('alice').first(),{id:'1'})
 assert.deepEqual(await db.prepare('INSERT INTO users VALUES (?)').bind('x').run(),{meta:{changes:1}})
 assert.deepEqual(await db.prepare('SELECT id FROM users').bind().all(),{results:[{id:'1'}]})
 assert.equal(calls[0].text,'SELECT id FROM users WHERE username=$1')
})

test('Express server handles health, CORS, cross-site cookies, auth, and data persistence',async()=>{
 const db=localDB()
 const app=createApp(db,{
  ENVIRONMENT:'production',
  AUTH_SECRET:'render-test-secret-key-32-characters',
  CORS_ORIGIN:'pumpturn-web.onrender.com'
 })
 const server=await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s))})
 const base=`http://127.0.0.1:${server.address().port}`
 try{
  const health=await fetch(base+'/api/health')
  assert.equal(health.status,200)
  assert.deepEqual(await health.json(),{ok:true,db:true})

  const preflight=await fetch(base+'/api/data',{
   method:'OPTIONS',
   headers:{Origin:'https://pumpturn-web.onrender.com'}
  })
  assert.equal(preflight.status,204)
  assert.equal(preflight.headers.get('access-control-allow-origin'),'https://pumpturn-web.onrender.com')
  assert.equal(preflight.headers.get('access-control-allow-credentials'),'true')

  const bareApp=createApp(db,{ENVIRONMENT:'production',AUTH_SECRET:'render-test-secret-key-32-characters',CORS_ORIGIN:'pumpturn-web'})
  const bareServer=await new Promise(resolve=>{const s=bareApp.listen(0,'127.0.0.1',()=>resolve(s))})
  try{
   const barePreflight=await fetch(`http://127.0.0.1:${bareServer.address().port}/api/data`,{
    method:'OPTIONS',
    headers:{Origin:'https://pumpturn-web.onrender.com'}
   })
   assert.equal(barePreflight.headers.get('access-control-allow-origin'),'https://pumpturn-web.onrender.com')
  }finally{await new Promise(resolve=>bareServer.close(resolve))}

  const reg=await fetch(base+'/api/auth/register',{
   method:'POST',
   headers:{
    'Content-Type':'application/json',
    Origin:'https://pumpturn-web.onrender.com',
    'X-Forwarded-Proto':'https'
   },
   body:JSON.stringify({username:'render_farmer',password:'RenderPass123'})
  })
  assert.equal(reg.status,201)
  const setCookie=reg.headers.get('set-cookie')
  assert.match(setCookie,/SameSite=None/)
  assert.match(setCookie,/Secure/)
  assert.match(setCookie,/HttpOnly/)
  const cookie=setCookie.split(';')[0]

  const me=await fetch(base+'/api/auth/me',{headers:{cookie}})
  assert.equal(me.status,200)
  assert.equal((await me.json()).authenticated,true)

  const data=await fetch(base+'/api/data',{headers:{cookie}})
  assert.equal(data.status,200)
  const state=await data.json()
  assert.equal(state.pump.village,'Ramapuram')

  const out=await fetch(base+'/api/auth/logout',{method:'POST',headers:{cookie}})
  assert.equal(out.status,200)
  assert.match(out.headers.get('set-cookie'),/Max-Age=0/)
 }finally{
  await new Promise(resolve=>server.close(resolve))
  db.close()
 }
})
